import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {all,step,legalActions,RESOURCES,saveGame,loadGame,DECAY_COUNTS,BLESSING_COUNTS} from '../../src/sim'
import {chooseDecay,chooseBlessing,setup,place,put,roll,unit,walk} from './fixture'
import {sequence} from '../../src/timeline'
import {pendingHistory} from '../../src/activity'
Object.assign(globalThis,{matchMedia:()=>({matches:false}),window:{},document:{baseURI:'http://localhost/'}})
after(()=>{for(const key of ['window','matchMedia','document'])Reflect.deleteProperty(globalThis,key)})
const {riskPanel,rollPanel,deckPanel}=await import('../../src/trials')
const {endPreview,eventGroup,researchPanel,defaultPayment}=await import('../../src/actions')
const {eventText}=await import('../../src/text')
const {prefs}=await import('../../src/state')
const plain=(html:string)=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()
const end={type:'end'} as const
const challenge={type:'move',unit:1,to:33} as const

test('gift branches show only the actual deposits for each possible choice in either language',()=>{
  for(const lang of ['ru','en'] as const){
    prefs.language=lang
    for(const kind of ['village','altar'] as const){
      for(const level of [1,2,3] as const){
        const g=setup()
        put(g,94,kind);roll(g,2)
        const limit=level*5
        g.players[0].level=level
        for(const row of [[0,0,0],[0,2,4],[5,4,0],[1,1,1],[9,12,15],[0,1,0]]){
          const room=row.map(k=>Math.min(limit,k))
          for(const [j,key] of RESOURCES.entries())g.players[0].resources[key]=limit-room[j]!
          const show=sequence(g,{type:'move',unit:1,to:94})
          const trial=show.beats.find(b=>b.kind==='check')!
          for(const phase of ['ready','settled'] as const){
            const html=rollPanel(trial,phase)
            const positive=room.filter(k=>k>0).map(k=>Math.min(5,k))
            const gift=html.match(/<span class="gift-options">(.+?)<\/span><\/span><\/div>/)?.[1]??''
            const amounts=[...gift.matchAll(/>\+(\d+)/g)].map(m=>Number(m[1]))
            assert.deepEqual(amounts,positive,html.slice(-700))
            assert.equal((plain(gift).match(/или|or/g)||[]).length,Math.max(0,positive.length-1))
            assert.equal(/Склад полон|Storage full/.test(html),!positive.length)
          }
          const p=show.final.players[0]
          for(const a of legalActions(show.final))if(a.type==='resource'){
            const next=step(show.final,a)
            assert.equal(next.players[0].resources[a.resource]-p.resources[a.resource],Math.min(limit-p.resources[a.resource],5))
          }
        }
      }
    }
  }
  prefs.language='ru'
})

test('the risk heading shows lost production only when the last worker leaves the deposit',()=>{
  const g=setup({faction:'explorers'});place(g,0,43,'ore');g.players[0].resources=all(5)
  let html=riskPanel(g,1,33)
  assert.match(html,/risk-yield/)
  assert.match(plain(html),/Добыча \+1 \+0/)
  unit(g,1).pos=43
  assert.doesNotMatch(riskPanel(g,1,33),/risk-yield/)
  unit(g,1).pos=100
  g.tiles[43].building={owner:0,kind:'mine'}
  assert.doesNotMatch(riskPanel(g,1,33),/risk-yield/)
})

test('both deck guides report static starting quantities, without reading the deck in the match',()=>{
  for(const lang of ['ru','en'] as const){
    prefs.language=lang
    for(const deck of ['decay','blessing'] as const){
      const cardList=deckPanel(deck)
      const counts=deck==='decay'?DECAY_COUNTS:BLESSING_COUNTS
      assert.deepEqual([...cardList.matchAll(/<small>×(\d+)<\/small>/g)].map(m=>Number(m[1])),Object.values(counts))
      assert.match(plain(cardList),/Состав колоды в начале партии|Original deck composition/)
      assert.doesNotMatch(plain(cardList),/undefined|NaN|\[object Object\]/)
    }
  }
  prefs.language='ru'
})

