import assert from 'node:assert/strict'
import test from 'node:test'
import { forecast } from '../../src/forecast'
import { all, legalActions, step, type Action, type Game } from '../../src/sim/index'
import { chooseBlessing, chooseDecay, drawBad, drawGood, place, put, setup, unit } from './fixture'

/** Trap reads even when hidden data would happen to give the expected result. */
function guarded(g: Game): Game {
  const view = structuredClone(g)
  function forbid(obj: object, key: string) {
    Object.defineProperty(obj, key, { get() { throw Error('Forbidden preview read: ' + key) } })
  }
  for (const key of ['seed', 'rng', 'blessings', 'decays', 'log', 'queue']) forbid(view, key)
  for (const p of view.players.slice(1)) forbid(p, 'peeks')
  view.tiles.forEach((t, i) => {
    if (!t.open && !view.players[0]!.peeks.includes(i)) forbid(t, 'kind')
  })
  return view
}

/** For fully known choices the preview must agree with the actual next state. */
function deterministic(g: Game, action: Action) {
  const before = structuredClone(g)
  const result = forecast(g, action)
  assert.deepEqual(g, before)
  assert.deepEqual(forecast(guarded(g), action), result)
  assert.deepEqual(result, forecast(step(g, action)))
  return result
}

test('Forecast separates current stocks, production, actual deposits and excess per resource', () => {
  const g = setup()
  place(g, 0, 94, 'food')
  g.tiles[94]!.building = { owner: 0, kind: 'farm' }
  place(g, 1, 84, 'wood')
  place(g, 2, 85, 'ore')
  g.tiles[85]!.building = { owner: 1, kind: 'mine' }
  g.players[0]!.resources = { food: 4, ore: 5, wood: 5 }
  const result = forecast(g)
  assert.deepEqual(result, {
    stock: { food: 4, ore: 5, wood: 5 }, limit: 5,
    gross: { food: 2, ore: 0, wood: 1 }, gain: { food: 1, ore: 0, wood: 0 },
    waste: { food: 1, ore: 0, wood: 1 }, ap: 3, xp: 0, idols: 0, units: 3, buildings: 1,
  })
  assert.deepEqual(forecast(guarded(g)), result)
  result.stock.ore = 0
  assert.equal(g.players[0]!.resources.ore, 5)
  const finish = forecast(guarded(g), { type: 'end' })
  assert.deepEqual(finish, { ...forecast(g), ap: 0 })
  const rival = step(g, { type: 'end' })
  assert.deepEqual(forecast(guarded(rival)), finish)
  assert.deepEqual(forecast(guarded(rival), legalActions(rival)[0]), finish)
})

test('A hidden obstacle, event and deposit all preview the same departure until a personal peek', () => {
  const g = setup()
  place(g, 0, 94, 'food')
  const a = { type: 'move', unit: unit(g).id, to: 84 } as const
  const expected = { ...forecast(g), ap: 2, gross: all(0), gain: all(0) }
  g.players[1]!.peeks = [84]
  for (const kind of ['obstacle', 'cache', 'lightning', 'rift', 'ore'] as const) {
    put(g, 84, kind)
    assert.deepEqual(forecast(guarded(g), a), expected)
    assert.deepEqual(forecast(g, a), expected)
  }
  g.players[0]!.peeks = [84]
  assert.deepEqual(deterministic(g, a).gross, { food: 0, ore: 1, wood: 0 })
  assert.ok(!g.tiles[84]!.open)
  assert.deepEqual(g.players[0]!.peeks, [84])
})

test('Moving or returning only removes income when the last worker leaves an unbuilt site', () => {
  const g = setup()
  place(g, 0, 94, 'food')
  place(g, 1, 84, 'ore')
  const move = { type: 'move', unit: unit(g).id, to: 84 } as const
  assert.deepEqual(deterministic(g, move).gross, { food: 0, ore: 1, wood: 0 })
  assert.deepEqual(deterministic(g, { ...move, to: 100 }).gross, { food: 0, ore: 1, wood: 0 })
  unit(g, 2).pos = 94
  assert.deepEqual(deterministic(g, move).gross, { food: 1, ore: 1, wood: 0 })
  g.pending = { source: 'banishment' }
  const send = { type: 'return', unit: unit(g).id } as const
  assert.deepEqual(deterministic(g, send), forecast(g))
  unit(g, 2).pos = 100
  assert.deepEqual(deterministic(g, send).gross, { food: 0, ore: 1, wood: 0 })
  g.tiles[94]!.building = { owner: 0, kind: 'farm' }
  assert.deepEqual(deterministic(g, send).gross, { food: 2, ore: 1, wood: 0 })
})

