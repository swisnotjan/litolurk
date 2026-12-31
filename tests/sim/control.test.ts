import {test} from 'node:test'
import assert from 'node:assert/strict'
import {all,legalActions,newGame,step,type Game} from '../../src/sim'
import {sequence} from '../../src/timeline'
import {islandOptions,reversible,tileIntent,type Step} from '../../src/control'

function start(){
  return newGame({seed:'Coral-925',players:2,side:'south',offset:4,first:0,faction:'explorers'})
}
const stepTo=(unit:number,to:number):Step=>({type:'move',unit,to})

test('Selection, shared cells, safe clicks and touch income preview use the same positions',()=>{
  let g=start()
  const [a,b,c]=g.players[0].units.map(u=>u.id)
  assert.equal(tileIntent(g,a,100).what,'inspect')
  assert.equal(tileIntent(g,a,2).what,'unreachable')
  g=step(g,stepTo(a,94))
  assert.deepEqual(tileIntent(g,b,94),{what:'select',id:a})
  assert.equal(tileIntent(g,b,94,stepTo(b,94)).what,'inspect')
  assert.equal(tileIntent(g,a,100,stepTo(a,100)).what,'inspect')
  g=step(g,stepTo(a,84))
  assert.equal(tileIntent(g,a,94,stepTo(a,94),false).what,'move')
  assert.equal(tileIntent(g,a,94,stepTo(a,94),true).what,'inspect')
  g=step(g,stepTo(b,94))
  assert.deepEqual(tileIntent(g,a,100),{what:'select',id:c})
  assert.equal(tileIntent(g,a,84).what,'inspect')
  assert.equal(tileIntent(g,c,94,stepTo(c,94)).what,'inspect')
})
test('Safe orders can be restored exactly, but the first discovery can never be undone',()=>{
  const g=start()
  const id=g.players[0].units[0].id
  const visit=sequence(g,stepTo(id,94))
  assert.equal(visit.final.rng,g.rng)
  assert.equal(reversible(visit),false,'even an empty clearing is information')
  const goBack=sequence(visit.final,stepTo(id,100))
  assert.equal(reversible(goBack),true)
  const again=sequence(goBack.final,stepTo(id,94))
  assert.equal(reversible(again),true)
  assert.deepEqual(again.previous,goBack.final)
  assert.deepEqual(goBack.previous,visit.final)
  assert.deepEqual(start(),g)
  assert.equal(reversible(sequence(again.final,{type:'end'})),false)
  const privateTile=start()
  privateTile.players[0].peeks=[94]
  assert.equal(reversible(sequence(privateTile,stepTo(id,94))),false)
})
function rich():Game{
  const g=start()
  const p=g.players[0]
  p.level=2;p.resources=all(10)
  p.units[0].pos=94;g.tiles[94].open=true
  const buildings=['farm','sawmill','mine','academy'] as const
  g.tiles.filter((t,i)=>i!==94&&t.kind==='empty').slice(0,4).forEach((t,index)=>{
    t.open=true;t.building={kind:buildings[index],owner:0}
  })
  return g
}
test('Only ordinary camp orders before victory are reversible',()=>{
  for(const type of ['upgrade','recruit','build','research'] as const){
    const g=rich()
    const a=legalActions(g).find(a=>a.type===type)
    assert.ok(a,type)
    assert.equal(reversible(sequence(g,a)),true,type)
    if(type==='research'||type==='upgrade'){
      g.players[0].xp=19
      assert.equal(reversible(sequence(g,a)),false)
    }
  }
})
test('No trade, draw, roll or automatic resolution can cross the undo boundary',()=>{
  let visited=0
  for(const k of ['empty','rift','village','ruins','spirit','cache','lightning','idol'] as const){
    const g=start()
    g.players[0].units[0].pos=94
    g.players[0].resources=all(k==='idol'?5:3)
    g.blessings.fill('invention')
    g.tiles[94].open=true
    const t=g.tiles[84]
    t.kind=k;t.open=k==='idol';t.spent=false
    const before=sequence(g,stepTo(g.players[0].units[0].id,84))
    assert.equal(reversible(before),false,k)
    if(before.final.pending){
      for(const a of legalActions(before.final)){
        assert.equal(reversible(sequence(before.final,a)),false)
        visited++
      }
    }
  }
  assert.ok(visited)
})
test('Replay reconstructs the original island and turn order from a played position, even on a corner',()=>{
  for(const side of ['east','west','south','north'] as const)for(const players of [2,3,4] as const)
  for(const offset of [0,4,9])for(const faction of [null,'merchants'] as const){
    const firstGame=newGame({seed:'coast-7',side,offset,players,faction,difficulty:'hard'})
    const g=step(firstGame,{type:'end'})
    const again=newGame(islandOptions(g,true))
    assert.deepEqual(again.tiles,firstGame.tiles)
    assert.deepEqual(again.players,firstGame.players)
    assert.deepEqual(again.blessings,firstGame.blessings)
    assert.deepEqual(again.decays,firstGame.decays)
    assert.equal(again.first,firstGame.first)
    assert.equal(again.rng,firstGame.rng)
    assert.equal(again.difficulty,firstGame.difficulty)
    assert.equal(again.active,again.first)
    assert.equal(again.round,1)
    g.winner=0;g.players[0].xp=20
    const next=islandOptions(g,false)
    assert.equal(next.first,1)
    assert.equal(next.seed,undefined)
  }
})