test('research shows a receipt for the only legal payment and keeps the editor for real choices',()=>{
  const g=setup()
  for(const lang of ['ru','en'] as const){
    prefs.language=lang
    for(const n of [5,6,9,10]){
      g.players[0].level=n===5?1:2
      g.players[0].resources={food:5,wood:n,ore:5}
      const options=legalActions(g)
      const chosen=defaultPayment(g)
      const html=researchPanel(g,chosen)
      assert.equal(html.includes('fixed-price'),n===5)
      assert.equal((html.match(/data-pay=/g)??[]).length,n>5?3:0)
      assert.doesNotMatch(html,/payDown|payUp/)
      if(n>5)for(const k of RESOURCES)assert.ok(html.includes('data-pay="'+k+'"'))
      const index=Number(html.match(/data-act="apply-(\d+)"/)?.[1])
      assert.equal(options[index]?.type,'research')
      const paid=step(g,options[index]!)
      assert.equal(RESOURCES.reduce((acc,k)=>acc+paid.players[0].resources[k],0),n-5)
      if(n===5)assert.doesNotMatch(plain(html),/Убавьте|Reduce/)
    }
  }
  prefs.language='ru'
})

test('immediate draws explain the source, including restored and queued choices',()=>{
  for(const kind of ['lightning','cache','magic'] as const){
    const g=setup()
    if(kind==='magic'){
      place(g,0,84,'magic');unit(g).wait=2
    }else put(g,94,kind)
    if(kind==='cache')chooseBlessing(g,'favor')
    else chooseDecay(g,'corrosion')
    const next=walk(g)
    assert.ok(next.pending)
    for(const s of [next,loadGame(saveGame(next))]){
      const html=plain(eventGroup(s,pendingHistory(s.log,s.pending!.source),-1,-1))
      assert.match(html,kind==='cache'?/E10 · Тайник → Благоденствие/:kind==='lightning'?/E10 · Молния → Распад/:/E9 · Уход → Распад/)
    }
  }
})

