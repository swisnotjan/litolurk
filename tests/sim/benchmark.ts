/** Reproducible, headless runs. No UI, external service, or hidden bot inputs.
 * tsx tests/sim/benchmark.ts [games per condition] [all|classic|paired|paired-factions|factions|rotation|recovery] [seed prefix]
 */
import {
  all, botAction, FACTIONS, newGame, step,
  type Difficulty, type Faction, type GameOptions,
} from '../../src/sim/index'

const samples = Number(process.argv[2] ?? 100)
const suite = process.argv[3] ?? 'all'
const prefix = process.argv[4] ?? 'island-v1'
const campaign = (seed: number) => prefix + '-' + seed
if (!Number.isInteger(samples) || samples < 1) throw Error('Provide a positive number of matches')
if (!['all', 'classic', 'paired', 'paired-factions', 'factions', 'rotation', 'recovery'].includes(suite)) throw Error('Unknown benchmark')

type Run = {
  winner: number | null
  round: number
  reason: string | null
  first: number
  casts: number
  victories: number
  fallen: number
  research: number
  built: number
  level3: number
  academies: number
  explored: number
  idle: number
  turns: number
  factions: (Faction | null)[]
  seed: string
}

function play(options: GameOptions, bots?: Difficulty[], roster?: Faction[]): Run {
  let g = newGame(options)
  // Counterbalanced control. Freeze map, initiative and starting dice streams,
  // substitute just the order of factions and the merchant's starting bonus.
  if (roster) for (const p of g.players) {
    p.faction = roster[p.id]!
    p.resources = all(p.faction === 'merchants' ? 4 : 3)
  }
  let casts = 0, victories = 0, fallen = 0, research = 0, built = 0, academies = 0, idle = 0, turns = 0
  let actions = 0
  while (g.winner === null && g.round <= 100 && ++actions <= 3000) {
    const action = botAction(g, bots?.[g.active])
    const offset = g.nextEvent
    if (action.type === 'research') ++research
    if (action.type === 'end' && g.actions === 3) ++idle
    g = step(g, action)
    for (let i = g.log.length - 1; i >= 0; --i) {
      const e = g.log[i]!
      if (e.id < offset) break
      if (e.type === 'idol') {
        ++casts
        if (e.success) ++victories
      }
      if (e.type === 'turn') ++turns
      if (e.type === 'death') ++fallen
      if (e.type === 'build') {
        ++built
        if (e.building === 'academy') ++academies
      }
    }
  }
  return {
    winner: g.winner, reason: g.reason, round: g.round, first: g.first,
    casts, victories, fallen, research, built, level3: g.players.filter(p => p.level === 3).length,
    academies, explored: g.tiles.filter(t => t.open).length - 4, idle, turns,
    factions: g.players.map(p => p.faction), seed: g.seed,
  }
}

function report(title: string, runs: Run[]): void {
  const count = (test: (r: Run) => boolean) => runs.filter(test).length
  const avg = (value: (r: Run) => number) => +(runs.reduce((sum, r) => sum + value(r), 0) / runs.length).toFixed(2)
  const sorted = runs.map(r => r.round).sort((a, b) => a - b)
  const q = (fraction: number) => sorted[Math.floor((runs.length - 1) * fraction)]
  const factions = runs[0]!.factions[0] ? Object.fromEntries(FACTIONS.map(f => [f, {
    wins: count(r => r.winner !== null && r.factions[r.winner] === f),
    seats: count(r => r.factions.includes(f)),
  }])) : null
  console.log(JSON.stringify({
    title, n: runs.length, rounds: { p10: q(.1), p50: q(.5), p90: q(.9), max: q(1) },
    winFirst: count(r => r.winner === r.first), winSeat0: count(r => r.winner === 0),
    xp: count(r => r.reason === 'xp'), idols: count(r => r.reason === 'idols'), survival: count(r => r.reason === 'survival'),
    unfinished: runs.filter(r => r.winner === null).map(r => r.seed).slice(0, 10),
    avg: {
      combats: avg(r => r.casts), won: avg(r => r.victories), deaths: avg(r => r.fallen),
      research: avg(r => r.research), buildings: avg(r => r.built), highestCamps: avg(r => r.level3),
      academies: avg(r => r.academies), explored: avg(r => r.explored), idle: avg(r => r.idle), turns: avg(r => r.turns),
    },
    ...(factions ? { factions } : {}),
  }))
}

const ranks: Difficulty[] = ['easy', 'normal', 'hard']
if (suite === 'classic' || suite === 'all') {
  for (const [players, difficulty] of [[2, 'easy'], [2, 'normal'], [2, 'hard'], [3, 'normal'], [4, 'normal']] as const) {
    report('classic ' + players + ' ' + difficulty, Array.from({ length: samples }, (_, i) =>
      play({ seed: campaign(i), players, difficulty })))
  }
}
for (const mode of ['paired', 'paired-factions'] as const) {
  if (suite !== 'all' && suite !== mode) continue
  for (const a of ranks) for (const b of ranks.slice(ranks.indexOf(a) + 1)) {
    const runs: Run[] = []
    let winsA = 0, winsB = 0, sweepsA = 0, sweepsB = 0
    for (let i = 0; i < samples; i++) {
      const options = { seed: campaign(i), faction: mode === 'paired-factions' ? FACTIONS[i % 4]! : null }
      const one = play(options, [a, b])
      const two = play(options, [b, a])
      runs.push(one, two)
      winsA += Number(one.winner === 0) + Number(two.winner === 1)
      winsB += Number(one.winner === 1) + Number(two.winner === 0)
      if (one.winner === 0 && two.winner === 1) ++sweepsA
      if (one.winner === 1 && two.winner === 0) ++sweepsB
    }
    console.log(JSON.stringify({ mode, a, b, winsA, winsB, sweepsA, sweepsB, n: runs.length }))
  }
}
if (suite === 'factions' || suite === 'all') {
  for (const players of [2, 3, 4] as const) {
    for (const difficulty of (players === 2 ? ranks : ['normal'] as const)) {
      report('guilds ' + players + ' ' + difficulty, Array.from({ length: samples }, (_, i) =>
        play({ seed: campaign(i), players, difficulty, faction: FACTIONS[i % 4]! })))
    }
  }
}
if (suite === 'rotation') {
  function arrangements(pool: readonly Faction[], count: number): Faction[][] {
    if (count === 0) return [[]]
    return pool.flatMap(f => arrangements(pool.filter(v => v !== f), count - 1).map(others => [f, ...others]))
  }
  for (const players of [2, 4] as const) {
    const runs: Run[] = []
    const orderings = arrangements(FACTIONS, players)
    for (let i = 0; i < samples; i++) {
      for (const order of orderings) {
        runs.push(play({ seed: campaign(i), players, faction: order[0]! }, undefined, order))
      }
    }
    report('same-map rotations ' + players, runs)
  }
}
if (suite === 'recovery') {
  for (const difficulty of ranks) for (const team of [1, 2]) {
    let won = 0, perished = 0, longest = 0
    const stalled: string[] = []
    for (let i = 0; i < samples; i++) {
      let g = newGame({ seed: 'stress' + i, difficulty, first: 0 })
      const player = g.players[0]!
      player.units.length = team
      player.resources = all(0)
      while (g.winner === null && g.round <= 130) g = step(g, g.active ? { type: 'end' } : botAction(g))
      longest = Math.max(longest, g.round)
      if (g.winner === 0) ++won
      else if (g.winner === 1) ++perished
      else stalled.push(g.seed)
    }
    console.log(JSON.stringify({ mode: suite, difficulty, team, won, perished, longest, stalled }))
  }
}
