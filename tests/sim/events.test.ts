import assert from 'node:assert/strict'
import test from 'node:test'
import {
  WAIT_TURNS, all, canSpell, idolBonus, idolChance, idolCost, legalActions, loadGame, saveGame, step,
} from '../../src/sim/index'
import { chooseBlessing, chooseDecay, cycle, firstTile, place, put, roll, setup, unit, walk } from './fixture'

test('Ordinary checks fail on 1–3 and succeed on 4–6. Resolved cells cannot be farmed by repeated visits', () => {
  for (let die = 1; die <= 6; ++die) {
    let g = setup()
    firstTile(g, 'spirit')
    chooseBlessing(g, 'welcome')
    chooseDecay(g, 'blight')
    roll(g, die)
    g = walk(g)
    const result = g.log.find(e => e.type === 'check')!
    assert.equal(result.success, die >= 4)
    assert.deepEqual(result.dice, [die])
    assert.deepEqual(g.players[0]!.resources, all(die >= 4 ? 4 : 2))
    assert.ok(g.tiles[94]!.spent)
    g = walk(walk(g, 100))
    assert.equal(g.log.filter(e => e.type === 'check').length, 1)
    assert.equal(g.players[0]!.units.length, 3)
  }
})

test('Villages and water altars give the resource choice on failure. Success grants a blessing or a new team member', () => {
  for (const kind of ['village', 'altar'] as const) {
    for (const die of [3, 4]) {
      let g = setup()
      firstTile(g, kind)
      chooseBlessing(g, 'diary')
      roll(g, die)
      g = walk(g)
      if (die === 3) {
        assert.equal(g.pending?.source, kind)
        assert.equal(g.pending?.amount, 5)
        assert.deepEqual(loadGame(saveGame(g)), g)
        assert.throws(() => step(g, { type: 'end' }))
        g = step(g, { type: 'resource', resource: 'ore' })
        assert.equal(g.players[0]!.resources.ore, 5)
        assert.equal(g.players[0]!.units.length, 3)
      } else if (kind === 'village') assert.equal(g.players[0]!.diaries, 1)
      else {
        assert.equal(g.players[0]!.units.length, 4)
        assert.equal(unit(g, 3).pos, 100)
      }
    }
  }
})

test('Fertility, magic and ruins resolve at the respective 2nd, 3rd and 4th own turn starts only', () => {
  for (const kind of ['fertility', 'magic', 'ruins'] as const) {
    const n = WAIT_TURNS[kind]!
    for (const die of [2, 5]) {
      let g = setup({ players: 4 })
      firstTile(g, kind)
      chooseBlessing(g, 'diary')
      chooseDecay(g, 'blight')
      roll(g, die)
      g = walk(g)
      assert.equal(unit(g).wait, n)
      assert.equal(g.tiles[94]!.spent, false)
      g = walk(g, 94, 1)
      assert.equal(unit(g, 1).wait, 0)
      for (let j = n - 1; j >= 0; --j) {
        assert.equal(g.log.filter(e => e.type === 'check').length, 0)
        g = cycle(g)
        assert.equal(unit(g).wait, j)
      }
      assert.equal(g.log.filter(e => e.type === 'check').length, 1)
      assert.equal(g.tiles[94]!.spent, true)
      assert.equal(g.players[0]!.xp, kind === 'ruins' && die === 5 ? 2 : 0)
      assert.equal(g.players[0]!.diaries, kind === 'magic' && die === 5 ? 1 : 0)
      assert.deepEqual(g.players[0]!.resources, all(die === 2 ? 2 : kind === 'fertility' ? 4 : 3))
      assert.deepEqual(loadGame(saveGame(g)), g)
    }
  }
})

test('Walking away early causes a single loss; a hidden wall does not count as leaving', () => {
  let g = setup()
  firstTile(g, 'magic')
  g = walk(g)
  put(g, 84, 'obstacle')
  chooseDecay(g, 'blight')
  g = walk(g, 84)
  assert.equal(unit(g).wait, 3)
  assert.equal(unit(g).pos, 94)
  assert.deepEqual(g.players[0]!.resources, all(3))
  g = walk(g, 100)
  assert.deepEqual(g.players[0]!.resources, all(2))
  assert.equal(unit(g).wait, 0)
  assert.equal(g.log.filter(e => e.type === 'abandon').length, 1)
  g = walk(cycle(g))
  assert.equal(unit(g).wait, 0)
  assert.ok(g.tiles[94]!.spent)
})

test('An interrupted departure persists through save/load before the hidden destination is resolved', () => {
  let g = setup()
  firstTile(g, 'ruins')
  g = walk(g)
  put(g, 84, 'cache')
  chooseDecay(g, 'corrosion')
  chooseBlessing(g, 'diary')
  g = walk(g, 84)
  assert.equal(unit(g).pos, 94)
  assert.equal(g.actions, 1)
  assert.ok(!g.tiles[84]!.open)
  assert.equal(g.pending!.source, 'corrosion')
  assert.equal(g.queue[0]?.type, 'enter')
  g = step(loadGame(saveGame(g)), { type: 'resource', resource: 'wood' })
  assert.equal(g.players[0]!.resources.wood, 0)
  assert.equal(g.players[0]!.diaries, 1)
  assert.equal(unit(g).pos, 84)
  assert.equal(g.queue.length, 0)
  assert.equal(g.actions, 1)
})

