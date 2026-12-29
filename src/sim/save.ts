import {
  BLESSING_COUNTS, BUILDINGS, DECAY_COUNTS, FACTIONS, IDOL_GOAL, IDOL_TILES, MAX_UNITS, OUTPUT,
  RESOURCES, SIDES, TILE_COUNTS, WAIT_TURNS, XP_GOAL, cap,
} from './constants'
import { gateFor } from './map'
import { pendingChoices } from './rules'
import { LOG_LIMIT } from './state'
import type { EventType, Game, GameEvent, Resource, Resources, TileKind } from './types'

/** Required payload for each localized history entry. A missing move origin
 * or die result cannot be reconstructed once the live position has changed. */
const EVENT_FIELDS: Record<EventType, (keyof GameEvent)[]> = {
  initiative: ['dice', 'success'], turn: [], skip: [], income: ['resources'],
  move: ['from', 'tile', 'unit'], reveal: ['kind', 'tile', 'unit'], blocked: ['kind', 'tile', 'unit'],
  check: ['kind', 'tile', 'unit', 'dice', 'success'],
  idol: ['kind', 'tile', 'unit', 'dice', 'success', 'amount', 'bonus'],
  wait: ['kind', 'tile', 'unit', 'amount'], abandon: ['kind', 'tile', 'unit'],
  death: ['tile', 'unit'], eliminated: [], victory: ['reason'], blessing: ['card', 'unit'],
  decay: ['card', 'unit'], resources: ['resources'], actions: ['amount'], xp: ['amount'],
  peek: ['tile'], return: ['from', 'tile', 'unit'], build: ['building', 'tile'], destroy: ['building', 'tile'],
  upgrade: ['amount'], recruit: ['tile', 'unit'], spell: [], heal: ['tile', 'unit'], diary: ['amount'],
}
const REASONS = ['xp', 'idols', 'survival']
const PENDING = ['explorers', 'merchants', 'builders', 'banishment', 'detachment', 'corrosion',
  'distortion', 'invention', 'patience', 'composition', 'arrival', 'dream', 'favor', 'village', 'altar']
const KINDS = Object.keys(TILE_COUNTS) as TileKind[]
const CARDS = [...Object.keys(BLESSING_COUNTS), ...Object.keys(DECAY_COUNTS)]

function requireSave(valid: unknown): asserts valid {
  if (!valid) throw new RangeError('Corrupt or incompatible expedition save')
}
function integer(v: number, min: number, max = Number.MAX_SAFE_INTEGER): boolean {
  return Number.isSafeInteger(v) && v >= min && v <= max
}
function stocks(r: Resources, min: number, max: number): boolean {
  return RESOURCES.every((k: Resource) => integer(r?.[k], min, max))
}
function cardList<T extends string>(list: T[], counts: Readonly<Record<T, number>>): boolean {
  if (!Array.isArray(list) || list.length > 29) return false
  const remaining = { ...counts } as Record<T, number>
  return list.every(k => typeof k === 'string' && Object.hasOwn(remaining, k) && --remaining[k] >= 0)
}

/** Saves are user-editable JSON. Recheck invariants needed by the reducer and
 * the UI so a truncated/stale localStorage entry cannot wedge a fresh game. */