test('last explorer may return home before reaching an unaffordable idol',()=>{
  const g=setup()
  const p=g.players[0]
  p.units.length=1;p.fallen=2;p.resources=all(3)
  place(g,0,43,'magic');unit(g).wait=2;chooseDecay(g,'banishment')
  for(const lang of ['ru','en'] as const){
    prefs.language=lang
    const text=plain(riskPanel(g,1,33))
    assert.match(text,/Если дойдёте|If you reach the idol/)
    assert.doesNotMatch(text,/Пожертвовать|Sacrifice/)
  }
  const run=sequence(g,challenge)
  assert.equal(run.final.winner,null)
  assert.equal(unit(run.final).pos,p.camp)
  assert.ok(run.beats.every(b=>b.kind!=='idol'))
  prefs.language='ru'
})
test('skipping a turn delays all production and countdowns',()=>{
  const g=setup()
  place(g,0,84,'wood');place(g,1,85,'ruins')
  unit(g,1).wait=1;g.players[0].skip=1
  const summary=plain(endPreview(g))
  assert.match(summary,/Пропуски хода · 1 После пропуска .*F9/)
  const skipped=step(step(g,end),end)
  assert.equal(skipped.active,1)
  assert.equal(skipped.players[0].resources.wood,g.players[0].resources.wood)
  assert.equal(unit(skipped,1).wait,1)
  const back=step(skipped,end)
  assert.equal(back.players[0].resources.wood,g.players[0].resources.wood+1)
  assert.ok(back.log.some(e=>e.player===0&&e.tile===85&&e.type==='check'))
})
test('when the XP roll can win, the range is capped and a card is conditional',()=>{
  for(let xp=12;xp<=19;xp++)for(let reward=1;reward<=6;reward++){
    const g=setup({faction:'explorers'})
    g.players[0].resources=all(5);g.players[0].xp=xp
    place(g,0,43,'empty');roll(g,6,6,reward);chooseBlessing(g,'diary')
    const run=sequence(g,challenge),prize=run.beats.find(b=>b.kind==='reward')!
    const screen=riskPanel(g,1,33)
    const gaining=rollPanel(prize,'ready')
    assert.equal(screen.includes('possible-finish'),xp>=14&&xp<19)
    assert.equal(screen.includes('blessing.svg'),xp<19)
    assert.equal(gaining.includes('xp-to-win'),xp>=14)
    assert.ok(plain(gaining).includes(xp===19?'+1':'1–'+Math.min(6,20-xp)))
    const gain=Math.min(20-xp,reward)
    const final=rollPanel(prize,'settled')
    assert.match(plain(final),new RegExp('Бросок на опыт \\+'+gain+' '))
    assert.equal(run.final.players[0].xp,xp+gain)
    assert.equal(run.final.winner===0,xp+reward>=20)
    assert.equal(run.beats.some(b=>b.kind==='blessing'),xp+reward<20)
  }
})
test('board warnings never identify an unknown tile, respect private peeks, the faction price and spent idols',async()=>{
  const {hazardAt}=await import('../../src/forecast')
  const g=setup({faction:'warriors'})
  put(g,44,'rift')
  g.players[1].peeks.push(44)
  assert.equal(hazardAt(g,44),undefined)
  g.players[0].peeks.push(44)
  assert.equal(hazardAt(g,44),'skull')
  g.tiles[44].open=true;g.tiles[44].spent=true
  assert.equal(hazardAt(g,44),undefined)
  assert.equal(hazardAt(g,33),'skull')
  g.players[0].resources=all(4)
  assert.equal(hazardAt(g,33),'battle')
  g.players[0].faction=null
  assert.equal(hazardAt(g,33),'skull')
  g.tiles[33].spent=true
  assert.equal(hazardAt(g,33),undefined)
})
test('banishment from a timed site keeps the full duplicity chain across saves',()=>{
  const g=setup({faction:'warriors'})
  place(g,0,43,'magic');unit(g).wait=1
  chooseBlessing(g,'duplicity');chooseDecay(g,'corrosion');chooseDecay(g,'banishment')
  const hit=step(g,{type:'spell'})
  assert.equal(hit.pending?.source,'corrosion')
  const restored=loadGame(saveGame(hit))
  for(const position of [hit,restored]){
    const log=pendingHistory(position.log,position.pending!.source)
    assert.deepEqual(log.map(e=>e.type),['blessing','decay','abandon','return','decay'])
    assert.deepEqual(log.filter(e=>e.card).map(e=>e.card),['duplicity','banishment','corrosion'])
    const trail=plain(eventGroup(position,log,-1,-1))
    assert.match(trail,/Двоедушие Воспрещение Коррозия/)
    assert.match(trail,/D5 → Лагерь/)
  }
})
test('an altar cannot announce a recruit when the team was full',()=>{
  for(const full of [true,false]){
    const g=setup()
    put(g,94,'altar');roll(g,5)
    if(full)for(let i=0;i<2;++i)g.players[0].units.push({id:g.nextUnit++,pos:100,wait:0})
    const after=walk(g)
    const label=eventText(after.log.find(e=>e.type==='check')!,after)
    assert.equal(label.includes('Отряд полон'),full)
    assert.equal(label.includes('Пополнение'),!full)
  }
})
test('all storage mixes show every distinct way to pay a loss once, including zero-stock choices',()=>{
  for(const card of ['corrosion','detachment'] as const){
    for(let food=0;food<=5;food++)for(let wood=0;wood<=5;wood++)for(let ore=0;ore<=5;ore++){
      if(food+wood+ore===0)continue
      const g=setup();put(g,94,'lightning')
      g.players[0].resources={food,wood,ore};chooseDecay(g,card)
      const offered=walk(g)
      const options=legalActions(offered)
      const outcomes=options.map(a=>step(offered,a).players[0].resources)
      const distinct=new Set(outcomes.map(stock=>JSON.stringify(stock)))
      const html=eventGroup(offered,pendingHistory(offered.log,card),-1,-1)
      const buttons=[...html.matchAll(/<button data-act="apply-(\d+)" class="effect-option res-option payment[^]*?<\/button>/g)]
      assert.equal(buttons.length,distinct.size)
      for(const [button,i] of buttons){
        const result=outcomes[+i]
        assert.ok(distinct.delete(JSON.stringify(result)))
        const changes=RESOURCES.filter(k=>g.players[0].resources[k]!==result[k])
        assert.equal((button.match(/class="stock-change/g)||[]).length,changes.length)
        for(const k of changes)assert.ok(button.includes('/art/'+k+'.svg'))
      }
    }
  }
})

