import {
  BUILDINGS, MAX_UNITS, OUTPUT, RECRUIT_COST, RESEARCH_COST, RESOURCES,
  all, buildAP, buildCost, cap, covers, isResource, total, upgradeCost,
} from './constants'
import { ADJACENT } from './map'
import type { Action, Building, Game, Pending, Player, Resources, TileKind } from './types'

/** Public information only. A peek belongs to its owner and does not resolve a tile. */
export function visibleKind(g: Game, tile: number, observer = 0): TileKind | null {
  const t = g.tiles[tile]
  return t && (t.open || g.players[observer]?.peeks.includes(tile)) ? t.kind : null
}

/** Passable destinations for this unit, independent of turn and AP.
 * An unknown obstacle can be investigated. It costs one action and stops the move. */
export function neighbors(g: Game, unitId: number): number[] {
  for (const p of g.players) {
    const unit = p.units.find(u => u.id === unitId)
    if (!unit) continue
    if (unit.pos === p.camp) return [p.gate]
    const exits = ADJACENT[unit.pos]!.filter(i => p.faction === 'explorers' || visibleKind(g, i, p.id) !== 'obstacle')
    if (unit.pos === p.gate) exits.push(p.camp)
    return exits
  }
  return []
}

export function buildingCount(g: Game, playerId: number, kind?: Building): number {
  let n = 0
  for (const t of g.tiles) {
    if (t.building?.owner === playerId && (!kind || t.building.kind === kind)) ++n
  }
  return n
}

/** Projected gross income before storage caps, collected at the next turn start.
 * A productive building replaces worker income. An unbuilt site yields at most
 * one per expedition per own turn even when several of its units stand together. */
export function income(g: Game, playerId: number): Resources {
  const gain = all(0)
  const p = g.players[playerId]!
  g.tiles.forEach((t, i) => {
    if (t.building) {
      if (t.building.owner !== playerId) return
      const key = OUTPUT[t.building.kind]
      if (key) gain[key] += t.kind === key ? 2 : 1
    } else if (t.open && isResource(t.kind) && p.units.some(u => u.pos === i)) {
      ++gain[t.kind]
    }
  })
  return gain
}

export function canBuildAt(g: Game, playerId: number, tile: number, kind: Building, transform = false): boolean {
  const t = g.tiles[tile]
  if (!t?.open || (t.kind !== 'empty' && t.kind !== OUTPUT[kind])) return false
  if (t.building) {
    if (!transform || t.building.owner !== playerId || t.building.kind === kind) return false
  } else if (!g.players[playerId]?.units.some(u => u.pos === tile)) return false
  return buildingCount(g, playerId, kind) < 2
}

function buildChoices(g: Game, p: Player, mode: 'build' | 'composition' | 'builders'): Action[] {
  const result: Action[] = []
  const sites = new Set(mode === 'builders' ? [] : p.units.map(u => u.pos))
  if (mode !== 'build') g.tiles.forEach((t, i) => {
    if (t.building?.owner === p.id) sites.add(i)
  })
  for (const tile of sites) {
    for (const building of BUILDINGS) {
      if (!canBuildAt(g, p.id, tile, building, mode !== 'build')) continue
      if (mode === 'build' && !covers(p.resources, buildCost(building))) continue
      result.push({ type: mode === 'build' ? 'build' : 'freeBuild', tile, building })
    }
  }
  return result
}

/** The player chooses exactly which 15 units to spend. No hidden priority rule. */
export function researchPayments(r: Resources): Resources[] {
  const result: Resources[] = []
  for (let food = Math.max(0, RESEARCH_COST - r.ore - r.wood); food <= Math.min(RESEARCH_COST, r.food); ++food) {
    const left = RESEARCH_COST - food
    for (let ore = Math.max(0, left - r.wood); ore <= Math.min(left, r.ore); ++ore) {
      result.push({ food, ore, wood: left - ore })
    }
  }
  return result
}

function conversions(p: Player, max: number): Action[] {
  const choices: Action[] = []
  for (const from of RESOURCES) for (const to of RESOURCES) if (from !== to) {
    const limit = Math.min(max, p.resources[from], cap(p) - p.resources[to])
    for (let amount = 1; amount <= limit; ++amount) choices.push({ type: 'convert', from, to, amount })
  }
  return choices
}

