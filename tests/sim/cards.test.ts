import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BLESSING_COUNTS, DECAY_COUNTS, all, canSpell, legalActions, loadGame, saveGame, step,
  total, visibleKind, type Blessing, type Decay,
} from '../../src/sim/index'
import { loss } from '../../src/sim/engine'
import { chooseBlessing, chooseDecay, cycle, drawBad, drawGood, firstTile, place, put, setup, unit, walk } from './fixture'

test('Every unique printed card draws once, emits its identity and round-trips any decision', () => {
  for (const card of Object.keys(BLESSING_COUNTS) as Blessing[]) {
    const g = drawGood(card)
    assert.equal(g.log.find(e => e.type === 'blessing')!.card, card)
    assert.equal(g.blessings.length, 21)
    assert.deepEqual(loadGame(saveGame(g)), g)
    if (g.pending) assert.ok(legalActions(g).length)
  }
  for (const card of Object.keys(DECAY_COUNTS) as Decay[]) {
    const g = drawBad(card)
    assert.equal(g.log.find(e => e.type === 'decay')!.card, card)
    assert.equal(g.decays.length, 28)
    assert.deepEqual(loadGame(saveGame(g)), g)
    if (g.pending) assert.ok(legalActions(g).length)
  }
})

test('Welcome, Favor, Mischief and Devotion use actual stock limits and grant usable AP', () => {
  assert.deepEqual(drawGood('welcome').players[0]!.resources, all(4))
  const favor = drawGood('favor', g => { g.players[0]!.resources = { food: 5, ore: 4, wood: 1 } })
  assert.equal(legalActions(favor).length, 2)
  assert.throws(() => step(favor, { type: 'resource', resource: 'food' }))
  const chosen = step(favor, { type: 'resource', resource: 'ore' })
  assert.equal(chosen.players[0]!.resources.ore, 5)
  assert.equal(chosen.log.at(-1)?.resources?.ore, 1)
  const full = drawGood('favor', g => { g.players[0]!.resources = all(5) })
  assert.equal(full.pending, null)
  assert.equal(drawGood('mischief').actions, 3)
  const boost = drawGood('devotion', g => { place(g, 1, 84, 'empty') })
  assert.equal(boost.actions, 5)
  const next = step(boost, { type: 'build', tile: 84, building: 'mine' })
  assert.equal(next.actions, 2)
  assert.equal(cycle(next).actions, 3)
})

test('Patience peeks privately, triggers no effect, and removes the private token when the tile is revealed', () => {
  let g = drawGood('patience')
  put(g, 84, 'lightning')
  chooseDecay(g, 'blight')
  assert.equal(legalActions(g).length, 95)
  assert.throws(() => step(g, { type: 'peek', tile: 94 }))
  g = step(g, { type: 'peek', tile: 84 })
  assert.equal(g.tiles[84]!.open, false)
  assert.equal(visibleKind(g, 84, 0), 'lightning')
  assert.equal(visibleKind(g, 84, 1), null)
  assert.equal(g.log.at(-1)?.kind, undefined)
  assert.equal(g.decays.length, 29)
  g = walk(g, 84)
  assert.equal(visibleKind(g, 84, 1), 'lightning')
  assert.equal(g.players[0]!.peeks.length, 0)
  assert.deepEqual(g.players[0]!.resources, all(2))
})

test('Invention converts at most ten, cannot create stock, and can be declined', () => {
  const g = drawGood('invention', game => {
    game.players[0]!.level = 3
    game.players[0]!.resources = { food: 15, ore: 0, wood: 14 }
  })
  assert.throws(() => step(g, { type: 'convert', from: 'food', to: 'ore', amount: 11 }))
  assert.throws(() => step(g, { type: 'convert', from: 'ore', to: 'wood', amount: 1 }))
  assert.throws(() => step(g, { type: 'convert', from: 'food', to: 'wood', amount: 2 }))
  assert.throws(() => step(g, { type: 'convert', from: 'food', to: 'ore', amount: -1 }))
  const next = step(g, { type: 'convert', from: 'food', to: 'ore', amount: 10 })
  assert.deepEqual(next.players[0]!.resources, { food: 5, ore: 10, wood: 14 })
  assert.deepEqual(step(g, { type: 'pass' }).players[0]!.resources, g.players[0]!.resources)
})

test('Composition offers both placement and conversion, never bypasses tile compatibility or ownership', () => {
  const g = drawGood('composition', game => {
    place(game, 1, 84, 'empty')
    place(game, 2, 85, 'wood')
    put(game, 86, 'empty', true)
    game.tiles[86]!.building = { owner: 0, kind: 'mine' }
    put(game, 87, 'empty', true)
    game.tiles[87]!.building = { owner: 1, kind: 'farm' }
  })
  assert.equal(legalActions(g).length, 8)
  assert.throws(() => step(g, { type: 'freeBuild', tile: 87, building: 'sawmill' }))
  assert.throws(() => step(g, { type: 'freeBuild', tile: 85, building: 'mine' }))
  const built = step(g, { type: 'freeBuild', tile: 85, building: 'sawmill' })
  assert.equal(built.tiles[85]?.building?.kind, 'sawmill')
  assert.deepEqual(built.players[0]!.resources, g.players[0]!.resources)
  assert.equal(built.actions, g.actions)
  const converted = step(g, { type: 'freeBuild', tile: 86, building: 'academy' })
  assert.equal(converted.players[0]!.xp, 2)
  assert.equal(converted.tiles[86]!.building?.kind, 'academy')
  assert.deepEqual(converted.players[0]!.resources, g.players[0]!.resources)
})

