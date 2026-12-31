import {type Game,type GameEvent,type TileKind,type Card,RESOURCES,MAX_UNITS,XP_GOAL,IDOL_GOAL,IDOL_TARGET,secondDie,cap,idolCost,idolBonus,idolChance,covers,visibleKind,isResource,WAIT_TURNS,DECAY_COUNTS,BLESSING_COUNTS} from './sim'
import {tr,coord,names,escape,prefs,familiar} from './state'
import {tileName,label,xpLabel,apLabel,tileRule,cardRule} from './text'
import {btn,ib,icon,avatar,dialog,picture,printCost,res} from './ui'
import {dock,atTile,incomeChange} from './dock'
import {palette} from './assets'
import {cardBack,illustration} from './cards'
import {diceSlot} from './render/die-slot'
import {type Beat,openingRounds,values} from './timeline'

export type Phase='ready'|'rolling'|'settled'
const add=(a:number[])=>a.reduce((s,n)=>s+n,0)
const dieValue=(n:number|undefined,phase:Phase)=>phase!=='settled'?tr('Кубик','Die'):tr('Выпало ','Rolled ')+n
const rollTitle=()=>tr('Бросить','Roll')
function button(phase:Phase,after:string,act='advance',before=rollTitle()){
  return phase==='ready'?btn('roll',before,'dice','gold roll-go'):
    phase==='rolling'?btn('skipRoll',tr('Показать результат','Show result'),'fast','soft skip-dice'):
    btn(act,after,'right','gold roll-go')
}
function bone(n:number|undefined,phase:Phase,small=false){
  return diceSlot(dieValue(n,phase),small?'small':'large')
}
function openingGoals(){
  const or=`<i>${tr('или','or')}</i>`
  return `<span class="opening-goals" aria-label="${tr('Для победы достаточно одного условия','Meet any one goal to win')}">
    ${icon('trophy',17)}<span>${picture('xp','pic',label('xp'))}${XP_GOAL}<b>${xpLabel()}</b></span>${or}
    <span>${picture('idol-2','pic',label('idol'))}${IDOL_GOAL}<b>${tr('идола','idols')}</b></span>${or}
    <span>${tr('Последний отряд','Last team standing')}</span></span>`
}
export function openingPanel(g:Game,index:number,phase:Phase){
  const rounds=openingRounds(g)
  const round=rounds[index],settled=phase==='settled',last=settled&&index===rounds.length-1
  const best=settled?Math.max(...round.map(e=>add(e.dice!))):0
  const title=settled?(last?(g.first===0?tr('Вы начинаете','You go first'):tr('Начинает '+names(g.first),names(g.first)+' goes first')):tr('Ничья','Tie')):
    index?tr('Переброс лидеров','Tiebreaker'):tr('Кто ходит первым?','Who goes first?')
  const go=last?(!familiar&&prefs.tips?openingGoals():tr('Сумма на кубиках · ','Total · ')+best):
    settled?tr('Лидеры бросают ещё раз','Tied teams roll again'):
    index?tr('Бросают только лидеры','Only the leaders roll again'):tr('Начинает отряд с большей суммой','Highest total goes first')
  const act=button(phase,last?tr('На остров','To the island'):tr('Перебросить','Roll again'),'initiative',index?tr('Перебросить','Roll again'):tr('Бросить кубики','Roll dice'))
  return dialog(`${ib('pause',tr('Пауза','Pause'),'pause','dismiss opening-pause',19)}<h2 aria-live="polite">${title}</h2><p class="roll-instruction">${go}</p>
   <div class="opening-list count-${round.length}">${round.map(e=>{
      const crossed=settled&&add(e.dice!)===best
      return `<article class="initiative-row ${crossed?'leader':''}" style="--team:${palette[e.player]}">
        <div class="captain">${avatar(e.player)}<b>${names(e.player)}</b></div>
        <div class="init-roll">${e.dice!.map(n=>bone(n,phase,true)).join('')}</div>
        <span class="init-total">${crossed&&last?icon('crown',20):''}${settled?add(e.dice!):'?'}</span></article>`
    }).join('')}</div>
    <div class="dialog-foot">${act}</div>`,title,'opening throw-'+phase,'')
}
export function openingValues(g:Game,index:number){return openingRounds(g)[index].flatMap(e=>e.dice!)}
function prizeName(kind:TileKind,g:Game,hit:boolean,id=0,later=false):string{
  const p=g.players[id]
  if(!hit){
    if(kind==='altar'||kind==='village'){
      const available=RESOURCES.filter(k=>p.resources[k]<cap(p))
      if(!available.length)return icon('bag',18)+tr('Склад полон','Storage full')
      if(id!==0)return icon('bag',18)+tr('Припасы','Supplies')
      const or=`<small>${tr('или','or')}</small>`
      return `<span class="gift-options">${available.map(k=>res(k,'+'+Math.min(5,cap(p)-p.resources[k]))).join(or)}</span>`
    }
    if(kind==='rift')return icon('skull',20)+(p.units.length===1?tr('Выбывание','Elimination'):tr('Гибель','Explorer lost'))
    if(kind==='idol')return icon('skull',19)+(p.units.length===1?tr('Выбывание','Elimination'):tr('Гибель и распад','Death and decay')+(id===0?cardBack('decay'):''))
    return cardBack('decay')+tr('Распад','Decay')
  }
  if(kind==='idol'){
    if(p.idols===IDOL_GOAL-1||p.xp===XP_GOAL-1)return icon('trophy',22)+tr('Победа','Victory')
    const gap=XP_GOAL-p.xp
    const art=id===0?cardBack('blessing'):picture('blessing','pic',label('blessing'))
    const ending=gap<=6?`<span class="possible-finish" role="img" aria-label="${tr('Победа или благоденствие','Victory or blessing')}">${icon('trophy',17)} ${tr('или','or')} ${art}</span>`:
      `<span role="img" aria-label="${label('blessing')}">${art}</span>`
    return picture('idol-2','pic',label('idol'))+' + 1–'+Math.min(6,gap)+' '+tr('опыта','XP')+' '+ending
  }
  if(kind==='ruins')return picture('xp')+'+'+Math.min(2,XP_GOAL-p.xp)+' '+xpLabel()
  if(kind==='rift'||kind==='burial')return icon('shield',20)+tr('В безопасности','Safe')
  if(kind==='fertility'){
    const got=RESOURCES.filter(k=>later||p.resources[k]<cap(p))
    return got.length?got.map(k=>res(k,'+1')).join(''):icon('bag',20)+tr('Склад полон','Storage full')
  }
  if(kind==='altar')return p.units.length<MAX_UNITS?icon('recruit',21)+tr('Новобранец','New recruit'):icon('units',20)+tr('Отряд полон','Team full')
  return cardBack('blessing')+tr('Благоденствие','Blessing')
}
export type Deck='decay'|'blessing'
/** The glossary is independent of the shuffled match decks. */
export function deckPanel(deck:Deck){
  const cards=deck==='decay'?DECAY_COUNTS:BLESSING_COUNTS
  const body=Object.entries(cards).map(([name,n])=>`<article>${illustration(name as Card)}
    <h3>${label(name as Card)} <small>×${n}</small></h3>
    <p>${cardRule(name as Card)}</p></article>`).join('')
  return dock(label(deck),cardBack(deck),`<div class="deck-index">${body}</div>`,
    'deck '+(deck==='decay'?'faded':'blessed'),'close','',
    tr('Состав колоды в начале партии','Original deck composition'))
}
function branchDeck(g:Game,kind:TileKind,success:boolean):Deck|undefined{
  const p=g.players[0]
  if(kind==='idol'){
    if(success)return p.idols<IDOL_GOAL-1&&p.xp<XP_GOAL-1?'blessing':undefined
    return p.units.length===1?undefined:'decay'
  }
  if(success)return ['spirit','magic','village'].includes(kind)?'blessing':undefined
  return ['spirit','magic','burial','ruins','fertility'].includes(kind)?'decay':undefined
}
function outcomes(g:Game,kind:TileKind,won?:boolean,laterFor?:number,interactive=false){
  const idol=kind==='idol'
  const either=kind==='village'||kind==='altar'
  const safe=idol&&idolChance(g.players[0])===1
  const branch=(success:boolean)=>{
    if(!success&&safe)return ''
    const result=prizeName(kind,g,success,laterFor,laterFor!==undefined)
    const numeric=success?(idol?'9+':'4–6'):(idol?(idolBonus(g.players[0])===6?'8':2+idolBonus(g.players[0])+'–8'):'1–3')
    const deck=interactive?branchDeck(g,kind,success):undefined
    const tag=deck?'button':'div'
    const peek=deck?` data-act="deck-${deck}" aria-haspopup="dialog"`:''
    const explain=deck?`${icon('help',16,'deck-help')}<em class="sr">${tr('Посмотреть колоду','Inspect deck')} · ${label(deck)}</em>`:''
    return `<${tag}${peek} class="branch ${success?'high':either?'neutral':'low'} ${won===undefined?'':won===success?'hits':'misses'}">
     <b>${numeric}${won===success?icon('check',16):''}</b><span>${result}${explain}</span></${tag}>`
  }
  return `<div class="paths">${branch(false)}${branch(true)}</div>`
}
/** A waiting site may resolve several turns from now. Show its reward,
 * independent of today's free storage, for the team actually on the site. */
