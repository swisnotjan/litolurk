import assert from 'node:assert/strict'
import {test} from 'node:test'
import {legalActions,step,all,type Game,type Faction} from '../../src/sim'
import {queuedBattle,possibleRifts} from '../../src/forecast'
import {setup,place,unit,chooseDecay} from './fixture'

function pending(faction:Faction|null=null,damage:'distortion'|'corrosion'|'detachment'='corrosion'){
  const g=setup({faction})
  place(g,0,43,'magic');unit(g).wait=1
  const p=g.players[0]
  p.level=2;p.resources={food:5,ore:5,wood:8}
  chooseDecay(g,damage)
  const pending=step(g,{type:'move',unit:unit(g).id,to:33})
  assert.equal(pending.pending?.source,damage)
  return pending
}
function compare(g:Game){
  for(const a of legalActions(g)){
    const before=structuredClone(g)
    const preview=queuedBattle(g,a)!
    assert.deepEqual(g,before)
    const after=step(g,a)
    const event=after.log.find(e=>e.id>=g.nextEvent&&e.type==='idol')!
    assert.equal(preview.tile,event.tile)
    assert.equal(preview.funded,event.dice!.length===2)
    assert.equal(preview.last,g.players[0].units.length===1)
  }
}
test('a decay on the way to an idol can determine whether a roll is possible',()=>{
  const g=pending()
  assert.deepEqual(legalActions(g).map(a=>queuedBattle(g,a)?.funded),[false,false,true])
  for(const f of [null,'warriors','explorers'] as const)for(const d of ['distortion','corrosion','detachment'] as const){
    const game=pending(f,d)
    for(const stock of [all(5),{food:4,ore:7,wood:5},all(10),{food:1,ore:2,wood:0},{food:5,ore:5,wood:8}]){
      game.players[0].resources=stock
      compare(game)
      const last=structuredClone(game);last.players[0].units.length=1
      compare(last)
    }
  }
})
test('queued cost does not leak hidden kinds, random data, canceled moves or inactive enemies',()=>{
  const g=pending()
  g.tiles[33].spent=true;assert.equal(queuedBattle(g),undefined);g.tiles[33].spent=false
  unit(g).pos=100;assert.equal(queuedBattle(g),undefined)
  unit(g).pos=43;g.active=1;assert.equal(queuedBattle(g),undefined);g.active=0
  for(const key of ['seed','rng','decays','blessings'])Object.defineProperty(g,key,{get(){throw Error(key)}})
  assert.equal(queuedBattle(g)?.tile,33)
  g.tiles[33].open=false
  Object.defineProperty(g.tiles[33],'kind',{get(){throw Error('Hidden kind')}})
  assert.equal(queuedBattle(g),undefined)
})

test('unseen danger knows only the public landing rule and revealed rifts',()=>{
  const g=setup()
  const rifts=g.tiles.flatMap((t,i)=>t.kind==='rift'?[i]:[])
  const normal=g.tiles.findIndex((t,i)=>t.kind==='food'&&!g.players.some(p=>p.gate===i))
  for(const p of g.players)assert.equal(possibleRifts(g,p.gate),0)
  assert.equal(possibleRifts(g,normal),2)
  assert.equal(possibleRifts(g,rifts[0]),2)
  g.players[1].peeks=[rifts[0]]
  assert.equal(possibleRifts(g,normal),2)
  g.players[0].peeks=[rifts[0]]
  assert.equal(possibleRifts(g,rifts[0]),0)
  assert.equal(possibleRifts(g,normal),1)
  g.tiles[rifts[1]].open=true
  assert.equal(possibleRifts(g,normal),0)
  for(const [i,t] of g.tiles.entries())if(!t.open&&!g.players[0].peeks.includes(i))
    Object.defineProperty(t,'kind',{get(){throw Error('Hidden read')}})
  assert.equal(possibleRifts(g,normal),0)
})

