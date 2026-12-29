import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BUILDINGS, RECRUIT_COST, all, buildAP, buildCost, buildingCount, canBuildAt, canSpell,
  cap, covers, income, legalActions, loadGame, researchPayments, saveGame, step, total, upgradeCost,
  type Building, type Game, type TileKind,
} from '../../src/sim/index'
import { cycle, place, put, setup, unit, walk } from './fixture'

function install(g: Game, tile: number, kind: Building, land: TileKind = 'empty', owner = 0): void {
  put(g, tile, land, true)
  g.tiles[tile]!.building = { kind, owner }
}

test('Printed build costs, matching sites and the cap of two structures per type', () => {
  assert.deepEqual(buildCost('farm'), { food: 0, ore: 3, wood: 3 })
  assert.deepEqual(buildCost('mine'), { food: 3, ore: 0, wood: 3 })
  assert.deepEqual(buildCost('sawmill'), { food: 3, ore: 3, wood: 0 })
  assert.deepEqual(buildCost('academy'), { food: 0, ore: 5, wood: 5 })
  assert.deepEqual(RECRUIT_COST, all(10))
  const g = setup()
  place(g, 0, 94, 'empty')
  place(g, 1, 84, 'ore')
  put(g, 74, 'empty', true)
  for (const kind of BUILDINGS) {
    assert.equal(canBuildAt(g, 0, 94, kind), true)
    assert.equal(canBuildAt(g, 0, 84, kind), kind === 'mine')
    assert.equal(canBuildAt(g, 0, 74, kind), false)
  }
  install(g, 74, 'mine')
  install(g, 64, 'mine')
  assert.equal(buildingCount(g, 0), 2)
  assert.equal(buildingCount(g, 0, 'mine'), 2)
  assert.equal(canBuildAt(g, 0, 84, 'mine'), false)
  assert.equal(canBuildAt(g, 0, 94, 'academy'), true)
  assert.throws(() => step(g, { type: 'build', tile: 94, building: 'academy' }))
})

test('Workers on one site never stack, buildings replace worker income and keep producing unattended', () => {
  let g = setup()
  place(g, 0, 94, 'ore')
  unit(g, 1).pos = 94
  place(g, 2, 95, 'wood')
  install(g, 96, 'farm', 'empty')
  install(g, 98, 'sawmill', 'wood', 1)
  assert.deepEqual(income(g, 0), all(1))
  assert.deepEqual(income(g, 1), { food: 0, ore: 0, wood: 2 })
  g = step(g, { type: 'build', tile: 94, building: 'mine' })
  assert.equal(g.actions, 0)
  assert.deepEqual(g.players[0]!.resources, { food: 0, ore: 3, wood: 0 })
  assert.deepEqual(income(g, 0), { food: 1, ore: 2, wood: 1 })
  g = cycle(g)
  assert.deepEqual(g.players[0]!.resources, { food: 1, ore: 5, wood: 1 })
  unit(g, 0).pos = unit(g, 1).pos = 100
  assert.deepEqual(income(g, 0), { food: 1, ore: 2, wood: 1 })
  g = cycle(g)
  assert.deepEqual(g.players[0]!.resources, { food: 2, ore: 5, wood: 2 })
  assert.deepEqual(g.log.at(-1)!.resources, { food: 1, ore: 0, wood: 1 })
  assert.deepEqual(loadGame(saveGame(g)), g)
})

test('An opponent walking onto an occupied site does not acquire or double its building income', () => {
  const g = setup()
  install(g, 94, 'farm', 'food', 1)
  const next = walk(g)
  assert.deepEqual(income(next, 0), all(0))
  assert.deepEqual(income(next, 1), { food: 2, ore: 0, wood: 0 })
  assert.ok(!canBuildAt(next, 0, 94, 'farm'))
})

test('Level upgrades require both materials and building count. Each grants six XP exactly once', () => {
  let g = setup()
  g.players[0]!.resources = all(5)
  assert.deepEqual(upgradeCost(g.players[0]!), all(5))
  assert.throws(() => step(g, { type: 'upgrade' }))
  install(g, 93, 'farm')
  install(g, 94, 'mine')
  g = step(g, { type: 'upgrade' })
  assert.equal(g.actions, 0)
  assert.equal(g.players[0]!.level, 2)
  assert.deepEqual(g.players[0]!.resources, all(0))
  assert.equal(g.players[0]!.xp, 6)
  assert.equal(cap(g.players[0]!), 10)
  assert.deepEqual(upgradeCost(g.players[0]!), all(10))
  g = cycle(g)
  g.players[0]!.resources = all(10)
  assert.throws(() => step(g, { type: 'upgrade' }))
  install(g, 95, 'mine')
  install(g, 96, 'sawmill')
  g.players[0]!.resources.ore--
  assert.throws(() => step(g, { type: 'upgrade' }))
  g.players[0]!.resources.ore++
  g = step(g, { type: 'upgrade' })
  assert.equal(g.players[0]!.level, 3)
  assert.equal(g.players[0]!.xp, 12)
  assert.equal(cap(g.players[0]!), 15)
  g = cycle(g)
  g.players[0]!.resources = all(15)
  assert.throws(() => step(g, { type: 'upgrade' }))
})