export function countdown(g:Game,kind:TileKind,owner:number,left:number,detail=false){
  return `<div class="site-clock"><div>${icon('wait',16)} ${tr('Ходов до броска','Turns until roll')} <b>${left}</b></div>
    ${outcomes(g,kind,undefined,owner,detail)}</div>`
}
function stakes(g:Game,from:number){
  const kind=visibleKind(g,from)
  const benefit=kind==='ruins'?'+'+Math.min(2,XP_GOAL-g.players[0].xp)+' '+xpLabel():
    kind==='fertility'?tr('+1 каждого ресурса','+1 of each resource'):tr('благоденствие','blessing')
  return tr('Упустите шанс на ','Give up a chance at ')+benefit+'.'
}
function bonusStrip(g:Game){
  const p=g.players[0]
  if(!idolBonus(p))return ''
  return `<div class="bonus-strip">${p.faction?`<span>${icon('tent',16)} ${tr('Лагерь','Camp')} +${p.level}</span>`:''}
   ${p.diaries?`<span>${icon('diary',16)} ${tr('Дневник','Journal')} +${p.diaries} · ${tr('на один бой','one fight')}</span>`:''}</div>`
}
function purse(g:Game,paid=false){
  const p=g.players[0]
  return `<div class="buy-in"><small>${paid?tr('Отдано','Paid'):tr('Бой','Fight')}</small>${printCost(idolCost(p),paid?undefined:p.resources)}${!paid?`<span>${icon('bolt',15)} 1</span>`:''}</div>`
}
function oddsBar(chance:number,neutral=false){
  return `<i class="odds-bar${neutral?' either':''}" aria-hidden="true" style="--cut:${(1-chance)*100}%"></i>`
}
/** The intermediate display only receives a visible face and public modifiers.
 * Rebuilding a paused tray restores the conditional odds from that same face. */
