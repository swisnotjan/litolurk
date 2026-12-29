import { ACTIONS_PER_TURN, BLESSING_COUNTS, DECAY_COUNTS, FACTIONS, SIDES, all } from './constants'
import { gateFor, island } from './map'
import { d6, deck, next, shuffle, stream } from './random'
import type { Game, GameEvent, GameOptions, Player, Unit } from './types'

export const LOG_LIMIT = 512

type Details = Omit<GameEvent, 'id' | 'type' | 'player' | 'round'>

export function log(g: Game, type: GameEvent['type'], fields: Details = {}, player = g.active): void {
  g.log.push({ id: g.nextEvent++, round: g.round, player, type, ...fields })
}

export function addUnit(g: Game, p: Player): Unit {
  const unit = { id: g.nextUnit++, pos: p.camp, wait: 0 }
  p.units.push(unit)
  return unit
}

function initiative(g: Game): number {
  const r = stream(g.seed, 'initiative')
  let tied = g.players.map(p => p.id)
  while (tied.length > 1) {
    const rolls = tied.map(player => ({ player, dice: [d6(r), d6(r)] }))
    const sum = (roll: typeof rolls[number]) => roll.dice[0]! + roll.dice[1]!
    const highest = Math.max(...rolls.map(sum))
    tied = rolls.filter(roll => sum(roll) === highest).map(roll => roll.player)
    for (const { player, dice } of rolls) {
      log(g, 'initiative', { dice, success: tied.length === 1 && player === tied[0] }, player)
    }
  }
  return tied[0]!
}

export function newGame(options: GameOptions = {}): Game {
  const { players = 2, side = 'south', offset = 4, faction = null, difficulty = 'normal', first } = options
  if (![2, 3, 4].includes(players) || !SIDES.includes(side) || !Number.isInteger(offset) || offset < 0 || offset > 9
      || (faction !== null && !FACTIONS.includes(faction)) || !['easy', 'normal', 'hard'].includes(difficulty)
      || (first !== undefined && (!Number.isInteger(first) || first < 0 || first >= players))) {
    throw new RangeError('Invalid game options')
  }
  const seed = String(options.seed ?? Math.floor(Math.random() * 0x100000000).toString(36))
  if (seed.length > 256) throw new RangeError('Seed exceeds 256 characters')
  const g: Game = {
    version: 1, seed, difficulty, round: 1, active: 0, first: 0, actions: ACTIONS_PER_TURN,
    players: [], tiles: [], pending: null, winner: null, reason: null, log: [],
    rng: stream(seed, 'rolls').rng,
    blessings: shuffle(stream(seed, 'blessings'), deck(BLESSING_COUNTS)),
    decays: shuffle(stream(seed, 'decays'), deck(DECAY_COUNTS)),
    nextUnit: 1, nextEvent: 1, queue: [],
  }
  const factions = shuffle(stream(seed, 'guilds'), FACTIONS.filter(f => f !== faction))
  const camps = stream(seed, 'camps')
  for (let id = 0; id < players; ++id) {
    const direction = SIDES[(SIDES.indexOf(side) + id * (players === 2 ? 2 : 1)) % 4]!
    const edge = id === 0 ? offset : 3 + Math.floor(next(camps) * 4)
    const guild = faction && id > 0 ? factions.pop()! : faction
    const p: Player = {
      id, side: direction, gate: gateFor(direction, edge), camp: 100 + id, faction: guild,
      spellUsed: false, level: 1, xp: 0, idols: 0, resources: all(guild === 'merchants' ? 4 : 3),
      units: [], diaries: 0, fallen: 0, skip: 0, peeks: [],
    }
    for (let i = 0; i < 3; ++i) addUnit(g, p)
    g.players.push(p)
  }
  g.tiles = island(stream(seed, 'island'), g.players.map(p => p.gate))
  g.first = g.active = first ?? initiative(g)
  log(g, 'turn')
  return g
}

/** Copy small mutable structures, share only immutable history entries and queue
 * records. Each previous state remains valid for interpolation, save and replay. */
export function fork(g: Game): Game {
  return {
    ...g,
    players: g.players.map(p => ({
      ...p, units: p.units.map(u => ({ ...u })), resources: { ...p.resources }, peeks: p.peeks.slice(),
    })),
    tiles: g.tiles.map(t => ({ ...t })),
    log: g.log.slice(), queue: g.queue.slice(), blessings: g.blessings.slice(), decays: g.decays.slice(),
  }
}