test('Banishment during abandonment cancels the queued move, leaving the destination secret', () => {
  let g = setup()
  firstTile(g, 'magic')
  g = walk(g)
  put(g, 84, 'empty')
  chooseDecay(g, 'banishment')
  g = walk(g, 84)
  assert.equal(unit(g).pos, 100)
  assert.equal(g.queue.length, 0)
  assert.ok(!g.tiles[84]!.open)
})

test('Two simultaneous site resolutions pause around a card choice without duplicating income or dice', () => {
  let g = setup()
  place(g, 0, 94, 'magic')
  place(g, 1, 84, 'ruins')
  place(g, 2, 96, 'food')
  unit(g, 0).wait = unit(g, 1).wait = 1
  chooseBlessing(g, 'favor')
  roll(g, 4, 5)
  g = cycle(g)
  assert.equal(g.pending?.source, 'favor')
  assert.equal(g.actions, 3)
  assert.equal(unit(g, 1).wait, 1)
  assert.equal(g.queue.length, 1)
  assert.equal(g.players[0]!.resources.food, 4)
  g = step(loadGame(saveGame(g)), { type: 'resource', resource: 'ore' })
  assert.equal(unit(g, 1).wait, 0)
  assert.equal(g.players[0]!.xp, 2)
  assert.equal(g.players[0]!.resources.food, 4)
  assert.equal(g.log.filter(e => e.type === 'check').length, 2)
  assert.equal(g.log.filter(e => e.type === 'income').length, 1)
})

test('Explorer spell guarantees the timed site reward once and leaves the next die untouched', () => {
  let g = setup({ faction: 'explorers' })
  assert.equal(canSpell(g), false)
  firstTile(g, 'ruins')
  roll(g, 1)
  const initialRng = g.rng
  g = walk(g)
  g = step(g, { type: 'spell' })
  assert.deepEqual(legalActions(g), [{ type: 'expedite', unit: unit(g).id }])
  g = step(g, { type: 'expedite', unit: unit(g).id })
  assert.equal(g.players[0]!.xp, 2)
  assert.equal(g.rng, initialRng)
  assert.equal(g.log.filter(e => e.type === 'check').length, 0)
  assert.equal(g.actions, 2)
  assert.equal(unit(g).wait, 0)
  assert.ok(g.players[0]!.spellUsed)
  assert.equal(canSpell(g), false)
})

test('Burial and rift use database checks. A failed rift kills only the entering unit', () => {
  for (const kind of ['burial', 'rift'] as const) for (const die of [1, 6]) {
    const g = setup()
    firstTile(g, kind)
    chooseDecay(g, 'blight')
    roll(g, die)
    const next = walk(g)
    assert.equal(next.players[0]!.units.length, kind === 'rift' && die === 1 ? 2 : 3)
    assert.deepEqual(next.players[0]!.resources, all(kind === 'burial' && die === 1 ? 2 : 3))
    assert.equal(next.blessings.length, 22)
    assert.equal(next.winner, null)
  }
})

test('Elimination skips empty expeditions immediately; last surviving player wins even outside their turn', () => {
  for (const players of [2, 3] as const) {
    let g = setup({ players })
    g.players[0]!.units = [unit(g)]
    firstTile(g, 'rift')
    roll(g, 2)
    g = walk(g)
    assert.equal(g.players[0]!.units.length, 0)
    if (players === 2) {
      assert.equal(g.winner, 1)
      assert.equal(g.reason, 'survival')
      assert.equal(g.log.at(-1)?.player, 1)
      assert.deepEqual(legalActions(g), [])
    } else {
      assert.equal(g.winner, null)
      assert.equal(g.active, 1)
      g = step(step(g, { type: 'end' }), { type: 'end' })
      assert.equal(g.active, 1)
      assert.equal(g.round, 2)
    }
    assert.deepEqual(loadGame(saveGame(g)), g)
  }
})

test('Idol threshold is strictly greater than 8, reward is a distinct d6 and defeat does not consume the site', () => {
  for (let a = 1; a <= 6; ++a) for (let b = 1; b <= 6; ++b) {
    const g = setup()
    place(g, 0, 43, 'empty')
    g.players[0]!.resources = all(5)
    chooseBlessing(g, 'welcome')
    chooseDecay(g, 'gravity')
    const reward = 1 + ((a + 2 * b) % 6)
    roll(g, a, b, reward)
    const next = walk(g, 33)
    const won = a + b > 8
    const event = next.log.find(e => e.type === 'idol')!
    assert.deepEqual(event.dice, [a, b])
    assert.equal(event.success, won)
    assert.equal(event.amount, won ? reward : 0)
    assert.equal(next.players[0]!.xp, won ? reward : 0)
    assert.equal(next.players[0]!.idols, won ? 1 : 0)
    assert.equal(next.tiles[33]!.spent, won)
    assert.equal(next.players[0]!.units.length, won ? 3 : 2)
    assert.deepEqual(next.players[0]!.resources, all(won ? 1 : 0))
    assert.equal(next.players[0]!.skip, won ? 0 : 1)
    assert.deepEqual(loadGame(saveGame(next)), next)
  }
})