test('New researchers appear only at camp, never exceed five, require three AP and all three stocks', () => {
  let g = setup()
  g.players[0]!.level = 2
  g.players[0]!.resources = all(10)
  g.actions = 2
  assert.throws(() => step(g, { type: 'recruit' }))
  g.actions = 3
  for (let i = 4; i <= 5; i++) {
    g.players[0]!.resources = all(10)
    g = step(g, { type: 'recruit' })
    assert.deepEqual(g.players[0]!.resources, all(0))
    assert.equal(g.players[0]!.units.length, i)
    assert.equal(g.players[0]!.units.at(-1)?.pos, 100)
    assert.equal(g.actions, 0)
    g = cycle(g)
  }
  g.players[0]!.resources = all(10)
  assert.throws(() => step(g, { type: 'recruit' }))
})

test('Research gives two XP for any affordable 15; payment choice is exact and duplicate-free', () => {
  assert.deepEqual(researchPayments(all(4)), [])
  assert.deepEqual(researchPayments(all(5)), [all(5)])
  assert.equal(researchPayments(all(15)).length, 136)
  const stock = { food: 6, ore: 9, wood: 7 }
  const list = researchPayments(stock)
  assert.ok(list.every(r => total(r) === 15 && covers(stock, r)))
  assert.equal(new Set(list.map(r => JSON.stringify(r))).size, list.length)
  const g = setup()
  g.players[0]!.level = 2
  g.players[0]!.resources = stock
  assert.throws(() => step(g, { type: 'research', pay: { food: 7, ore: 6, wood: 2 } }))
  assert.throws(() => step(g, { type: 'research', pay: { food: 6, ore: 6, wood: 2 } }))
  const next = step(g, { type: 'research', pay: { ore: 9, food: 0, wood: 6 } })
  assert.deepEqual(next.players[0]!.resources, { food: 6, ore: 0, wood: 1 })
  assert.equal(next.players[0]!.xp, 2)
  assert.equal(next.actions, 0)
})

test('Academy grants its two XP on construction only. XP clamps at 20 and ends instantly', () => {
  let g = setup()
  place(g, 0, 94, 'empty')
  g.players[0]!.resources = all(5)
  g = step(g, { type: 'build', tile: 94, building: 'academy' })
  assert.deepEqual(g.players[0]!.resources, { food: 5, ore: 0, wood: 0 })
  assert.equal(g.players[0]!.xp, 2)
  assert.deepEqual(income(g, 0), all(0))
  g = cycle(g)
  assert.equal(g.players[0]!.xp, 2)
  g.players[0]!.xp = 19
  g.players[0]!.resources = all(5)
  g = step(g, { type: 'research', pay: all(5) })
  assert.equal(g.players[0]!.xp, 20)
  assert.equal(g.winner, 0)
  assert.equal(g.reason, 'xp')
  assert.equal(g.log.at(-1)?.type, 'victory')
  assert.deepEqual(legalActions(g), [])
  assert.throws(() => step(g, { type: 'end' }))
  assert.deepEqual(loadGame(saveGame(g)), g)
})

test('Builder discount begins at camp II. A single spell converts a valid existing site without a worker', () => {
  const g = setup({ faction: 'builders' })
  assert.equal(buildAP(g.players[0]!), 3)
  assert.equal(canSpell(g), false)
  g.players[0]!.level = 2
  assert.equal(buildAP(g.players[0]!), 2)
  place(g, 0, 94, 'empty')
  const built = step(g, { type: 'build', tile: 94, building: 'farm' })
  assert.equal(built.actions, 1)
  const camp = walk(built, 100)
  assert.ok(canSpell(camp))
  let next = step(camp, { type: 'spell' })
  assert.equal(next.pending?.source, 'builders')
  assert.equal(next.actions, 0)
  assert.equal(legalActions(next).length, 3)
  assert.throws(() => step(next, { type: 'freeBuild', tile: 94, building: 'farm' }))
  next = step(next, { type: 'freeBuild', tile: 94, building: 'academy' })
  assert.equal(next.players[0]!.xp, 2)
  assert.equal(next.tiles[94]!.building?.kind, 'academy')
  assert.ok(next.players[0]!.spellUsed && !canSpell(next))
  assert.deepEqual(next.players[0]!.resources, camp.players[0]!.resources)
})

test('Merchants begin with four each, and their spell respects source availability and storage', () => {
  let g = setup({ faction: 'merchants' })
  assert.deepEqual(g.players[0]!.resources, all(4))
  g = step(g, { type: 'spell' })
  assert.equal(legalActions(g).length, 6)
  assert.throws(() => step(g, { type: 'convert', from: 'wood', to: 'ore', amount: 2 }))
  g = step(g, { type: 'convert', from: 'wood', to: 'ore', amount: 1 })
  assert.deepEqual(g.players[0]!.resources, { food: 4, ore: 5, wood: 3 })
  assert.equal(g.actions, 3)
  assert.equal(canSpell(g), false)
})
