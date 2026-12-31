import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {all,step,type Game,type Action} from '../../src/sim'
import {setup,unit,put,place,drawGood,chooseBlessing,roll} from './fixture'

Object.assign(globalThis,{matchMedia:()=>({matches:false}),window:{},document:{baseURI:'http://localhost/'}})
after(()=>{for(const key of ['window','matchMedia','document'])Reflect.deleteProperty(globalThis,key)})
const {recap,botDelay,awardSource}=await import('../../src/recap')
const {endPanel}=await import('../../src/hud')
const {prefs}=await import('../../src/state')
const done={type:'end'} as const
const research={type:'research',pay:all(5)} as const
const plain=(html:string)=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()
function funding(g:Game,id:number){g.players[id].resources=all(5)}

test('one visible recap per hand-off, no previous score after a quiet trip',()=>{
  const start=setup({first:1})
  funding(start,1)
  const bot=step(start,research)
  assert.equal(recap(bot),'')
  const human=step(bot,done)
  const html=recap(human)
  assert.match(html,/data-act="journal"/)
  assert.match(html,/aria-label="Мира · Исследование · Опыт \+2 · 2\/20/)
  assert.match(plain(html),/Исследование \+2 2\/20/)
  const next=step(human,done)
  assert.equal(recap(step(next,done)),'')
  assert.equal(recap(setup()),'')
})

test('recap crosses skipped turns and the round boundary once, grouping each rival',()=>{
  const g=setup({players:3})
  g.players[0].skip=1
  for(const id of [1,2]){
    g.players[id].level=2
    g.players[id].resources=all(10)
  }
  let next=step(g,done)
  for(let n=0;n<4;n++)next=step(step(next,research),done)
  assert.equal(next.round,3)
  const html=recap(next)
  assert.match(html,/data-rivals="2"/)
  assert.equal((plain(html).match(/\+4/g)||[]).length,2)
  assert.equal((html.match(/data-act="journal"/g)||[]).length,1)
  next=step(step(step(next,done),done),done)
  assert.equal(recap(next),'')
})

test('a rival score survives the mandatory choice at the start of our turn',()=>{
  const g=setup({first:1})
  funding(g,1)
  place(g,0,55,'village')
  unit(g).wait=1
  chooseBlessing(g,'favor')
  roll(g,5)
  const pending=step(step(g,research),done)
  assert.equal(pending.pending?.source,'favor')
  assert.equal(recap(pending),'')
  const back=step(pending,{type:'resource',resource:'wood'})
  assert.match(plain(recap(back)),/Исследование \+2 2\/20/)
  assert.equal(back.actions,3)
})

test('skipping the opponent’s turn names the affected team',()=>{
  const g=setup()
  g.players[1].skip=1
  const back=step(g,done)
  assert.equal(back.active,0)
  assert.match(plain(recap(back)),/Мира · Ход пропущен/)
  assert.equal(recap(step(step(back,done),done)),'')
})

test('important events use public history only, including when a rival has a private peek',()=>{
  const g=setup({first:1})
  const t=g.players[1].gate
  put(g,t,'empty',true)
  unit(g,0,1).pos=t
  const built=step(g,{type:'build',tile:t,building:'farm'})
  const human=step(built,done)
  const html=recap(human)
  assert.match(html,/Ферма/)
  const changed=structuredClone(human)
  changed.tiles.reverse()
  changed.players[1].peeks=[98]
  changed.blessings.reverse()
  changed.decays.reverse()
  changed.rng++
  assert.equal(recap(changed),html)
  assert.equal(recap({...changed,pending:{source:'patience',unit:1}}),'')
  assert.equal(recap({...changed,winner:1}),'')
})

test('a rival idol victory and casualty give distinct notices without exposing the next draw',()=>{
  function fight(win:boolean){
    const g=setup({first:1,faction:'explorers'})
    funding(g,1)
    put(g,43,'empty',true)
    const u=unit(g,0,1)
    u.pos=43
    roll(g,...(win?[6,6,3]:[1,1]))
    g.blessings.push('welcome')
    g.decays.push('blight')
    return step(step(g,{type:'move',unit:u.id,to:33}),done)
  }
  const victory=recap(fight(true))
  assert.match(victory,/Идолы \+1 · 1\/3 · Опыт \+3 · 3\/20/)
  assert.doesNotMatch(victory,/Приветствие/)
  const casualty=recap(fight(false))
  assert.match(plain(casualty),/Потери −1/)
  assert.doesNotMatch(casualty,/Порча/)
})

test('the winning source and capped score distinguish research, a dream, an upgrade, ruins and an academy',()=>{
  const researchGame=setup({first:1})
  funding(researchGame,1)
  researchGame.players[1].xp=19
  const dreamed=drawGood('dream',g=>{funding(g,0);g.players[0].xp=18})
  const upgraded=setup()
  for(const [i,tile] of [51,54].entries()){
    put(upgraded,tile,'empty',true)
    upgraded.tiles[tile].building={owner:0,kind:i?'farm':'mine'}
  }
  funding(upgraded,0);upgraded.players[0].xp=15
  const ruins=setup({first:1})
  place(ruins,0,55,'ruins')
  unit(ruins).wait=1;ruins.players[0].xp=18
  roll(ruins,4)
  const academy=setup()
  place(academy,0,51,'empty')
  funding(academy,0);academy.players[0].xp=18
  const samples:[Game,Action,string,string,number][]=[
    [researchGame,research,'Исследование','Research',19],
    [dreamed,{type:'dream'},'Мечтание','Reverie',18],
    [upgraded,{type:'upgrade'},'Улучшение лагеря','Camp upgrade',15],
    [ruins,done,'Руины','Ruins',18],
    [academy,{type:'build',tile:51,building:'academy'},'Академия','Academy',18]
  ]
  for(const [source,action,ru,en,before] of samples){
    const g=step(source,action)
    assert.equal(g.reason,'xp')
    for(const lang of ['ru','en'] as const){
      prefs.language=lang
      const name=lang==='ru'?ru:en
      assert.equal(awardSource(g.log,g.log.length-2)?.name,name)
      const html=endPanel(g)
      assert.ok(plain(html).includes(name+' '+before+' 20'))
      assert.match(html,/data-goal="xp"/)
      assert.match(html,/data-act="rematch"/)
    }
  }
  prefs.language='ru'
})

test('explorer spell and idol victories show the real cause without losing settled dice',()=>{
  const g=setup({faction:'explorers'})
  place(g,0,55,'ruins')
  unit(g).wait=1
  g.players[0].xp=19
  const spell=step(step(g,{type:'spell'}),{type:'expedite',unit:unit(g).id})
  assert.match(plain(endPanel(spell)),/Руины 19 20/)
  assert.match(endPanel(spell),/aria-label="Опыт с 19 до 20"/)
  for(const idols of [1,2]){
    const before=setup({faction:'warriors'})
    funding(before,0)
    place(before,0,43,'empty')
    before.players[0].xp=19
    before.players[0].idols=idols
    roll(before,4,4,6)
    const after=step(before,{type:'move',unit:unit(before).id,to:33})
    const html=endPanel(after)
    assert.equal(after.reason,idols===2?'idols':'xp')
    assert.equal((html.match(/class="final-face"/g)||[]).length,3)
    assert.match(html,/aria-label="6"/)
    if(idols===2)assert.match(html,/Третий идол/)
    else assert.match(plain(html),/19 20/)
  }
})

test('the loss of the last explorer distinguishes watching a match from finishing it',()=>{
  for(const players of [2,3] as const){
    const g=setup({players})
    g.players[0].units.splice(1)
    place(g,0,43,'empty')
    const lost=step(g,{type:'move',unit:unit(g).id,to:33})
    const html=endPanel(lost,lost.winner===null)
    assert.equal(recap(lost),'')
    if(players===3){
      assert.match(html,/Нет исследователей/)
      assert.match(html,/data-act="spectate"/)
      assert.doesNotMatch(html,/data-act="rematch"/)
    }else{
      assert.match(plain(html),/Мира · Последний отряд/)
      assert.match(html,/data-goal="survival"/)
    }
  }
})

test('pacing distinguishes a turn start, a score change and an empty hand-off, independent of fog',()=>{
  const g=setup({first:1})
  funding(g,1)
  const t=g.players[1].gate
  const move={type:'move',unit:unit(g,0,1).id,to:t} as const
  const quiet=structuredClone(g)
  put(quiet,t,'empty')
  const travel=step(quiet,move)
  assert.equal(botDelay(g,move),botDelay(quiet,move))
  assert.ok(botDelay(g,move)>botDelay(travel,move))
  assert.ok(botDelay(step(g,research),done)>=500)
  assert.ok(botDelay(travel,done)<=125)
})
