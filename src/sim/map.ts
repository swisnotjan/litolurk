import { IDOL_TILES, RESOURCES, TILE_COUNTS, isResource } from './constants'
import { deck, shuffle, type Random } from './random'
import type { Side, Tile, TileKind } from './types'

export function gateFor(side: Side, offset: number): number {
  switch (side) {
    case 'north': return offset
    case 'south': return 90 + offset
    case 'west': return 10 * offset
    case 'east': return 10 * offset + 9
  }
}

export const ADJACENT: readonly number[][] = Array.from({ length: 100 }, (_, i) => {
  const edges: number[] = []
  if (i >= 10) edges.push(i - 10)
  if (i % 10 !== 9) edges.push(i + 1)
  if (i < 90) edges.push(i + 10)
  if (i % 10 !== 0) edges.push(i - 1)
  return edges
})

/** Treat live idols as walls for connectivity. Every gate and ordinary tile has a
 * route to every other, even before anyone has the resources to pay for combat. */
function distances(layout: TileKind[], from: number): Int16Array {
  const dist = new Int16Array(100).fill(999)
  const queue = [from]
  dist[from] = 0
  for (let i = 0; i < queue.length; ++i) {
    const u = queue[i]!
    for (const v of ADJACENT[u]!) {
      if (dist[v] === 999 && layout[v] !== 'obstacle' && layout[v] !== 'idol') {
        dist[v] = dist[u]! + 1
        queue.push(v)
      }
    }
  }
  return dist
}

const walkable = 100 - IDOL_TILES.length - TILE_COUNTS.obstacle
function connected(layout: TileKind[], gate: number): boolean {
  const d = distances(layout, gate)
  let visited = 0
  for (const v of d) if (v !== 999) ++visited
  return visited === walkable && IDOL_TILES.every(i => ADJACENT[i]!.some(n => d[n] !== 999))
}

/** Keep the exact inventory. Deal obstacles independently, then re-deal the
 * non-wall deck to reduce the risk of a resource desert at a player's gate. */
export function island(r: Random, gates: number[]): Tile[] {
  const layout: TileKind[] = Array<TileKind>(100).fill('empty')
  for (const i of IDOL_TILES) layout[i] = 'idol'
  const candidates = layout.map((_, i) => i).filter(i => layout[i] !== 'idol' && !gates.includes(i))
  for (let n = 0; n < 128; ++n) {
    shuffle(r, candidates)
    const walls = candidates.slice(0, TILE_COUNTS.obstacle)
    for (const i of walls) layout[i] = 'obstacle'
    if (connected(layout, gates[0]!)) break
    for (const i of walls) layout[i] = 'empty'
    // Guaranteed connected fallback, all obstacles strictly inside the perimeter.
    if (n === 127) for (const i of [11, 13, 16, 18, 22, 27, 41, 58, 72, 77, 81, 83, 86, 88]) layout[i] = 'obstacle'
  }
  const slots = layout.map((_, i) => i).filter(i => layout[i] === 'empty')
  const bag = deck(TILE_COUNTS).filter(k => k !== 'idol' && k !== 'obstacle')
  const ranges = gates.map(g => distances(layout, g))
  let best = layout
  let bestScore = Infinity
  for (let trial = 0; trial < 96; ++trial) {
    shuffle(r, bag)
    slots.forEach((s, i) => { layout[s] = bag[i]! })
    // No forced fatal check immediately outside a camp.
    for (const gate of gates) if (layout[gate] === 'rift') {
      const replacement = slots.find(s => !gates.includes(s) && layout[s] === 'empty')!
      layout[replacement] = 'rift'
      layout[gate] = 'empty'
    }
    let score = 0
    for (const d of ranges) {
      const near: Record<string, number> = { food: 99, wood: 99, ore: 99, empty: 99 }
      for (const i of slots) {
        const k = layout[i]!
        if ((k === 'empty' || isResource(k)) && d[i]! < near[k]!) near[k] = d[i]!
      }
      score += Math.max(0, near.empty! - 2)
      score += Math.max(0, Math.min(near.food!, near.wood!, near.ore!) - 2)
      for (const key of RESOURCES) score += Math.max(0, near[key]! - 7)
    }
    if (score === 0) { best = layout; break }
    if (score < bestScore) { bestScore = score; best = layout.slice() }
  }
  return best.map(kind => ({ kind, open: kind === 'idol', spent: false, building: null }))
}
