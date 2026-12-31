import {
  BUILDINGS, IDOL_TILES, OUTPUT, RESOURCES, XP_GOAL, all, buildCost, cap, covers, idolChance, idolCost, isResource, total,
} from './constants'
import { loss } from './engine'
import { ADJACENT } from './map'
import { buildingCount, canBuildAt, income, legalActions, pendingChoices, visibleKind } from './rules'
import type { Action, Building, Difficulty, Game, Player, Resources, TileKind, Unit } from './types'

/** Heuristic player with no deck, random-seed or face-down tile access.
 * The view copies precisely the public map plus this expedition's private peeks.
 * Ranks differ in foresight, taste for risk, and consistency, never dice or prices.
 */
type Skill = 0 | 1 | 2
interface View {
  p: Player
  skill: Skill
  sites: (TileKind | null)[]
  flow: Resources
  passive: Resources
  next: Resources
  counts: Record<Building, number>
  built: number
  lead: number
  finish: boolean
  hunt: number[]
  /** Rounds to a camp upgrade on the current income, ignoring further purchases. */
  saving: number
  prepared: number
  opening: boolean
  stagnant: boolean
}

function forecast(p: Player, gain: Resources): Resources {
  const next = all(0)
  for (const k of RESOURCES) next[k] = Math.min(cap(p), p.resources[k] + gain[k])
  return next
}

function observe(g: Game, p: Player, skill: Skill): View {
  const sites = g.tiles.map((_, i) => visibleKind(g, i, p.id))
  const flow = income(g, p.id)
  const passive = all(0)
  const counts = { farm: 0, mine: 0, sawmill: 0, academy: 0 }
  g.tiles.forEach((t, i) => {
    if (t.building?.owner !== p.id) return
    const building = t.building.kind
    ++counts[building]
    const key = OUTPUT[building]
    if (key) passive[key] += sites[i] === key ? 2 : 1
  })
  const lead = Math.max(...g.players.filter(o => o.id !== p.id && o.units.length).map(o => o.xp))
  const projected = forecast(p, flow)
  const approach = p.units.length > 1 && (p.faction || p.diaries > 0) && covers(projected, idolCost(p))
  const built = buildingCount(g, p.id)
  let saving = Infinity
  if (p.level < 3 && built >= p.level * 2 && p.xp < 16) {
    saving = Math.max(...RESOURCES.map(k => p.resources[k] === cap(p) ? 0
      : flow[k] ? Math.ceil((cap(p) - p.resources[k]) / flow[k]) : Infinity))
  }
  const v: View = {
    p, skill, sites, flow, passive, counts, lead, next: projected, built,
    finish: p.xp >= XP_GOAL - 2,
    hunt: approach ? IDOL_TILES.filter(i => !g.tiles[i]!.spent) : [],
    saving, prepared: -1, opening: g.round <= 3,
    stagnant: total(projected) === total(p.resources) && p.units.every(u => !u.wait),
  }
  if (!g.pending && g.actions > 0 && g.actions < 3 && v.skill === 2) {
    let best = 70
    for (const u of p.units) for (const b of BUILDINGS) {
      if (!covers(v.next, buildCost(b)) || !canBuildAt(g, p.id, u.pos, b)) continue
      const score = buildValue(v, u.pos, b)
      if (score > best) { v.prepared = u.id; best = score }
    }
  }
  return v
}

/** Stable variety based on public information only. Changing a hidden tile, die
 * stream, deck order, opponent peek or game seed cannot affect the decision. */
function variation(g: Game, salt: number): number {
  const t = Math.imul(g.nextEvent * 31 + 23 * g.active + salt * 1879, 0x45d9f3b)
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296
}

function remaining(r: Resources, price: Resources): Resources {
  return { food: r.food - price.food, wood: r.wood - price.wood, ore: r.ore - price.ore }
}

/** Retain hard-to-replace stock; an extra unit is worth less near the cap. */
function worth(v: View, r: Resources): number {
  const stock = cap(v.p)
  let score = 0
  for (const k of RESOURCES) {
    const scarcity = 1 / (0.65 + v.flow[k])
    score += Math.min(stock, r[k]) * (1 + scarcity * 0.8)
    score += Math.min(3, r[k]) * scarcity
    if (r[k] < stock) score += Math.min(stock - r[k], v.flow[k]) * 0.8
  }
  score += Math.min(r.food, r.ore, r.wood) * 0.85
  if (v.p.level < 3 && v.built >= 2 * v.p.level && covers(r, all(stock))) score += 15
  return score
}

