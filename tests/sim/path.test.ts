import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newGame,step,legalActions,saveGame,loadGame,type Game,type TileKind} from '../../src/sim'
import {march,pathTo} from '../../src/path'
import {stepDirections} from '../../src/render/types'

function map(){
  const g=newGame({first:0,seed:'hike'})
  for(const [i,t] of g.tiles.entries()){
    if(t.kind==='idol')continue
    t.kind='empty';t.open=[94,84,85,95].includes(i)
  }
  g.tiles[85].kind='food'
  return g
}
test('A walk pays for each step, including the gate. It can be restored or taken back as one order',()=>{
  const g=map(),original=structuredClone(g)
  const order=march(g,1,85)!
  assert.deepEqual(order.trail,[94,84,85])
  assert.deepEqual(order.beats.map(b=>b.after.actions),[2,1,0])
  assert.deepEqual(order.beats.map(b=>b.events.map(e=>e.tile)),[[94],[84],[85]])
  assert.equal(order.final.rng,g.rng)
  assert.equal(order.final.players[0].units[0].pos,85)
  assert.deepEqual(order.final,order.trail.reduce((s,to)=>step(s,{type:'move',unit:1,to}),g))
  assert.equal(order.previous,g)
  assert.deepEqual(order.previous,original)
  const arrows=stepDirections(g,{selected:1,active:true,pointing:85,next:order.trail,trail:true,station:'inspect',peeking:false})
  assert.deepEqual([...arrows],[[94,{dx:0,dz:-1}],[84,{dx:0,dz:-1}],[85,{dx:1,dz:0}]])
  assert.equal(pathTo(g,1,94),undefined)
  assert.equal(pathTo(g,1,100),undefined)
  g.actions=2
  assert.equal(march(g,1,85),undefined)
  assert.deepEqual(pathTo(g,1,84),[94,84])
})
test('The path cannot expose a hidden or private tile, pay for combat or abandon a timed event',()=>{
  const g=map()
  g.tiles[95].open=false
  for(const kind of ['empty','rift','village','cache','obstacle','idol','wood'] as TileKind[]){
    Object.assign(g.tiles[84],{open:false,kind})
    for(const peek of [[],[84]]){
      g.players[0].peeks=peek
      assert.equal(pathTo(g,1,85),undefined)
      assert.equal(pathTo(g,1,84),undefined)
    }
  }
  g.players[0].peeks=[]
  g.tiles[84].open=true;g.tiles[84].kind='idol'
  assert.equal(march(g,1,85),undefined)
  g.tiles[84].spent=true
  assert.ok(march(g,1,85))
  const u=g.players[0].units[0]
  u.pos=94;u.wait=2;g.tiles[94].kind='ruins'
  assert.equal(march(g,1,85),undefined)
  u.wait=0;g.players[0].units[1].pos=84
  assert.ok(march(g,1,85),'other explorers can share a square')
  g.active=1;assert.equal(march(g,1,85),undefined)
  g.active=0;g.winner=1;assert.equal(march(g,1,85),undefined)
  g.winner=null;g.pending={source:'arrival',unit:1};assert.equal(march(g,1,85),undefined)
})
test('A known obstacle diverts a normal team, while explorers may cross it',()=>{
  const g=map()
  g.tiles[84].kind='obstacle'
  assert.deepEqual(pathTo(g,1,85),[94,95,85])
  g.players[0].faction='explorers'
  assert.deepEqual(pathTo(g,1,85),[94,84,85])
  g.players[0].units[0].pos=85
  assert.deepEqual(pathTo(g,1,100),[95,94,100])
})
test('Every offer on an actual explored map is equivalent to legal one-step moves',()=>{
  for(const faction of [null,'explorers','merchants','builders','warriors'] as const){
    const g:Game=newGame({first:0,seed:'crossing',faction})
    for(const t of g.tiles)if(t.kind!=='idol'){t.open=true;t.spent=!['empty','food','ore','wood','obstacle'].includes(t.kind)}
    g.actions=6
    let planned=0
    for(let to=0;to<100;to++){
      const route=march(g,1,to)
      if(!route)continue
      planned++
      let actual=g
      for(const tile of route.trail){
        const move=legalActions(actual).find(a=>a.type==='move'&&a.unit===1&&a.to===tile)
        assert.ok(move)
        actual=step(actual,move)
      }
      assert.equal(actual.rng,g.rng)
      assert.equal(actual.actions,g.actions-route.trail.length)
      assert.deepEqual(actual,route.final)
      assert.deepEqual(loadGame(saveGame(route.final)),route.final)
    }
    assert.ok(planned>=12)
  }
})
