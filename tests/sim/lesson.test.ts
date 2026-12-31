import assert from 'node:assert/strict'
import {after, test} from 'node:test'
import {
  botAction, income, legalActions, newGame, step, visibleKind, type Action, type Game,
} from '../../src/sim/index'

// The preferences module checks reduced motion on import. The artwork helper
// only needs a base URL to build the completion dialog's image sources.
Object.assign(globalThis, {
  matchMedia: () => ({matches: false}), window: {}, document: {baseURI: 'http://localhost/'},
})
after(() => {
  for (const key of ['matchMedia', 'window', 'document']) Reflect.deleteProperty(globalThis, key)
})
const {accepts, instruction, lessonOptions, lessonHint, lessonComplete} = await import('../../src/lesson')
const {prefs} = await import('../../src/state')

const move = (unit: number, to: number): Action => ({type: 'move', unit, to})
const end: Action = {type: 'end'}
const farm: Action = {type: 'build', tile: 84, building: 'farm'}
const key = (action: Action) => JSON.stringify(action)

// Enumerate independently of the lesson. The explorer on E10 takes one step.
// Either other explorer takes two, in order, interleaved with the single step.
function paths(g: Game): Action[][] {
  const ids = g.players[0].units.map(u => u.id)
  const result: Action[][] = []
  for (const scout of ids) for (const second of ids) {
    if (scout === second) continue
    const opening = [move(scout, 94), move(scout, 84), move(second, 94), end, farm, end]
    for (const partner of ids) {
      if (partner === second) continue
      for (const [left, right] of [[93, 95], [95, 93]]) {
        const one = move(second, left)
        const via = move(partner, 94)
        const two = move(partner, right)
        for (const order of [[one, via, two], [via, one, two], [via, two, one]]) {
          result.push([...opening, ...order, end])
        }
      }
    }
  }
  return result
}

function playMira(g: Game): Game {
  for (let n = 0; g.active !== 0; ++n) {
    assert.ok(n < 20, 'Mira finishes her turn')
    const hint = instruction(g, g.players[0].units[0].id)
    assert.deepEqual([hint.targets, hint.units, hint.moves], [[], [], []])
    assert.ok(legalActions(g).every(a => !accepts(hint, a)))
    g = step(g, botAction(g))
  }
  return g
}

function checkChoices(g: Game, wanted: Action[]) {
  const ids = g.players[0].units.map(u => u.id)
  const legal = legalActions(g)
  for (const id of ids) {
    const hint = instruction(g, id)
    const own = wanted.filter(a => a.type !== 'move' || a.unit === id)
    assert.deepEqual([...hint.units].sort(), [...ids].sort())
    assert.deepEqual(legal.filter(a => accepts(hint, a)).map(key).sort(), own.map(key).sort())
    assert.deepEqual([...hint.moves].sort(), own.flatMap(a => a.type === 'move' ? [a.to] : []).sort())
    assert.ok(hint.title && hint.text)
    if (!own.length) {
      const helpers = wanted.flatMap(a => a.type === 'move' ? ['unit-' + a.unit] : [])
      assert.deepEqual([...hint.targets].sort(), [...new Set(helpers)].sort())
      assert.ok(hint.targets.length, 'At least one highlighted explorer can continue')
    } else if (own[0].type === 'move') {
      assert.deepEqual(hint.targets, [])
    } else {
      assert.deepEqual(hint.targets, [own[0].type])
      assert.equal(hint.command, own[0].type)
    }
    assert.equal(accepts(hint, {type: 'build', building: 'farm', tile: 94}), false)
    assert.equal(accepts(hint, {type: 'build', building: 'mine', tile: 84}), false)
    assert.equal(accepts(hint, {type: 'spell'}), false)
    if (g.round === 3) assert.doesNotMatch(hint.title + hint.text, /[DF]10/)
  }
}

test('Every selection and prefix on all 72 Coral-925 routes has exactly the viable choices', () => {
  const start = newGame(lessonOptions)
  assert.equal(start.seed, 'Coral-925')
  const outcomes = paths(start)
  assert.equal(new Set(outcomes.map(route => JSON.stringify(route))).size, 72)
  let finished = 0
  function visit(g: Game, remaining: Action[][]) {
    assert.equal(g.active, 0)
    assert.equal(g.winner, null)
    assert.equal(g.pending, null)
    if (g.round === 4) {
      assert.ok(remaining.every(route => !route.length))
      assert.deepEqual(income(g, 0), {food: 2, wood: 1, ore: 1})
      assert.deepEqual(g.players[0].resources, {food: 5, wood: 1, ore: 1})
      assert.deepEqual(g.tiles[84].building, {owner: 0, kind: 'farm'})
      assert.equal(g.actions, 3)
      ++finished
      return
    }
    if (g.round === 1 && g.actions === 0) assert.equal(income(g, 0).food, 1)
    if (g.round === 2 && g.actions === 3) assert.equal(g.players[0].resources.food, 4)
    if (g.round === 3 && g.actions === 3) {
      assert.deepEqual(g.players[0].resources, {food: 5, wood: 0, ore: 0})
      assert.equal(income(g, 0).food, 2)
      for (const tile of [93, 95]) assert.equal(visibleKind(g, tile), null)
    }
    const choices = new Map(remaining.map(([a]) => [key(a), a]))
    checkChoices(g, [...choices.values()])
    for (const [id, action] of choices) {
      const branch = remaining.filter(([a]) => key(a) === id).map(route => route.slice(1))
      visit(playMira(step(g, action)), branch)
    }
  }
  visit(start, outcomes)
  assert.equal(finished, 72)
})

test('Both languages show actual capped income, storage, next goal and save warning', () => {
  for (const language of ['ru', 'en'] as const) {
    prefs.language = language
    let g = newGame(lessonOptions)
    const hint = lessonHint(g, g.players[0].units[0].id)
    assert.match(hint, /class="lesson hud-plate" role="status"/)
    assert.match(hint, language === 'ru' ? /3 действия на всех/ : /3 shared actions/)
    for (const a of paths(g)[0]) g = playMira(step(g, a))
    const panel = lessonComplete(g, true)
    const receipt = panel.match(/<div class="lesson-yield">(.*?)<\/div>/)?.[1] ?? ''
    assert.doesNotMatch(receipt, /food\.svg|\+0/)
    assert.match(receipt, /ore\.svg"[^>]*>\+1.*wood\.svg"[^>]*>\+1/)
    assert.match(panel, language === 'ru' ? /Склад еды полон/ : /Food storage is full/)
    assert.match(panel, language === 'ru' ? /\+6 опыта/ : /\+6 XP/)
    const warning = language === 'ru' ? /заменит сохранение/ : /replaces your save/
    assert.match(panel, warning)
    assert.doesNotMatch(lessonComplete(g, false), warning)
    assert.match(panel, /data-act="keep"/)
    assert.match(panel, /data-act="quit"/)
  }
})
