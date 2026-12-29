import {
  ACTIONS_PER_TURN, BLESSING_COUNTS, DECAY_COUNTS, IDOL_GOAL, IDOL_TARGET, MAX_UNITS, RECRUIT_COST, RESOURCES,
  WAIT_TURNS, XP_GOAL, all, buildAP, buildCost, cap, covers, idolBonus, idolCost, isResource, upgradeCost,
} from './constants'
import { d6, deck, shuffle } from './random'
import { buildingCount, income, legalActions, matches, pendingChoices } from './rules'
import { addUnit, fork, log, LOG_LIMIT } from './state'
import type { Action, Building, Game, Pending, Resources, Unit, Victory } from './types'

/** Optional presentation boundaries. They capture a copy of the live position
 * before the random event. They never roll, mutate the simulation or enter saves. */
export type Cut = 'check' | 'idol' | 'reward' | 'blessing' | 'decay' | 'travel'
export type Observe = (cut: Cut, before: Game) => void
function mark(g: Game, observer: Observe | undefined, cut: Cut): void {
  if (!observer) return
  const snapshot = fork(g)
  // The XP die is still face down, including in the player's journal.
  if (cut === 'reward') {
    const i = snapshot.log.length - 1
    snapshot.log[i] = { ...snapshot.log[i]!, amount: undefined }
  }
  observer(cut, snapshot)
}

function active(g: Game) { return g.players[g.active]! }

function win(g: Game, player: number, reason: Victory): void {
  g.winner = player
  g.reason = reason
  g.pending = null
  g.queue.length = 0
  g.actions = 0
  log(g, 'victory', { reason }, player)
}

function award(g: Game, n: number): void {
  const p = active(g)
  const gained = Math.min(n, XP_GOAL - p.xp)
  p.xp += gained
  log(g, 'xp', { amount: gained })
  if (p.idols >= IDOL_GOAL) win(g, p.id, 'idols')
  else if (p.xp >= XP_GOAL) win(g, p.id, 'xp')
}

function change(g: Game, delta: Partial<Resources>, type: 'resources' | 'income' = 'resources'): void {
  const p = active(g)
  const actual = all(0)
  for (const k of RESOURCES) {
    const before = p.resources[k]
    p.resources[k] = Math.min(cap(p), Math.max(0, before + (delta[k] ?? 0)))
    actual[k] = p.resources[k] - before
  }
  if (actual.food || actual.ore || actual.wood) log(g, type, { resources: actual })
}

function pay(g: Game, price: Resources): void {
  change(g, { food: -price.food, ore: -price.ore, wood: -price.wood })
}

/** Only forced losses overflow into other resources. Pay named costs first,
 * then take any shortfall from the largest remaining stock (stable ties). */
export function loss(stock: Resources, price: Partial<Resources>): Resources {
  const paid = all(0)
  let short = 0
  for (const k of RESOURCES) {
    const due = price[k] ?? 0
    paid[k] = Math.min(stock[k], due)
    short += due - paid[k]
  }
  if (short > 0) {
    const free = (k: keyof Resources) => stock[k] - paid[k]
    for (const k of [...RESOURCES].sort((a, b) => free(b) - free(a))) {
      const n = Math.min(short, free(k))
      paid[k] += n
      short -= n
    }
  }
  return paid
}

function offer(g: Game, pending: Pending): void {
  if (pendingChoices(g, pending).length > 0) g.pending = pending
}

function disband(g: Game, u: Unit): void {
  const p = active(g)
  p.units = p.units.filter(unit => unit.id !== u.id)
  ++p.fallen
  log(g, 'death', { unit: u.id, tile: u.pos })
  if (p.units.length) return
  log(g, 'eliminated')
  const left = g.players.filter(player => player.units.length)
  if (left.length === 1) win(g, left[0]!.id, 'survival')
}

function abandon(g: Game, u: Unit): void {
  const t = g.tiles[u.pos]!
  t.spent = true
  u.wait = 0
  log(g, 'abandon', { tile: u.pos, unit: u.id, kind: t.kind })
}