test('Building with a faction discount, replacing and demolishing recalculate real production', () => {
  const g = setup({ faction: 'builders' })
  const p = g.players[0]!
  p.level = 2
  p.resources = all(9)
  place(g, 0, 94, 'ore')
  place(g, 1, 84, 'empty')
  const mine = { type: 'build', tile: 94, building: 'mine' } as const
  const built = deterministic(g, mine)
  assert.deepEqual(built.stock, { food: 6, ore: 9, wood: 6 })
  assert.deepEqual([built.ap, built.buildings, built.gross.ore, built.gain.ore, built.waste.ore], [1, 1, 2, 1, 1])
  const demo = step(g, mine)
  demo.pending = { source: 'detachment' }
  const destroyed = deterministic(demo, { type: 'destroy', tile: 94 })
  assert.deepEqual([destroyed.buildings, destroyed.gross.ore, destroyed.waste.ore], [0, 1, 0])
  const academy = deterministic(g, { type: 'build', tile: 84, building: 'academy' })
  assert.deepEqual(academy.stock, { food: 9, ore: 4, wood: 4 })
  assert.equal(academy.xp, 2)
  g.pending = { source: 'composition' }
  const free = { type: 'freeBuild', tile: 84, building: 'farm' } as const
  const farm = deterministic(g, free)
  assert.deepEqual([farm.ap, farm.stock, farm.buildings, farm.gross.food], [3, all(9), 1, 1])
  const replace = step(g, free)
  replace.pending = { source: 'builders' }
  const changed = deterministic(replace, { ...free, building: 'academy' })
  assert.deepEqual([changed.ap, changed.stock, changed.buildings, changed.gross.food, changed.xp], [3, all(9), 1, 0, 2])
})

test('Upgrade uses the old capacity for payment and new capacity for income. Camp costs preserve bonus AP', () => {
  const g = setup()
  g.actions = 5
  g.players[0]!.resources = all(5)
  for (const tile of [94, 84]) {
    put(g, tile, 'wood', true)
    g.tiles[tile]!.building = { owner: 0, kind: 'sawmill' }
  }
  const upgrade = deterministic(g, { type: 'upgrade' })
  assert.deepEqual([upgrade.ap, upgrade.stock, upgrade.limit, upgrade.xp, upgrade.gain.wood], [2, all(0), 10, 6, 4])
  const p = g.players[0]!
  p.level = 2
  p.resources = all(10)
  const recruit = deterministic(g, { type: 'recruit' })
  assert.deepEqual([recruit.ap, recruit.units, recruit.stock], [2, 4, all(0)])
  const research = { type: 'research', pay: { food: 10, ore: 4, wood: 1 } } as const
  const result = deterministic(g, research)
  assert.deepEqual(result.stock, { food: 0, ore: 6, wood: 9 })
  assert.deepEqual([result.ap, result.xp, result.gain.wood, result.waste.wood], [2, 2, 1, 3])
  p.xp = 19
  const win = deterministic(g, research)
  assert.deepEqual([win.ap, win.xp], [0, 20])
})

test('Forced losses use the largest remaining stocks. Resource rewards stop at capacity', () => {
  for (const card of ['corrosion', 'detachment'] as const) {
    const g = drawBad(card)
    const a = { type: 'resource', resource: 'food' } as const
    g.players[0]!.resources = { food: 1, ore: 4, wood: 4 }
    assert.deepEqual(deterministic(g, a).stock, { food: 0, ore: 2, wood: 4 })
    g.players[0]!.resources = { food: 0, ore: 1, wood: 1 }
    assert.deepEqual(deterministic(g, a).stock, all(0))
  }
  const favor = drawGood('favor', g => {
    g.players[0]!.resources.wood = 4
    place(g, 1, 84, 'wood')
  })
  const chosen = deterministic(favor, { type: 'resource', resource: 'wood' })
  assert.deepEqual([chosen.stock.wood, chosen.gross.wood, chosen.gain.wood, chosen.waste.wood], [5, 1, 0, 1])
})

