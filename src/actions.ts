import {art,tilePic} from './assets'
import {BUILDINGS, OUTPUT,RESOURCES, RESEARCH_COST, RECRUIT_COST,buildAP,buildCost,buildingCount,canBuildAt,cap,covers,idolBonus,idolChance,idolCost,income,isResource,legalActions,total,upgradeCost,visibleKind,BLESSING_COUNTS,DECAY_COUNTS,FACTIONS,type Game,type Player,type GameEvent,type Resources,type Resource,type Action,type Building,type Card, type Faction} from './sim'
import {coord,escape,names,prefs,signed,tr} from './state'
import {apLabel, buildingRule,cardRule,eventText,flavor,idolName,label,levelLabel,passive,spell,stash,tileName,tileRule,victory,xpLabel} from './text'
import {avatar,btn,choice,dialog,heading,ib,icon,orn,picture,printCost,res,title,die,type Glyph} from './ui'

import {dock,atTile,incomeChange,previewDelta} from './dock'
import {forecast,queuedBattle} from './forecast'
import {cardCause} from './activity'
const disabled=(condition:boolean)=>condition?'disabled':''
const ap=(n:number)=>`<span class="ap-cost">${icon('bolt',15)} ${n} ${apLabel()}</span>`
const notTurn=()=>tr('Сейчас ход соперника.','It is your rival’s turn.')
const emptyCase=()=>tr('Подходящего места пока нет.','No eligible site yet.')
export function confirmPanel(title:string,desc:string,positive:string,action:string,glyph:Glyph,warning=false){
  return dialog(`<div class="big-token">${icon(glyph,36)}</div><h2>${title}</h2><div class="question">${desc}</div>
    <div class="confirm-foot">${btn('close',tr('Отмена','Cancel'),undefined,'soft')}${btn(action,positive,undefined,warning?'warn':'gold')}</div>`,title,'confirm')
}
export function buildSlots(g:Game,free=false){
  if(free)return [...new Set(legalActions(g).flatMap(a=>a.type==='freeBuild'?[a.tile]:[]))]
  return [...new Set(g.players[0].units.map(u=>u.pos))].filter(i=>i<100)
}
export function firstSite(g:Game,selected:number,free=false){
  const options=(g.active===0?legalActions(g):[]).filter(a=>a.type===(free?'freeBuild':'build')) as Extract<Action,{tile:number,building:Building}>[]
  const at=g.players[0].units.find(u=>u.id===selected)?.pos??100
  if(options.some(a=>a.tile===at))return at
  const allowed=buildSlots(g,free).filter(i=>BUILDINGS.some(b=>canBuildAt(g,0,i,b,free)))
  return options[0]?.tile??(allowed.includes(at)?at:allowed[0])??buildSlots(g,free)[0]??at
}
export function buildingPanel(g:Game,site:number,free=false){
  const p=g.players[0],choices=g.active===0?legalActions(g):[]
  const slots=buildSlots(g,free)
  const title=free?label(g.pending?.source):tr('Строительство','Construction')
  const tile=g.tiles[site],kind=site>=100?'camp':visibleKind(g,site)
  const old=tile?.building,transform=free&&!!old
  const suitable=kind==='empty'||kind!=='camp'&&isResource(kind)
  const chips=slots.map(i=>choice(i===site,'site-'+i,atTile(g,i)+coord(i),choices.some(a=>a.type===(free?'freeBuild':'build')&&'tile' in a&&a.tile===i)?'valid':'')).join('')
  const act=free?'freeBuild':'build'
  const noAction=g.active!==0||g.pending&&!free
  const caption=old?transform?tr('Заменить','Replace')+' · '+label(old.kind):tr('Здесь уже есть постройка','Site occupied'):
    !suitable?tr('Нужен исследователь на поляне или ресурсе','Station an explorer on a clearing or resource tile'):tileName(kind,site)
  const available=BUILDINGS.filter(b=>!suitable||kind==='empty'||OUTPUT[b]===kind)
  const opts=available.map(b=>{
    const owned=buildingCount(g,0,b),cost=buildCost(b)
    const index=choices.findIndex(a=>a.type===act&&a.tile===site&&a.building===b)
    let reason=''
    if(noAction)reason=notTurn()
    else if(owned>=2)reason=tr('Лимит зданий','Building limit')
    else if(transform&&old?.kind===b)reason=tr('Уже построено','Already built')
    else if(!canBuildAt(g,0,site,b,free))reason=tr('Другая клетка','Another tile')
    else if(!free&&g.actions<buildAP(p))reason=tr('Мало действий','Not enough actions')
    else if(!free&&!covers(p.resources,cost))reason=tr('Мало запасов','Need supplies')
    if(index<0&&!reason)reason=emptyCase()
    const output=OUTPUT[b]
    const yieldNow=kind===output?2:1
    const changeHere=output&&kind===output&&!old?'+1 '+icon('right',13)+' +2':'+'+yieldNow
    const effect=output?res(output,changeHere)+tr('за ход','per turn'):picture('xp')+'+'+Math.min(2,20-p.xp)+' '+tr('опыта сразу','XP now')+(p.xp>=18&&index>=0?icon('trophy',17):'')
    const price=free?tr('Бесплатно','Free'):printCost(cost,p.resources)
    const after=index>=0?forecast(g,choices[index]):undefined
    const change=after?incomeChange(g,choices[index]):''
    const limited=after&&output&&after.waste[output]>0
    const preview=after&&(limited||transform&&change)?`<span class="build-change">${transform?change:''}${limited?`<small>${icon('bag',15)} ${tr('На склад','Collected')} +${after.gain[output!]}</small>`:''}</span>`:''
    return `<button type="button" class="build-opt design" data-act="apply-${index}" ${disabled(index<0)}>
      <span class="building-emblem">${icon(b,25)}</span>
      <span class="contract"><b>${label(b)} <small>${owned}/2</small></b><span>${effect}</span></span>
      <span class="ask-price"><span>${price}</span>${reason?`<small>${reason}</small>`:''}</span>
      ${icon(index<0?'lock':'next',17)}${preview}</button>`
  }).join('')
  const amount=free?tr('Бесплатно','Free'):ap(buildAP(p))
  return dock(title,'build',`${slots.length?`<div class="sites">${chips}</div>`:''}
   <div class="site-desc">${icon('place',18)}<span>${caption}</span>${amount}</div>
   <div class="build-list">${opts}</div>
   ${suitable&&!old?`<small class="fine">${tr('Добыча продолжится и без исследователя.','Production continues after the explorer leaves.')}</small>`:''}`,'construction'+(free?' free-build':''),free?'backFree':'close')
}
export function campPanel(g:Game){
  const p=g.players[0],limit=cap(p),opts=g.active===0?legalActions(g):[]
  const title=label('camp')+' · '+levelLabel(p.level)
  const op=(type:'upgrade'|'research'|'recruit',name:string,help:string,cost:Resources|number,rule:string='')=>{
    const action=opts.findIndex(a=>a.type===type)
    let reason=rule
    if(!reason){
      if(g.active||g.pending)reason=notTurn()
      else if(g.actions<3)reason=tr('Нужно 3 действия','Requires 3 actions')
      else if(typeof cost==='number'?total(p.resources)<cost:!covers(p.resources,cost))reason=tr('Мало запасов','Need supplies')
      else if(action<0)reason=tr('Сейчас недоступно','Unavailable now')
    }
    const short=typeof cost==='number'&&total(p.resources)<cost
    const val=typeof cost==='number'?`<span class="any ${short?'lack':''}">${icon('bag',18)}${short?total(p.resources)+'/':''}${cost} ${tr('любых','any mix')}</span>`:printCost(cost,p.resources)
    if(short&&!rule&&!g.active&&!g.pending&&g.actions>=3)reason=''
    return `<button class="camp-op deal" data-act="${type==='research'?'research':'apply-'+action}" ${disabled(action===-1)}>
     <span class="camp-glyph">${icon(type,25)}</span><span class="contract"><b>${name}</b><span class="camp-reward">${help}</span>
     <span class="camp-cost">${val}</span>${reason?`<small>${reason}</small>`:''}</span>${icon(action<0?'lock':'next',18)}</button>`
  }
  const built=buildingCount(g,0)
  const xp=(n:number)=>picture('xp')+'+'+Math.min(n,20-p.xp)+' '+xpLabel()+(p.xp+n>=20?icon('trophy',17):'')
  const capacity=`${icon('bag',17)} ${limit} → ${limit+5}`
  const upgrade=`${xp(6)} ${capacity} ${p.faction?icon('battle',16)+' +1':''}`
  const boost=tr('Улучшить','Upgrade')
  return dock(title,'tent',`<div class="camp-strip"><span>${icon('bag',18)} ${limit}</span><span>${icon('build',17)} ${built}</span><span>${icon('units',17)} ${p.units.length}/5</span><span>${tr('Цена','Cost')} ${ap(3)}</span></div>
    ${p.level<3?op('upgrade',boost,upgrade,upgradeCost(p),built<p.level*2?tr('Нужно построек','Buildings needed')+' · '+built+'/'+(p.level*2):'') :
       `<div class="max-level">${icon('crown',22)} ${tr('Лагерь на высшем уровне','Camp fully upgraded')}</div>`}
    ${op('research',tr('Исследование','Research'),xp(2),RESEARCH_COST)}
    ${op('recruit',tr('Нанять','Recruit'),icon('units',17)+' '+p.units.length+' → '+Math.min(5,p.units.length+1),RECRUIT_COST,p.units.length>=5?tr('В отряде уже пять','Your party is full'):'')}
  `,'camp')
}
export function researchPanel(g:Game,pay:Resources){
  const t=tr('Исследование','Research')
  const pre=g.players[0].resources
  const spent=total(pay)
  const left=15-spent
  const valid=legalActions(g).findIndex(a=>a.type==='research'&&RESOURCES.every(k=>a.pay[k]===pay[k]))
  const xp=Math.min(2,20-g.players[0].xp)
  const exact=total(pre)===RESEARCH_COST
  const receipt=exact?`<div class="spending fixed-price">${RESOURCES.map(k=>`<div>${picture(k)}<span>${label(k)}</span>
     <strong>${pre[k]}</strong>${icon('right',17)}<b>0</b></div>`).join('')}</div>`:''
  const footer=btn('camp',tr('Назад','Back'),undefined,'soft')+
    btn('apply-'+valid,tr('Получить ','Gain ')+xp+' '+xpLabel(),g.players[0].xp+xp===20?'trophy':'xp','gold',disabled(valid<0))
  const totalLine=`<div class="spend-total">${icon('bag',20)} ${exact?tr('Все запасы','All supplies'):spent+' /'} 15 ${icon('right',18)} ${picture('xp')} +${xp} ${xpLabel()}</div>`
  if(exact)return dock(t,'research',totalLine+receipt,'research','close',footer)
  return dock(t,'research',totalLine+`
    <div class="spending">${RESOURCES.map(k=>`<div>${picture(k)}<span>${label(k)}<small>${tr('Останется','Left')} ${pre[k]-pay[k]}</small></span>
      ${ib('payDown-'+k,tr('Уменьшить','Decrease')+' · '+label(k),'minus','',18,disabled(!pay[k]))}
      <strong>${pay[k]}</strong>${ib('payUp-'+k,tr('Увеличить','Increase')+' · '+label(k),'plus','',18,disabled(pay[k]>=pre[k]||left===0))}</div>`).join('')}</div>
    <small class="fine">${left>0?tr('Добавьте ещё ','Select ')+left+tr(' из запасов',' more supplies'):tr('Убавьте один ресурс, чтобы добавить другой.','Reduce one supply to add more of another.')}</small>`,
    'research','close',footer)
}
export function spellPanel(g:Game){
  const p=g.players[0],f=p.faction!
  const t=label(f),option=g.active===0?legalActions(g).findIndex(a=>a.type==='spell'):-1
  const fine=p.spellUsed?tr('Заклинание уже использовано.','Spell already used.'):option>=0?tr('Раз за партию. Действия не тратятся.','Once per game. Costs no actions.'):g.active!==0?notTurn():f==='explorers'?tr('Нужен исследователь на клетке с ожиданием.','You need an explorer at a timed site.'):f==='builders'?tr('Нужна сменная постройка на поляне.','You need a replaceable building on a clearing.'):tr('Для обмена нужны запасы и свободное место.','You need supplies and room for the exchange.')
  return dock(t,f,`<p>${passive(f)}</p>${orn()}<h3>${tr('Заклинание','Spell')}</h3><p>${spell(f)}</p>
     <small class="fine">${fine}</small>`,'spell','close',btn('apply-'+option,tr('Применить','Cast spell'),'spell','gold',disabled(option<0)))
}
export function defaultPayment(g:Game){
  const choices=legalActions(g).filter(a=>a.type==='research')
  const rates=income(g,0),stocks=g.players[0].resources
  const rank=(a:typeof choices[number])=>RESOURCES.reduce((acc,k)=>acc+(stocks[k]-a.pay[k]+rates[k])**2,0)
  return {...choices.sort((a,b)=>rank(a)-rank(b))[0]?.pay}
}
function isCard(k?:string):k is Card{return !!k&&(k in BLESSING_COUNTS||k in DECAY_COUNTS)}
export function endPreview(g:Game){
  const t=tr('Завершить ход?','End your turn?')
  const f=forecast(g)
  const earning=RESOURCES.some(k=>f.gross[k])
  const produced=RESOURCES.filter(k=>f.gross[k]).map(k=>res(k,'+'+f.gain[k])).join('')
  const waiting=g.players[0].units.filter(u=>u.wait===1)
  const skips=g.players[0].skip
  return dock(t,'flag',`<p class="end-spare">${tr('Сгорят действия','Actions lost')} ${ap(g.actions)}</p>
    ${skips?`<div class="forecast-row delayed">${icon('wait',18)} ${tr('Пропуски хода','Turns to skip')} · ${skips}</div>
      ${earning||waiting.length?`<small class="fine">${tr('После пропуска','After the delay')}</small>`:''}`:''}
    ${earning?`<div class="forecast-row">${tr('На склад','To storage')} ${produced}</div>`:''}
    ${waiting.length?`<div class="forecast-row">${icon('dice',18)} ${tr('Проверки','Rolls')} ${waiting.map(u=>coord(u.pos)).join(' · ')}</div>`:''}`,'early-end','close',btn('close',tr('Отмена','Cancel'),undefined,'soft')+btn('endNow',tr('Завершить','End turn'),'right','gold'))
}
function compactEffect(e:GameEvent,g:Game){
  if(e.type==='resources'&&e.resources)return RESOURCES.filter(k=>e.resources![k]).map(k=>res(k,signed(e.resources![k]),e.resources![k]<0)).join('')
  if(e.type==='actions')return icon('bolt',19)+signed(e.amount!)+' '+apLabel()
  if(e.type==='xp')return picture('xp')+signed(e.amount!)+' '+xpLabel()
  if(e.type==='diary')return icon('diary',21)+tr('Следующий бой с идолом','Next idol battle')+' +'+e.amount
  if(e.type==='death')return icon('skull',20)+tr('Исследователь погиб','Explorer lost')
  if(e.type==='return')return icon('tent',20)+coord(e.from!)+' → '+label('camp')
  return eventText(e,g)
}
function conversion(g:Game,options:Action[],convertIndex:number){
  const choices=options.map((a,i)=>({a,i})).filter(obj=>obj.a.type==='convert') as {a:Extract<Action,{type:'convert'}>,i:number}[]
  if(!choices.length)return ''
  const pairs=choices.filter(({a})=>a.amount===1)
  const sel=choices.find(c=>c.i===convertIndex)??choices[0]
  const current=sel.a
  const list=choices.filter(({a})=>a.from===current.from&&a.to===current.to)
  const r=g.players[0].resources
  const limit=list.length
  return `<div class="convert-pairs">${pairs.map(({a,i})=>choice(a.from===current.from&&a.to===current.to,'convert-'+i,res(a.from,r[a.from])+icon('right',16)+res(a.to,r[a.to]))).join('')}</div>
     <div class="convert-amount">${ib('convert-'+(sel.i-1),tr('Меньше','Less'),'minus','',17,disabled(current.amount===1))}
     ${res(current.from,current.amount)} ${icon('right',16)} ${res(current.to,current.amount)}
     ${ib('convert-'+(sel.i+1),tr('Больше','More'),'plus','',17,disabled(current.amount===limit))}</div>
     <div class="projected">${previewDelta(g,current)}</div>${btn('apply-'+sel.i,tr('Обменять','Exchange'),'swap','gold')}`
}
export function eventGroup(g:Game,events:GameEvent[],convertIndex:number,candidate:number,upcoming?:Game['queue']){
  const offer=g.pending,source=offer?.source
  const options=offer?legalActions(g):[]
  const rolled=events.find(e=>e.type==='check'||e.type==='idol')
  const cards=events.filter(e=>isCard(e.card)).map(e=>e.card as Card)
  if(isCard(source)&&!cards.includes(source))cards.push(source)
  const last=cards.at(-1),good=!!last&&last in BLESSING_COUNTS
  const t=last?label(last):source?label(source):rolled?tileName(rolled.kind!,rolled.tile!):tr('Событие','Event')
  const cause=last&&!rolled?cardCause(g.log,events):undefined
  const sourceName=!cause?'':cause.source==='spell'?tr('Заклинание','Spell'):
    (cause.tile!==undefined?coord(cause.tile)+' · ':'')+(cause.source==='leave'?tr('Уход','Departure'):label(cause.source))
  const badge=sourceName?sourceName+' → '+(good?tr('Благоденствие','Blessing'):tr('Распад','Decay')):
    last?label(good?'blessing':'decay'):tr('Событие на острове','Island event')
  const effects=events.filter(e=>['death','xp','resources','recruit','heal','actions','return','destroy','diary','abandon'].includes(e.type))
  const cardAt=events.filter(e=>e.type==='blessing'||e.type==='decay').at(-1)?.id??0
  const affected=effects.some(e=>e.id>cardAt)
  // A non-interactive decay can spend the supplies just before a queued
  // encounter. Use the new stocks, remaining position and the pre-draw queue.
  const battle=queuedBattle(g)??(upcoming?queuedBattle({...g,queue:upcoming}):undefined)
  const stakes=(a:Action)=>{
    const b=queuedBattle(g,a)
    if(!b)return ''
    return b.funded?`<span class="next-battle ready">${icon('dice',16)} ${tr('Хватит на бой','Can fight')}</span>`:
      `<span class="next-battle doomed">${icon('skull',16)} ${b.last?tr('Выбывание без боя','Elimination without a roll'):tr('Гибель без броска','Death without a roll')}</span>`
  }
  const menu:string[]=[]
  const payments=new Set<string>()
  const who=g.players[0]
  const pick=['destroy','return','expedite'].includes(options[0]?.type)
  const current=pick?options[candidate]:undefined
  const act=(i:number,txt:string,cl='')=>`<button data-act="${pick?'choose':'apply'}-${i}" class="effect-option ${cl} ${pick&&i===candidate?'picked':''}" ${pick?`aria-pressed="${i===candidate}"`:''}>${txt}</button>`
  let prompt='',warning='',fallback=''
  if(offer)for(const [i,opt] of options.entries()){
    if(opt.type==='resource'){
      const k=opt.resource,n=offer.amount!
      const before=who.resources[k],stock=forecast(g,opt).stock,after=stock[k]
      if(n<0){
        // A shortfall may make two nominal choices pay the exact same mix.
        // Show only distinct, fully disclosed payments, in legal-action order.
        const key=RESOURCES.map(r=>stock[r]).join(',')
        if(payments.has(key))continue
        payments.add(key)
        const paid=RESOURCES.filter(r=>stock[r]<who.resources[r])
        const name=paid.map((r,j)=>j?label(r).toLowerCase():label(r)).join(' + ')
        const summary=paid.length===3?tr('Все запасы','All supplies'):name
        menu.push(act(i,`<span class="option-title">${summary}</span>
          <span class="after-cost">${previewDelta(g,opt)}</span>${stakes(opt)}`,'res-option payment'))
        continue
      }
      prompt=n>0?tr('Что взять?','Choose a supply'):tr('Что отдать?','Choose what to give up')
      const missed=n>0&&after-before<n
      menu.push(act(i,`<span class="option-title">${picture(k)}${label(k)}</span>
        <span class="after-cost"><b>${before} ${icon('right',15)} ${after}</b>
        ${missed?`<small>${icon('bag',14)} +${after-before}</small>`:''}</span>${stakes(opt)}`,'res-option'))
    } else if(opt.type==='return'||opt.type==='expedite'){
      const u=who.units.find(u=>u.id===opt.unit)!
      const where=u.pos,kind=visibleKind(g,where)
      prompt=opt.type==='return'?tr('Кого вернуть в лагерь?','Who returns to camp?'):tr('Где получить награду?','Which site to complete?')
      const loss=opt.type==='return'&&u.wait
      const reward=opt.type==='expedite'?(kind==='ruins'?'+'+Math.min(2,20-who.xp)+' '+xpLabel():kind==='fertility'?RESOURCES.map(k=>res(k,who.resources[k]===cap(who)?'+0':'+1')).join(''):picture('blessing','pic',label('blessing'))):''
      menu.push(act(i,`<span class="option-title">${atTile(g,where)} ${who.units.indexOf(u)+1} · ${coord(where)}</span>
        <span class="effect-preview">${loss?picture('decay','pic',label('decay')):reward||incomeChange(g,opt)}${u.wait?icon('wait',16)+u.wait:''}</span>`,'who'))
      if(loss&&i===candidate)warning=tr('Уход прервёт ожидание и вызовет новый распад.','Leaving ends the wait and triggers another decay.')
    }else if(opt.type==='dream')menu.push(act(i,printCost({food:5,ore:5,wood:5})+icon('right',17)+picture('xp')+'+'+Math.min(2,20-who.xp),'wide alternative'))
    else if(opt.type==='heal')menu.push(act(i,icon('heal',18)+tr('Вернуть исследователя','Revive an explorer'),'wide alternative'))
    else if(opt.type==='pass')menu.push(act(i,tr('Оставить как есть','Keep supplies'),'wide'))
    else if(opt.type==='destroy'){
      const b=g.tiles[opt.tile].building!
      menu.push(act(i,`<span class="option-title">${icon(b.kind,20)} ${label(b.kind)} · ${coord(opt.tile)}</span><span class="effect-preview">${incomeChange(g,opt)||tr('Без потери добычи','No production lost')}</span>`,'building-choice'))
      prompt=tr('Какое здание потерять?','Which building to lose?')
    }else if(opt.type==='swap'){
      menu.push(act(i,(previewDelta(g,opt)||res(opt.from,who.resources[opt.from])+icon('swap',20)+res(opt.to,who.resources[opt.to]))+stakes(opt),'exchange-choice'))
    }
  }
  if(offer?.amount&&offer.amount>0&&!options.some(o=>o.type==='resource'))prompt=tr('Склад полон','Storage full')
  if(source==='arrival'&&!options.some(o=>o.type==='heal'))warning=who.units.length>=5?tr('Отряд полон.','The team is full.'):tr('Погибших нет.','No fallen explorers.')
  if(source==='dream'&&!options.some(o=>o.type==='dream'))warning=tr('Для обмена на опыт нужно по 5 каждого ресурса.','Trading for XP requires 5 of each resource.')
  const convert=conversion(g,options,convertIndex)
  if(pick){
    const type=options[0].type
    const name=type==='return'?tr('Вернуть','Return'):type==='destroy'?tr('Снести','Demolish'):tr('Получить награду','Collect reward')
    fallback=btn('apply-'+candidate,name+(current&&'tile' in current?' · '+coord(current.tile):''),type==='expedite'?'spell':type==='return'?'tent':'build',type==='expedite'?'gold':'warn',disabled(!current))
  }else if(!menu.length&&!convert){
    const next=source==='patience'?'peek':options[0]?.type==='freeBuild'?'free':'ack'
    fallback=btn(next,next==='peek'?tr('Выбрать клетку','Choose on map'):next==='free'?tr('К стройке','Choose building'):battle?tr('К идолу','To the idol'):tr('Дальше','Continue'),'right','gold')
  }
  const glyph=last?picture(good?'blessing':'decay','gem'):source&&FACTIONS.includes(source as Faction)?source as Glyph:rolled?atTile(g,rolled.tile!):'compass'
  const prior=effects.filter(e=>e.id<cardAt),earned=effects.filter(e=>e.id>cardAt)
  const tally=rolled?.dice?.length?rolled.dice.join(' + ')+(rolled.bonus?' + '+rolled.bonus:'')+
    (rolled.type==='idol'?' = '+rolled.dice.reduce((x,y)=>x+y,rolled.bonus||0):''):tr('Без броска','No roll')
  const context=rolled?`<div class="check-recap">${icon('dice',18)} ${coord(rolled.tile!)} · ${tally}
    ${rolled.success&&rolled.type==='idol'?picture('idol-2'):''}
    ${prior.map(e=>`<span class="${e.type==='death'?'negative':''}">${compactEffect(e,g)}</span>`).join('')}</div>`:''
  const chain=cards.length>1?`<small class="precursor">${cards.map(c=>label(c)).join(' '+icon('right',15)+' ')}</small>`:''
  const returned=!rolled?prior.filter(e=>e.type==='return').map(e=>`<small class="precursor">${compactEffect(e,g)}</small>`).join(''):''
  const precursor=chain+returned
  const result=earned.length?`<div class="gains">${earned.map(e=>`<span class="${e.type==='death'?'negative':''}">${compactEffect(e,g)}</span>`).join('')}</div>`:''
  let rule=last?cardRule(last):''
  if(last&&affected&&!offer&&['welcome','mischief','devotion','blight','banishment'].includes(last))rule=''
  if(last&&!offer&&!affected){
    if(last==='composition')rule=tr('Нет подходящей цели. Нужна площадка под исследователем или здание на замену.','No eligible target. Find a site under an explorer or a building you can replace.')
    if(last==='patience')rule=tr('Все клетки уже известны.','You know every tile already.')
    if(last==='invention')rule=tr('Для обмена нужны запасы и свободное место на складе.','Trading requires supplies and free storage space.')
    else if(['dream','favor','arrival','welcome'].includes(last))rule=tr('Склад полон.','Storage full.')
    else if(['blight','corrosion','detachment'].includes(last))rule=tr('Запасов нет.','No supplies left.')
  }
  if(source==='corrosion'||source==='detachment'&&offer?.amount){
    const amount=Math.min(3,total(who.resources))
    rule=''
    prompt=tr('Отдать ','Give up ')+amount+' '+tr('из запасов','supplies')
  }
  if(source==='detachment'&&!offer?.amount)rule=''
  if(source==='banishment')rule=''
  if(offer?.source==='merchants')rule=spell('merchants')
  if(source==='patience')rule=tr('Загляните под одну закрытую клетку. Её увидите только вы.','Peek at one hidden tile. Only you will see it.')
  if(last==='diary'&&affected)rule=tr('Бонус сгорит после боя.','The bonus is spent after combat.')
  const noFight=battle&&!offer&&!battle.funded
  const ahead=battle?`<div class="queued-fight ${noFight?'lack':''}">${icon(noFight?'skull':'battle',17)} ${noFight?tr('Гибель без броска','Death without a roll'):tr('Затем бой','Then fight')} · ${coord(battle.tile)} ${printCost(battle.price,g.players[0].resources)}</div>`:''
  const body=`${context}${precursor}${rule?`<p class="event-rule">${rule}</p>`:''}${result}${ahead}
    ${prompt?`<h3 class="offer-prompt">${prompt}</h3>`:''}
    ${convert}${menu.length?`<div class="event-options${battle?' before-battle':''}">${menu.join('')}</div>`:''}
    ${warning?`<small class="caution">${warning}</small>`:''}`
  return dock(t,glyph,body,'encounter'+(last?good?' blessed':' faded':''),'',fallback,last?badge:'')
}

