import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BLESSING_COUNTS, DECAY_COUNTS, FACTIONS, IDOL_TILES, SIDES, TILE_COUNTS,
  all, gateFor, legalActions, loadGame, neighbors, newGame, saveGame, step, visibleKind,
} from '../../src/sim/index'
import { ADJACENT } from '../../src/sim/map'
import { firstTile, place, put, setup, unit, walk } from './fixture'

function counts(items: string[]): Record<string, number> {
  const result: Record<string, number> = {}
  for (const key of items) result[key] = (result[key] ?? 0) + 1
  return result
}

test('Exact printed inventories, open idols only and initial resources', () => {
  const g = newGame({ seed: 'known', players: 4 })
  assert.equal(g.tiles.length, 100)
  assert.deepEqual(counts(g.tiles.map(t => t.kind)), TILE_COUNTS)
  assert.deepEqual(g.tiles.flatMap((t, i) => t.open ? [i] : []), [33, 36, 63, 66])
  assert.deepEqual(counts(g.blessings), BLESSING_COUNTS)
  assert.deepEqual(counts(g.decays), DECAY_COUNTS)
  assert.equal(g.blessings.length, 22)
  assert.equal(g.decays.length, 29)
  assert.equal(g.actions, 3)
  assert.equal(g.round, 1)
  assert.deepEqual(g.players.map(p => p.side), SIDES)
  for (const p of g.players) {
    assert.equal(p.faction, null)
    assert.deepEqual(p.resources, all(3))
    assert.equal(p.units.length, 3)
    assert.ok(p.units.every(u => u.pos === 100 + p.id && u.wait === 0))
    assert.equal(p.xp + p.idols + p.diaries, 0)
    assert.equal(p.level, 1)
  }
  assert.equal(g.players[0]!.gate, 94)
  assert.equal(legalActions(g).filter(a => a.type === 'move').length, 3)
  assert.deepEqual(g, loadGame(saveGame(g)))
})

test('All forty human gates and all players reach every ordinary site without an idol fight', () => {
  for (let i = 0; i < 240; ++i) {
    const side = SIDES[Math.floor(i / 10) % 4]!
    const players = [2, 3, 4][i % 3] as 2 | 3 | 4
    const g = newGame({ seed: i, side, offset: i % 10, players, faction: FACTIONS[i % 4]! })
    assert.equal(g.players[0]!.gate, gateFor(side, i % 10))
    assert.equal(new Set(g.players.map(p => p.side)).size, players)
    assert.equal(new Set(g.players.map(p => p.faction)).size, players)
    assert.deepEqual(counts(g.tiles.map(t => t.kind)), TILE_COUNTS)
    const region = new Set([g.players[0]!.gate])
    for (const n of region) for (const to of ADJACENT[n]!) {
      if (!['idol', 'obstacle'].includes(g.tiles[to]!.kind)) region.add(to)
    }
    assert.equal(region.size, 82)
    assert.ok(IDOL_TILES.every(i => ADJACENT[i]!.some(n => region.has(n))))
    assert.ok(g.players.every(p => region.has(p.gate) && g.tiles[p.gate]!.kind !== 'rift'))
    assert.deepEqual(loadGame(saveGame(g)), g)
  }
})

test('Seed and side reproducibility, independent dice streams and initiator override', () => {
  const g = newGame({ seed: '00-99-Я', side: 'east', offset: 5 })
  assert.deepEqual(g, newGame({ seed: g.seed, side: 'east', offset: 5 }))
  assert.notDeepEqual(g.tiles, newGame({ seed: '00-99-я', side: 'east', offset: 5 }).tiles)
  const rematch = newGame({ seed: g.seed, side: 'east', offset: 5, first: 1, difficulty: 'hard', faction: 'warriors' })
  assert.equal(rematch.active, 1)
  assert.equal(rematch.first, 1)
  assert.equal(rematch.log.length, 1)
  assert.deepEqual(rematch.tiles, g.tiles)
  assert.deepEqual(rematch.blessings, g.blessings)
  assert.equal(rematch.rng, g.rng)
  assert.equal(rematch.players[1]!.side, 'west')
  assert.throws(() => newGame({ offset: 10 }))
  assert.throws(() => newGame({ first: 2 }))
})