test('Swaps, trade, healing and dreams affect the selected stocks and counters without spending actions', () => {
  const swap = drawBad('distortion')
  swap.players[0]!.resources = { food: 0, ore: 4, wood: 3 }
  assert.deepEqual(deterministic(swap, { type: 'swap', from: 'food', to: 'ore' }).stock, { food: 4, ore: 0, wood: 3 })
  const trade = drawGood('invention')
  const bought = deterministic(trade, { type: 'convert', from: 'ore', to: 'food', amount: 2 })
  assert.deepEqual(bought.stock, { food: 5, ore: 1, wood: 3 })
  assert.deepEqual(deterministic(trade, { type: 'pass' }), forecast(trade))
  const heal = drawGood('arrival', g => {
    g.players[0]!.fallen = 1
    g.players[0]!.units.pop()
  })
  assert.deepEqual(deterministic(heal, { type: 'heal' }), { ...forecast(heal), units: 3 })
  const dream = drawGood('dream', g => { g.players[0]!.resources = all(5) })
  assert.deepEqual(deterministic(dream, { type: 'dream' }), { ...forecast(dream), stock: all(0), xp: 2 })
})

test('Idols show the exact fee or certain death. Dice, XP rolls and the next card stay unknown', () => {
  const g = setup({ faction: 'warriors' })
  place(g, 0, 43, 'ore')
  const a = { type: 'move', unit: unit(g).id, to: 33 } as const
  const p = g.players[0]!
  p.resources = { food: 4, ore: 3, wood: 5 }
  chooseDecay(g, 'blight')
  const unfunded = forecast(guarded(g), a)
  assert.deepEqual([unfunded.stock, unfunded.units, unfunded.gross, unfunded.ap], [p.resources, 2, all(0), 2])
  p.resources = all(5)
  const funded = forecast(guarded(g), a)
  assert.deepEqual([funded.stock, funded.units, funded.gross, funded.xp, funded.idols], [all(1), 3, all(0), 0, 0])
  p.level = 3
  p.diaries = 4
  p.idols = 2
  const sure = forecast(guarded(g), a)
  assert.deepEqual([sure.idols, sure.ap, sure.xp], [3, 0, 0])
  g.tiles[33]!.spent = true
  const released = deterministic(g, a)
  assert.deepEqual([released.stock, released.idols, released.ap], [all(5), 2, 2])
  const classic = setup()
  place(classic, 0, 43, 'empty')
  classic.players[0]!.resources = all(5)
  assert.deepEqual(forecast(guarded(classic), a).stock, all(0))
  classic.players[0]!.units.length = 1
  classic.players[0]!.resources = all(4)
  const last = forecast(guarded(classic), a)
  assert.deepEqual([last.units, last.ap, last.stock], [0, 0, all(4)])
})

test('Peeking or casting reveals no card. Expedite shows only the known reward at the selected site', () => {
  const peek = drawGood('patience')
  for (const a of legalActions(peek)) assert.deepEqual(forecast(guarded(peek), a), forecast(peek))
  const gift = setup({ faction: 'warriors' })
  chooseBlessing(gift, 'devotion')
  gift.actions = 0
  assert.deepEqual(forecast(guarded(gift), { type: 'spell' }), forecast(gift))
  const g = setup({ faction: 'explorers' })
  place(g, 0, 94, 'fertility')
  place(g, 1, 84, 'ruins')
  place(g, 2, 85, 'magic')
  for (const u of g.players[0]!.units) u.wait = 1
  g.players[0]!.resources = { food: 4, wood: 5, ore: 0 }
  chooseBlessing(g, 'welcome')
  assert.deepEqual(deterministic(g, { type: 'spell' }), forecast(g))
  const pending = step(g, { type: 'spell' })
  const expedite = (n: number) => ({ type: 'expedite', unit: unit(pending, n).id } as const)
  assert.deepEqual(deterministic(pending, expedite(0)).stock, { food: 5, wood: 5, ore: 1 })
  assert.deepEqual(deterministic(pending, expedite(1)), { ...forecast(pending), xp: 2 })
  assert.deepEqual(forecast(guarded(pending), expedite(2)), forecast(pending))
})

test('A pending decay stops a move preview before entry. Resolving a choice never consumes the queued entry', () => {
  const g = setup()
  place(g, 0, 94, 'ruins')
  unit(g).wait = 2
  put(g, 84, 'wood', true)
  chooseDecay(g, 'corrosion')
  const move = { type: 'move', unit: unit(g).id, to: 84 } as const
  assert.deepEqual(forecast(guarded(g), move), { ...forecast(g), ap: 2 })
  const pending = step(g, move)
  assert.equal(pending.queue[0]?.type, 'enter')
  const choice = { type: 'resource', resource: 'ore' } as const
  const result = forecast(guarded(pending), choice)
  assert.deepEqual(result, { ...forecast(pending), stock: { food: 3, ore: 0, wood: 3 } })
  assert.equal(forecast(step(pending, choice)).gross.wood, 1)
})
