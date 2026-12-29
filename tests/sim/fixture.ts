import assert from 'node:assert/strict'
import { newGame, step, type Blessing, type Decay, type Game, type GameOptions, type TileKind } from '../../src/sim/index'
import { d6 } from '../../src/sim/random'

export const setup = (options: GameOptions = {}) => newGame({ seed: 'test-archipelago', first: 0, ...options })
export function unit(g: Game, n = 0, player = 0) { return g.players[player]!.units[n]! }
export function put(g: Game, tile: number, kind: TileKind, open = false): void {
  const t = g.tiles[tile]!
  if (t.kind !== kind) {
    const other = g.tiles.find((x, i) => i !== tile && !x.open && !x.building && x.kind === kind)
    assert.ok(other, 'No spare tile ' + kind)
    other.kind = t.kind
    t.kind = kind
  }
  t.open = open
  t.spent = false
  t.building = null
}

export function firstTile(g: Game, kind: TileKind): void {
  put(g, g.players[0]!.gate, kind)
}

export function place(g: Game, index: number, where: number, kind: TileKind): void {
  put(g, where, kind, true)
  unit(g, index).pos = where
}

export function chooseBlessing(g: Game, card: Blessing): void {
  const index = g.blessings.indexOf(card)
  assert.ok(index >= 0)
  g.blessings.splice(index, 1)
  g.blessings.push(card)
}

export function chooseDecay(g: Game, card: Decay): void {
  const index = g.decays.indexOf(card)
  assert.ok(index >= 0)
  g.decays.splice(index, 1)
  g.decays.push(card)
}

export function roll(g: Game, ...dice: number[]): void {
  for (let n = 0; n < 100_000; ++n) {
    const test = { rng: n }
    if (dice.every(value => d6(test) === value)) { g.rng = n; return }
  }
  throw Error('Cannot set d6 sequence')
}

export function walk(g: Game, to = g.players[0]!.gate, index = 0): Game {
  return step(g, { type: 'move', unit: unit(g, index).id, to })
}

export function cycle(g: Game): Game {
  let next = step(g, { type: 'end' })
  for (let j = 0; j < 20 && next.active !== 0 && next.winner === null; ++j) next = step(next, { type: 'end' })
  return next
}

export function drawGood(card: Blessing, prepare?: (g: Game) => void): Game {
  const g = setup()
  prepare?.(g)
  firstTile(g, 'cache')
  chooseBlessing(g, card)
  return walk(g)
}

export function drawBad(card: Decay, prepare?: (g: Game) => void): Game {
  const g = setup()
  prepare?.(g)
  firstTile(g, 'lightning')
  chooseDecay(g, card)
  return walk(g)
}