function buildValue(v: View, tile: number, kind: Building): number {
  const output = OUTPUT[kind]
  if (!output) {
    if (v.finish) return 380
    if (!v.flow.ore || !v.flow.wood) return 52
    if (v.skill === 2 && v.saving <= 3) return 20
    return (v.p.level > 1 ? 93 : 77) + (v.built >= 2 && v.built < 4 ? 10 : 0)
  }
  const exact = v.sites[tile] === output
  // A worker who reaches a matching deposit is already producing there.
  const base = !v.flow[output] && !exact ? 112 : !v.passive[output] ? 84 : v.flow[output] < 2 ? 68 : 33
  let score = base + (exact ? 14 : 0)
  if (v.p.level < 3 && v.built < 2 * v.p.level) score += 10
  if (v.p.level === 1 && v.built === 0 && exact && v.skill > 0) score -= 20
  if (v.skill === 2) {
    if (v.saving <= 3) score -= 70
    if (v.opening && v.built === 0 && !total(v.flow)) score -= 70
    if (exact && v.p.level === 2 && v.flow[output] < 3) score += 12
  }
  // Building the only available worker's site lets it resume exploring.
  if (exact && v.p.units.length <= 2) score += 10
  if (!v.finish && v.p.xp >= 14 && v.flow[output]) score -= 24
  if (v.p.xp >= 18) score -= 33
  return score
}

function pendingValue(g: Game, v: View, a: Action): number {
  const p = v.p
  const r = { ...p.resources }
  switch (a.type) {
    case 'resource': {
      const n = g.pending!.amount!
      if (n < 0) return worth(v, remaining(r, loss(r, { [a.resource]: -n }))) - worth(v, r)
      r[a.resource] += n
      return worth(v, r) - worth(v, p.resources)
    }
    case 'heal': return p.units.length < 3 ? 100 : 13
    case 'dream': return v.finish || RESOURCES.every(k => v.flow[k] > 0) ? 100 : 2
    case 'swap': {
      const tmp = r[a.from]
      r[a.from] = r[a.to]
      r[a.to] = tmp
      return worth(v, r)
    }
    case 'convert':
      r[a.from] -= a.amount
      r[a.to] += a.amount
      return worth(v, r) - worth(v, p.resources)
    // Bots still accept Dream and Composition as in earlier seeded matches.
    // Only the optional conversion competes with doing nothing.
    case 'pass': return g.pending!.source === 'invention' ? 0 : -Infinity
    case 'freeBuild': {
      const replaced = g.tiles[a.tile]!.building?.kind
      const source = replaced && OUTPUT[replaced]
      const cost = source ? v.flow[source] <= 1 ? 92 : v.flow[source] === 2 ? 35 : 21 : 0
      return buildValue(v, a.tile, a.building) - cost
    }
    case 'destroy': {
      const key = OUTPUT[g.tiles[a.tile]!.building!.kind]
      return key ? v.flow[key] * 4 - (v.sites[a.tile] === key ? 5 : 0) : 100
    }
    case 'return': {
      const u = p.units.find(unit => unit.id === a.unit)!
      if (u.wait) return -100
      if (u.pos === p.camp) return 100
      if (isResource(v.sites[u.pos] ?? null)) return -40
      return -distance(u.pos, p.gate)
    }
    case 'expedite': {
      const u = p.units.find(unit => unit.id === a.unit)!
      return u.wait + (v.sites[u.pos] === 'ruins' ? 5 : 0)
    }
    case 'peek': {
      const closest = Math.min(...p.units.map(u => distance(u.pos === p.camp ? p.gate : u.pos, a.tile)))
      return -closest * 3 + ADJACENT[a.tile]!.filter(i => !v.sites[i]).length
    }
    default: return 0
  }
}

function distance(a: number, b: number): number {
  return Math.abs(a % 10 - b % 10) + Math.abs(Math.floor(a / 10) - Math.floor(b / 10))
}