function returnToCamp(g: Game, u: Unit): void {
  if (u.wait > 0) {
    abandon(g, u)
    g.queue.unshift({ type: 'decay', unit: u.id })
  }
  const from = u.pos
  u.pos = active(g).camp
  log(g, 'return', { unit: u.id, from, tile: u.pos })
}

function decay(g: Game, unit: number, observe?: Observe): void {
  const p = active(g)
  if (!p.units.length || g.winner !== null) return
  if (p.id === 0) mark(g, observe, 'decay')
  if (!g.decays.length) g.decays = shuffle(g, deck(DECAY_COUNTS))
  const card = g.decays.pop()!
  log(g, 'decay', { card, unit })
  switch (card) {
    case 'blight': pay(g, loss(p.resources, all(1))); break
    case 'corrosion': offer(g, { source: card, amount: -3, unit }); break
    case 'distortion': offer(g, { source: card, unit }); break
    case 'banishment': {
      const u = p.units.find(other => other.id === unit)
      if (u) returnToCamp(g, u)
      else offer(g, { source: card, unit })
      break
    }
    case 'detachment':
      offer(g, buildingCount(g, p.id) ? { source: card, unit } : { source: card, amount: -3, unit })
      break
    case 'gravity': ++p.skip; break
  }
}

function blessing(g: Game, unit: number, observe?: Observe): void {
  const p = active(g)
  if (g.winner !== null) return
  if (p.id === 0) mark(g, observe, 'blessing')
  if (!g.blessings.length) {
    const held = g.players.reduce((n, other) => n + other.diaries, 0)
    g.blessings = shuffle(g, deck({ ...BLESSING_COUNTS, diary: Math.max(0, BLESSING_COUNTS.diary - held) }))
  }
  const card = g.blessings.pop()!
  log(g, 'blessing', { card, unit })
  switch (card) {
    case 'diary': log(g, 'diary', { amount: ++p.diaries }); break
    case 'welcome': change(g, all(1)); break
    case 'favor': offer(g, { source: card, amount: 2, unit }); break
    case 'mischief':
    case 'devotion': {
      const amount = card === 'mischief' ? 1 : 3
      g.actions += amount
      log(g, 'actions', { amount })
      break
    }
    case 'dream':
    case 'arrival': offer(g, { source: card, amount: 3, unit }); break
    case 'patience':
    case 'invention':
    case 'composition': offer(g, { source: card, unit }); break
    case 'duplicity': decay(g, unit, observe); break
  }
}

function idol(g: Game, u: Unit, observe?: Observe): void {
  const p = active(g)
  const price = idolCost(p)
  const funded = covers(p.resources, price)
  if (funded) pay(g, price)
  mark(g, observe, 'idol')
  const dice = funded ? [d6(g), d6(g)] : []
  const bonus = idolBonus(p)
  p.diaries = 0
  const success = funded && dice[0]! + dice[1]! + bonus >= IDOL_TARGET
  const amount = success ? d6(g) : 0
  log(g, 'idol', { kind: 'idol', unit: u.id, tile: u.pos, dice, bonus, success, amount })
  if (success) {
    ++p.idols
    g.tiles[u.pos]!.spent = true
    mark(g, observe, 'reward')
    award(g, amount)
    blessing(g, u.id, observe)
  } else {
    disband(g, u)
    decay(g, u.id, observe)
  }
}

function recruit(g: Game, healed = false): void {
  const p = active(g)
  if (p.units.length >= MAX_UNITS) return
  if (healed) --p.fallen
  const u = addUnit(g, p)
  log(g, healed ? 'heal' : 'recruit', { unit: u.id, tile: u.pos })
}

/** A timed site rolls once after its countdown. The explorers' once-per-game
 * spell grants that site's reward directly, preserving the next random roll. */
