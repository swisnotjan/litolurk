import {test} from 'node:test'
import assert from 'node:assert/strict'
import {CastClock} from '../../src/render/cast-clock'

test('all eight opening dice share time and one long frame cannot finish a roll',()=>{
  const t=new CastClock()
  assert.equal(t.frame(120),0)
  for(const ms of [125,163,166,182,193,210]){
    for(let i=0;i<9;i++)assert.equal(t.frame(ms),ms-120)
  }
  assert.equal(t.frame(5_210),180)
  assert.equal(t.frame(5_210),180)
  assert.equal(t.frame(5_211),181)
})

test('covered time, a frozen tab and frame callbacks before the last paint add no extra motion',()=>{
  const t=new CastClock()
  t.frame(0);t.frame(70)
  t.hold()
  assert.equal(t.frame(30_000),70)
  assert.equal(t.frame(30_005),75)
  assert.equal(t.frame(30_002),75)
  assert.equal(t.frame(30_010),80)
  t.reset()
  assert.equal(t.elapsed,0)
  assert.equal(t.frame(60_000),0)
})