export function firstLanding(root:HTMLElement,first:number,bonus:number){
  const header=root.querySelector<HTMLElement>('.trial.idol.throw-rolling .trial-target')
  if(!header||header.classList.contains('next-die'))return
  const {need,faces,maximum}=secondDie(first,bonus)
  const tip=!faces?`${tr('Макс.','Max')} <b>${maximum}</b>`:faces===6?tr('Любая грань','Any roll'):
    `${tr('Нужно','Need')} <b>${need}${need===6?'':'+'}</b>`
  header.classList.add('next-die')
  if(!faces)header.classList.add('low')
  header.innerHTML=`<span>${tip}</span>${oddsBar(faces/6)}<strong>${Math.round(100*faces/6)}%</strong>`
  const slot=root.querySelector('.trial.idol .throw-slot')
  slot?.setAttribute('aria-label',dieValue(first,'settled'))
  slot?.classList.add('landed')
}
function diceTable(g:Game,kind:TileKind,phase:Phase,nums:number[],won?:boolean,preview=false){
  const idol=kind==='idol',bonus=idol?idolBonus(g.players[0]):0
  const chance=idol?idolChance(g.players[0]):.5
  const count=idol?2:1,settled=phase==='settled'
  const sum=settled?add(nums)+bonus:0
  const target=idol?IDOL_TARGET+'+':'4+'
  const neutral=kind==='village'||kind==='altar'
  const verdict=settled&&idol?(won?tr('Идол высвобожден','Idol released'):tr('Идол устоял','Idol resisted')):''
  const goal=neutral?tr('Два исхода','Two outcomes'):`${tr('Цель','Target')} <b>${target}</b>`
  const reading=settled?(idol?`<strong class="verdict">${verdict}</strong>`:
      `<span class="single-readout" role="status">${tr('Выпало','Rolled')} <b>${sum}</b></span>`):
      `<strong>${neutral?tr('По 50%','50% each'):Math.round(chance*100)+'%'}</strong>`
  return `<div class="trial ${idol?'idol':'single'} throw-${phase}">
     <div class="trial-target${settled&&!won&&!neutral?' low':''}" aria-live="polite">
       <span>${goal}</span>${settled?'<i></i>':oddsBar(chance,neutral)}${reading}</div>
     <div class="tray" ${preview?'':phase==='ready'?'data-throw="roll"':phase==='rolling'?'data-throw="skipRoll"':''}>
       <div class="tray-bones">${Array.from({length:count},(_,i)=>bone(nums[i],phase)).join('')}${bonus?`<span class="roll-mod">+${bonus}</span>`:''}</div>
     </div>
     ${settled&&idol?`<div class="rolled-sum ${won?'high':'low'}" role="status">
       <strong>${nums.join(' + ')}${bonus?' + '+bonus:''} = <b>${sum}</b></strong></div>`:idol?bonusStrip(g)||'<div class="bonus-strip no-mod"></div>':''}
     ${outcomes(g,kind,settled?won:undefined,undefined,phase!=='rolling')}
   </div>`
}
export function riskPanel(g:Game,unitId:number,tile:number){
  const p=g.players[0],u=p.units.find(v=>v.id===unitId)!
  const kind=tile>=100?'camp':visibleKind(g,tile)
  const danger=kind==='idol'&&!g.tiles[tile].spent
  const abandon=u.wait>0
  const cost=idolCost(p),enough=covers(p.resources,cost)
  const title=danger?idolNameFor(tile):abandon?tr('Прервать ожидание?','Leave this site?'):tileName(kind,tile)
  const revealed=tile<100&&kind&&kind!=='camp'&&!g.tiles[tile].open
  const checks=!!revealed&&kind!=='cache'&&kind!=='lightning'&&kind!=='obstacle'&&kind!=='empty'&&!isResource(kind)&&!WAIT_TURNS[kind]
  const shortage=danger&&!enough
  const short=shortage?RESOURCES.filter(k=>cost[k]>p.resources[k]).map(k=>res(k,cost[k]-p.resources[k],true)).join(''):''
  const loss=abandon?`<button class="leave-warning" data-act="deck-decay" aria-haspopup="dialog">${picture('decay')}<span><b>${tr('Сначала распад','Decay first')} ${icon('wait',16)} ${u.wait} ${icon('help',15,'deck-help')}</b>
    <p>${danger&&!shortage?tr('Без припасов погибнете без броска.','Shortfall means death without a roll.'):stakes(g,u.pos)}
    ${!kind&&p.faction!=='explorers'?tr('При столкновении с препятствием останетесь на месте без штрафа.','A boulder blocks the step without interrupting the wait.'):''}</p></span></button>`:''
  const body=loss+(danger?purse(g):'')+
    (shortage?`<div class="fatal">${icon('skull',38)}<b>${abandon?tr('Если дойдёте до идола','If you reach the idol'):tr('Гибель без броска','Death without a roll')}</b>
       <span>${tr('Не хватает','Short by')} ${short}</span>
       <p>${abandon?(p.units.length===1?tr('Гибель без броска. Вы выбываете.','Death without a roll. Team eliminated.'):tr('Гибель без броска и распад.','Death without a roll and decay.')):
         p.units.length===1?tr('Это ваш последний исследователь. Вы выбываете.','This is your last explorer. Your team will be eliminated.'):tr('Вы потеряете исследователя и вытянете карту распада.','Lose this explorer and draw a decay card.')}${p.units.length>1&&!abandon?` <button class="decay-help" data-act="deck-decay" aria-haspopup="dialog" aria-label="${label('decay')}">${icon('help',18)}</button>`:''}${p.diaries?' '+tr('Дневник сгорит.','Journal bonus spent.'):''}</p></div>`:
     danger||checks?diceTable(g,kind as TileKind,'ready',[],undefined,true):revealed?`<p>${tileRule(kind)}</p>`:'')
  const fatal=shortage&&!abandon
  const forfeit=p.units.length===1?tr('Выбыть','Be eliminated'):tr('Погибнуть','Lose explorer')
  const intent=abandon?tr('Уйти','Leave'):shortage?forfeit:danger?tr('В бой','Challenge'):checks?tr('Шаг и бросок','Move and roll'):tr('Шагнуть','Step')
  const back=shortage?tr('Отступить','Retreat'):abandon?tr('Остаться','Stay'):tr('Назад','Back')
  const avoid=shortage||abandon
  const footer=btn('close',back,'left',avoid?'gold retreat':'soft')+
    btn('risk-'+tile,intent,fatal?'skull':danger&&enough&&!abandon?'dice':'step',avoid?'warn commit-risk':'gold')
  const rate=!abandon&&(danger||checks)?incomeChange(g,{type:'move',unit:unitId,to:tile}):''
  const explorer=p.units.indexOf(u)+1
  const overline=abandon?coord(u.pos)+' → '+coord(tile):coord(tile)+' · '+(danger?tr('Исследователь ','Explorer ')+explorer:tr('Шаг','Step')+' −1 '+apLabel(1))
  const badge=danger?icon('units',14)+' '+explorer:icon('bolt',13)+' −1'
  const shift=rate?`<span class="risk-yield"><span>${coord(tile)} · ${badge}</span><span>${tr('Добыча','Yield')} ${rate}</span></span>`:overline
  return dock(title,atTile(g,danger||!abandon?tile:u.pos),body,'risk'+(shortage?' unfunded':'')+(abandon?' leaving':''),'close',footer,
    shift)
}
const idolNameFor=(tile:number)=>tileName('idol',tile)
function rewardBody(b:Beat,phase:Phase){
  const event=b.roll!,p=b.before.players[0],settled=phase==='settled'
  const gain=settled?Math.min(event.amount!,XP_GOAL-p.xp):0
  const total=add(event.dice!)+(event.bonus||0)
  const gap=XP_GOAL-p.xp,canWin=p.idols<IDOL_GOAL&&gap<=6
  const range=gap===1?'+1':'1–'+Math.min(6,gap)
  return `<div class="trial reward throw-${phase}">
    <div class="release">${icon('check',17)} ${event.dice!.join(' + ')}${event.bonus?' + '+event.bonus:''} = ${total} ${icon('right',17)} ${picture('idol-2','pic',label('idol'))} +1</div>
    <div class="reward-header">${tr('Бросок на опыт','XP roll')}<strong>${settled?'+'+gain:range} ${picture('xp','pic',label('xp'))}</strong></div>
    <div class="tray" data-throw="${settled?'':phase==='ready'?'roll':'skipRoll'}"><div class="tray-bones">${bone(event.amount,phase)}</div></div>
    <div class="xp-bar"><i style="width:${p.xp*5}%"></i><b style="width:${gain*5}%"></b></div>
    <div class="xp-number">${p.xp+gain} / 20 ${xpLabel()}</div>
    ${canWin&&!settled?`<small class="xp-to-win">${icon('trophy',16)} ${gap}+ ${tr('для победы','to win')}</small>`:''}
    ${settled&&event.amount!>gain?`<small>${tr('Достигнут предел опыта','XP limit reached')}</small>`:''}
   </div>`
}
export function rollPanel(b:Beat,phase:Phase,after?:Beat){
  const e=b.roll!,tile=e.tile!,g=b.before
  const clash=b.kind==='idol',prize=b.kind==='reward'
  const title=prize?tr('Идол высвобожден','Idol released'):tileName(e.kind!,tile)
  const u=g.players[0].units.findIndex(u=>u.id===e.unit)+1
  const sub=coord(tile)+(u?' · '+tr('Исследователь ','Explorer ')+u:'')
  let body=''
  if(prize)body=rewardBody(b,phase)
  else if(clash&&!e.dice?.length)body=`<div class="fatal">${icon('skull',42)}<b>${tr('Погиб без броска','Lost without a roll')}</b><p>${tr('На бой не хватило припасов.','Not enough supplies to fight.')}</p></div>`
  else body=(clash?purse(g,true):'')+diceTable(g,e.kind!,phase,values(b),e.success)
  const more=b.after.winner!==null||!b.after.players[0].units.length?tr('Итоги','Results'):after?.kind==='reward'?tr('Бросить на опыт','Roll for XP'):
    after?.kind==='blessing'||after?.kind==='decay'?tr('Открыть карту','Reveal card'):b.after.pending?tr('Выбрать','Choose'):
    after?.kind==='check'?tr('Дальше','Next')+' · '+coord(after.tile!):after?tr('Дальше','Continue'):tr('К отряду','Back to team')
  return dock(title,atTile(g,tile),body,'roll-scene throw-'+phase,'',button(phase,more),sub)
}

export function rivalRoll(b:Beat,phase:Phase){
  const e=b.roll!,g=b.before,i=e.player,reward=b.kind==='reward'
  const result=phase==='settled',numbers=values(b)
  const target=reward?'1–6':b.kind==='idol'?'9+':'4+'
  const line=reward?tr('Опыт','XP'):tileName(e.kind!,e.tile!)
  const bonus=!reward&&e.bonus?' · '+icon('dice',15)+' +'+e.bonus:''
  const setup=e.kind==='village'||e.kind==='altar'?tr('По 50%','50% each'):
    reward?target+' '+xpLabel():tr('Цель ','Target ')+target+bonus
  const out=reward?'+'+Math.min(numbers[0],XP_GOAL-g.players[i].xp)+' '+xpLabel():!numbers.length?icon('skull'):prizeName(e.kind!,g,!!e.success,i)
  return `<div class="rival-cast">${avatar(i)}<span><small>${names(i)} · ${line}</small><b>${result?out:setup}</b></span>
    <div class="tray-bones">${numbers.map(n=>bone(n,phase,true)).join('')}</div></div>`
}

