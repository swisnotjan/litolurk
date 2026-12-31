import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {all,botAction,cap,legalActions,loadGame,RESOURCES,saveGame,step,type Action,type Game} from '../../src/sim'
import {pack,sequence,unpack} from '../../src/timeline'
import {pendingHistory} from '../../src/activity'
import {chooseBlessing,chooseDecay,drawBad,drawGood,place,put,roll,setup,unit} from './fixture'

Object.assign(globalThis,{matchMedia:()=>({matches:false}),window:{},document:{baseURI:'http://localhost/'}})
after(()=>{for(const key of ['window','matchMedia','document'])Reflect.deleteProperty(globalThis,key)})
const {eventGroup}=await import('../../src/actions')
const {prefs}=await import('../../src/state')

const pass={type:'pass'} as const
const end={type:'end'} as const
const render=(g:Game,planning=false)=>eventGroup(g,pendingHistory(g.log,g.pending?.source),-1,-1,undefined,planning)
const plain=(html:string)=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()
const buttons=(html:string)=>Array.from(html.matchAll(/data-act="apply-(\d+)"/g),m=>Number(m[1]))

function replay(g:Game,request:Action){
  const run=sequence(g,request)
  for(const [index] of run.beats.entries())for(const settled of [false,true]){
    const resume={type:'turn' as const,index,settled,request}
    const restored=unpack(pack(g,resume))
    assert.deepEqual(restored.resume,resume)
    assert.ok(restored.resume?.type==='turn')
    assert.deepEqual(sequence(restored.game,restored.resume.request),run)
  }
  return run.final
}

test('a full warehouse cannot force a blessing to spend 15 supplies, and every previous Dream action still works',()=>{
  for(const level of [1,2,3] as const){
    const initial=drawGood('dream',g=>{
      g.players[0].level=level
      g.players[0].resources=all(cap(g.players[0]))
    })
    const g=loadGame(saveGame(initial))
    assert.deepEqual(legalActions(g),[{type:'dream'},pass])
    assert.deepEqual(buttons(render(g)),[0,1])
    for(const mode of ['easy','normal','hard'] as const)assert.deepEqual(botAction(g,mode),{type:'dream'})
    assert.deepEqual(replay(g,pass),{...g,pending:null})
    const paid=replay(g,{type:'dream'})
    assert.deepEqual(paid.players[0].resources,all(5*level-5))
    assert.equal(paid.players[0].xp,2)
    g.players[0].resources.food--
    assert.deepEqual(legalActions(g),[...(level>1?[{type:'dream'}]:[]),{type:'resource',resource:'food'}])
    assert.throws(()=>step(g,pass))
  }
})

test('a locked XP exchange distinguishes scarce resources and an affordable one shows the capped reward',()=>{
  const short=drawGood('dream',g=>{g.players[0].resources={food:5,ore:3,wood:4}})
  const ready=drawGood('dream',g=>{g.players[0].resources=all(5);g.players[0].xp=19})
  for(const lang of ['ru','en'] as const){
    prefs.language=lang
    const locked=render(short),available=render(ready)
    assert.match(locked,/dream-deal locked/)
    assert.equal(locked.match(/class="res short"/g)?.length,2)
    assert.match(locked,/Не хватает запасов|Not enough supplies/)
    assert.equal(buttons(locked).length,2)
    assert.doesNotMatch(available,/dream-deal locked/)
    assert.equal(plain(available).match(/−5/g)?.length,3)
    assert.match(plain(available),/\+1/)
    assert.equal(step(ready,{type:'dream'}).winner,0)
  }
  prefs.language='ru'
})

test('only a replacement-only Composition offers to preserve a building, and no new pass leaks into a spell',()=>{
  const g=drawGood('composition',g=>{
    put(g,62,'empty',true)
    g.tiles[62].building={owner:0,kind:'farm'}
  })
  const changes=legalActions(g)
  assert.deepEqual(changes.map(a=>a.type==='freeBuild'?a.building:a.type),['mine','sawmill','academy','pass'])
  assert.deepEqual(buttons(render(g)),[3])
  assert.match(render(g),/data-act="free"/)
  assert.deepEqual(replay(g,pass),{...g,pending:null})
  const rebuilt=replay(g,changes[2]!)
  assert.equal(rebuilt.tiles[62].building?.kind,'academy')
  assert.equal(rebuilt.players[0].xp,2)
  for(const mode of ['easy','normal','hard'] as const)assert.equal(botAction(g,mode).type,'freeBuild')
  const occupied=structuredClone(g)
  occupied.pending={source:'builders'}
  assert.deepEqual(legalActions(occupied),changes.slice(0,-1))
  assert.throws(()=>step(occupied,pass))
  place(g,1,84,'empty')
  assert.ok(legalActions(g).some(a=>a.type==='freeBuild'&&a.tile===84))
  assert.throws(()=>step(g,pass))
  const impossible=drawGood('composition')
  assert.equal(impossible.pending,null)
})