export function pendingChoices(g: Game, pending: Pending): Action[] {
  const p = g.players[g.active]!
  const choices: Action[] = []
  switch (pending.source) {
    case 'explorers':
      for (const u of p.units) if (u.wait > 0) choices.push({ type: 'expedite', unit: u.id })
      break
    case 'merchants': return conversions(p, 5)
    case 'builders': return buildChoices(g, p, pending.source)
    case 'composition': {
      const sites = buildChoices(g, p, pending.source)
      // Replacing a building can remove the player's only source of food.
      // A blessing should never force a demolition. Append the opt-out so
      // all existing build choices retain their order, including on reload.
      if (sites.length && sites.every(a => a.type === 'freeBuild' && g.tiles[a.tile]!.building)) {
        sites.push({ type: 'pass' })
      }
      return sites
    }
    case 'banishment': return p.units.map(u => ({ type: 'return', unit: u.id }))
    case 'distortion':
      return [
        { type: 'swap', from: 'food', to: 'ore' },
        { type: 'swap', from: 'food', to: 'wood' },
        { type: 'swap', from: 'ore', to: 'wood' },
      ]
    case 'invention':
      choices.push(...conversions(p, 10))
      if (choices.length) choices.push({ type: 'pass' })
      break
    case 'patience':
      g.tiles.forEach((t, i) => {
        if (!t.open && !p.peeks.includes(i)) choices.push({ type: 'peek', tile: i })
      })
      break
    case 'detachment':
      if (pending.amount === undefined) {
        g.tiles.forEach((t, i) => {
          if (t.building?.owner === p.id) choices.push({ type: 'destroy', tile: i })
        })
        break
      }
      return lossChoices(p)
    case 'corrosion': return lossChoices(p)
    case 'dream':
    case 'arrival':
    case 'altar':
    case 'village':
    case 'favor':
      if (pending.source === 'dream' && covers(p.resources, all(5))) choices.push({ type: 'dream' })
      if (pending.source === 'arrival' && p.units.length < MAX_UNITS && p.fallen > 0) choices.push({ type: 'heal' })
      for (const resource of RESOURCES) {
        if (p.resources[resource] < cap(p)) choices.push({ type: 'resource', resource })
      }
      // At capacity, taking the free gift would leave the stocks unchanged.
      // Keep that outcome available instead of forcing the paid XP exchange.
      if (pending.source === 'dream' && choices.length === 1 && choices[0]?.type === 'dream') {
        choices.push({ type: 'pass' })
      }
      break
  }
  return choices
}

function lossChoices(p: Player): Action[] {
  return total(p.resources) > 0 ? RESOURCES.map(resource => ({ type: 'resource', resource })) : []
}

export function canSpell(g: Game): boolean {
  const p = g.players[g.active]!
  if (g.winner !== null || g.pending || !p.faction || p.spellUsed) return false
  return p.faction === 'warriors' || pendingChoices(g, { source: p.faction }).length > 0
}

export function legalActions(g: Game): Action[] {
  if (g.winner !== null) return []
  if (g.pending) return pendingChoices(g, g.pending)
  const p = g.players[g.active]!
  const result: Action[] = []
  if (g.actions > 0) {
    for (const u of p.units) {
      for (const to of neighbors(g, u.id)) result.push({ type: 'move', unit: u.id, to })
    }
  }
  if (g.actions >= buildAP(p)) result.push(...buildChoices(g, p, 'build'))
  if (g.actions >= 3) {
    if (p.level < 3 && covers(p.resources, upgradeCost(p)) && buildingCount(g, p.id) >= 2 * p.level) {
      result.push({ type: 'upgrade' })
    }
    if (p.units.length < MAX_UNITS && covers(p.resources, RECRUIT_COST)) result.push({ type: 'recruit' })
    for (const pay of researchPayments(p.resources)) result.push({ type: 'research', pay })
  }
  if (canSpell(g)) result.push({ type: 'spell' })
  result.push({ type: 'end' })
  return result
}

/** Match a UI action against a generated choice; effects always execute the canonical object. */
export function matches(candidate: Action, request: Action): boolean {
  if (candidate.type !== request?.type) return false
  if (candidate.type === 'research') {
    return request.type === 'research' && RESOURCES.every(k => candidate.pay[k] === request.pay?.[k])
  }
  const offered = candidate as Record<string, unknown>
  const wanted = request as Record<string, unknown>
  return Object.keys(offered).every(k => offered[k] === wanted[k])
}