test('Initiative breaks ties with fresh 2d6, clockwise rounds follow the actual starter', () => {
  let seenTie = false
  for (let i = 0; i < 70; ++i) {
    let g = newGame({ seed: i, players: 4 })
    const rolls = g.log.filter(e => e.type === 'initiative')
    assert.ok(rolls.every(e => e.dice?.length === 2))
    assert.equal(rolls.filter(e => e.success).length, 1)
    assert.equal(rolls.find(e => e.success)!.player, g.first)
    if (rolls.length > 4) seenTie = true
    let candidates = [0, 1, 2, 3]
    let start = 0
    while (candidates.length > 1) {
      const current = rolls.slice(start, start + candidates.length)
      assert.deepEqual(current.map(e => e.player), candidates)
      const sum = (e: typeof current[number]) => e.dice![0]! + e.dice![1]!
      const best = Math.max(...current.map(sum))
      start += candidates.length
      candidates = current.filter(e => sum(e) === best).map(e => e.player)
    }
    assert.equal(candidates[0], g.first)
    for (let k = 1; k <= 4; ++k) {
      g = step(g, { type: 'end' })
      assert.equal(g.active, (g.first + k) % 4)
      assert.equal(g.round, k === 4 ? 2 : 1)
      assert.equal(g.actions, 3)
    }
  }
  assert.ok(seenTie)
})

test('Camp entries and exits are separate from the island, movement does not wrap at the row edge', () => {
  let g = setup({ side: 'north', offset: 0 })
  firstTile(g, 'empty')
  assert.deepEqual(neighbors(g, unit(g).id), [0])
  assert.equal(visibleKind(g, 0), null)
  g = walk(g)
  assert.deepEqual(neighbors(g, unit(g).id).sort((a, b) => a - b), [1, 10, 100])
  assert.equal(visibleKind(g, 0), 'empty')
  assert.equal(g.actions, 2)
  assert.throws(() => walk(g, 9))
  g = walk(g, 100)
  assert.equal(unit(g).pos, 100)
  g = walk(g)
  assert.equal(g.log.filter(e => e.type === 'reveal').length, 1)
  assert.deepEqual(legalActions(g), [{ type: 'end' }])
  assert.throws(() => walk(g, 1))
})

test('Exploration into a hidden obstacle spends an action once, shows it and never lets a normal unit pass', () => {
  let g = setup()
  place(g, 0, 45, 'empty')
  put(g, 46, 'obstacle')
  assert.ok(neighbors(g, unit(g).id).includes(46))
  g = walk(g, 46)
  assert.equal(unit(g).pos, 45)
  assert.equal(g.actions, 2)
  assert.equal(g.log.at(-1)?.type, 'blocked')
  assert.equal(visibleKind(g, 46), 'obstacle')
  assert.ok(!neighbors(g, unit(g).id).includes(46))
  assert.throws(() => walk(g, 46))
  const scouts = setup({ faction: 'explorers' })
  place(scouts, 0, 45, 'empty')
  put(scouts, 46, 'obstacle')
  assert.equal(unit(walk(scouts, 46)).pos, 46)
})

test('Validation precedes mutation, and old states remain intact for animations', () => {
  const g = setup()
  firstTile(g, 'food')
  const original = saveGame(g)
  assert.throws(() => step(g, { type: 'move', unit: unit(g, 0, 1).id, to: g.players[1]!.gate }))
  assert.throws(() => step(g, { type: 'build', tile: 94, building: 'farm' }))
  assert.throws(() => step(g, { type: 'recruit' }))
  assert.throws(() => step(g, { type: 'upgrade' }))
  assert.throws(() => step(g, { type: 'research', pay: all(0) }))
  const after = walk(g)
  assert.equal(saveGame(g), original)
  assert.notEqual(after, g)
  assert.equal(after.nextEvent - g.nextEvent, 2)
  assert.equal(after.log.at(-1)!.id, after.nextEvent - 1)
})

test('A restored idol reward always names an actual face of the third die', () => {
  const g = newGame({ seed: 'reward-check', first: 0 })
  const reward = { id: g.nextEvent++, round: 1, player: 0, unit: g.players[0]!.units[0]!.id,
    type: 'idol' as const, tile: 33, kind: 'idol' as const, dice: [4, 6], bonus: 0, success: true, amount: 1 }
  g.log.push(reward)
  for (const n of [1, 6]) {
    reward.amount = n
    assert.equal(loadGame(saveGame(g)).log.at(-1)!.amount, n)
  }
  for (const n of [0, -1, 7, 42]) {
    reward.amount = n
    assert.throws(() => loadGame(saveGame(g)), RangeError)
  }
  reward.success = false
  reward.dice = []
  reward.amount = 0
  assert.doesNotThrow(() => loadGame(saveGame(g)))
})