function resolve(g: Game, u: Unit, guaranteed = false, observe?: Observe): void {
  const tile = u.pos
  const t = g.tiles[tile]!
  const kind = t.kind
  u.wait = 0
  if (!guaranteed && kind !== 'lightning' && kind !== 'cache') mark(g, observe, 'check')
  t.spent = true
  if (kind === 'lightning') return decay(g, u.id, observe)
  if (kind === 'cache') return blessing(g, u.id, observe)
  const die = guaranteed ? null : d6(g)
  const success = die === null || die > 3
  if (die !== null) log(g, 'check', { tile, unit: u.id, kind, dice: [die], success })
  switch (kind) {
    case 'village':
    case 'altar':
      if (!success) offer(g, { source: kind, amount: 5, tile, unit: u.id })
      else if (kind === 'altar') recruit(g)
      else blessing(g, u.id, observe)
      break
    case 'rift':
      if (!success) disband(g, u)
      break
    case 'spirit':
    case 'magic':
    case 'fertility':
    case 'ruins':
    case 'burial':
      if (!success) decay(g, u.id, observe)
      else if (kind === 'ruins') award(g, 2)
      else if (kind === 'fertility') change(g, all(1))
      else if (kind !== 'burial') blessing(g, u.id, observe)
      break
  }
}

function enter(g: Game, u: Unit, to: number, observe?: Observe): void {
  const p = active(g)
  const t = g.tiles[to]
  const discovered = t && !t.open
  if (discovered) {
    t.open = true
    for (const other of g.players) {
      if (other.peeks.length) other.peeks = other.peeks.filter(i => i !== to)
    }
    log(g, 'reveal', { kind: t.kind, tile: to, unit: u.id })
  }
  if (t?.kind === 'obstacle' && p.faction !== 'explorers') {
    log(g, 'blocked', { kind: t.kind, tile: to, unit: u.id })
    return
  }
  log(g, 'move', { unit: u.id, from: u.pos, tile: to })
  u.pos = to
  if (!t || t.spent || t.kind === 'obstacle' || t.kind === 'empty' || isResource(t.kind)) return
  if (t.kind === 'idol') return idol(g, u, observe)
  if (!discovered) return
  u.wait = WAIT_TURNS[t.kind] ?? 0
  if (u.wait > 0) log(g, 'wait', { unit: u.id, kind: t.kind, tile: to, amount: u.wait })
  else resolve(g, u, false, observe)
}

function move(g: Game, unit: number, to: number, observe?: Observe): void {
  --g.actions
  const u = active(g).units.find(other => other.id === unit)!
  // Bumping into a hidden obstacle is an action, but the explorer did not
  // actually leave its site. Keep the countdown and reveal only the obstacle.
  if (u.wait === 0 || (g.tiles[to]?.kind === 'obstacle' && active(g).faction !== 'explorers')) {
    return enter(g, u, to, observe)
  }
  abandon(g, u)
  // Resolve the penalty before the destination. Banishment can cancel the move.
  g.queue.unshift({ type: 'enter', unit: u.id, tile: to, from: u.pos })
  decay(g, u.id, observe)
}

function build(g: Game, tile: number, kind: Building): void {
  const t = g.tiles[tile]!
  if (t.building) log(g, 'destroy', { tile, building: t.building.kind })
  t.building = { kind, owner: g.active }
  log(g, 'build', { tile, building: kind })
  if (kind === 'academy') award(g, 2)
}

