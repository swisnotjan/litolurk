import assert from 'node:assert/strict'
import test from 'node:test'
import {
  FACTIONS, IDOL_TILES, SIDES, all, botAction, cap, legalActions, loadGame, newGame, saveGame, step,
  type Difficulty, type Game,
} from '../../src/sim/index'
import { chooseBlessing, firstTile, place, setup, walk } from './fixture'

/** Fail on the read itself, even if an illegal value coincidentally wouldn't
 * have changed this particular decision. Public peeks belong to the observer. */
function guarded(g: Game): Game {
  const view = structuredClone(g)
  const forbidden = (obj: object, key: string) => Object.defineProperty(obj, key, {
    get() { throw new Error('Forbidden planner access to ' + key) },
  })
  for (const key of ['seed', 'rng', 'blessings', 'decays']) forbidden(view, key)
  view.tiles.forEach((t, i) => {
    if (!t.open && !view.players[view.active]!.peeks.includes(i)) forbidden(t, 'kind')
  })
  for (const p of view.players) if (p.id !== view.active) forbidden(p, 'peeks')
  return view
}

test('All difficulties choose legal moves under fog, including private peeks, without reading any hidden information', () => {
  let g = setup({ players: 4, faction: 'warriors' })
  firstTile(g, 'cache')
  chooseBlessing(g, 'patience')
  g = walk(g)
  for (let turn = 0; turn < 100 && g.winner === null; ++turn) {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const expected = botAction(g, difficulty)
      const actual = botAction(guarded(g), difficulty)
      assert.deepEqual(actual, expected)
      assert.ok(legalActions(g).some(a => JSON.stringify(a) === JSON.stringify(actual)))
    }
    g = step(g, botAction(g))
  }
})

test('All levels take a guaranteed win, and never enter an idol without its full price', () => {
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    const g = setup({ difficulty })
    place(g, 0, 43, 'empty')
    assert.ok(legalActions(g).some(a => a.type === 'move' && a.to === 33))
    const action = botAction(g)
    assert.ok(action.type !== 'move' || !IDOL_TILES.includes(action.to))
    g.players[0]!.xp = 18
    g.players[0]!.resources = all(5)
    assert.equal(step(g, botAction(g)).winner, 0)
  }
})

test('Save/reload preserves turn, hidden information, RNG, choices and action replay in full games', () => {
  const decisions = new Set<string>()
  for (let i = 0; i < 12; ++i) {
    let g = newGame({
      seed: 'round-trip-' + i, players: [2, 3, 4][i % 3] as 2 | 3 | 4,
      difficulty: ['easy', 'normal', 'hard'][Math.floor(i / 3) % 3] as Difficulty,
      side: SIDES[i % 4]!, offset: i % 10, faction: i < 4 ? null : FACTIONS[i % 4]!,
    })
    let replay = loadGame(saveGame(g))
    let actions = 0
    while (g.winner === null && ++actions < 1200) {
      if (g.pending) decisions.add(g.pending.source)
      const action = botAction(g)
      const next = step(g, action)
      if (actions % 7 === 0 || g.pending) replay = loadGame(saveGame(replay))
      replay = step(replay, botAction(replay))
      assert.equal(next.nextEvent, replay.nextEvent)
      for (const p of next.players) {
        assert.ok(Object.values(p.resources).every(n => Number.isInteger(n) && n >= 0 && n <= cap(p)))
        assert.ok(p.units.length <= 5 && p.xp <= 20 && p.idols <= 3)
      }
      g = next
    }
    assert.notEqual(g.winner, null)
    assert.deepEqual(g, replay)
    assert.deepEqual(g, loadGame(saveGame(g)))
    assert.throws(() => botAction(g))
  }
  assert.ok(decisions.size >= 7)
})

test('Recovery regression: depleted teams do not loop between full stores when an opponent only passes', () => {
  const cases: [number, number, Difficulty][] = [
    [0, 1, 'normal'], [9, 1, 'hard'], [8, 2, 'hard'], [192, 1, 'hard'], [476, 1, 'hard'],
    [434, 2, 'hard'], [93, 2, 'hard'], [52, 2, 'easy'], [0, 2, 'easy'],
  ]
  for (const [seed, units, difficulty] of cases) {
    let g = setup({ seed: 'stress' + seed, difficulty })
    g.players[0]!.units.length = units
    g.players[0]!.resources = all(0)
    while (g.winner === null && g.round <= 130) g = step(g, g.active ? { type: 'end' } : botAction(g))
    assert.notEqual(g.winner, null, 'Stalled seed ' + seed)
  }
})

test('History stays bounded, identifiers increase and a long-running save remains readable', () => {
  let g = setup()
  for (let n = 0; n < 800; n++) g = step(g, { type: 'end' })
  assert.equal(g.log.length, 512)
  assert.equal(g.nextEvent, 802)
  assert.equal(g.round, 401)
  assert.ok(g.log.every((e, i) => e.id === g.nextEvent - g.log.length + i))
  assert.deepEqual(loadGame(saveGame(g)), g)
})

test('A mixture of bot decisions and unconventional legal actions remains resumable at every step', () => {
  let steps = 0
  for (let i = 0; i < 8; ++i) {
    let g = newGame({ seed: 'mixed-' + i, players: 4, faction: FACTIONS[i % 4]! })
    for (let k = 0; k < 500 && g.winner === null; ++k) {
      const actions = legalActions(g)
      const a = k % 3 ? botAction(g) : actions[(k * 31 + i * 17) % actions.length]!
      const after = step(g, a)
      g = loadGame(saveGame(after))
      assert.equal(g.nextEvent, after.nextEvent)
      ++steps
    }
  }
  assert.ok(steps > 1000)
})

test('Invalid saves are refused before play resumes', () => {
  for (const mutate of [
    (s: Game) => { s.players.length = 1 },
    (s: Game) => { s.active = 4 },
    (s: Game) => { s.actions = -1 },
    (s: Game) => { s.tiles[33]!.kind = 'empty' },
    (s: Game) => { s.players[0]!.resources.wood = 999 },
    (s: Game) => { s.players[0]!.units[0]!.id = s.players[0]!.units[1]!.id },
    (s: Game) => { s.players[0]!.units[0]!.pos = 101 },
    (s: Game) => { s.players[0]!.units = [] },
    (s: Game) => { s.pending = { source: 'dream', amount: 100 } },
    (s: Game) => { s.queue = [{ type: 'resolve', unit: 1 }] },
    (s: Game) => { s.decays.push('gravity') },
    (s: Game) => { s.winner = 0; s.reason = 'xp' },
    (s: Game) => { s.log[0]!.type = 'move' },
    (s: Game) => { s.log[0]!.type = 'check'; s.log[0]!.dice = [1] },
    (s: Game) => { s.players[1]!.faction = 'explorers' },
    (s: Game) => { s.nextEvent += 2 },
  ]) {
    const g = setup()
    mutate(g)
    assert.throws(() => loadGame(saveGame(g)))
  }
  for (const bad of ['', '{', '{}', 'null', '[]', '{"version":0}']) assert.throws(() => loadGame(bad))
})