function spellValue(g: Game, v: View): number {
  switch (v.p.faction) {
    case 'builders': {
      const best = Math.max(...pendingChoices(g, {source: 'builders'}).map(a => pendingValue(g, v, a)))
      return best >= 75 ? 186 : -5
    }
    case 'warriors': return 135
    case 'explorers': return v.p.units.some(u => u.wait >= 2) ? 141 : 48
    case 'merchants': {
      const gain = Math.max(...RESOURCES.map(k => v.p.resources[k] - (v.flow[k] ? 0 : 1)))
      const need = RESOURCES.some(k => !v.flow[k] && v.p.resources[k] < 3)
      return need && gain >= 4 && g.round > 2 ? 88 : -5
    }
    default: return -5
  }
}

/** Every action consumes three AP except a builder's two-AP construction and
 * the one-off spells. Prioritize explicit wins over all speculative moves. */
function mainValue(g: Game, v: View, a: Action): number {
  const p = v.p
  switch (a.type) {
    case 'upgrade': return p.xp >= 14 ? 460 : 210
    case 'research': {
      const strong = RESOURCES.every(k => v.flow[k])
      const ready = p.level === 3 || v.built >= p.level * 2
      const spend = worth(v, remaining(p.resources, a.pay)) - worth(v, p.resources)
      if (!v.finish && v.skill === 2 && (v.saving <= 6 || (p.level === 2 && !ready && p.xp <= 10 && strong
        && total(p.resources) < cap(p) * 3))) return 15
      const score = v.finish ? 450 : p.level === 1 && !ready ? 35
        : strong || total(v.flow) >= 4 || p.xp >= 16 ? 92 : 56
      return score + spend * 0.12
    }
    case 'build': {
      const score = buildValue(v, a.tile, a.building)
      if (a.building === 'academy' && v.finish) return 455
      // When all storage is full, an affordable site is better than moving
      // between equally productive deposits from one turn to the next.
      return score + (v.stagnant && !v.opening && v.built < 2 * p.level ? 60 : 0)
    }
    case 'recruit': return p.units.length === 1 && p.xp < 12 && total(v.flow) >= 3 ? 104 : -10
    case 'spell': return spellValue(g, v)
    case 'end': {
      if (v.finish && total(v.next) >= 15) return 125
      if (v.stagnant && g.actions >= 3) return -10
      // End rather than walk away from a construction site reached this turn.
      if (g.actions < 3 && v.skill < 2) {
        let bestBuild = 0
        for (const u of p.units) for (const b of BUILDINGS) {
          if (covers(v.next, buildCost(b)) && canBuildAt(g, p.id, u.pos, b)) {
            bestBuild = Math.max(bestBuild, buildValue(v, u.pos, b))
          }
        }
        if (bestBuild >= 75) return bestBuild - 12
      }
      if (p.level < 3 && v.built >= 2 * p.level && covers(v.next, all(cap(p)))) return 97
      return v.p.xp >= 14 && total(v.flow) >= 3 ? 60 : 27
    }
    default: return -Infinity
  }
}

function idolValue(v: View): number {
  const p = v.p
  if (!covers(p.resources, idolCost(p)) || (p.units.length === 1 && p.idols < 2)) return -Infinity
  if (p.idols === 2 || (v.lead >= 18 && p.xp >= 14 && p.xp < 18)) return 190
  const chance = idolChance(p)
  const risk = v.skill === 0 ? 51 : v.skill === 1 ? 29 : 14
  return 98 * chance + risk + (p.faction ? 22 : 0) + (p.faction === 'warriors' ? 8 : 0) + (p.idols ? 14 : 0)
}

function nextBuild(v: View, tile: number): number {
  let score = -Infinity
  for (const b of BUILDINGS) {
    if (v.counts[b] >= 2 || (v.sites[tile] !== 'empty' && v.sites[tile] !== OUTPUT[b])) continue
    if (covers(v.next, buildCost(b))) score = Math.max(score, buildValue(v, tile, b))
  }
  return score
}