function choose(g: Game, a: Action, observe?: Observe): void {
  const p = active(g)
  const pending = g.pending!
  g.pending = null
  switch (a.type) {
    case 'resource': {
      const n = pending.amount!
      if (n > 0) change(g, { [a.resource]: n })
      else pay(g, loss(p.resources, { [a.resource]: -n }))
      break
    }
    case 'swap': {
      const d = p.resources[a.to] - p.resources[a.from]
      change(g, { [a.from]: d, [a.to]: -d })
      break
    }
    case 'convert': change(g, { [a.from]: -a.amount, [a.to]: a.amount }); break
    case 'peek':
      p.peeks.push(a.tile)
      // No hidden kind in the public journal.
      log(g, 'peek', { tile: a.tile })
      break
    case 'destroy': {
      const t = g.tiles[a.tile]!
      log(g, 'destroy', { tile: a.tile, building: t.building!.kind })
      t.building = null
      break
    }
    case 'freeBuild': build(g, a.tile, a.building); break
    case 'dream': pay(g, all(5)); award(g, 2); break
    case 'heal': recruit(g, true); break
    case 'expedite': resolve(g, p.units.find(u => u.id === a.unit)!, true, observe); break
    case 'return': returnToCamp(g, p.units.find(u => u.id === a.unit)!); break
    case 'pass': break
    default: throw new Error('Unrecognized pending choice')
  }
}

function endTurn(g: Game): void {
  while (true) {
    g.active = (g.active + 1) % g.players.length
    if (g.active === g.first) ++g.round
    const p = active(g)
    if (!p.units.length) continue
    if (p.skip) {
      --p.skip
      log(g, 'skip')
      continue
    }
    g.actions = ACTIONS_PER_TURN
    log(g, 'turn')
    change(g, income(g, p.id), 'income')
    for (const u of p.units) {
      if (u.wait > 0) g.queue.push({ type: 'resolve', unit: u.id })
    }
    break
  }
}

function settle(g: Game, observe?: Observe): void {
  while (!g.pending && g.winner === null) {
    const p = active(g)
    if (!p.units.length) {
      g.queue.length = 0
      mark(g, observe, 'travel')
      endTurn(g)
      continue
    }
    const effect = g.queue.shift()
    if (!effect) return
    const u = p.units.find(unit => unit.id === effect.unit)
    if (!u) continue
    if (effect.type === 'enter' && u.pos === effect.from) {
      mark(g, observe, 'travel')
      enter(g, u, effect.tile, observe)
    }
    if (effect.type === 'decay') decay(g, u.id, observe)
    if (effect.type === 'resolve' && u.wait > 0) {
      mark(g, observe, 'travel')
      if (--u.wait === 0) resolve(g, u, false, observe)
      else log(g, 'wait', { unit: u.id, tile: u.pos, kind: g.tiles[u.pos]!.kind, amount: u.wait })
    }
  }
}

function play(g: Game, a: Action, observe?: Observe): void {
  const p = active(g)
  if (g.pending) return choose(g, a, observe)
  switch (a.type) {
    case 'move': move(g, a.unit, a.to, observe); break
    case 'build': {
      g.actions -= buildAP(p)
      pay(g, buildCost(a.building))
      build(g, a.tile, a.building)
      break
    }
    case 'recruit': g.actions -= 3; pay(g, RECRUIT_COST); recruit(g); break
    case 'research': g.actions -= 3; pay(g, a.pay); award(g, 2); break
    case 'upgrade':
      g.actions -= 3
      pay(g, upgradeCost(p))
      p.level = p.level === 1 ? 2 : 3
      log(g, 'upgrade', { amount: p.level })
      award(g, 6)
      break
    case 'spell':
      p.spellUsed = true
      log(g, 'spell')
      if (p.faction === 'warriors') blessing(g, p.units[0]!.id, observe)
      else offer(g, { source: p.faction! })
      break
    case 'end': endTurn(g); break
    default: throw new Error('Choice outside of pending phase')
  }
}

/** Validate against legalActions before touching any state. Animation and
 * localization can consume all events with id >= previous.nextEvent. */
export function step(previous: Game, request: Action, observe?: Observe): Game {
  const canonical = legalActions(previous).find(a => matches(a, request))
  if (!canonical) throw new RangeError('Illegal action: ' + request?.type)
  const g = fork(previous)
  play(g, canonical, observe)
  settle(g, observe)
  if (g.log.length > LOG_LIMIT) g.log.splice(0, g.log.length - LOG_LIMIT)
  return g
}
