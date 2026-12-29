import assert from 'node:assert/strict'
import {test} from 'node:test'
import {summarize,turns,pendingHistory} from '../../src/activity'
import {botAction,step,newGame,RESOURCES,all} from '../../src/sim'
import {setup,place,unit,put,chooseBlessing,chooseDecay,roll,walk} from './fixture'

test('turn summaries cover every public event exactly once, including opening ties and truncated logs',()=>{
  let records=0,events=0
  for(const players of [2,3,4] as const){
    let game=newGame({seed:players===2?'test-init-9':'ledger.'+players,players,faction:'explorers'})
    for(let i=0;i<500&&game.winner===null;i++){
      const before=game,request=botAction(game)
      game=step(game,request)
      const delta=game.log.filter(e=>e.id>=before.nextEvent)
      for(const p of game.players){
        const ally=before.players[p.id],s=summarize(delta.filter(e=>e.player===p.id))
        assert.equal(s.xp,p.xp-ally.xp)
        assert.equal(s.idols,p.idols-ally.idols)
        assert.equal(s.arrivals-s.dead,p.units.length-ally.units.length)
        for(const k of RESOURCES)assert.equal(s.net[k],p.resources[k]-ally.resources[k])
      }
      if(i%7!==0&&game.winner===null)continue
      for(const log of [game.log,game.log.slice(-33)]){
        const blocks=turns(log)
        assert.deepEqual(blocks.slice().reverse().flatMap(b=>b.events),log)
        for(const b of blocks){
          assert.ok(b.events.every(e=>(b.opening||e.player===b.player)&&e.round===b.round))
          assert.ok(b.events.every((e,n)=>n===0||!(e.type==='turn'||e.type==='skip')))
          ++records;events+=b.events.length
        }
      }
    }
  }
  assert.ok(records>100&&events>1000)
})
test('restoring a decision reattaches recent results without claiming a prior attack or reward',()=>{
  const g=setup()
  place(g,0,43,'empty')
  g.players[0].resources=all(5)
  chooseBlessing(g,'favor');roll(g,6,6,2)
  const hit=walk(g,33)
  assert.deepEqual(pendingHistory(hit.log,hit.pending!.source).map(e=>e.type),['idol','xp','blessing'])
  assert.deepEqual(pendingHistory(hit.log,'arrival'),[])
  put(g,44,'village');roll(g,2)
  const town=walk(g,44)
  assert.deepEqual(pendingHistory(town.log,'village').map(e=>e.type),['check'])
  chooseBlessing(g,'duplicity');chooseDecay(g,'distortion');roll(g,6)
  const nested=walk(g,44)
  assert.deepEqual(pendingHistory(nested.log,nested.pending!.source).map(e=>e.type),['check','blessing','decay'])
  place(g,0,43,'magic');unit(g).wait=1;chooseDecay(g,'corrosion')
  const transit=walk(g,33)
  assert.deepEqual(pendingHistory(transit.log,transit.pending!.source).map(e=>e.type),['decay'])
})
