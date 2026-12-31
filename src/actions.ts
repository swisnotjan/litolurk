import {art,tilePic} from './assets'
import {BUILDINGS, OUTPUT,RESOURCES, RESEARCH_COST, RECRUIT_COST,buildAP,buildCost,buildingCount,canBuildAt,cap,covers,idolBonus,idolChance,idolCost,income,isResource,legalActions,total,upgradeCost,visibleKind,BLESSING_COUNTS,DECAY_COUNTS,FACTIONS,type Game,type Player,type GameEvent,type Resources,type Resource,type Action,type Building,type Card, type Faction} from './sim'
import {coord,escape,names,prefs,signed,tr} from './state'
import {apLabel, buildingRule,cardRule,eventText,flavor,idolName,label,levelLabel,passive,spell,stash,tileName,tileRule,victory,xpLabel} from './text'
import {avatar,btn,choice,dialog,heading,ib,icon,orn,picture,printCost,res,title,die,type Glyph} from './ui'

import {dock,atTile,incomeChange,previewDelta} from './dock'
import {forecast,queuedBattle} from './forecast'
import {cardCause} from './activity'
import {playingCard} from './cards'
import {tradePicker} from './trade'
import {allocate,limits,type Distribution} from './payment'
const disabled=(condition:boolean)=>condition?'disabled':''
const ap=(n:number)=>`<span class="ap-cost" aria-label="${n} ${apLabel(n)}">${icon('bolt',15)} ${n} <span class="points-name">${apLabel(n)}</span></span>`
const notTurn=()=>tr('Сейчас ход соперника.','It is your rival’s turn.')
const emptyCase=()=>tr('Подходящего места пока нет.','No eligible site yet.')
export function confirmPanel(title:string,desc:string,positive:string,action:string,glyph:Glyph,warning=false){
  return dialog(`<div class="big-token">${icon(glyph,36)}</div><h2>${title}</h2><div class="question">${desc}</div>
    <div class="confirm-foot">${btn('close',tr('Отмена','Cancel'),undefined,'soft')}${btn(action,positive,undefined,warning?'warn':'gold')}</div>`,title,'confirm')
}
export function buildSlots(g:Game,free=false){
  if(free)return [...new Set(legalActions(g).flatMap(a=>a.type==='freeBuild'?[a.tile]:[]))]
  return [...new Set(g.players[0].units.map(u=>u.pos))].filter(i=>{
    const t=g.tiles[i]
    return t?.open&&!t.building&&(t.kind==='empty'||isResource(t.kind))
  })
}
export function firstSite(g:Game,selected:number,free=false){
  const options=(g.active===0?legalActions(g):[]).filter(a=>a.type===(free?'freeBuild':'build')) as Extract<Action,{tile:number,building:Building}>[]
  const at=g.players[0].units.find(u=>u.id===selected)?.pos??100
  const slots=buildSlots(g,free)
  // Cost never redirects an order away from the selected explorer.
  if(slots.includes(at))return at
  return options[0]?.tile??slots[0]??-1
}
/** A fraction occurs only for a shortage. All other numbers are costs. */
function quote(cost:Resources,available:Resources){
  return `<span class="res-inline">${RESOURCES.filter(k=>cost[k]).map(k=>{
    const short=cost[k]>available[k]
    return res(k,short?available[k]+'/'+cost[k]:cost[k],short)
  }).join('')}</span>`
}
function priceGuide(g:Game){
  const title=tr('Строительство','Construction')
  const rows=BUILDINGS.map(b=>{
    const out=OUTPUT[b]
    return `<li>${icon(b,19)}<span>${label(b)}</span><strong>${out?res(out,'+1'):picture('xp')+'+2'}</strong>${printCost(buildCost(b))}</li>`
  }).join('')
  return dock(title,'build',`<p class="find-site"><img src="${tilePic('empty',0)}" alt="">${tr('Оставьте исследователя на свободной поляне или на ресурсе.','Station an explorer on an empty clearing or resource tile.')}</p>
   <div class="site-desc"><span>${tr('На поляне','On a clearing')}</span>${ap(buildAP(g.players[0]))}</div>
   <ul class="price-guide">${rows}</ul>
   <small class="fine">${tr('На ресурсе здание даёт вдвое больше.','A matching resource tile doubles production.')}</small>`,'construction site-guide')
}
export function buildingPanel(g:Game,site:number,free=false,planning=false,guided=false){
  const p=g.players[0],choices=g.active===0?legalActions(g):[]
  const slots=guided?[84]:buildSlots(g,free)
  if(!slots.length)return priceGuide(g)
  const title=free?label(g.pending?.source):tr('Строительство','Construction')
  const tile=g.tiles[site],kind=site>=100?'camp':visibleKind(g,site)
  const old=tile?.building,transform=free&&!!old
  const suitable=kind==='empty'||kind!=='camp'&&isResource(kind)
  const chips=slots.map(i=>{
    const ready=choices.some(a=>a.type===(free?'freeBuild':'build')&&'tile' in a&&a.tile===i)
    const num=p.units.findIndex(u=>u.pos===i)
    const token=!free&&num>=0?`<b>${num+1}</b>`:''
    return choice(i===site,'site-'+i,token+atTile(g,i)+coord(i),ready?'valid':'',
      `aria-label="${coord(i)} · ${tileName(visibleKind(g,i),i)}${ready?tr(' · Можно строить',' · Ready to build'):''}"`)
  }).join('')
  const act=free?'freeBuild':'build'
  const noAction=g.active!==0||g.pending&&!free
  const caption=old?transform?tr('Сейчас здесь ','Current building · ')+label(old.kind):tr('Здесь уже есть постройка','Site occupied'):
    !suitable?tr('Нужен исследователь на поляне или ресурсе','Station an explorer on a clearing or resource tile'):tileName(kind,site)
  const available=BUILDINGS.filter(b=>(kind==='empty'||OUTPUT[b]===kind)&&(!free||choices.some(a=>a.type==='freeBuild'&&a.tile===site&&a.building===b)))
  const blocked=noAction?notTurn():!free&&g.actions<buildAP(p)?tr('Мало действий','Not enough actions'):''
  const opts=available.map(b=>{
    const owned=buildingCount(g,0,b),cost=buildCost(b)
    const index=choices.findIndex(a=>a.type===act&&a.tile===site&&a.building===b)
    let reason=''
    if(owned>=2)reason=tr('Лимит зданий','Building limit')
    if(index<0&&!reason&&!blocked&&(free||covers(p.resources,cost)))reason=emptyCase()
    const output=OUTPUT[b]
    const yieldNow=kind===output?2:1
    const changeHere=output&&kind===output&&!old?'+1 '+icon('right',13)+' +2':'+'+yieldNow
    const effect=output?res(output,changeHere)+tr('за ход','per turn'):picture('xp')+'+'+Math.min(2,20-p.xp)+' '+tr('опыта сразу','XP now')+(p.xp>=18&&index>=0?icon('trophy',17):'')
    const price=free?'':quote(cost,p.resources)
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
  const overline=planning?tr('Заклинание · раз за партию','Spell · once per game'):''
  return dock(title,'build',`${slots.length>1?`<div class="sites">${chips}</div>`:''}
   <div class="site-desc">${icon('place',18)}<span>${slots.length===1?coord(site)+' · ':''}${caption}</span>${amount}</div>
   ${blocked?`<small class="order-blocked">${icon('lock',15)} ${blocked}</small>`:''}
   <div class="build-list">${opts}</div>
   ${guided?`<small class="fine">${tr('Ферма работает сама. Исследователь сможет уйти.','The farm runs on its own. Your explorer can leave.')}</small>`:''}`,'construction'+(free?' free-build':''),free&&!planning?'backFree':'close','',overline)
}
export function campPanel(g:Game){
  const p=g.players[0],limit=cap(p),opts=g.active===0?legalActions(g):[]
  const campTitle=label('camp')+' · '+levelLabel(p.level)
  const blocked=g.active||g.pending?notTurn():g.actions<3?tr('Мало действий','Not enough actions'):''
  const op=(type:'upgrade'|'research'|'recruit',name:string,help:string,cost:Resources|number,rule:string='')=>{
    const action=opts.findIndex(a=>a.type===type)
    let reason=rule
    const funded=typeof cost==='number'?total(p.resources)>=cost:covers(p.resources,cost)
    if(!reason&&funded&&action<0&&!blocked)reason=tr('Сейчас недоступно','Unavailable now')
    const short=typeof cost==='number'&&total(p.resources)<cost
    const val=typeof cost==='number'?`<span class="any ${short?'lack':''}">${icon('bag',18)}${short?total(p.resources)+'/':''}${cost}<span class="any-name">${tr('запасов','any mix')}</span></span>`:quote(cost,p.resources)
    return `<button class="camp-op deal" data-act="${type==='research'?'research':'apply-'+action}" ${disabled(action===-1)}>
     <span class="camp-glyph">${icon(type,25)}</span><span class="contract"><b>${name}</b><span class="camp-reward">${help}</span>
     <span class="camp-cost">${val}</span>${reason?`<small>${reason}</small>`:''}</span>${icon(action<0?'lock':'next',18)}</button>`
  }
  const built=buildingCount(g,0)
  const xp=(n:number)=>picture('xp','pic',label('xp'))+'+'+Math.min(n,20-p.xp)+'<span class="points-name"> '+xpLabel()+'</span>'+ (p.xp+n>=20?icon('trophy',17):'')
  const catalog=btn('build',`${built}${icon('next',14)}`,'build','site-count',title(tr('Строительство','Construction'))+' aria-keyshortcuts="B"')
  const stat=(glyph:Glyph,value:string)=>`<span class="camp-stat">${icon(glyph,17)} ${value}</span>`
  const capacity=stat('bag',`${limit} → ${limit+5}`)
  const upgrade=`${xp(6)} ${capacity} ${p.faction?stat('battle','+1'):''}`
  const boost=tr('Улучшить','Upgrade')
  return dock(campTitle,'tent',`<div class="camp-strip"><span>${icon('bag',18)} ${limit}</span>${catalog}<span>${icon('units',17)} ${p.units.length}/5</span><span>${ap(3)}</span></div>
    ${blocked?`<small class="order-blocked">${icon('lock',15)} ${blocked}</small>`:''}
    ${p.level<3?op('upgrade',boost,upgrade,upgradeCost(p),built<p.level*2?tr('Постройки','Buildings')+' · '+built+'/'+(p.level*2):''):''}
    ${op('research',tr('Исследование','Research'),xp(2),RESEARCH_COST)}
    ${p.units.length>=5?'':p.level===1?
      `<div class="recruit-later">${icon('lock',16)} ${tr('Наём с уровня II','Recruit at camp II')}</div>`:
      op('recruit',tr('Нанять','Recruit'),stat('units',`${p.units.length} → ${p.units.length+1}`),RECRUIT_COST)}
  `,'camp')
}
function paymentIndex(g:Game,pay:Resources){
  return legalActions(g).findIndex(a=>a.type==='research'&&RESOURCES.every(k=>a.pay[k]===pay[k]))
}
function rateText(stock:number,n:number){
  return tr('Потратить ','Spend ')+n+tr(', останется ',', left ')+(stock-n)
}
function rail(min:number,max:number,value:number){
  return (max>min?100*(value-min)/(max-min):100)+'%'
}
export function researchPanel(g:Game,pay:Resources){
  const t=tr('Исследование','Research')
  const pre=g.players[0].resources
  const valid=paymentIndex(g,pay)
  const xp=Math.min(2,20-g.players[0].xp)
  const exact=total(pre)===RESEARCH_COST
  const footer=btn('camp',tr('Назад','Back'),undefined,'soft')+
    btn('apply-'+valid,tr('Получить ','Gain ')+xp+' '+xpLabel(),g.players[0].xp+xp===20?'trophy':'xp','gold',disabled(valid<0))
  const totalLine=`<div class="spend-total">${icon('bag',20)} ${exact?tr('Все запасы','All supplies'):tr('Потратить','Spend')} ${RESEARCH_COST} ${ap(3)}</div>`
  if(exact){
    const receipt=`<div class="spending fixed-price">${RESOURCES.map(k=>`<div>${picture(k)}<span>${label(k)}</span>
      <strong>${pre[k]}</strong>${icon('right',17)}<b>0</b></div>`).join('')}</div>`
    return dock(t,'research',totalLine+receipt,'research','close',footer)
  }
  const lines=RESOURCES.map(k=>{
    const {min,max}=limits(pre,k)
    return `<label class="contribution" data-part="${k}">
      ${picture(k)}<span>${label(k)}</span><output>−${pay[k]}</output>
      <span class="remainder">${pre[k]} ${icon('right',15)} <b>${pre[k]-pay[k]}</b></span>
      <input type="range" min="${min}" max="${max}" value="${pay[k]}" step="1" data-pay="${k}"
       aria-label="${label(k)}" aria-valuetext="${rateText(pre[k],pay[k])}" style="--pct:${rail(min,max,pay[k])}" ${disabled(min===max)}>
    </label>`
  })
  return dock(t,'research',totalLine+`<div class="split-payment">${lines.join('')}</div>`,'research','close',footer)
}
export function changePayment(g:Game,state:Distribution,input:HTMLInputElement){
  const stock=g.players[0].resources
  const next=allocate(state,stock,income(g,0),input.dataset.pay as Resource,Number(input.value))
  const panel=input.closest<HTMLElement>('.research')!
  for(const key of RESOURCES){
    const line=panel.querySelector<HTMLElement>('[data-part="'+key+'"]')!
    const range=line.querySelector('input')!
    const n=next.pay[key]
    line.querySelector('output')!.textContent='−'+n
    line.querySelector('b')!.textContent=String(stock[key]-n)
    range.value=String(n)
    range.style.setProperty('--pct',rail(Number(range.min),Number(range.max),n))
    range.setAttribute('aria-valuetext',rateText(stock[key],n))
  }
  const confirm=panel.querySelector<HTMLButtonElement>('.foot-actions .gold')!
  const i=paymentIndex(g,next.pay)
  confirm.disabled=i<0
  confirm.dataset.act='apply-'+i
  return next
}
export function spellPanel(g:Game){
  const p=g.players[0],f=p.faction!
  const t=label(f),option=g.active===0?legalActions(g).findIndex(a=>a.type==='spell'):-1
  const fine=p.spellUsed?tr('Заклинание уже использовано.','Spell already used.'):option>=0?tr('Раз за партию. Действия не тратятся.','Once per game. Costs no actions.'):g.active!==0?notTurn():f==='explorers'?tr('Нужен исследователь на клетке с ожиданием.','You need an explorer at a timed site.'):f==='builders'?tr('Нужна сменная постройка на поляне.','You need a replaceable building on a clearing.'):tr('Для обмена нужны запасы и свободное место.','You need supplies and room for the exchange.')
  const lucky=f==='warriors'&&option>=0
  const body=lucky?`<button class="warrior-draw" data-act="deck-blessing" aria-haspopup="dialog">
      ${picture('blessing')}<span>${tr('Карта благоденствия','Blessing card')}</span>${icon('help',19)}</button>`:
    `<p>${spell(f)}</p><small class="fine">${fine}</small>`
  const go=option<0?'':btn('apply-'+option,lucky?tr('Взять карту','Draw card'):tr('Применить','Cast spell'),'spell','gold')
  return dock(t,f,body,'spell','close',go,tr('Заклинание · раз за партию','Spell · once per game'))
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
  const produced=RESOURCES.filter(k=>f.gain[k]).map(k=>res(k,'+'+f.gain[k])).join('')
  const waiting=g.players[0].units.filter(u=>u.wait===1)
  const skips=g.players[0].skip
  return dock(t,'flag',`<p class="end-spare">${icon('bolt',19)} ${tr((g.actions===1?'Сгорит ':'Сгорят ')+g.actions+' '+apLabel(g.actions),'Lose '+g.actions+(g.actions===1?' action':' actions'))}</p>
    ${skips?`<div class="forecast-row delayed">${icon('wait',18)} ${tr('Пропуски хода','Turns to skip')} · ${skips}</div>
      ${earning||waiting.length?`<small class="fine">${tr('После пропуска','After the delay')}</small>`:''}`:''}
    ${earning?`<div class="forecast-row">${produced?tr('На склад ','To storage ')+produced:icon('bag',18)+tr('Склад полон','Storage full')}</div>`:''}
    ${waiting.length?`<div class="forecast-row">${icon('dice',18)} ${tr('Броски','Rolls')} ${waiting.map(u=>coord(u.pos)).join(' · ')}</div>`:''}`,'early-end','close',btn('close',tr('Отмена','Cancel'),undefined,'soft')+btn('endNow',tr('Завершить','End turn'),'right','gold'))
}
function compactEffect(e:GameEvent,g:Game,primary=false){
  if(e.type==='resources'&&e.resources)return RESOURCES.filter(k=>e.resources![k]).map(k=>res(k,signed(e.resources![k]),e.resources![k]<0)).join('')
  if(primary&&e.type==='diary')return `<span class="prize"><b>${icon('dice',33)} +${e.amount}</b>${tr('в следующем бою с идолом','in the next idol fight')}</span>`
  if(primary&&e.type==='actions')return `<span class="prize"><b>${icon('bolt',33)} +${e.amount}</b>${tr(e.amount===1?'действие в этот ход':'действия в этот ход',e.amount===1?'action this turn':'actions this turn')}</span>`
  if(e.type==='actions')return icon('bolt',19)+signed(e.amount!)+' '+apLabel(e.amount)
  if(e.type==='xp')return picture('xp')+signed(e.amount!)+' '+xpLabel()
  if(e.type==='diary')return icon('diary',22)+'+'+e.amount+tr(' в следующем бою с идолом',' in the next idol fight')
  if(e.type==='death')return icon('skull',20)+tr('Исследователь погиб','Explorer lost')
  if(e.type==='return')return icon('tent',20)+(e.from!>=100?tr('Уже в лагере','Already at camp'):coord(e.from!)+' → '+label('camp'))
  return eventText(e,g)
}
function expeditionReward(g:Game,opt:Extract<Action,{type:'expedite'}>){
  const p=g.players[0],u=p.units.find(u=>u.id===opt.unit)!
  const kind=visibleKind(g,u.pos)
  if(kind==='ruins')return picture('xp','pic',label('xp'))+'+'+Math.min(2,20-p.xp)+(p.xp>=18?icon('trophy',17):'')
  if(kind==='fertility'){
    const gains=RESOURCES.filter(k=>p.resources[k]<cap(p))
    return gains.length?gains.map(k=>res(k,'+1')).join(''):icon('bag',17)+tr('Склад полон','Storage full')
  }
  return picture('blessing')+tr('Благоденствие','Blessing')
}
function dreamDeal(p:Player,locked=false){
  const cost=RESOURCES.map(k=>`<span class="res ${p.resources[k]<5?'short':''}">${picture(k,'res-pic',label(k))}${signed(-5)}</span>`).join('')
  const xp=Math.min(2,20-p.xp)
  const name=(locked?tr('Не хватает запасов. ','Not enough supplies. '):'')+
    tr('По 5 каждого ресурса за ','5 of each resource for ')+xp+' '+xpLabel()
  return `<span class="dream-deal${locked?' locked':''}" role="img" aria-label="${escape(name)}">
    ${locked?icon('lock',16):''}${cost}${icon('right',17)}${picture('xp')}+${xp}${!locked&&p.xp>=18?icon('trophy',17):''}
  </span>`
}
export function eventGroup(g:Game,events:GameEvent[],convertIndex:number,candidate:number,upcoming?:Game['queue'],planning=false){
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
    good?tr('Благоденствие','Blessing'):tr('Распад','Decay')
  const effects=events.filter(e=>['death','xp','resources','recruit','heal','actions','return','destroy','diary','abandon'].includes(e.type))
  const cardAt=events.filter(e=>e.type==='blessing'||e.type==='decay').at(-1)?.id??0
  const affected=effects.some(e=>e.id>cardAt)
  // A non-interactive decay can spend the supplies just before a queued
  // encounter. Use the new stocks, remaining position and the pre-draw queue.
  const battle=queuedBattle(g)??(upcoming?queuedBattle({...g,queue:upcoming}):undefined)
  // Only contrast the consequences of individual payments if they differ.
  // With identical outcomes a single warning above the choices suffices.
  const funding=battle?options.map(a=>queuedBattle(g,a)?.funded):[]
  const conditional=funding.some(ok=>ok!==funding[0])
  const stakes=(a:Action)=>{
    if(!conditional)return ''
    const b=queuedBattle(g,a)
    if(!b)return ''
    return b.funded?`<span class="next-battle ready">${icon('dice',16)} ${tr('Хватит на бой','Can fight')}</span>`:
      `<span class="next-battle doomed">${icon('skull',16)} ${b.last?tr('Выбывание без боя','Elimination without a roll'):tr('Гибель без броска','Death without a roll')}</span>`
  }
  const menu:string[]=[]
  const payments=new Set<string>()
  const who=g.players[0]
  const pass=options.findIndex(o=>o.type==='pass')
  const equalSwap=source==='distortion'&&RESOURCES.every(k=>who.resources[k]===who.resources.food)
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
        const summary=total(stock)===0?tr('Все запасы','All supplies'):name
        menu.push(act(i,`<span class="option-title">${summary}</span>
          <span class="after-cost">${previewDelta(g,opt)}</span>${stakes(opt)}`,'res-option payment'))
        continue
      }
      const missed=after-before<n
      if(!prompt||missed)prompt=(missed?tr('Взять до ','Take up to '):tr('Взять ','Take '))+n
      menu.push(act(i,`<span class="option-title">${picture(k)}${label(k)}</span>
        <span class="after-cost"><b>${before} ${icon('right',15)} ${after}</b>
        <small>${missed?icon('bag',14):''}+${after-before}</small></span>${stakes(opt)}`,'res-option gift'))
    } else if(opt.type==='return'||opt.type==='expedite'){
      const u=who.units.find(u=>u.id===opt.unit)!
      const where=u.pos
      prompt=opt.type==='return'?tr('Кого вернуть в лагерь?','Who returns to camp?'):tr('Завершить ожидание без броска','End a wait without rolling')
      const loss=opt.type==='return'&&u.wait
      const reward=opt.type==='expedite'?expeditionReward(g,opt):where===who.camp?tr('Без изменений','No change'):incomeChange(g,opt)
      menu.push(act(i,`<span class="option-title">${atTile(g,where)} ${who.units.indexOf(u)+1} · ${coord(where)}</span>
        <span class="effect-preview">${loss?picture('decay','pic',label('decay')):reward}${u.wait?`<span class="time-left">${icon('wait',16)}${u.wait}</span>`:''}</span>`,'who'))
      if(loss&&i===candidate)warning=tr('Уход прервёт ожидание и вызовет новый распад.','Leaving ends the wait and triggers another decay.')
    }else if(opt.type==='dream')menu.push(act(i,dreamDeal(who),'wide alternative'))
    else if(opt.type==='heal')menu.push(act(i,icon('heal',18)+tr('Вернуть погибшего','Revive explorer')+`<span>${who.units.length} ${icon('right',15)} ${who.units.length+1}</span>`,'wide alternative'))
    else if(opt.type==='destroy'){
      const b=g.tiles[opt.tile].building!
      menu.push(act(i,`<span class="option-title">${icon(b.kind,20)} ${label(b.kind)} · ${coord(opt.tile)}</span><span class="effect-preview">${incomeChange(g,opt)||tr('Без потери добычи','No production lost')}</span>`,'building-choice'))
      prompt=tr('Какое здание потерять?','Which building to lose?')
    }else if(opt.type==='swap'&&!equalSwap){
      const delta=previewDelta(g,opt)
      const same=`<span>${res(opt.from,who.resources[opt.from])}${icon('swap',16)}${res(opt.to,who.resources[opt.to])}</span><span>${tr('Без изменений','No change')}</span>`
      menu.push(act(i,(delta||same)+stakes(opt),'exchange-choice'))
    }
  }
  if(offer?.amount&&offer.amount>0&&!options.some(o=>o.type==='resource'))prompt=tr('Склад полон','Storage full')
  if(source==='arrival'&&!options.some(o=>o.type==='heal'))warning=who.units.length>=5?tr('Отряд полон.','The team is full.'):tr('Погибших нет.','No fallen explorers.')
  if(source==='dream'&&!options.some(o=>o.type==='dream'))warning=dreamDeal(who,true)
  const convert=tradePicker(g,options,convertIndex)
  if(convert)fallback=convert.foot
  if(pick){
    const type=options[0].type
    const name=type==='return'?tr('Вернуть','Return'):type==='destroy'?tr('Снести','Demolish'):tr('Снять ожидание','End wait')
    fallback=btn('apply-'+candidate,name+(current&&'tile' in current?' · '+coord(current.tile):''),type==='expedite'?'spell':type==='return'?'tent':'build',type==='expedite'?'gold':'warn',disabled(!current))
  }else if(equalSwap){
    // All three legal swaps have the same outcome. Commit the first through
    // the normal handler so queued movement and save cursors still advance.
    fallback=btn('apply-0',battle?tr('К идолу','To the idol'):tr('Дальше','Continue'),'right','gold')
  }else if(source==='dream'&&pass>=0){
    fallback=btn('apply-'+pass,tr('Оставить запасы','Keep supplies'),'bag','gold')
  }else if(source==='composition'&&pass>=0){
    fallback=btn('apply-'+pass,tr('Оставить здания','Keep buildings'),undefined,'trade-pass low keep-buildings')+
      btn('free',tr('Заменить','Replace'),'build','gold')
  }else if(!menu.length&&!convert){
    const next=source==='patience'?'peek':options[0]?.type==='freeBuild'?'free':'ack'
    const follow=next==='peek'?tr('Выбрать клетку','Choose a tile'):next==='free'?tr('К стройке','Build'):
      last==='duplicity'?tr('Открыть распад','Draw decay'):battle?tr('К идолу','To the idol'):tr('Дальше','Continue')
    fallback=btn(next,follow,next==='peek'?'eye':next==='free'?'build':'right','gold')
  }
  const glyph=source&&FACTIONS.includes(source as Faction)?source as Glyph:rolled?atTile(g,rolled.tile!):'compass'
  const prior=effects.filter(e=>e.id<cardAt),earned=effects.filter(e=>e.id>cardAt)
  const tally=rolled?.dice?.length?rolled.dice.join(' + ')+(rolled.bonus?' + '+rolled.bonus:'')+
    (rolled.type==='idol'?' = '+rolled.dice.reduce((x,y)=>x+y,rolled.bonus||0):''):tr('Без броска','No roll')
  const context=rolled?`<div class="check-recap">${icon('dice',18)} ${coord(rolled.tile!)} · ${tally}
    ${rolled.success&&rolled.type==='idol'?picture('idol-2'):''}
    ${prior.map(e=>`<span class="${e.type==='death'?'negative':''}">${compactEffect(e,g)}</span>`).join('')}</div>`:''
  const chain=cards.length>1?`<small class="precursor">${cards.map(c=>label(c)).join(' '+icon('right',15)+' ')}</small>`:''
  const returned=!rolled?prior.filter(e=>e.type==='return').map(e=>`<small class="precursor">${compactEffect(e,g)}</small>`).join(''):''
  const precursor=chain+returned
  const result=earned.length?`<div class="gains">${earned.map(e=>`<span class="${e.type==='death'?'negative':''}">${compactEffect(e,g,true)}</span>`).join('')}</div>`:''
  let rule=last?cardRule(last):''
  if(last&&affected&&!offer&&['welcome','mischief','devotion','blight','banishment'].includes(last))rule=''
  if(last&&!offer&&!affected){
    if(last==='composition')rule=tr('Нет подходящей клетки или здания для замены.','No eligible site or building to replace.')
    if(last==='patience')rule=tr('Все клетки уже известны.','You know every tile already.')
    if(last==='invention')rule=total(who.resources)?tr('Склад полон.','Storage full.'):tr('Запасов нет.','No supplies left.')
    else if(last==='arrival')rule=who.units.length>=5?tr('Склад и отряд полны.','Storage and team full.'):tr('Склад полон. Погибших нет.','Storage full. No fallen explorers.')
    else if(['dream','favor','welcome'].includes(last))rule=tr('Склад полон.','Storage full.')
    else if(['blight','corrosion','detachment'].includes(last))rule=tr('Запасов нет.','No supplies left.')
  }
  if(source==='corrosion'||source==='detachment'&&offer?.amount){
    const amount=Math.min(3,total(who.resources))
    rule=''
    prompt=tr('Отдать ','Give up ')+amount+' '+tr('из запасов','supplies')
  }
  if(source==='detachment'&&!offer?.amount)rule=''
  if(source==='banishment')rule=''
  if(equalSwap)rule=tr('Запасы равны. Обмен ничего не изменит.','Equal stocks. A swap would change nothing.')
  if(source==='merchants')rule=tr('До 5 · один к одному','Up to 5 · one for one')
  if(source==='patience')rule=tr('Только вы увидите, что под ней.','Only you will see what’s underneath.')
  if(source==='composition')rule=pass>=0?tr('Можно бесплатно заменить своё здание.','Replace one of your buildings for free.'):
    options.some(a=>a.type==='freeBuild'&&g.tiles[a.tile].building)?tr('Постройте или замените здание бесплатно.','Build or replace a building for free.'):
    tr('Постройте здание бесплатно.','Build at no cost.')
  if(source==='invention')rule=''
  if(last==='diary'&&affected)rule=''
  if(source==='favor'||source==='dream'||source==='arrival')rule=''
  if(options.some(o=>o.type==='resource')&&options.some(o=>o.type==='dream'||o.type==='heal'))prompt=''
  if(last==='duplicity')rule=tr('Ложное благоденствие!','A false blessing!')
  if(last==='gravity')rule=icon('wait',22)+' '+cardRule(last)
  const noFight=battle&&!conditional&&!(funding[0]??battle.funded)
  const consequence=battle?.last?tr('Выбывание без боя','Elimination without a roll'):tr('Гибель без броска','Death without a roll')
  const ahead=battle?`<div class="queued-fight ${noFight?'lack':''}">${icon(noFight?'skull':'battle',17)} ${noFight?consequence:tr('Затем бой','Then fight')} · ${coord(battle.tile)} ${printCost(battle.price,g.players[0].resources)}</div>`:''
  const body=`${context}${precursor}${rule?`<p class="event-rule">${rule}</p>`:''}${result}${ahead}
    ${prompt?`<h3 class="offer-prompt">${prompt}</h3>`:''}
    ${convert?.body??''}${menu.length?`<div class="event-options${conditional?' before-battle':''}">${menu.join('')}</div>`:''}
    ${warning?`<small class="caution">${warning}</small>`:''}`
  if(last)return playingCard(last,badge,body,fallback)
  return planning?dock(t,glyph,body,'encounter','close',fallback,tr('Заклинание · раз за партию','Spell · once per game')):
    dock(t,glyph,body,'encounter','',fallback)
}