test('Dream exchanges five of each for XP or grants three of a chosen resource', () => {
  const scarce = drawGood('dream')
  assert.throws(() => step(scarce, { type: 'dream' }))
  const g = drawGood('dream', game => {
    game.players[0]!.level = 2
    game.players[0]!.resources = all(6)
  })
  const xp = step(g, { type: 'dream' })
  assert.deepEqual(xp.players[0]!.resources, all(1))
  assert.equal(xp.players[0]!.xp, 2)
  assert.equal(xp.actions, 2)
  const food = step(g, { type: 'resource', resource: 'food' })
  assert.equal(food.players[0]!.resources.food, 9)
  assert.equal(food.players[0]!.xp, 0)
})

test('Arrival restores a fallen researcher at the camp or grants supplies. Duplicity draws a decay', () => {
  const noLoss = drawGood('arrival')
  assert.throws(() => step(noLoss, { type: 'heal' }))
  const g = drawGood('arrival', game => {
    game.players[0]!.fallen = 1
    game.players[0]!.units.pop()
  })
  const restored = step(g, { type: 'heal' })
  assert.equal(restored.players[0]!.units.length, 3)
  assert.equal(unit(restored, 2).pos, 100)
  assert.equal(restored.players[0]!.fallen, 0)
  const supply = step(g, { type: 'resource', resource: 'ore' })
  assert.equal(supply.players[0]!.resources.ore, 5)
  const falseGift = drawGood('duplicity', game => chooseDecay(game, 'gravity'))
  assert.deepEqual(falseGift.log.filter(e => e.card).map(e => e.card), ['duplicity', 'gravity'])
  assert.equal(falseGift.players[0]!.skip, 1)
})

test('Forced losses use the named stock first, cover shortfalls with other stocks and never go negative', () => {
  const blight = drawBad('blight', g => { g.players[0]!.resources = { food: 0, ore: 1, wood: 5 } })
  assert.deepEqual(blight.players[0]!.resources, { food: 0, ore: 0, wood: 3 })
  const corrosion = drawBad('corrosion', g => { g.players[0]!.resources = { food: 1, ore: 4, wood: 1 } })
  const next = step(corrosion, { type: 'resource', resource: 'food' })
  assert.deepEqual(next.players[0]!.resources, { food: 0, ore: 2, wood: 1 })
  for (let food = 0; food <= 5; ++food) for (let ore = 0; ore <= 5; ++ore) for (let wood = 0; wood <= 5; ++wood) {
    const r = { food, ore, wood }
    for (const price of [all(1), { food: 3 }, { ore: 3 }, { wood: 3 }]) {
      const paid = loss(r, price)
      assert.equal(total(paid), Math.min(3, total(r)))
      assert.ok(paid.food <= food && paid.ore <= ore && paid.wood <= wood)
    }
  }
})

test('Distortion swaps two amounts without loss, Banishment returns only its target, Gravity skips the next own turn', () => {
  const swap = drawBad('distortion', g => { g.players[0]!.resources = { food: 1, wood: 4, ore: 0 } })
  assert.equal(legalActions(swap).length, 3)
  const swapped = step(swap, { type: 'swap', from: 'food', to: 'wood' })
  assert.deepEqual(swapped.players[0]!.resources, { food: 4, wood: 1, ore: 0 })
  const banished = drawBad('banishment', g => { place(g, 1, 84, 'empty') })
  assert.equal(unit(banished).pos, 100)
  assert.equal(unit(banished, 1).pos, 84)
  const skipped = cycle(drawBad('gravity', g => { place(g, 1, 84, 'food') }))
  assert.equal(skipped.round, 3)
  assert.equal(skipped.players[0]!.resources.food, 4)
  assert.equal(skipped.players[0]!.skip, 0)
  assert.equal(skipped.log.filter(e => e.type === 'skip').length, 1)
})

test('Detachment can only destroy own structures. With none, lose three resources instead', () => {
  const g = drawBad('detachment', game => {
    put(game, 84, 'empty', true)
    put(game, 85, 'empty', true)
    game.tiles[84]!.building = { kind: 'farm', owner: 0 }
    game.tiles[85]!.building = { kind: 'mine', owner: 1 }
  })
  assert.deepEqual(legalActions(g), [{ type: 'destroy', tile: 84 }])
  const next = step(g, { type: 'destroy', tile: 84 })
  assert.equal(next.tiles[84]!.building, null)
  assert.equal(next.tiles[85]!.building?.kind, 'mine')
  const fallback = drawBad('detachment')
  assert.equal(fallback.pending?.amount, -3)
  assert.equal(step(fallback, { type: 'resource', resource: 'wood' }).players[0]!.resources.wood, 0)
})

test('Warrior gift can start a card decision even at zero AP, never repeats, and retains instant AP bonuses', () => {
  const g = setup({ faction: 'warriors' })
  g.actions = 0
  chooseBlessing(g, 'devotion')
  assert.equal(canSpell(g), true)
  const gift = step(g, { type: 'spell' })
  assert.equal(gift.actions, 3)
  assert.ok(!canSpell(gift))
  assert.throws(() => step(gift, { type: 'spell' }))
  chooseBlessing(g, 'favor')
  const choice = step(g, { type: 'spell' })
  assert.equal(choice.pending?.source, 'favor')
  assert.ok(choice.players[0]!.spellUsed)
})

test('Replenishing a spent blessing deck never duplicates held fragments', () => {
  const g = setup()
  firstTile(g, 'cache')
  g.blessings = []
  g.players[0]!.diaries = 2
  g.players[1]!.diaries = 2
  const next = walk(g)
  assert.equal(next.blessings.length, 17)
  assert.equal(next.blessings.filter(k => k === 'diary').length, 0)
  assert.equal(next.players[0]!.diaries, 2)
})