export function loadGame(text: string): Game {
  requireSave(typeof text === 'string' && text.length <= 1_000_000)
  const g = JSON.parse(text) as Game
  requireSave(g?.version === 1 && typeof g.seed === 'string' && g.seed.length <= 256)
  requireSave(['easy', 'normal', 'hard'].includes(g.difficulty))
  requireSave(Array.isArray(g.players) && integer(g.players.length, 2, 4))
  requireSave(Array.isArray(g.tiles) && g.tiles.length === 100)
  const validId = (id: number) => integer(id, 0, g.players.length - 1)
  requireSave(validId(g.active) && validId(g.first) && integer(g.round, 1) && integer(g.actions, 0, 100))
  requireSave(integer(g.rng, 0, 0xffffffff) && integer(g.nextUnit, 1) && integer(g.nextEvent, 1))
  requireSave(cardList(g.blessings, BLESSING_COUNTS) && cardList(g.decays, DECAY_COUNTS))
  const ids = new Set<number>()
  const gates = new Set<number>()
  const waits = new Set<number>()
  for (const [id, p] of g.players.entries()) {
    requireSave(p?.id === id && p.camp === 100 + id && SIDES.includes(p.side))
    requireSave(integer(p.gate, 0, 99) && !gates.has(p.gate))
    const offset = p.side === 'west' || p.side === 'east' ? Math.floor(p.gate / 10) : p.gate % 10
    requireSave(p.gate === gateFor(p.side, offset) && g.tiles[p.gate]?.kind !== 'obstacle')
    gates.add(p.gate)
    requireSave((p.faction === null || FACTIONS.includes(p.faction)) && typeof p.spellUsed === 'boolean')
    requireSave(integer(p.level, 1, 3) && integer(p.xp, 0, XP_GOAL) && integer(p.idols, 0, IDOL_GOAL))
    requireSave(integer(p.fallen, 0, g.nextUnit) && integer(p.diaries, 0, BLESSING_COUNTS.diary))
    requireSave(integer(p.skip, 0, 100) && stocks(p.resources, 0, cap(p)))
    requireSave(Array.isArray(p.peeks) && p.peeks.length <= 100 && new Set(p.peeks).size === p.peeks.length
      && p.peeks.every(i => integer(i, 0, 99) && !g.tiles[i]?.open))
    requireSave(Array.isArray(p.units) && p.units.length <= MAX_UNITS)
    for (const u of p.units) {
      requireSave(integer(u?.id, 1, g.nextUnit - 1) && !ids.has(u.id) && integer(u.wait, 0, 4))
      ids.add(u.id)
      if (u.pos === p.camp) {
        requireSave(u.wait === 0)
        continue
      }
      const t = g.tiles[u.pos]
      requireSave(integer(u.pos, 0, 99) && t?.open && (t.kind !== 'obstacle' || p.faction === 'explorers'))
      if (u.wait) {
        requireSave(!t.spent && u.wait <= (WAIT_TURNS[t.kind] ?? 0) && !waits.has(u.pos))
        waits.add(u.pos)
      }
    }
  }
  const factions = g.players.map(p => p.faction)
  requireSave(factions.every(f => f === null) || (factions.every(Boolean) && new Set(factions).size === factions.length))
  requireSave(new Set(g.players.map(p => p.side)).size === g.players.length)
  const inventory = { ...TILE_COUNTS }
  const built = new Map<string, number>()
  for (const [i, t] of g.tiles.entries()) {
    requireSave(KINDS.includes(t?.kind) && typeof t.open === 'boolean' && typeof t.spent === 'boolean')
    requireSave(--inventory[t.kind] >= 0 && (!t.spent || t.open))
    requireSave((t.kind === 'idol') === IDOL_TILES.includes(i) && (t.kind !== 'idol' || t.open))
    if (t.building !== null) {
      const { kind, owner } = t.building
      requireSave(validId(owner) && BUILDINGS.includes(kind) && t.open && (t.kind === 'empty' || t.kind === OUTPUT[kind]))
      const key = owner + '-' + kind
      built.set(key, (built.get(key) ?? 0) + 1)
      requireSave(built.get(key)! <= 2)
    }
  }
  requireSave(g.tiles.filter(t => t.kind === 'idol' && t.spent).length === g.players.reduce((n, p) => n + p.idols, 0))
  const alive = g.players.filter(p => p.units.length > 0)
  if (g.winner === null) {
    requireSave(g.reason === null && alive.length >= 2 && g.players[g.active]!.units.length)
    requireSave(g.players.every(p => p.xp < XP_GOAL && p.idols < IDOL_GOAL))
  } else {
    requireSave(validId(g.winner) && g.reason && REASONS.includes(g.reason) && g.pending === null)
    const w = g.players[g.winner]!
    requireSave(w.units.length && (g.reason === 'xp' ? w.xp === XP_GOAL : g.reason === 'idols' ? w.idols === IDOL_GOAL : alive.length === 1))
  }
  requireSave(Array.isArray(g.queue) && g.queue.length <= MAX_UNITS + 1)
  for (const e of g.queue) {
    requireSave(['enter', 'resolve', 'decay'].includes(e?.type) && g.players[g.active]!.units.some(u => u.id === e.unit))
    if (e.type === 'enter') {
      requireSave(integer(e.tile, 0, 99) || e.tile === g.players[g.active]!.camp)
      requireSave(integer(e.from, 0, 99) && g.players[g.active]!.units.some(u => u.id === e.unit && u.pos === e.from))
    }
  }
  if (g.pending === null) requireSave(g.queue.length === 0)
  else {
    const { source, amount } = g.pending
    requireSave(PENDING.includes(source))
    const expected: Record<string, number> = { favor: 2, dream: 3, arrival: 3, corrosion: -3, village: 5, altar: 5 }
    requireSave(amount === expected[source] || (source === 'detachment' && amount === -3))
    requireSave(pendingChoices(g, g.pending).length > 0)
  }
  requireSave(Array.isArray(g.log) && g.log.length > 0 && g.log.length <= LOG_LIMIT)
  let id = g.nextEvent - g.log.length
  requireSave(id >= 1)
  for (const e of g.log) {
    requireSave(e?.id === id++ && typeof e.type === 'string' && Object.hasOwn(EVENT_FIELDS, e.type)
      && validId(e.player) && integer(e.round, 1, g.round))
    requireSave(EVENT_FIELDS[e.type].every(key => e[key] !== undefined))
    if (e.tile !== undefined) requireSave(integer(e.tile, 0, 99 + g.players.length))
    if (e.from !== undefined) requireSave(integer(e.from, 0, 99 + g.players.length))
    if (e.unit !== undefined) requireSave(integer(e.unit, 1, g.nextUnit - 1))
    if (e.amount !== undefined) requireSave(integer(e.amount, -100, 100))
    if (e.bonus !== undefined) requireSave(integer(e.bonus, 0, BLESSING_COUNTS.diary + 3))
    if (e.success !== undefined) requireSave(typeof e.success === 'boolean')
    if (e.kind !== undefined) requireSave(KINDS.includes(e.kind))
    if (e.building !== undefined) requireSave(BUILDINGS.includes(e.building))
    if (e.card !== undefined) requireSave(CARDS.includes(e.card))
    if (e.resources !== undefined) requireSave(stocks(e.resources, -15, 15))
    if (e.reason !== undefined) requireSave(REASONS.includes(e.reason))
    if (e.dice !== undefined) requireSave(Array.isArray(e.dice) && e.dice.length <= 2 && e.dice.every(d => integer(d, 1, 6)))
    if (e.type === 'initiative') requireSave(e.dice!.length === 2)
    if (e.type === 'check') requireSave(e.dice!.length === 1)
    if (e.type === 'idol') requireSave(e.kind === 'idol'
      && (e.dice!.length === 2 || (!e.success && e.dice!.length === 0))
      && (e.success ? integer(e.amount!, 1, 6) : e.amount === 0))
  }
  return g
}

export function saveGame(g: Game): string {
  return JSON.stringify(g)
}