test('declining a full-warehouse gift or forced replacement resolves a queued second countdown exactly once',()=>{
  for(const kind of ['dream','composition'] as const){
    const g=setup()
    place(g,0,84,'magic')
    place(g,1,85,'ruins')
    unit(g,0).wait=unit(g,1).wait=1
    g.players[0].resources=all(5)
    put(g,62,'empty',true)
    g.tiles[62].building={owner:0,kind:'farm'}
    roll(g,6,6)
    chooseBlessing(g,kind)
    const previous=step(g,end)
    const pending=replay(previous,end)
    assert.equal(pending.pending?.source,kind)
    assert.equal(pending.queue.length,1)
    const after=replay(loadGame(saveGame(pending)),pass)
    assert.equal(after.queue.length,0)
    assert.equal(after.pending,null)
    assert.equal(after.actions,3)
    assert.equal(after.players[0].xp,2)
    assert.deepEqual(after.players[0].resources,all(5))
    assert.deepEqual(after.tiles[62].building,g.tiles[62].building)
    assert.deepEqual(after.log.filter(e=>e.type==='check').map(e=>e.kind),['magic','ruins'])
  }
})

test('a swap offers exactly one button for each distinct outcome while preserving the original actions',()=>{
  const g=drawBad('distortion')
  for(let food=0;food<=5;food++)for(let ore=0;ore<=5;ore++)for(let wood=0;wood<=5;wood++){
    g.players[0].resources={food,ore,wood}
    const actions=legalActions(g)
    assert.equal(actions.length,3)
    const outcomes=actions.map(a=>JSON.stringify(step(g,a).players[0].resources))
    const html=render(g)
    assert.deepEqual(buttons(html).map(i=>outcomes[i]),[...new Set(outcomes)])
    if(food===ore&&ore===wood)assert.doesNotMatch(html,/exchange-choice/)
  }
})

test('an unchanged swap still shows the pending idol risk and actually finishes the interrupted move',()=>{
  for(const each of [3,5]){
    const g=setup()
    g.players[0].resources=all(each)
    place(g,0,43,'magic');unit(g).wait=1
    chooseDecay(g,'distortion')
    const pending=step(g,{type:'move',unit:unit(g).id,to:33})
    const html=render(pending)
    assert.equal(html.includes('queued-fight lack'),each<5)
    assert.deepEqual(buttons(html),[0])
    const after=replay(pending,legalActions(pending)[0]!)
    const battles=after.log.filter(e=>e.type==='idol')
    assert.equal(battles.length,1)
    assert.equal(battles[0]!.dice!.length,each===5?2:0)
  }
})

test('a spell preview can be cancelled, and the same pending spell stays mandatory on a resumed game',()=>{
  for(const faction of ['explorers','merchants'] as const){
    const g=setup({faction})
    if(faction==='explorers'){
      place(g,0,84,'fertility')
      unit(g).wait=2
      g.players[0].resources=all(5)
    }
    const projection=step(g,{type:'spell'})
    for(const lang of ['ru','en'] as const){
      prefs.language=lang
      const preview=render(projection,true)
      assert.match(preview,/data-act="close"/)
      assert.doesNotMatch(render(loadGame(saveGame(projection))),/data-act="close"/)
      const content=plain(preview)
      if(faction==='explorers'){
        assert.match(content,/Склад полон|Storage full/)
        assert.doesNotMatch(content,/\+0/)
      }else{
        assert.match(content,/До 5|Up to 5/)
        assert.match(preview,/class="trade-amount" hidden/)
      }
    }
    assert.equal(g.players[0].spellUsed,false)
  }
  prefs.language='ru'
})

test('near capacity every gift row shows the exact increase and never promises the uncapped amount',()=>{
  for(const card of ['favor','arrival','dream'] as const){
    const g=drawGood(card,s=>{s.players[0].resources={food:5,ore:4,wood:4}})
    const options=legalActions(g)
    for(const language of ['ru','en'] as const){
      prefs.language=language
      const html=render(g)
      assert.match(plain(html),/Взять до |Take up to /)
      const entries=[...html.matchAll(/<button data-act="apply-(\d+)" class="effect-option res-option gift[^]*?<\/button>/g)]
      assert.equal(entries.length,2)
      for(const [button,i] of entries){
        const action=options[+i]!
        const result=step(g,action).players[0].resources
        const delta=RESOURCES.reduce((n,r)=>n+result[r]-g.players[0].resources[r],0)
        assert.ok(plain(button).includes('+'+delta))
      }
    }
  }
  prefs.language='ru'
})