function destination(g: Game, v: View, i: number): number {
  const p = v.p
  const k = v.sites[i]!
  if (k === 'idol' && !g.tiles[i]!.spent) return idolValue(v)
  if (g.tiles[i]!.building || p.units.some(u => u.pos === i)) return -Infinity
  if (isResource(k)) {
    const scarcity = !v.flow[k] ? 34 : v.flow[k] < 2 ? 13 : 0
    // At the storage limit, going back to an unattended deposit would only
    // create a loop. A building may still make that site a worthwhile target.
    const earn = p.resources[k] === cap(p) ? 5 : 54 + scarcity + Math.min(8, cap(p) - p.resources[k])
    return Math.max(earn, nextBuild(v, i) - 9)
  }
  if (k === 'empty') {
    // Two workers do not need to prepare the same ordinary construction.
    if (p.units.some(u => v.sites[u.pos] === 'empty' && !g.tiles[u.pos]!.building)) return -Infinity
    return nextBuild(v, i) - 10
  }
  if (k === null) {
    const breadth = ADJACENT[i]!.filter(to => !v.sites[to]).length
    const approach = v.hunt.length ? Math.max(0, 39 - 6 * Math.min(...v.hunt.map(j => distance(i, j)))) : 0
    return 57 - 4 * v.skill + 2 * breadth + (RESOURCES.some(r => !v.flow[r]) ? 7 : 0) + approach
  }
  if (!g.tiles[i]!.open) {
    if (k === 'cache' || k === 'village' || k === 'altar') return 83
    if (k === 'ruins') return 78
    if (k === 'rift' || k === 'burial' || k === 'lightning') return 6
    if (k === 'spirit') return 47
  }
  return -Infinity
}

function leavePenalty(g: Game, v: View, u: Unit): number {
  const p = v.p
  const k = v.sites[u.pos] ?? null
  if (!isResource(k) || g.tiles[u.pos]!.building || p.units.some(other => other !== u && other.pos === u.pos)) return 0
  if (p.resources[k] >= cap(p)) return v.flow[k] === 1 ? 12 : 0
  return v.flow[k] === 1 ? 73 : v.flow[k] === 2 ? 44 : 26
}

/** BFS through observed, safe territory. Unseen cells and undefeated idols are
 * possible destinations, never assumed to be safe shortcuts to other cells. */
function routes(g: Game, v: View, u: Unit, values: number[], consider: (a: Action, score: number) => void): void {
  if (u.wait || v.prepared === u.id) return
  const travel = [u.pos]
  const dist = new Int16Array(104).fill(-1)
  const step = new Int16Array(104)
  const penalty = leavePenalty(g, v, u)
  dist[u.pos] = 0
  const idle = v.stagnant
  const radius = idle ? 100 : v.skill === 0 ? 5 : v.skill === 1 ? 10 : 100
  for (let q = 0; q < travel.length; ++q) {
    const here = travel[q]!
    const d = dist[here]! + 1
    const edges = here === v.p.camp ? [v.p.gate] : ADJACENT[here]!
    for (const to of edges) {
      if (dist[to] !== -1) continue
      const kind = v.sites[to]
      if (kind === 'obstacle' && v.p.faction !== 'explorers') continue
      dist[to] = d
      step[to] = d === 1 ? to : step[here]!
      const cost = Math.min(idle ? 24 : Infinity, (d - 1) * (v.skill === 0 ? 10 : v.skill === 1 ? 7 : 5))
      const priority = values[to]! - cost - penalty
      if (Number.isFinite(priority)) {
        const jitter = (variation(g, u.id * 101 + to) - 0.5) * (v.skill === 0 ? 36 : v.skill === 1 ? 9 : 2)
        consider({ type: 'move', unit: u.id, to: step[to]! }, priority + jitter)
      }
      if (d < radius && g.tiles[to]!.open && !(kind === 'idol' && !g.tiles[to]!.spent)) travel.push(to)
    }
  }
}

export function botAction(g: Game, difficulty: Difficulty = g.difficulty): Action {
  const available = legalActions(g)
  if (!available.length) throw new RangeError('No legal action for completed game')
  if (available.length === 1) return available[0]!
  const p = g.players[g.active]!
  const skill = difficulty === 'easy' ? 0 : difficulty === 'normal' ? 1 : 2
  const v = observe(g, p, skill)
  let best = available[0]!
  let high = -Infinity
  const consider = (a: Action, score: number) => {
    if (score > high) {
      best = a
      high = score
    }
  }
  for (const a of available) {
    if (a.type === 'move') continue
    consider(a, g.pending ? pendingValue(g, v, a) : mainValue(g, v, a))
  }
  if (!g.pending && g.actions > 0 && high < 200) {
    const values = v.sites.map((_, i) => destination(g, v, i))
    for (const u of p.units) routes(g, v, u, values, consider)
  }
  return best
}