test('An unfunded idol attempt forfeits the researcher, consumes diaries, and transfers banishment to a survivor', () => {
  let g = setup()
  place(g, 0, 43, 'empty')
  place(g, 1, 42, 'wood')
  g.players[0]!.diaries = 2
  chooseDecay(g, 'banishment')
  g = walk(g, 33)
  assert.deepEqual(g.log.find(e => e.type === 'idol')?.dice, [])
  assert.equal(g.players[0]!.units.length, 2)
  assert.equal(g.players[0]!.diaries, 0)
  assert.deepEqual(g.players[0]!.resources, all(3))
  assert.equal(g.pending?.source, 'banishment')
  assert.equal(legalActions(g).length, 2)
  g = step(g, { type: 'return', unit: unit(g).id })
  assert.equal(unit(g).pos, 100)
})

test('Transferring banishment to a waiting survivor settles that site exactly once', () => {
  let g = setup()
  place(g, 0, 43, 'empty')
  place(g, 1, 44, 'magic')
  unit(g, 1).wait = 2
  chooseDecay(g, 'blight')
  chooseDecay(g, 'banishment')
  g = walk(g, 33)
  g = step(loadGame(saveGame(g)), { type: 'return', unit: unit(g).id })
  assert.equal(unit(g).pos, 100)
  assert.equal(unit(g).wait, 0)
  assert.equal(g.tiles[44]!.spent, true)
  assert.equal(g.log.filter(e => e.type === 'abandon').length, 1)
  assert.deepEqual(g.log.filter(e => e.type === 'decay').map(e => e.card), ['banishment', 'blight'])
  assert.deepEqual(g.players[0]!.resources, all(2))
  assert.deepEqual(loadGame(saveGame(g)), g)
})

test('An already released idol is safe to cross, with no second fee or die roll', () => {
  let g = setup({ faction: 'warriors' })
  place(g, 0, 43, 'empty')
  g.players[0]!.resources = all(4)
  chooseBlessing(g, 'diary')
  roll(g, 4, 4, 6)
  g = walk(g, 33)
  const rng = g.rng
  assert.equal(g.players[0]!.idols, 1)
  assert.equal(g.players[0]!.xp, 6)
  assert.deepEqual(g.players[0]!.resources, all(0))
  g = walk(walk(g, 43), 33)
  assert.equal(g.log.filter(e => e.type === 'idol').length, 1)
  assert.equal(g.rng, rng)
  assert.equal(g.players[0]!.diaries, 1)
  assert.equal(g.players[0]!.units.length, 3)
})

test('A successful water altar cannot create a sixth explorer', () => {
  let g = setup()
  firstTile(g, 'altar')
  for (let i = 0; i < 2; ++i) g.players[0]!.units.push({ id: g.nextUnit++, pos: 100, wait: 0 })
  roll(g, 6)
  g = walk(g)
  assert.equal(g.players[0]!.units.length, 5)
  assert.equal(g.tiles[94]!.spent, true)
  assert.equal(g.pending, null)
  assert.deepEqual(loadGame(saveGame(g)), g)
})

test('Three released idols have priority over XP when the same roll crosses both thresholds', () => {
  let g = setup()
  place(g, 0, 43, 'empty')
  g.tiles[36]!.spent = g.tiles[66]!.spent = true
  const p = g.players[0]!
  p.idols = 2
  p.xp = 18
  p.diaries = 2
  p.resources = all(5)
  chooseBlessing(g, 'patience')
  roll(g, 3, 4, 4)
  g = walk(g, 33)
  assert.equal(g.winner, 0)
  assert.equal(g.reason, 'idols')
  assert.equal(g.players[0]!.diaries, 0)
  assert.equal(g.players[0]!.xp, 20)
  assert.equal(g.pending, null)
  assert.deepEqual(loadGame(saveGame(g)), g)
})

test('Idol estimates agree with all 36 outcomes. Classic camps confer no extra bonus; faction camps do', () => {
  for (const faction of [null, 'warriors', 'explorers'] as const) {
    const p = setup({ faction }).players[0]!
    assert.deepEqual(idolCost(p), all(faction === 'warriors' ? 4 : 5))
    for (const level of [1, 2, 3] as const) for (let n = 0; n <= 4; ++n) {
      p.level = level
      p.diaries = n
      const bonus = n + (faction ? level : 0)
      assert.equal(idolBonus(p), bonus)
      let wins = 0
      for (let a = 1; a <= 6; ++a) for (let b = 1; b <= 6; ++b) if (a+b+bonus > 8) ++wins
      assert.equal(idolChance(p), wins / 36)
    }
  }
})
