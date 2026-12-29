import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openSlot} from '../../src/reload'
import {newGame,step} from '../../src/sim'
import {pack} from '../../src/timeline'
import {setup,place,roll} from './fixture'

test('another tab or a newer game always outranks a private reload snapshot',()=>{
  const latest=newGame({seed:'current'})
  const game=pack(latest)
  const previous={game:pack(newGame({seed:'old'})),view:'old view'}
  assert.deepEqual(openSlot({game,view:null},previous),{game:latest,resume:null,view:null,temporary:false})
  assert.equal(openSlot({game,view:'live'},previous)?.view,'live')
  assert.equal(openSlot({game,view:null},{game,view:'matched'})?.view,'matched')
})

test('temporary saves survive a missing or incomplete record and are always validated',()=>{
  const latest=newGame({seed:'temporary'})
  const ok={game:pack(latest),view:'selection'}
  const bad={game:'{"version":1',view:'obsolete'}
  for(const entry of [bad,null])assert.deepEqual(openSlot(entry,ok),{game:latest,resume:null,view:'selection',temporary:true})
  assert.throws(()=>openSlot(null,bad))
  assert.throws(()=>openSlot(bad,bad))
  assert.equal(openSlot(null,null),null)
})

test('a finished match cannot be resurrected by an older reload copy',()=>{
  const g=setup()
  place(g,0,43,'empty')
  g.players[0]!.units.length=1
  g.players[0]!.fallen=2
  roll(g,1,1)
  const finished=step(g,{type:'move',unit:1,to:33})
  assert.equal(finished.winner,1)
  assert.equal(openSlot({game:pack(finished),view:null},{game:pack(g),view:'stale'}),null)
})

test('reloading a committed decision keeps the complete presentation cursor',()=>{
  const g=newGame({seed:'resume-initiative'})
  const resume={type:'opening' as const,index:0,settled:true}
  assert.deepEqual(openSlot(null,{game:pack(g,resume),view:null}),{game:g,resume,view:null,temporary:true})
})
