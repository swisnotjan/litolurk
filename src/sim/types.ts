/** All coordinates are row-major indices, north-west = 0, south-east = 99.
 * 100 + player.id is that player's camp, just outside the island at player.gate.
 * A saved game contains only JSON data. Timers, selection and animations live in the UI.
 */
export type Resource = 'food' | 'ore' | 'wood'
export type Resources = Record<Resource, number>
export type Building = 'farm' | 'mine' | 'sawmill' | 'academy'
export type TileKind = Resource | 'empty' | 'obstacle' | 'spirit' | 'idol' | 'village'
  | 'magic' | 'fertility' | 'ruins' | 'burial' | 'altar' | 'rift' | 'lightning' | 'cache'
export type Blessing = 'diary' | 'welcome' | 'favor' | 'mischief' | 'patience' | 'invention'
  | 'composition' | 'devotion' | 'dream' | 'arrival' | 'duplicity'
export type Decay = 'blight' | 'corrosion' | 'distortion' | 'banishment' | 'detachment' | 'gravity'
export type Card = Blessing | Decay
export type Faction = 'explorers' | 'merchants' | 'warriors' | 'builders'
export type Difficulty = 'easy' | 'normal' | 'hard'
export type Side = 'south' | 'west' | 'north' | 'east'
export type Victory = 'xp' | 'idols' | 'survival'

export interface GameOptions {
  /** Supply a string or integer for reproducible games. Omit for a fresh seed. */
  seed?: string | number
  /** Total including the human player. Default 2. */
  players?: 2 | 3 | 4
  difficulty?: Difficulty
  /** Human camp edge and offset along the edge, 0..9 from the top/left. */
  side?: Side
  offset?: number
  /** Omit or set to null for classic rules. Other players receive distinct factions. */
  faction?: Faction | null
  /** If omitted, initiative is decided by 2d6 with ties rerolled. */
  first?: number
}

export interface Tile {
  /** Private until visibleKind(game, index, observer) says otherwise. */
  kind: TileKind
  open: boolean
  /** One-shot effect used up or idol released. */
  spent: boolean
  building: { kind: Building; owner: number } | null
}
export interface Unit {
  /** Unique across players, stable for life, never reused. */
  id: number
  pos: number
  /** Own turn starts before the site is resolved. 0 when free. */
  wait: number
}
export interface Player {
  id: number
  side: Side
  gate: number
  camp: number
  faction: Faction | null
  /** Each faction's active ability can be used once per match. */
  spellUsed: boolean
  level: 1 | 2 | 3
  xp: number
  idols: number
  resources: Resources
  /** Zero units means eliminated. */
  units: Unit[]
  /** Unspent fragments, each worth +1 to the next idol fight. */
  diaries: number
  /** Fallen explorers available for Arrival. */
  fallen: number
  /** Number of upcoming skipped turns. */
  skip: number
  /** Private, face-down tiles inspected with Patience. */
  peeks: number[]
}

/** Call legalActions(g) for exact, immediately executable options, including the
 * list of mutually exclusive choices offered by g.pending. No UI-side rulings. */
export type Action =
  | { type: 'move'; unit: number; to: number }
  | { type: 'build'; tile: number; building: Building }
  | { type: 'upgrade' }
  | { type: 'recruit' }
  | { type: 'research'; pay: Resources }
  | { type: 'spell' }
  | { type: 'end' }
  | { type: 'resource'; resource: Resource }
  | { type: 'swap'; from: Resource; to: Resource }
  | { type: 'convert'; from: Resource; to: Resource; amount: number }
  | { type: 'peek'; tile: number }
  | { type: 'destroy'; tile: number }
  | { type: 'freeBuild'; tile: number; building: Building }
  | { type: 'dream' }
  | { type: 'heal' }
  | { type: 'expedite'; unit: number }
  | { type: 'return'; unit: number }
  | { type: 'pass' }

export interface Pending {
  source: Card | 'village' | 'altar' | Faction
  /** Positive or negative amount to choose with { type: 'resource' }. */
  amount?: number
  unit?: number
  tile?: number
}

export type EventType =
  | 'initiative' | 'turn' | 'skip' | 'income' | 'move' | 'reveal' | 'blocked'
  | 'check' | 'idol' | 'wait' | 'abandon' | 'death' | 'eliminated' | 'victory'
  | 'blessing' | 'decay' | 'resources' | 'actions' | 'xp' | 'peek' | 'return'
  | 'build' | 'destroy' | 'upgrade' | 'recruit' | 'spell' | 'heal' | 'diary'

export interface GameEvent {
  /** Monotonic, starting at 1. Compare id to animate the new events after step(). */
  id: number
  type: EventType
  player: number
  round: number
  unit?: number
  /** Destination / site. May be a camp. */
  tile?: number
  from?: number
  kind?: TileKind
  building?: Building
  card?: Card
  /** Signed deltas, already capped. */
  resources?: Resources
  /** XP, actions, level, wait, diary count, or idol XP die as appropriate. */
  amount?: number
  dice?: number[]
  bonus?: number
  success?: boolean
  reason?: Victory
}

export interface Game {
  version: 1
  seed: string
  difficulty: Difficulty
  /** Current round and active player's id, starting at round 1. */
  round: number
  active: number
  first: number
  actions: number
  players: Player[]
  tiles: Tile[]
  pending: Pending | null
  winner: number | null
  reason: Victory | null
  log: GameEvent[]
  /** Internal deterministic state. Never show deck order or use rng for bot decisions. */
  rng: number
  blessings: Blessing[]
  decays: Decay[]
  nextUnit: number
  nextEvent: number
  /** Extra effects waiting until the current choice is made. */
  queue: Effect[]
}

export type Effect =
  | { type: 'resolve'; unit: number }
  | { type: 'decay'; unit: number }
  | { type: 'enter'; unit: number; tile: number; from: number }
