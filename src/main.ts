import './style.css'
import {installArt, art, palette} from './assets'
import {botAction, legalActions, loadGame, newGame, saveGame, step, visibleKind, type Game,type Action,type Resources,type GameEvent,type GameOptions,type Faction,type Difficulty} from './sim'
import {prefs, tr, byId, setup, escape, read, write, remember, names, coord, signed, example, knowBasics} from './state'
import {btn,icon,logo,avatar,dialog,ib,picture,die} from './ui'
import {menu,coastline,initCover,setupPanel,settingsPanel,guide,aboutPanel} from './menus'
import {hud,tip,info,inspectPanel,journal,pausePanel,endPanel,scorePanel,supplyPanel} from './hud'
import type {Distribution} from './payment'
import {changePayment,buildingPanel,buildSlots,firstSite,campPanel,confirmPanel,researchPanel,defaultPayment,spellPanel,eventGroup,endPreview} from './actions'
import {tileName,eventText,label,xpLabel,apLabel,resourceMessage} from './text'
import {sound} from './sound'
import {pendingHistory} from './activity'
import {botDelay,recap} from './recap'
import {transfer,clearTransfers} from './render/transfers'
import {dealCard,skipDeal,cancelDeal} from './render/deal'
import {anchorCaption,mapHintPoint} from './render/anchor'
import {forecast,hazardAt} from './forecast'
import {tileIntent,reversible,islandOptions,type Step} from './control'
import {arrowBerth,pickBerth,berth,stageCamps,type Berth} from './coast'
import {march,pathTo} from './path'
import {prepareCards,cardBack} from './cards'
import {tradeSelection,changeTradeAmount} from './trade'
import {attachDock,freeDock,isDock,highlightForecast,stepTip} from './dock'
import {riskPanel,rollPanel,firstLanding,openingPanel,openingValues,rivalRoll,deckPanel,type Deck,type Phase} from './trials'
import {diceStage,castTime} from './render/dice'
import {CastClock} from './render/cast-clock'
import {openSlot,parkForReload,takeReload} from './reload'
import {sequence,unpack,pack,isCard,openingRounds,throwsDice,values,type Sequence,type Beat,type Resume} from './timeline'
import {lessonOptions,lessonLeader,lessonHint,lessonComplete,accepts,instruction} from './lesson'
import {Board} from './render/board'
import {Library} from './render/library'
import {Table} from './render/table'
import {xy,type BoardActions,type Surface,type Hit} from './render/types'

type Modal='setup'|'replace'|'settings'|'guide'|'about'|'pause'|'scoreboard'|'journal'|'build'|'camp'|'research'|'spell'|'inspect'|'risk'|'end'|'result'|'lost'|'encounter'|'free'|'import'|'opening'|'loading'|'taught'|'throw'|'supply'|'deck'
let deck:Deck='decay'
let factionList=false
const root=byId('stage'), screen=byId('screen'), overlay=byId('modal'), scene=byId('scene'), hint=byId('hint')
let saved:Game|null=null, game:Game|null=null
let savedView:string|null=null
// A proposed island has no playable turn or save slot until Land is pressed.
type Shore={match:Game;previous?:Game}
let shore:Shore|undefined
let editing:typeof setup|undefined
// A preview never owns the save, game, journal or RNG. Only the player's
// final target turns it into a real transaction (see planSpell and apply).
let casting:Game|null=null
let surface:Surface|undefined
let lostWebGL=false
let selected=0, pointing:number|null=null, inspecting=0, site=0, risk=0,guideTab=0
let peeking=false, busy=false, spectating=false, starting=false,hasSaved=true
let lastEffects:GameEvent[]=[],payment:Distribution={pay:{food:5,ore:5,wood:5}},exchangeIndex=-1
type Bookmark={act:string,index:number}
function rememberFocus(owner:HTMLElement):Bookmark|undefined{
  const el=document.activeElement
  const act=el instanceof HTMLElement&&owner.contains(el)?el.dataset.act:undefined
  if(!act)return
  return {act,index:[...owner.querySelectorAll('[data-act="'+act+'"]')].findIndex(x=>x===el)}
}
function focusAgain(owner:HTMLElement,key?:Bookmark){
  if(!key)return
  const buttons=owner.querySelectorAll<HTMLButtonElement>('[data-act="'+key.act+'"]')
  const target=buttons[key.index]
  if(target&&!target.disabled)target.focus({preventScroll:true})
}
let overlayFocus:Bookmark|undefined
let banner='',bannerTimer=0,noticeTimer=0,inputTimer=0,actionTimer=0,botTimer=0
let incoming:Game|null=null
let history:Modal[]=[]
const underlays=new Map<Modal,{key?:Bookmark,scroll:number,entries?:string[],folded:boolean}>()
let folded=false, candidate=-1, recent:number[]=[], highlighted:number|null=null
let run:(Sequence&{trail?:number[]})|null=null, beatIndex=0, openingIndex=0, phase:Phase='ready', autoCast=false
let savedCursor:Resume|null=null, incomingCursor:Resume|null=null
let disposeCast=()=>{}, disposeRival=()=>{}
let phaseTimer=0, castFrame=0, closeTimer=0
let lastShot=0
let turnAt=0, sounded=false, impacts=0
let showRecap=false
type Order={match:Game;selected:number;turnAt:number;recent:number[];showRecap:boolean;action:Action}
const orders:Order[]=[]
const throwTime=new CastClock()
function startCast(){throwTime.reset();sounded=false;impacts=0}
const diceMotion=()=>prefs.motion&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches
const slowDuel=()=>state()==='throw'&&beat()?.kind==='idol'&&!prefs.quickRolls&&diceMotion()
const beat=()=>run?.beats[beatIndex]
const nextBeat=()=>run?.beats[beatIndex+1]
function holdCast(){
  cancelAnimationFrame(castFrame)
  clearTimeout(phaseTimer)
  throwTime.hold()
}
type DuelCast={duration:number,stagger:number,first:number,bonus:number}
function animateCast(total:number,impact?:number,count=1,duel?:DuelCast){
  let shown=false
  const tick=(now:number)=>{
    const elapsed=throwTime.frame(now)
    if(impact!==undefined&&impacts===0&&elapsed>=impact){
      impacts=1
      sound.fx(count>1&&!duel?'dice':'die')
    }
    if(duel){
      if(!shown&&elapsed>=duel.duration){
        shown=true
        firstLanding(overlay,duel.first,duel.bonus)
      }
      if(impacts===1&&impact!==undefined&&elapsed>=duel.stagger+impact){
        impacts=2
        sound.fx('die',.83)
      }
    }
    if(elapsed>=total)settleRoll()
    else castFrame=requestAnimationFrame(tick)
  }
  castFrame=requestAnimationFrame(tick)
}
const inStory=()=>!!run||history.includes('opening')
const clearStage=()=>{holdCast();clearTimeout(closeTimer);disposeCast();disposeCast=()=>{};disposeRival();disposeRival=()=>{}}
let hoverKey='',hoverX=0,hoverY=0
let routes:number[]=[]
let touchDown=false,ignoreLift=false
let training=false
const library=new Library()
const state=()=>history[history.length-1]
const g=()=>game!
const decision=()=>casting??g()
const actions=()=>game?legalActions(game):[]
const isHuman=()=>!!game&&game.active===0&&game.winner===null
const sessionOver=()=>game!==null&&game.winner!==null
const stopTimers=()=>{clearStage();clearTimeout(actionTimer);clearTimeout(botTimer);clearTimeout(bannerTimer);clearTimeout(noticeTimer);clearTimeout(inputTimer)}
const defaultSelection=(match:Game)=>match.players[0].units.find(u=>!u.wait)?.id??match.players[0].units[0]?.id??0
const unit=()=>game?.players[0].units.find(u=>u.id===selected)
const choices=()=>isHuman()?legalActions(decision()):[]
function moveAction(i:number){
  return choices().find((a):a is Step=>a.type==='move'&&a.unit===selected&&a.to===i)
}
function previewMove(i:number){
  if(!game||state()||training||busy||run||peeking)return
  const intent=tileIntent(game,selected,i,moveAction(i))
  if(intent.what==='move')return {move:intent.move,steps:1}
  if(intent.what==='inspect'&&i<100&&!game.players[0].units.some(u=>u.pos===i)){
    const path=pathTo(game,selected,i)
    if(path)return {move:{type:'move',unit:selected,to:i} as Step,steps:path.length}
  }
}
function inspectedPath(){
  if(!game||history.length!==1||state()!=='inspect'||training||peeking||run||casting||busy)return
  return pathTo(game,selected,inspecting)
}
function inspectContent(){
  const path=inspectedPath()
  const action:Step|undefined=path?{type:'move',unit:selected,to:inspecting}:
    history.length===1&&!run&&!training&&!peeking?moveAction(inspecting):undefined
  return inspectPanel(g(),inspecting,action,history.length>1||!!run||training||peeking,selected,path?.length)
}
const viewKey=(g:Game)=>JSON.stringify([g.seed,g.players.length,g.nextEvent,g.rng])
// Selection and read status are local preferences. Save files and the
// simulation never need them, even if a browser loses the preference store.
function saveView(){
  if(training||!saved)return
  savedView=JSON.stringify({key:viewKey(saved),selected,turnAt,recent,showRecap})
  if(hasSaved)write('mapView',savedView)
}
function restoreView(match:Game){
  try{
    const data=JSON.parse(savedView||read('mapView')||'null')
    if(data?.key!==viewKey(match))return
    if(match.players[0].units.some(u=>u.id===data.selected))selected=data.selected
    if(typeof data.showRecap==='boolean')showRecap=data.showRecap
    if(Number.isSafeInteger(data.turnAt)&&data.turnAt>0&&data.turnAt<=match.nextEvent)turnAt=data.turnAt
    if(Array.isArray(data.recent))recent=[...new Set<number>(data.recent.filter((t:unknown)=>typeof t==='number'&&Number.isInteger(t)&&t>=0&&t<100))]
  }catch{/* Stale UI preferences cannot invalidate a saved match. */}
}
function cache(g:Game,entering=false,cursor:Resume|null=null){
  if(training)return
  saved=g.winner===null?g:null
  savedCursor=saved?cursor:null
  const ok=write('game',saved?pack(saved,savedCursor):null)
  if(!ok&&saved&&(hasSaved||entering)){
    notify(tr('Автосохранение недоступно. Скачайте партию в меню.','Autosave unavailable. Download your save from the menu.'),'warning',4400)
  }
  hasSaved=ok
  saveView()
}
function hideTip(){
  window.clearTimeout(inputTimer)
  hoverKey=''
  hint.hidden=true
}
function tooltip(x:number,y:number,html:string,key:string,wait=360){
  hoverX=x;hoverY=y
  const place=()=>{
    const panel=isDock(state())&&!folded?overlay.querySelector('.dock .panel')?.getBoundingClientRect():null
    // The map and the active choice are two distinct reading areas. Keep
    // hints within the map, including a cursor near the dock's inner edge.
    const side=!!panel&&panel.left>innerWidth*.22
    const right=panel&&side?panel.left-8:innerWidth-9
    const bottom=panel&&!side?panel.top-8:innerHeight-9
    const top=panel&&bottom>145?(overlay.querySelector('.map-strip')?.getBoundingClientRect().bottom??3)+6:9
    hint.style.maxWidth=Math.min(292,Math.max(1,right-9))+'px'
    if(right<190){hint.hidden=true;return}
    if(panel&&hint.querySelector('.info-tile')||hint.offsetHeight>bottom-top||hint.scrollWidth>right-9)hint.classList.add('brief')
    const r=hint.getBoundingClientRect()
    if(r.height>bottom-top||hint.scrollWidth>right-9){hint.hidden=true;return}
    if(surface&&/^(cell|key)-\d+$/.test(key)){
      const active=unit()?.pos
      const tile=Number(key.split('-')[1])
      const path=game&&active!==undefined?pathTo(game,selected,tile):undefined
      const tiles=active===undefined?[tile]:routes.includes(tile)?[active,...routes]:path?[active,...path]:[tile]
      const pos=mapHintPoint(surface,tiles,{x:hoverX,y:hoverY},r,{x:9,y:top,width:right-9,height:bottom-top},!!panel)
      hint.style.left=Math.round(pos.x)+'px';hint.style.top=Math.round(pos.y)+'px'
      return
    }
    const offset=hoverY+r.height+24>bottom?-r.height-20:22
    const px=hoverX+r.width+22<right?hoverX+17:hoverX-r.width-17
    hint.style.left=Math.max(9,Math.min(right-r.width,px))+'px'
    hint.style.top=Math.max(top,Math.min(bottom-r.height,hoverY+offset))+'px'
  }
  if(key===hoverKey){if(!hint.hidden)place();return}
  hideTip();hoverKey=key
  inputTimer=window.setTimeout(()=>{if(key===hoverKey){hint.classList.remove('brief');hint.innerHTML=html;hint.hidden=false;place()}},wait)
}
function notify(text:string,glyph:Parameters<typeof icon>[0]='info',duration=2100){
  clearTimeout(noticeTimer)
  const l=byId('notices')
  l.innerHTML=`<div class="notice${game&&!state()&&['step','eye','compass','wait'].includes(glyph)?' guidance':''}">${icon(glyph,19)}<span>${text}</span></div>`
  noticeTimer=window.setTimeout(()=>{l.replaceChildren()},duration)
}
function announce(text:string){
  byId('announcement').textContent=text
}
function setBanner(html:string,ms:number){
  clearTimeout(bannerTimer)
  banner=html
  const node=screen.querySelector('.field-status')
  if(node)node.innerHTML=html?`<div class="turn-notice">${html}</div>`:''
  bannerTimer=window.setTimeout(()=>{banner='';screen.querySelector('.field-status')?.replaceChildren()},ms)
}
function setSelection(){
  if(shore&&surface){
    surface.mark({selected:0,next:[shore.match.players[0].gate],pointing:null,peeking:false,active:true,coast:true,station:'flag'})
    return
  }
  if(!game||!surface)return
  const task=training?instruction(game,selected):null
  const legal=task?choices().filter(a=>accepts(task,a)):choices()
  const v=state()
  const next=legal.flatMap(a=>a.type==='move'&&a.unit===selected?[a.to]:peeking&&a.type==='peek'?[a.tile]:[])
  const active=isHuman()&&!busy&&!inStory()
  let targets:number[]=[]
  let station:Parameters<Surface['mark']>[0]['station']
  let point=pointing
  const path=inspectedPath()
  if(v==='build'||v==='free'){
    station='build'
    targets=training?[84]:[...new Set(legal.flatMap(a=>a.type==='build'||a.type==='freeBuild'?[a.tile]:[]))]
    point=site>=0?site:null
  }else if(v==='risk'){station='battle';targets=[risk];point=risk}
  else if(v==='inspect'){station='inspect';targets=path??[];point=inspecting}
  else if(v==='throw'){
    const t=beat()?.tile
    if(t!==undefined){targets=[t];point=t}
  }else if(v==='camp'||v==='research'){station='flag';point=100}
  else if(v==='encounter'){
    const p=game.players[0]
    for(const a of legal){
      if(a.type==='destroy'||a.type==='freeBuild'){targets.push(a.tile);station=a.type==='destroy'?'skull':'build'}
      if(a.type==='return'||a.type==='expedite'){
        station=a.type==='return'?'step':'spell'
        const u=p.units.find(u=>u.id===a.unit)
        if(u)targets.push(u.pos)
      }
    }
    const a=legal[candidate]
    if(a&&'tile' in a)point=a.tile
    else if(a&&'unit' in a)point=p.units.find(u=>u.id===a.unit)?.pos??null
  }
  const moving=!v&&active
  routes=moving&&!peeking?next:[]
  const hazards:Record<number,'battle'|'skull'>={}
  if(moving&&!peeking)for(const tile of next){
    const warning=hazardAt(game,tile)
    if(warning)hazards[tile]=warning
  }
  const approach=moving&&next.length>0&&(!peeking&&!!task||game.round===1&&unit()?.pos===100)
  const b=beat()
  const trial:Parameters<Surface['mark']>[0]['trial']=v==='throw'&&!folded&&b?.roll&&b.tile!==undefined?
    {tile:b.tile,unit:b.unit,reward:b.kind==='reward',state:phase!=='settled'?phase:b.roll.success?'won':b.roll.kind==='village'||b.roll.kind==='altar'?'other':'lost'}:undefined
  root.dataset.cast=surface.mode==='webgl'&&prefs.motion&&!prefs.quickRolls?trial?.state||'':''
  surface.mark({trail:!!path,next:v?[...new Set(targets)]:moving?next:[],selected,pointing:highlighted??point,peeking,active:moving||!!station,station,approach,recent:v?[]:recent,trial,hazards})
}
function renderScreen(){
  const keep=rememberFocus(screen)
  const restore=()=>{if(!state())focusAgain(screen,keep)}
  hideTip()
  root.classList.toggle('last-shot',!!lastShot)
  root.classList.toggle('match',!!game||!!shore)
  root.classList.toggle('placing',!!shore)
  root.classList.toggle('mentored',training)
  root.classList.toggle('home',!game&&!shore)
  if(shore){screen.innerHTML=coastline(shore.match,!!shore.previous);setSelection();restore();return}
  if(!game){screen.innerHTML=menu(saved,!hasSaved||!!example,savedCursor);restore();return}
  const lesson=training&&game.round<=3?instruction(game,selected):undefined
  const briefing=showRecap&&!training&&!peeking&&!busy&&!run?recap(game):''
  screen.innerHTML=hud({game,selected,busy,lesson,undo:!busy&&!run&&!peeking?orders.at(-1)?.action:undefined,changes:training?0:recent.length,starting:history.includes('opening'),peeking,banner:lesson?'':banner,tip:peeking||training?'':briefing||tip(game,selected,choices())})
  if(lastShot){
    const who=game.players[game.winner??0]
    const score=game.winner===null?icon('skull',25):game.reason==='idols'?picture('idol-2')+' '+who.idols+'/3':
      game.reason==='xp'?picture('xp')+' '+who.xp+'/20':icon('crown',28)
    screen.insertAdjacentHTML('beforeend',`<div class="decisive" aria-hidden="true">${avatar(who.id)} ${names(who.id)} <b>${score}</b></div>`)
  }
  if(lesson){
    const coach=lesson
    screen.querySelector('.hud')!.insertAdjacentHTML('beforeend',lessonHint(game,selected))
    for(const b of screen.querySelectorAll<HTMLButtonElement>('.unit,.verbs button,.end')){
      const act=b.dataset.act||''
      if(coach.targets.includes(act)){if(act!=='end')b.classList.add('teaching')}
      else if(!act.startsWith('unit-')||!coach.units.includes(Number(act.slice(5))))b.disabled=true
    }
  }
  setSelection()
  restore()
}
function loadingPanel(){
  const t=tr('Остров поднимается из воды','The island rises')
  const decks=`<div class="loading-pack" aria-hidden="true">${cardBack('decay')}${cardBack('blessing')}</div>`
  return dialog(`${decks}<h2 id="loading-title">${t}</h2><progress id="progress" aria-labelledby="loading-title" max="1" value=".1"></progress>`,t,'loading','')
}
function renderOverlay(preserve=false){
  cancelDeal()
  const current=state()
  holdCast()
  disposeRival();disposeRival=()=>{}
  if(current){
    clearTransfers()
    byId('signals').replaceChildren()
    byId('notices').querySelector('.guidance')?.remove()
  }
  freeDock(root)
  disposeCast();disposeCast=()=>{}
  const docked=isDock(current)
  root.classList.toggle('situ',docked)
  root.classList.toggle('folded',docked&&folded)
  root.classList.toggle('judging',current==='throw')
  root.dataset.view=current||(shore?'landing':'')
  sound.tension((current==='throw'||current==='opening')&&!folded&&phase==='rolling')
  hideTip()
  const old=overlay.querySelector('.scrollable')
  const scroll=old?.scrollTop||0
  const entries=preserve&&current==='journal'?expandedTurns():undefined
  const advanced=(byId('map-settings') as HTMLDetailsElement|null)?.open
  const previous=document.activeElement instanceof HTMLElement?document.activeElement.dataset.act:''
  const returnTo=overlayFocus
  if(!overlay.childElementCount&&current)overlayFocus=rememberFocus(screen)
  root.classList.toggle('has-modal',!!current)
  screen.inert=!!current||!!lastShot;scene.inert=!!current&&!docked
  const paused=!!current&&!docked&&current!=='opening'
  setSelection()
  surface?.suspend(paused)
  clearTimeout(botTimer)
  if(!current){
    overlay.replaceChildren()
    focusAgain(screen,returnTo)
    overlayFocus=undefined
    drive();scheduleBot()
    return
  }
  let html=''
  switch(current){
    case 'loading':html=loadingPanel();break
    case 'opening':html=openingPanel(g(),openingIndex,phase);break
    case 'throw':html=rollPanel(beat()!,phase,nextBeat());break
    case 'supply':html=supplyPanel(g());break
    case 'deck':html=deckPanel(deck);break
    case 'setup':html=setupPanel(factionList);break
    case 'replace':html=confirmPanel(tr('Заменить партию?','Replace your save?'),tr('Текущая партия','Current game')+' · '+tr('Раунд','Round')+' '+saved?.round,tr('Заменить и высадиться','Replace and land'),'replace','warning',true);break
    case 'settings':html=settingsPanel();break
    case 'guide':html=guide(guideTab,!game);break
    case 'taught':html=lessonComplete(g(),!!saved);break
    case 'about':html=aboutPanel();break
    case 'scoreboard':html=scorePanel(g());break
    case 'journal':html=journal(g());break
    case 'pause':html=pausePanel(g(),surface?.mode==='table',training,!hasSaved,history.includes('opening'));break
    case 'build':case 'free':html=buildingPanel(decision(),site,current==='free',!!casting,training);break
    case 'camp':html=campPanel(g());break
    case 'research':html=researchPanel(g(),payment.pay);break
    case 'spell':html=spellPanel(g());break
    case 'inspect':html=inspectContent();break
    case 'risk':html=riskPanel(g(),selected,risk);break
    case 'end':html=endPreview(g());break
    case 'encounter':html=eventGroup(decision(),casting?[]:lastEffects,exchangeIndex,candidate,beat()?.before.queue,!!casting);break
    case 'result':case 'lost':
      overlay.style.setProperty('--finish-art','url("'+art(g().winner===0?'sunrise':'moonrise','webp')+'")')
      html=endPanel(g(),current==='lost');break
    case 'import':html=confirmPanel(tr('Загрузить партию?','Load saved game?'),tr('Она заменит текущее сохранение.','This will replace your current save.')+' '+tr('Раунд','Round')+' '+incoming?.round+' · '+escape(incoming?.seed),tr('Загрузить','Load'),'loadNow','load');break
  }
  overlay.innerHTML=html
  if(docked){
    attachDock(overlay,g(),folded,current,!!run)
    if(surface instanceof Board)surface.holdIdolScore(overlay)
  }
  const scrollbox=overlay.querySelector<HTMLElement>('.scrollable')
  if(scrollbox&&scrollbox.scrollHeight>scrollbox.clientHeight){
    scrollbox.tabIndex=0
    scrollbox.setAttribute('role','region')
    scrollbox.setAttribute('aria-label',overlay.querySelector('.panel')?.getAttribute('aria-label')||tr('Подробности','Details'))
  }
  if(!folded&&(current==='opening'||current==='throw'||current==='risk')){
    const vals=current==='opening'?openingValues(g(),openingIndex):current==='throw'?values(beat()!):[]
    disposeCast=diceStage(overlay,vals,current==='risk'?'ready':phase,prefs.quickRolls,diceMotion(),throwTime,slowDuel())
  }
  if(training&&current==='build'){
    const options=choices()
    const task=instruction(g(),selected)
    for(const tile of overlay.querySelectorAll<HTMLButtonElement>('.sites button'))tile.disabled=true
    for(const choice of overlay.querySelectorAll<HTMLButtonElement>('.build-opt')){
      const a=options[Number(choice.dataset.act?.slice(6))]
      if(!a||!accepts(task,a))choice.disabled=true
      else choice.classList.add('teaching')
    }
  }
  if(preserve){
    overlay.querySelector('.veil')?.classList.add('still')
    if(entries)restoreTurns(entries)
    const more=byId('map-settings') as HTMLDetailsElement|null
    if(advanced&&more){more.dataset.restored='';more.open=true}
    const inner=overlay.querySelector('.scrollable')
    if(inner)inner.scrollTop=scroll
  }
  const previousAct=current==='setup'&&previous?.startsWith('faction-')?'factions':previous
  const act=preserve&&previousAct?overlay.querySelector<HTMLButtonElement>('[data-act="'+previousAct+'"]'):null
  if(preserve&&current==='encounter'&&candidate>=0)overlay.querySelector('.picked')?.scrollIntoView({block:'nearest'})
  const focus=folded&&docked?overlay.querySelector<HTMLElement>('.restore-dock'):
    act&&!act.hasAttribute('disabled')?act:
    current==='throw'||current==='opening'?overlay.querySelector<HTMLElement>('.roll-go,.skip-dice'):
    docked?overlay.querySelector<HTMLElement>('.dock-bar'):
    overlay.querySelector<HTMLElement>('.dialog-foot .gold:not(:disabled), .pause-options .gold, .end-controls .gold, .confirm-foot .soft')||overlay.querySelector<HTMLElement>('.dismiss, button:not(:disabled)')
  focus?.focus({preventScroll:true})
  if(current==='setup'&&factionList&&previousAct==='factions')
    overlay.querySelector('#faction-options')?.scrollIntoView({block:'nearest',inline:'nearest'})
  const tab=overlay.querySelector('.guide-tabs [aria-pressed=true]')
  tab?.scrollIntoView({block:'nearest',inline:'nearest'})
  drive()
}
function expandedTurns(){
  return [...overlay.querySelectorAll<HTMLDetailsElement>('details[data-turn][open]')].map(e=>e.dataset.turn!)
}
function restoreTurns(entries:string[]){
  for(const entry of overlay.querySelectorAll<HTMLDetailsElement>('details[data-turn]'))entry.open=entries.includes(entry.dataset.turn!)
}
function open(m:Modal,reset=false){
  const was=state()
  if(was&&!reset&&m!==was){
    underlays.set(was,{folded:folded&&isDock(was),key:rememberFocus(overlay),scroll:overlay.querySelector('.scrollable')?.scrollTop||0,entries:was==='journal'?expandedTurns():undefined})
  }
  if(isDock(m))folded=false
  highlighted=pointing=null
  if(reset){history=[];underlays.clear()}
  if(m!==state()){
    const existing=history.indexOf(m)
    if(existing>=0)history.length=existing+1
    else history.push(m)
  }
  renderOverlay(m===was&&!reset)
  if(m==='guide'&&m===was){
    const list=overlay.querySelector('.guide-scroll')
    if(list)list.scrollTop=0
    overlay.querySelector<HTMLElement>('.guide-tabs [aria-pressed=true]')?.focus({preventScroll:true})
  }
}
function foldPanel(){
  folded=!folded
  renderOverlay(true)
  // Folding and target selection are requests to use the board immediately.
  if(state()!=='throw')surface?.resize(true)
}
function close(){
  if(state()==='setup'&&editing){Object.assign(setup,editing);editing=undefined;factionList=false}
  highlighted=null
  if(folded&&isDock(state())){foldPanel();return}
  if(state()==='throw'||state()==='opening'){
    if(phase==='rolling')skipCast()
    else if(phase==='settled')advance()
    return
  }
  if(casting&&(state()==='free'||state()==='encounter')){
    casting=null;exchangeIndex=candidate=-1
    history=[];underlays.clear();pointing=null
    renderScreen();renderOverlay();return
  }
  if(['free','result','lost','encounter','loading','taught'].includes(state())){
    if(state()==='free'){history=['encounter'];renderOverlay()}
    else if(state()==='encounter'&&!game?.pending)advance()
    else if(state()==='encounter')foldPanel()
    return
  }
  const leaving=history.pop()
  const prev=state(),before=underlays.get(prev)
  folded=before?.folded??false
  renderOverlay()
  // The next tap can arrive on the first frame back, especially while
  // comparing two tiles from a card. Finish reframing before hit testing.
  if(leaving==='inspect'&&prev!=='throw')surface?.resize(true)
  if(prev&&before){
    if(before.entries)restoreTurns(before.entries)
    const area=overlay.querySelector('.scrollable')
    if(area)area.scrollTop=before.scroll
    focusAgain(overlay,before.key)
    underlays.delete(prev)
  }
}
function fresh(){
  orders.length=0;casting=null;cancelDeal();clearTransfers()
  stopTimers();surface?.destroy();surface=undefined;busy=false;starting=false;peeking=false
  underlays.clear();overlayFocus=undefined;history=[];spectating=false;pointing=null;banner='';lastEffects=[]
  folded=false;candidate=-1;recent=[];highlighted=null;turnAt=0;showRecap=false
  run=null;lastShot=0;beatIndex=openingIndex=0;phase='ready';autoCast=false
  byId('signals').replaceChildren()
  root.classList.remove('situ','folded','judging','mentored')
  byId('notices').replaceChildren();scene.replaceChildren();byId('marks').replaceChildren()
  game=null;training=false;shore=editing=undefined;root.classList.remove('placing')
}
function toMenu(){
  fresh();sound.scene(false);renderScreen();renderOverlay()
}
function leaveMap(){
  const flag=shore&&document.getElementById('carried-flag')
  if(flag)flag.hidden=true
  hideTip();if(game)highlightForecast(game,null)
}
const callbacks:BoardActions={
  hit:fieldClick,leave:leaveMap,hover:(hit,x,y,carrying)=>{
    if(carrying&&shore&&!state()){
      const flag=byId('carried-flag')
      flag.hidden=false
      flag.classList.toggle('ashore',!!hit)
      flag.lastElementChild!.textContent=hit?coord(hit.tile):''
      const px=Math.max(42,Math.min(innerWidth-42,x))
      flag.style.transform=`translate3d(${px}px,${y<83?y+51:y-51}px,0) translate(-50%,-50%)`
      return
    }
    if(!game||!hit||state()&&!isDock(state())||busy)return leaveMap()
    const suggestion=previewMove(hit.tile),move=suggestion?.move
    if(move&&byId('signals').childElementCount){
      const rect=byId('signals').firstElementChild!.getBoundingClientRect()
      if(x>=rect.left-8&&x<=rect.right+8&&y>=rect.top-8&&y<=rect.bottom+8)byId('signals').replaceChildren()
    }
    if(hoverKey!=='cell-'+hit.tile){
      highlightForecast(game,move||null,suggestion?.steps)
      if(!prefs.tips)return hideTip()
      const html=move?.type==='move'?stepTip(game,move,suggestion?.steps):info(game,hit.tile)
      tooltip(x,y,html,'cell-'+hit.tile,move?175:420)
    }else tooltip(x,y,'',hoverKey)
  },
  error:e=>{
    if(!(game||shore)||surface?.mode!=='webgl')return
    console.warn(e)
    const failed=surface
    lostWebGL=true
    window.setTimeout(()=>{
      const position=shore?.match??game
      if(!position||surface!==failed)return
      surface?.destroy()
      surface=new Table(scene,position,callbacks)
      renderScreen();renderOverlay(true)
      notify(tr('Можно продолжить на настольном поле.','Continue on the tabletop map.'),'tiles')
    },0)
  }
}
type Start='new'|'resume'|'rematch'|'lesson'
async function start(match:Game,mode:Start|'shore'='new',cursor:Resume|null=null,previous?:Game){
  if(starting)return
  fresh();starting=true;training=mode==='lesson'
  open('loading',true)
  const onload=(n:number)=>{const el=byId('progress') as HTMLProgressElement|null;if(el)el.value=n}
  if(!lostWebGL)try{
    const context=Board.context()
    if(!context)throw new Error('WebGL 2 unavailable')
    await library.load(onload)
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
    surface=new Board(scene,library,match,callbacks,context)
  }catch(e){console.warn('Switching to table mode',e);lostWebGL=true}
  if(!surface)surface=new Table(scene,match,callbacks)
  prepareCards()
  starting=false
  if(mode==='shore'){
    shore={match,previous}
    history=[]
    sound.scene(true)
    renderScreen();surface.resize();renderOverlay()
    scene.querySelector<HTMLElement>('canvas,.map-cells')?.focus({preventScroll:true})
    announce(tr('Выберите место для лагеря на берегу','Choose a campsite on the coast'))
    return
  }
  enter(match,mode,cursor)
}
function enter(match:Game,mode:Start,cursor:Resume|null=null){
  if(!surface)return
  game=match;selected=defaultSelection(match)
  if(!training){
    write('played','1')
    if(match.round>=4)knowBasics()
  }
  history=[];turnAt=match.nextEvent
  if(mode==='resume')restoreView(match)
  if(match.winner!==null)history=['result']
  else if(cursor?.type==='turn'){
    run=sequence(match,cursor.request);beatIndex=cursor.index
  }
  else if(!match.players[0].units.length)history=['lost']
  else if(isHuman()&&match.pending){
    history=['encounter'];exchangeIndex=-1
    lastEffects=pendingHistory(match.log,match.pending.source)
  }
  else if(cursor?.type==='opening'||mode==='new'&&match.log.some(e=>e.type==='initiative')){
    history=['opening'];openingIndex=cursor?.index??0;phase=cursor?.settled?'settled':'ready'
    cursor={type:'opening',index:openingIndex,settled:phase==='settled'}
  }
  cache(match,true,cursor)
  sound.scene(true);sound.progress(match)
  if(run)present(beatIndex,!!cursor?.settled,true)
  else {renderScreen();surface.resize();renderOverlay()}
  if(mode==='resume'&&!history.length)announce(tr('Партия загружена','Game resumed'))
  if(lostWebGL)scene.setAttribute('aria-description',tr('Браузер без WebGL. Доступно настольное поле.','WebGL unavailable. Using table view.'))
  if(mode!=='resume')announce(tr('Экспедиция началась','Expedition started'))
}
function newMatch(){
  if(game||shore||state())return
  setup.seed='';factionList=false
  void start(newGame({...setup,seed:undefined}),'shore')
}
function positionCamp(place?:Berth,keyboard=false){
  if(!place||!shore||state())return
  const proposed=stageCamps(shore.match,place)
  if(keyboard)surface?.clearHover()
  if(proposed===shore.match)return
  shore.match=proposed
  surface?.update(proposed)
  const p=proposed.players[0]
  if(keyboard)surface?.track(p.gate)
  sound.fx('click')
  renderScreen()
  announce(tr('Лагерь','Camp')+' · '+label(p.side)+' · '+coord(p.gate))
}
function editMatch(){
  if(!shore||shore.previous||state())return
  editing={...setup}
  const {match}=shore
  Object.assign(setup,{seed:match.seed,...berth(match.players[0])})
  factionList=false
  open('setup')
}
function changeMatch(){
  if(!shore||!editing||state()!=='setup')return
  const match=newGame({...setup,seed:setup.seed.trim()||undefined})
  const mount=match.players.length!==shore.match.players.length
  editing=undefined;factionList=false
  if(mount){void start(match,'shore');return}
  shore.match=match
  surface?.update(match)
  close()
  renderScreen()
}
function land(confirmed=false){
  if(!shore||!surface||state()!==(confirmed?'replace':undefined))return
  if(saved&&!confirmed){open('replace');return}
  const {match,previous}=shore
  const me=match.players[0]
  const options={...islandOptions(match,true),first:previous?match.first:undefined}
  // All camp entrances are now known. Only this deal can be played or saved.
  const final=newGame(options)
  if(!previous){
    Object.assign(setup,berth(me),{seed:''})
    remember()
  }
  shore=undefined;history=[];overlayFocus=undefined
  surface.clearHover();surface.camera(0);surface.update(final)
  sound.fx('start')
  enter(final,previous?'rematch':'new')
}
function leaveCoast(){
  if(!shore||state())return
  if(shore.previous)void start(shore.previous,'resume')
  else {toMenu();screen.querySelector<HTMLButtonElement>('[data-act=new]')?.focus({preventScroll:true})}
}
function rematch(sameIsland=false){
  if(!sessionOver()||state()!=='result')return
  const match=newGame(islandOptions(g(),sameIsland))
  if(sameIsland)void start(match,'rematch')
  else void start(match,'shore',null,g())
}
function scheduleBot(){
  clearTimeout(botTimer)
  if(!game||run||busy||isHuman()||sessionOver()||state()||document.hidden)return
  const position=game
  const request=botAction(position)
  const pause=botDelay(position,request)
  botTimer=window.setTimeout(()=>{
    if(game!==position||run||busy||isHuman()||sessionOver()||state()||document.hidden)return
    apply(request,true)
  },Math.max(48,(prefs.motion?pause:Math.min(190,pause))/(spectating?6:prefs.speed)))
}
function frame(m?:Modal){
  // If the player opened Pause during movement, place the next decision
  // underneath it. Resuming must never erase the decision or clear its timer.
  const interrupted=history.filter(v=>!['throw','opening','encounter'].includes(v))
  history=m?[m,...interrupted]:interrupted
  folded=false;highlighted=null;pointing=null
  renderScreen();renderOverlay()
}
function showSummary(events:GameEvent[],match:Game,bot:boolean){
  if(!events.length||training)return
  const meaningful=events.find(e=>e.type==='victory')||events.find(e=>e.type==='death'||e.type==='idol')||
    events.find(e=>e.type==='upgrade'||e.type==='build'||e.type==='xp'||e.type==='recruit'||e.type==='return'||e.type==='blocked'||e.type==='peek'||e.type==='destroy'||e.type==='spell'||e.type==='skip')||
    events.find(e=>e.type==='check'||e.type==='wait'||e.type==='decay'||e.type==='blessing')||
    events.find(e=>e.type==='reveal'||e.type==='turn'||e.type==='resources'||e.type==='move')
  if(!meaningful)return
  let text=eventText(meaningful,match)
  if(meaningful.type==='peek'&&meaningful.player===0)text=coord(meaningful.tile!)+' · '+tileName(visibleKind(match,meaningful.tile!),meaningful.tile!)
  const exp=events.find(e=>e.type==='xp')
  if(exp&&meaningful.type!=='xp') text+=' · +'+exp.amount+' '+xpLabel()
  const skipped=events.some(e=>e.type==='skip'&&e.player===0)
  if(skipped) notify(tr('Распад кайрита. Ваш ход пропущен.','Kairite decay. Your turn was skipped.'),'wait',2800)
  if(meaningful.type==='turn'&&meaningful.player===0){
    const money=events.find(e=>e.type==='income'&&e.player===0)
    if(money)text=resourceMessage(money)
    else text=tr('Ваш ход','Your turn')
  }
  if(meaningful.type==='move'){
    if(bot)announce(names(meaningful.player)+' · '+text)
    return
  }
  const line=`${avatar(meaningful.player)} <span>${text}</span>`
  if((bot||!['reveal','peek','build','blocked','wait'].includes(meaningful.type))&&!(meaningful.type==='turn'&&!meaningful.player))
    setBanner(line,bot&&match.active!==0?Math.max(620,1400/prefs.speed):1610)
  announce(names(meaningful.player)+' · '+text)
}
function cursor():Resume|null{
  // Once launched, a die is committed. Loading the save shows its result
  // instead of offering a second apparent throw.
  if(history.includes('opening'))return {type:'opening',index:openingIndex,settled:phase!=='ready'}
  if(run?.trail)return null
  if(run)return {type:'turn',request:run.request,index:beatIndex,settled:phase!=='ready'}
  return null
}
function checkpoint(){
  if(!game)return
  const mark=cursor()
  cache(run?.previous??game,false,mark)
}
function acceptPosition(match:Game,events:GameEvent[]){
  const before=game
  game=match
  if(!unit()||match.active===0&&before?.active!==0&&unit()?.wait)selected=defaultSelection(match)
  // The hand-off owns the turn badge. A rival's last purchase must not
  // still be on screen when the human's supply tokens reach the counters.
  if(events.some(e=>e.type==='turn')){
    clearTimeout(bannerTimer);banner=''
  }
  if(events.some(e=>e.player===0&&e.type==='turn')){
    if(training)selected=lessonLeader(match)??selected
    if(match.round===4)knowBasics()
    showRecap=!training
    recent=[...new Set(match.log.flatMap(e=>e.id>=turnAt&&e.player!==0&&e.tile!==undefined&&['reveal','build','destroy','idol'].includes(e.type)?[e.tile]:[]))]
    turnAt=match.nextEvent
  }
}
function showPosition(match:Game,events:GameEvent[],speed=1){
  if(game!==match)return
  surface?.update(match,events,speed)
  sound.progress(match)
  if(events.length)sound.events(events,speed)
}
function updateBoard(match:Game,events:GameEvent[]=[],speed=1){
  acceptPosition(match,events)
  showPosition(match,events,speed)
}
function signal(text:string,tile:number,color=''){
  if(!surface||!game||!text||state())return
  const node=document.createElement('span')
  node.className='island-message '+color
  node.dataset.anchor=String(tile)
  node.innerHTML=`<b>${text}</b>`
  byId('signals').replaceChildren(node)
  anchorCaption(surface)
  window.setTimeout(()=>node.remove(),prefs.motion?1860:1280)
}
function fieldFeedback(b:Beat){
  if(training||!game)return
  const events=b.events.filter(e=>e.player===0)
  const reveal=events.find(e=>e.type==='reveal'),wait=events.find(e=>e.type==='wait')
  const build=events.find(e=>e.type==='build'),picked=events.find(e=>e.type==='peek')
  const changes=events.find(e=>e.type==='xp')
  if(build){
    signal(icon(build.building!,18)+label(build.building)+(changes?' +'+changes.amount+' '+xpLabel():''),build.tile!,'made')
    return
  }
  if(picked){signal(icon('eye',17)+tileName(visibleKind(game,picked.tile!),picked.tile!),picked.tile!,'found');return}
  if(wait?.amount&&reveal){
    signal(icon('wait',16)+label(wait.kind)+' · '+wait.amount,wait.tile!,'waiting');return
  }
  if(reveal&&reveal.tile!==undefined){
    const t=reveal.tile,k=reveal.kind
    if(events.some(e=>e.type==='blocked')){signal(icon('mountain',18)+tr('Путь закрыт','Blocked'),t,'negative');return}
    if(k==='food'||k==='wood'||k==='ore'){
      const change=forecast(game).gross[k]-forecast(b.before).gross[k]
      signal(picture(k)+label(k)+(change?' '+signed(change)+' '+tr('за ход','per turn'):''),t,'found');return
    }
    if(!nextBeat())signal(tileName(k!,t),t)
  }
}
/** Give the final action room on the board, including a final check that
 * had no travel beat. The outcome is already committed and can be skipped. */
function finishOnBoard(){
  if(!run||!game||nextBeat()||training||prefs.quickRolls||!prefs.motion)return false
  const final=run.final
  if(final.winner===null&&(spectating||final.players[0].units.length))return false
  clearStage()
  clearTransfers()
  clearTimeout(bannerTimer);banner=''
  byId('signals').replaceChildren()
  byId('notices').replaceChildren()
  if(game!==final)updateBoard(final)
  cache(final)
  lastShot=surface instanceof Board?1550:870
  busy=true
  frame()
  return true
}
function release(){
  if(!run||!game)return
  const final=run.final
  clearStage()
  run=null;lastShot=0;phase='ready';autoCast=false;busy=false
  if(game!==final)updateBoard(final)
  cache(final)
  if(training&&final.round>=4){
    sound.fx('blessing');frame('taught')
  }else if(final.winner!==null){
    sound.ending(final.winner===0);frame('result')
  }else if(!final.players[0].units.length&&!spectating){
    sound.ending(false);frame('lost')
  }else if(final.pending&&final.active===0){
    lastEffects=pendingHistory(final.log,final.pending.source)
    frame('encounter')
  }else{
    lastEffects=[]
    frame()
  }
}
function recentEffects(beats:Beat[]){
  // Keep the check that produced this effect. A queued move or another
  // countdown starts a different episode and must not inherit that result.
  let start=beats.length-1
  while(start>0&&beats[start].kind!=='travel'&&beats[start-1].kind!=='travel'&&
    (isCard(beats[start])||beats[start].kind==='reward'))start--
  return beats.slice(start).flatMap(b=>b.events.map(e=>e.type==='idol'&&e.success?
    (run?.final??g()).log.find(last=>last.id===e.id)??e:e)).filter(e=>e.player===0)
}
function tempo(){
  if(!run)return 1
  if(run.trail)return 1.85
  if(run.request.type==='move'&&run.previous.active===0&&reversible(run))return 1.5
  return (beat()?.before.active??run.previous.active)!==0?spectating?6:prefs.speed:1
}
function present(index:number,already=false,resuming=false){
  if(!run)return
  clearStage()
  beatIndex=index
  const b=beat()!
  if(!b){release();return}
  const rival=b.before.active!==0
  phase=already?'settled':'ready'
  if(resuming)updateBoard(already?b.after:b.before)
  if(b.kind==='travel'){
    busy=true
    updateBoard(b.after,resuming?[]:b.events,tempo())
    if(autoCast&&nextBeat()&&throwsDice(nextBeat()!)){present(index+1);return}
    if(!resuming&&finishOnBoard())return
    if(run.trail){if(index===0)cache(run.final)}
    else if(nextBeat())checkpoint()
    else cache(b.after)
    frame()
    if(!resuming){
      showSummary(b.events,b.after,run.previous.active!==0);fieldFeedback(b)
      if(!state()&&surface&&(!nextBeat()||b.events.some(e=>!e.player&&e.type==='income')))transfer(surface,b)
    }
    return
  }
  clearTimeout(bannerTimer);banner=''
  byId('signals').replaceChildren()
  if(b.tile!==undefined&&b.before.active===0&&(prefs.quickRolls||!prefs.motion||isCard(b)))surface?.track(b.tile,true)
  if(isCard(b)){
    // A real draw is already saved if interrupted. Its visible consequences
    // (including a return to camp) wait until the face is readable.
    const draw=!already&&!resuming
    if(draw)acceptPosition(b.after,b.events)
    else if(!already)updateBoard(b.after)
    phase='settled';busy=false
    lastEffects=recentEffects(run.beats.slice(0,index+1))
    const origin=b.tile??lastEffects.find(e=>e.tile!==undefined)?.tile
    if(b.after.pending)release()
    else{checkpoint();frame('encounter')}
    if(draw){
      if(state()==='encounter'&&surface)dealCard(surface,origin,b,play=>showPosition(b.after,play?b.events:[]))
      else showPosition(b.after,b.events)
    }
    return
  }
  busy=rival
  if(!already&&game!==b.before)updateBoard(b.before)
  if(!throwsDice(b)){
    phase='settled'
    if(!already)updateBoard(b.after,b.events)
  }
  if(rival&&phase==='ready')phase='rolling'
  if(!rival&&!already&&autoCast&&throwsDice(b))phase='rolling'
  if(phase==='rolling')startCast()
  autoCast=false
  checkpoint()
  frame(rival?undefined:'throw')
}
function drive(){
  holdCast()
  if(document.hidden||folded||!game)return
  const b=beat(),v=state(),opening=v==='opening'
  if(!b&&!opening)return
  const wait=(cb:()=>void,delay:number)=>{phaseTimer=window.setTimeout(cb,delay)}
  if(lastShot){
    if(v)return
    if(surface instanceof Board)surface.finale(lastShot)
    wait(release,lastShot)
    return
  }
  if(b?.kind==='travel'){
    if(v)return
    const moving=b.events.some(e=>['move','reveal','return','build','death','upgrade'].includes(e.type))
    const duration=prefs.motion?(moving?510:118):34
    const deposit=nextBeat()&&prefs.motion&&!prefs.quickRolls&&b.events.some(e=>!e.player&&e.type==='income')
    wait(advance,deposit?1030:duration/tempo())
    return
  }
  if(b&&isCard(b)){
    if(v==='encounter'&&!game.pending&&prefs.quickRolls)wait(advance,1030)
    return
  }
  const rival=b&&b.before.active!==0
  if(rival){
    if(v)return
    const fast=tempo()>=2
    const slot=screen.querySelector<HTMLElement>('.field-status')!
    disposeRival()
    slot.innerHTML=`<div class="turn-notice">${rivalRoll(b,phase)}</div>`
    disposeRival=diceStage(slot,values(b),phase,true,prefs.motion,throwTime)
    if(phase==='rolling'){
      if(!sounded&&!fast&&throwTime.elapsed<150)sound.fx('shake',.45)
      sounded=true
      animateCast(prefs.motion?fast?Math.max(145,630/tempo()):625:100)
    }else wait(advance,prefs.motion?Math.max(210,1120/tempo()):Math.max(100,480/tempo()))
    return
  }
  if(!opening&&v!=='throw')return
  if(phase==='ready'){
    if(prefs.quickRolls)wait(beginRoll,prefs.motion?470:110)
    return
  }
  if(phase==='rolling'){
    const n=opening?openingValues(game,openingIndex).length:values(b!).length
    const duel=slowDuel()&&n===2
    const pace=castTime(n,prefs.quickRolls,diceMotion(),duel)
    const impact=pace.duration*.48
    if(!sounded&&throwTime.elapsed<impact)sound.fx('shake',prefs.quickRolls?.5:.84)
    sounded=true
    animateCast(pace.total+40,impact,n,duel?{
      duration:pace.duration,stagger:pace.stagger,first:b!.roll!.dice![0]!,bonus:b!.roll!.bonus??0
    }:undefined)
    return
  }
  if(phase==='settled'&&prefs.quickRolls)wait(advance,prefs.motion?860:570)
}
function beginRoll(){
  if(phase!=='ready'||!['throw','opening'].includes(state())||folded)return
  phase='rolling';startCast();checkpoint()
  renderOverlay(true)
}
function settleRoll(){
  if(phase!=='rolling')return
  holdCast()
  phase='settled'
  if(state()==='opening'){
    sound.fx('thud');checkpoint()
    renderOverlay(true)
    overlay.querySelector('.opening')?.classList.add('first-result')
    const result=overlay.querySelector('.opening h2')?.textContent
    if(result)announce(result)
    return
  }
  const b=beat()
  if(!b)return
  updateBoard(b.after,b.events,tempo())
  const win=b.kind==='reward'||b.roll?.success
  if(b.before.active===0){
    const neutral=b.roll?.kind==='village'||b.roll?.kind==='altar'
    if(b.kind==='idol'&&win&&surface instanceof Board&&prefs.motion&&!prefs.quickRolls)sound.fx('idol',.53)
    else sound.fx(win?'shine':neutral?'bag':'thud',win?.8:1)
    const outcome=b.kind==='reward'?b.events.find(e=>e.type==='xp'):b.roll
    announce(outcome?eventText(outcome,b.after):'')
  }
  checkpoint()
  renderScreen();renderOverlay(true)
}
function skipCast(){
  if(phase==='rolling'&&['throw','opening'].includes(state())){
    if(throwTime.elapsed<100)return
    settleRoll()
  }
}
function advance(){
  if(state()==='opening'){
    if(phase!=='settled')return
    if(openingIndex+1<openingRounds(g()).length){
      ++openingIndex;phase='rolling';startCast();checkpoint()
      renderOverlay(true)
    }else{
      clearStage();history=[];phase='ready';checkpoint()
      renderScreen();renderOverlay()
      sound.fx('start')
    }
    return
  }
  if(!run){
    if(state()==='encounter'&&!g().pending){history=[];renderOverlay();renderScreen()}
    return
  }
  if(beat()?.kind!=='travel'&&phase!=='settled')return
  if(nextBeat()){
    autoCast=nextBeat()!.kind==='reward'||autoCast
    present(beatIndex+1)
  }else if(!finishOnBoard())release()
}
function apply(action:Action,bot=false,confirmed=false,destination?:number){
  if(!game||busy||run||sessionOver()||(!bot&&!isHuman()))return
  if(!bot)byId('notices').querySelector('.guidance')?.remove()
  if(training&&!bot&&!accepts(instruction(game,selected),action))return
  if(casting&&(!['free','encounter'].includes(state())||bot))return
  try {
    if(destination!==undefined){
      if(state()!=='inspect'||destination!==inspecting||!inspectedPath())return
      run=march(game,selected,destination)??null
      if(!run)return
    }else run=sequence(decision(),action)
  }catch(e){
    console.error('Rejected action',e);notify(tr('Сейчас это действие недоступно','That action is unavailable'),'warning')
    return
  }
  casting=null
  if(!training&&!bot&&(run.trail||reversible(run)))orders.push({match:game,selected,turnAt,recent,showRecap,action})
  else orders.length=0
  clearTimeout(botTimer)
  history=[];folded=false;candidate=-1;peeking=false;pointing=highlighted=null;exchangeIndex=-1
  lastEffects=[]
  autoCast=confirmed
  if(!bot&&!game.pending){recent=[];turnAt=game.nextEvent;showRecap=false}
  present(0)
}
function planSpell(){
  if(!isHuman()||busy||run||state()||training||peeking)return
  const p=g().players[0]
  if(!p.faction||p.spellUsed)return
  // Warriors draw from the deck. Never resolve a random card on preview.
  if(p.faction==='warriors'||!actions().some(a=>a.type==='spell'))return open('spell')
  const proposal=step(g(),{type:'spell'})
  if(!proposal.pending||proposal.pending.source!==p.faction)return open('spell')
  casting=proposal
  exchangeIndex=candidate=-1
  if(p.faction==='builders'){
    site=firstSite(proposal,selected,true);open('free',true)
  }else{
    if(choices().length===1&&choices()[0]?.type==='expedite')candidate=0
    open('encounter',true)
  }
}
function undo(){
  if(!isHuman()||state()||run||busy||training||peeking||game?.pending)return
  const old=orders.pop()
  if(!old)return
  stopTimers();clearTransfers();surface?.clearHover()
  byId('signals').replaceChildren();byId('notices').replaceChildren()
  pointing=highlighted=null;banner='';lastEffects=[]
  selected=old.selected;turnAt=old.turnAt;recent=old.recent;showRecap=old.showRecap
  updateBoard(old.match);cache(old.match);frame()
  if(old.action.type==='move'&&unit())surface?.track(unit()!.pos)
  announce(tr('Действие отменено','Action undone'))
}
function endTurn(force=false){
  if(!isHuman()||busy||g().pending)return
  if(training&&g().actions!==0)return
  if(g().actions>0&&prefs.confirmEnd&&!force){open('end');return}
  sound.fx('turn')
  apply({type:'end'})
}
function select(id:number,moveCamera=true){
  if(!game||!game.players[0].units.some(u=>u.id===id)||peeking)return
  if(training&&!instruction(game,selected).units.includes(id))return
  selected=id;pointing=highlighted=null;surface?.clearHover()
  saveView()
  sound.fx('select')
  renderScreen()
  if(moveCamera&&unit())surface?.track(unit()!.pos)
}
function inspect(tile:number){
  inspecting=tile;surface?.track(tile,true);open('inspect')
}
function tryMove(i:number){
  const move=moveAction(i)
  if(!move||!unit())return
  if(training&&!accepts(instruction(g(),selected),move))return
  if(unit()!.wait>0||(visibleKind(g(),i)==='idol'&&!g().tiles[i].spent)||i<100&&!g().tiles[i].open&&visibleKind(g(),i)){
    risk=i;open('risk',true);return
  }
  apply(move)
}
function contextualClick(hit:Hit,check=false){
  if(!game)return
  const i=hit.tile,v=state()
  if(!isDock(v))return
  if(check){ignoreLift=touchDown;inspect(i);return}
  if(v==='inspect'){inspect(i);return}
  const opts=choices()
  if(v==='build'||v==='free'){
    if(training&&i!==84)return
    if(buildSlots(decision(),v==='free').includes(i)){
      site=i;folded=false;candidate=-1;renderOverlay();return
    }
  }
  if(v==='encounter'&&decision().pending){
    const find=opts.findIndex(a=>{
      if(a.type==='destroy'||a.type==='freeBuild')return a.tile===i
      if(a.type!=='return'&&a.type!=='expedite')return false
      return hit.unit?hit.unit===a.unit:game!.players[0].units.some(u=>u.id===a.unit&&u.pos===i)
    })
    if(find!==-1){
      folded=false
      const a=opts[find]
      if(a.type==='freeBuild'){site=i;open('free',true);return}
      candidate=find;renderOverlay()
      overlay.querySelector('.effect-option.picked')?.scrollIntoView({block:'nearest'})
      return
    }
  }
  if(!folded&&['camp','build','spell','supply','journal','scoreboard','end','risk'].includes(v)&&!check){
    if(i===risk&&v==='risk')return
  }
  inspect(i)
}
function fieldClick(hit:Hit,check=false){
  if(shore&&!state()){
    if(!check)positionCamp(pickBerth(shore.match.players[0],hit.tile,hit.side))
    return
  }
  if(!game)return
  if(state()){contextualClick(hit,check);return}
  if(busy||run)return
  hideTip()
  const i=hit.tile
  // The press belongs to the field even if the pointer is released over a panel.
  if(check||sessionOver()){ignoreLift=check&&touchDown;return inspect(i)}
  if(training){
    const task=instruction(game,selected)
    if(task.moves.includes(i))tryMove(i)
    else if(task.command==='build'&&i===84)action('build')
    else{
      const candidates=game.players[0].units.filter(u=>u.pos===i&&task.units.includes(u.id))
      const pick=candidates.find(u=>u.id===hit.unit)??candidates.find(u=>task.targets.includes('unit-'+u.id))??candidates.find(u=>u.id!==selected)
      if(pick)select(pick.id)
      else sound.fx('refuse',.57)
    }
    return
  }
  if(peeking){
    const a=choices().find(a=>a.type==='peek'&&a.tile===i)
    if(a)apply(a)
    else notify(tr('Выберите ещё не открытую клетку','Choose a hidden tile'),'eye')
    return
  }
  const intent=tileIntent(game,selected,i,moveAction(i),touchDown&&prefs.tips)
  switch(intent.what){
    case 'move':return tryMove(i)
    case 'select':return select(intent.id,false)
    case 'inspect':return inspect(i)
    case 'camp':return open('camp')
  }
  if(!isHuman())return
  sound.fx('refuse')
  notify(game.actions===0?tr('Нет действий. Завершите ход.','No actions. End your turn.'):tr('Можно шагнуть на соседнюю подсвеченную клетку.','Move to a highlighted neighbour.'),'step')
}
function download(){
  if(!game)return
  const url=URL.createObjectURL(new Blob([pack(run?.trail?run.final:run?.previous??game,cursor())],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='Litolurk-'+game.round+'.json';a.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),4000)
}
function readSave(){
  const i=document.createElement('input');i.type='file';i.accept='.json,application/json'
  i.addEventListener('change',async()=>{
    const file=i.files?.[0]
    if(!file)return
    try{
      if(file.size>1e6)throw Error('Size')
      const loaded=unpack(await file.text());incoming=loaded.game;incomingCursor=loaded.resume
      if(game||saved)open('import')
      else void start(incoming,'resume',incomingCursor)
    }catch{notify(tr('Этот файл не похож на сохранение Литолурка','This is not a valid Litolurk save'),'warning',3600)}
  })
  i.click()
}
function applyPrefs(){
  document.documentElement.lang=prefs.language
  document.title=tr('Литолурк','Litolurk')
  root.classList.toggle('reduced',!prefs.motion)
  remember()
  sound.levels()
}
function action(act:string){
  hideTip()
  const [cmd,param]=act.split('-'),n=Number(param)
  if(!['unit','mute','apply','close','ack','save','start','roll','skipRoll','initiative','advance'].includes(cmd))sound.fx('click')
  if(starting)return
  switch(cmd){
    case 'new':newMatch();return
    case 'setup':editMatch();return
    case 'land':land();return
    case 'replace':land(true);return
    case 'return':leaveCoast();return
    case 'learn':if(!game)void start(newGame(lessonOptions),'lesson');return
    case 'keep':
      if(training&&game&&state()==='taught'){
        training=false;history=[];write('played','1');cache(game,true);renderOverlay();renderScreen()
      }
      return
    case 'continue':if(saved)void start(saved,'resume',savedCursor);return
    case 'roll':beginRoll();return
    case 'skipRoll':skipCast();return
    case 'initiative':case 'advance':advance();return
    case 'fold':foldPanel();return
    case 'supply':open('supply');return
    case 'deck':deck=param==='blessing'?'blessing':'decay';sound.fx('page');open('deck');return
    case 'locate':inspect(n);return
    case 'choose':{
      const a=choices()[n]
      if(!a)return
      candidate=n
      const tile='tile' in a?a.tile:'unit' in a?g().players[0].units.find(u=>u.id===a.unit)?.pos:null
      if(tile!==null&&tile!==undefined)surface?.track(tile,true)
      break
    }
    case 'start':changeMatch();return
    case 'rematch':rematch();return
    case 'retry':rematch(true);return
    case 'results':if(sessionOver())open('result',true);return
    case 'review':if(sessionOver()){history=[];banner='';renderScreen();renderOverlay()}return
    case 'quit':toMenu();return
    case 'spectate':spectating=true;history=[];sound.scene(true);renderOverlay();return
    case 'close':sound.fx('close');close();return
    case 'guide':guideTab=Number.isFinite(n)?n:0;sound.fx(Number.isFinite(n)?'page':'book');open('guide');return
    case 'about':open('about');return
    case 'settings':open('settings');return
    case 'journal':{
      if(!game||history.includes('opening'))return
      // Preserve the actual log launcher even when it disappears with a recap.
      const source=rememberFocus(screen)
      recent=[];showRecap=false;saveView();renderScreen()
      if(source?.act==='journal'&&!state())focusAgain(screen,{act:'journal',index:0})
      sound.fx('page');open('journal');return
    }
    case 'pause':open('pause');return
    case 'scoreboard':open('scoreboard');return
    case 'save':sound.fx('book');download();return
    case 'load':readSave();return
    case 'loadNow':if(incoming)void start(incoming,'resume',incomingCursor);return
    case 'p':setup.players=n as 2|3|4;break
    case 'diff':setup.difficulty=param as Difficulty;break
    case 'classic':factionList=false;setup.faction=null;break
    case 'factions':factionList=!factionList;setup.faction??='explorers';break
    case 'faction':factionList=false;setup.faction=param as Faction;break
    case 'random':setup.seed=Math.floor(Math.random()*2**32).toString(36);break
    case 'full':
      if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{})
      else if(document.documentElement.requestFullscreen)void document.documentElement.requestFullscreen().catch(()=>notify(tr('Во весь экран · F11','Full screen · F11')))
      else notify(tr('Во весь экран · F11','Full screen · F11'))
      return
    case 'lang':prefs.language=param==='en'?'en':'ru';applyPrefs();renderScreen();surface?.prefs();break
    case 'q':prefs.quality=param as 'auto'|'high'|'low';applyPrefs();surface?.prefs();break
    case 'mute':prefs.muted=!prefs.muted;applyPrefs();sound.fx('click');renderScreen();break
    case 'motion':case 'tips':case 'confirmEnd':case 'quickRolls':
      if(cmd==='tips'&&!prefs.tips)knowBasics(false)
      prefs[cmd]=!prefs[cmd];applyPrefs();renderScreen();break
    case 'tipsOff':prefs.tips=false;applyPrefs();renderScreen();return
    case 'speed':prefs.speed=n as 1|2|4;applyPrefs();renderScreen();break
    case 'cycleSpeed':prefs.speed=prefs.speed===1?2:prefs.speed===2?4:1;applyPrefs();renderScreen();if(run)drive();else scheduleBot();return
    case 'unit':select(n);return
    // Choosing an explorer is often followed by a step on the very next
    // frame. Resolve the map bounds with the new HUD before accepting it.
    case 'select':close();select(n);surface?.resize(true);return
    case 'walk':close();tryMove(n);return
    case 'march':apply({type:'move',unit:selected,to:n},false,false,n);return
    case 'undo':undo();return
    case 'construct':site=n;open('build',true);return
    case 'end':endTurn();return
    case 'endNow':endTurn(true);return
    case 'camp':if(!busy){if(state()==='research')close();else open('camp')}return
    case 'build':if(!busy){site=training?84:firstSite(g(),selected);open('build')}return
    case 'site':site=n;candidate=-1;surface?.track(site,true);renderOverlay();return
    case 'spell':planSpell();return
    case 'research':payment={pay:defaultPayment(g())};open('research');return
    case 'risk':{const a=moveAction(n);if(a)apply(a,false,!unit()?.wait);return}
    case 'ack':sound.fx('close');advance();return
    case 'peek':peeking=true;history=[];underlays.clear();renderOverlay();renderScreen();surface?.resize(true);return
    case 'backPeek':peeking=false;open('encounter');renderScreen();return
    case 'backFree':close();return
    case 'free':site=firstSite(g(),selected,true);open('free',true);return
    case 'give':case 'take':
      exchangeIndex=tradeSelection(choices(),exchangeIndex,cmd,param as keyof Resources)
      break
    case 'apply':{const a=choices()[n];if(a&&!busy){sound.fx(a.type==='research'?'research':a.type==='recruit'?'start':'click');apply(a)}return}
    default:return
  }
  renderOverlay(true)
}
function keyEvent(e:KeyboardEvent){
  if(starting||e.altKey)return
  const el=e.target as HTMLElement
  const input=el instanceof HTMLInputElement
  const key=e.code.startsWith('Key')?e.code.slice(3).toLowerCase():e.key.toLowerCase()
  if(!input&&key==='z'&&!e.shiftKey&&game&&!state()&&orders.length){
    e.preventDefault()
    if(!e.repeat)action('undo')
    return
  }
  if(e.ctrlKey||e.metaKey)return
  if(!input&&e.repeat&&(e.key==='Enter'||e.code==='Space'||e.code.startsWith('Key'))){e.preventDefault();return}
  if(state()==='encounter'&&['Enter',' ','Escape'].includes(e.key)&&
    (e.key==='Escape'||el.classList.contains('show-card'))&&skipDeal()){
    e.preventDefault();return
  }
  if(lastShot){
    if(['Escape','Enter',' '].includes(e.key)){e.preventDefault();release()}
    return
  }
  if(shore&&!state()){
    if(e.key==='Escape'){e.preventDefault();leaveCoast();return}
    if(e.key.startsWith('Arrow')){
      e.preventDefault()
      if(el instanceof HTMLButtonElement)el.blur()
      positionCamp(arrowBerth(shore.match.players[0],e.key),true)
    }else if((e.key==='Enter'||e.code==='Space')&&!(el instanceof HTMLButtonElement)){
      e.preventDefault();land()
    }else if(e.key==='0')surface?.camera(0)
    else if(e.key==='+'||e.key==='=')surface?.camera(1)
    else if(e.key==='-')surface?.camera(-1)
    return
  }
  if(e.key==='Escape'){
    e.preventDefault()
    if(state()==='setup'&&factionList){
      factionList=false;renderOverlay(true);overlay.querySelector<HTMLButtonElement>('[data-act=factions]')?.focus();return
    }
    if(state()){
      if((state()==='opening'||state()==='throw')&&!folded)action('pause')
      else if(state()==='encounter'&&!casting&&!game?.pending&&!folded)action('ack')
      else close()
    }else if(peeking){peeking=false;open('encounter');renderScreen()}
    else if(pointing!==null){pointing=highlighted=null;hideTip();if(game)highlightForecast(game,null);setSelection()}
    else if(game)open('pause')
    return
  }
  if(!input&&((key==='p'&&state()==='pause')||(key==='h'&&state()==='guide')||(key==='j'&&state()==='journal'))){
    e.preventDefault();close();return
  }
  if(key==='p'&&game&&!input&&(isDock(state())||state()==='opening')){e.preventDefault();action('pause');return}
  if((e.code==='Space'||e.key==='Enter')&&!input&&!e.repeat&&['opening','throw'].includes(state())&&!folded){
    if(el instanceof HTMLButtonElement&&el.matches(':focus-visible')&&!el.matches('.roll-go,.skip-dice'))return
    e.preventDefault()
    if(phase==='ready')beginRoll()
    else if(phase==='rolling')skipCast()
    else advance()
    return
  }
  if(e.key==='Tab'&&pointing!==null){
    pointing=highlighted=null;hideTip()
    if(game)highlightForecast(game,null)
    setSelection()
  }
  if(e.key==='Tab'&&state()&&!isDock(state())){
    const candidates=[...overlay.querySelectorAll<HTMLElement>('button:not(:disabled),input,summary,[tabindex="0"]')].filter(k=>k.getClientRects().length&&!k.closest('[inert]'))
    const first=candidates[0],last=candidates[candidates.length-1]
    if(first&&last&&((e.shiftKey&&el===first)||(!e.shiftKey&&el===last))){e.preventDefault();(e.shiftKey?last:first).focus()}
    return
  }
  if(input||!game)return
  if(isDock(state())){
    if(!run&&((key==='b'&&state()==='build')||(key==='c'&&state()==='camp')||(key==='i'&&state()==='supply')||(key==='f'&&(state()==='spell'||casting&&['free','encounter'].includes(state()))))){
      e.preventDefault();close();return
    }
    if(el.closest('.scrollable')&&e.key.startsWith('Arrow'))return
    if(e.key==='0')surface?.camera(0)
    if(e.key==='+'||e.key==='=')surface?.camera(1)
    if(e.key==='-')surface?.camera(-1)
    if(key==='v'){e.preventDefault();action('fold')}
    if(!e.key.startsWith('Arrow')&&!(e.key==='Enter'&&pointing!==null))return
  }else if(state())return
  if(key==='p'){e.preventDefault();action('pause');return}
  if(!run&&!busy&&!peeking){
    const shortcut:Record<string,string>={b:'build',c:'camp',f:'spell',j:'journal',i:'supply',h:'guide'}
    const target=shortcut[key]
    const planning=isHuman()&&!training&&!game.pending&&(target==='build'||target==='spell')
    if(target==='guide'||target==='journal'||planning||target&&screen.querySelector<HTMLButtonElement>('button[data-act="'+target+'"]:not(:disabled)')?.offsetWidth){
      e.preventDefault();action(target);return
    }
  }
  if(e.key>='1'&&e.key<='5'){
    const u=game.players[0].units[Number(e.key)-1]
    if(u)select(u.id)
    return
  }
  if(e.code==='Space'&&!e.repeat){
    if(el instanceof HTMLButtonElement&&el.matches(':focus-visible'))return
    e.preventDefault();endTurn();return
  }
  if(e.key==='0')surface?.camera(0)
  if(e.key==='+'||e.key==='=')surface?.camera(1)
  if(e.key==='-')surface?.camera(-1)
  if(e.key==='Enter'&&pointing!==null){
    e.preventDefault()
    const tile=pointing
    touchDown=false;pointing=highlighted=null;leaveMap()
    fieldClick({tile},e.shiftKey);setSelection();return
  }
  if(e.key.startsWith('Arrow')&&unit()){
    if(el instanceof HTMLButtonElement&&el.matches(':focus-visible')&&isDock(state())&&!folded)return
    e.preventDefault()
    const p0=xy(game,pointing??unit()!.pos)
    const x=p0.x+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)
    const z=p0.z+(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0)
    for(let i=0;i<100+game.players.length;i++){
      const pt=xy(game,i)
      if(pt.x===x&&pt.z===z){
        if(el instanceof HTMLButtonElement)el.blur()
        touchDown=false;surface?.clearHover();hideTip()
        pointing=i;highlighted=i;surface?.track(i);setSelection()
        const pt=surface?.point(i)
        const suggestion=previewMove(i),move=suggestion?.move
        highlightForecast(game,move??null,suggestion?.steps)
        if(pt&&move){
          if(prefs.tips)tooltip(pt.x,pt.y,stepTip(game,move,suggestion?.steps),'key-'+i,0)
        }else if(pt&&prefs.tips)tooltip(pt.x,pt.y,info(game,i),'key-'+i,0)
        announce(coord(i)+' '+tileName(i>=100?'camp':visibleKind(game,i),i))
        break
      }
    }
  }
}
async function boot(){
  applyPrefs();initCover();sound.init()
  const releaseCursor=()=>{
    if(pointing===null)return
    pointing=highlighted=null;leaveMap();setSelection()
  }
  window.addEventListener('pointerdown',e=>{
    touchDown=e.pointerType==='touch';ignoreLift=false;releaseCursor()
  },true)
  window.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'&&(e.movementX||e.movementY))releaseCursor()
  },true)
  root.addEventListener('click',e=>{
    if(ignoreLift&&e.detail>0){ignoreLift=false;e.preventDefault();e.stopImmediatePropagation()}
  },true)
  if(!example){
    try{
      const raw=read('game')
      const previous=openSlot(raw?{game:raw,view:read('mapView')}:null,takeReload())
      if(previous){
        saved=previous.game;savedCursor=previous.resume;savedView=previous.view
        hasSaved=!previous.temporary
      }
    }catch{notify(tr('Не удалось прочитать последнее сохранение.','Could not read the previous save.'),'warning')}
    window.addEventListener('pagehide',event=>{
      if(event.persisted)return
      const raw=saved?pack(saved,savedCursor):null
      // Do not hand over a slot cleared or replaced by another document.
      const current=raw&&(!hasSaved||raw===read('game'))
      parkForReload(current?{game:raw,view:savedView}:null)
    })
  }
  root.addEventListener('click',e=>{
    if(lastShot){release();return}
    if(!(e.target instanceof Element))return
    const button=e.target.closest<HTMLButtonElement>('button[data-act]')
    if(button&&!button.disabled){action(button.dataset.act!);return}
    const cast=e.target.closest<HTMLElement>('[data-throw]')
    if(cast&&state()==='throw'&&cast.dataset.throw){action(cast.dataset.throw);return}
    if(e.target instanceof HTMLElement&&e.target.dataset.dismiss)close()
  })
  root.addEventListener('input',e=>{
    const input=e.target as HTMLInputElement
    if(input.id==='seed'){setup.seed=input.value;return}
    if(input.dataset.pay&&game&&state()==='research'){payment=changePayment(game,payment,input);return}
    if(input.id==='trade-count'&&game){exchangeIndex=changeTradeAmount(decision(),exchangeIndex,input);return}
    const k=input.dataset.range as 'music'|'sounds'|'ambience'
    if(k){
      prefs[k]=Number(input.value)
      input.style.setProperty('--pct',prefs[k]+'%')
      input.nextElementSibling!.textContent=input.value
      if(prefs.muted&&prefs[k]>0){
        prefs.muted=false
        overlay.querySelector('[data-act=mute]')?.setAttribute('aria-checked','true')
        renderScreen()
      }
      applyPrefs()
    }
  })
  root.addEventListener('change',e=>{if((e.target as HTMLElement).dataset.range==='sounds')sound.fx('turn')})
  document.addEventListener('keydown',keyEvent)
  overlay.addEventListener('toggle',event=>{
    const details=event.target
    if(!(details instanceof HTMLDetailsElement)||details.id!=='map-settings')return
    if('restored' in details.dataset){delete details.dataset.restored;return}
    if(details.open)details.scrollIntoView({block:'nearest',inline:'nearest'})
  },true)
  document.addEventListener('fullscreenchange',()=>{renderScreen();surface?.resize();if(state()==='settings')renderOverlay(true)})
  document.addEventListener('visibilitychange',()=>{
    scheduleBot()
    if(document.hidden){holdCast();if(phase==='rolling'){disposeCast();disposeRival()}}
    else if(run||state()==='opening')renderOverlay(true)
  })
  // A new panel under a resting pointer should not open a tip on its own.
  document.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||e.buttons||!(e.target instanceof Element))return
    const target=e.target.closest<HTMLElement>('[data-tip]')
    if(target&&target.dataset.tip){
      const tip=target.dataset.tip
      tooltip(e.clientX,e.clientY,escape(tip),'ui-'+tip,510)
    }
  })
  document.addEventListener('pointerout',e=>{
    if(!(e.target instanceof Element))return
    const target=e.target.closest<HTMLElement>('[data-tip]')
    if(target&&!(e.relatedTarget instanceof Node&&target.contains(e.relatedTarget)))hideTip()
  })
  document.addEventListener('focusin',()=>hideTip())
  // A stationary pointer can fire enter/leave when a panel scrolls under it.
  // Change a keyboard preview only on a real move or a new focus target.
  let previewOwner:HTMLElement|null=null
  let viaFocus=false
  function preview(e:Event){
    if(!game||!(e.target instanceof Element)||run||busy)return
    const pointer=e instanceof PointerEvent
    if(pointer&&e.pointerType!=='mouse')return
    const button=e.target.closest<HTMLElement>('button[data-act]')
    const exit=e.type.endsWith('out')
    if(exit&&(!button||button!==previewOwner||pointer&&(viaFocus||e.relatedTarget instanceof Node&&button.contains(e.relatedTarget))))return
    const [cmd,key]=(button?.dataset.act||'').split('-')
    const eligible=!exit&&button&&!button.hasAttribute('disabled')&&['apply','choose','unit','select','site','locate','risk','walk'].includes(cmd)
    const next=eligible?button:null
    if(next)viaFocus=!pointer
    if(next===previewOwner)return
    const wasVisible=previewOwner?.isConnected
    previewOwner=next
    if(!next){
      if(wasVisible){highlighted=null;highlightForecast(game,null);setSelection()}
      return
    }
    const option=cmd==='apply'||cmd==='choose'?choices()[Number(key)]:cmd==='risk'||cmd==='walk'?moveAction(Number(key)):null
    const id=cmd==='unit'||cmd==='select'?Number(key):option&&'unit' in option?option.unit:0
    highlighted=cmd==='site'||cmd==='locate'||cmd==='risk'||cmd==='walk'?Number(key):id?game.players[0].units.find(u=>u.id===id)?.pos??null:option&&'tile' in option?option.tile:null
    highlightForecast(decision(),option||null)
    setSelection()
  }
  for(const event of ['pointermove','pointerout','focusin','focusout'])root.addEventListener(event,preview)
  document.addEventListener('scroll',hideTip,true)
  window.addEventListener('resize',hideTip)
  renderScreen()
  await installArt()
  byId('warmup').style.opacity='0'
  setTimeout(()=>byId('warmup')?.remove(),540)
  if(example){
    // Load through the same validator and movement preview as a normal save.
    // Opening the file must never be enough to commit a move.
    const position=loadGame(example.textContent||'')
    await start(position,'resume')
    const target=Number(example.dataset.tile)
    select(Number(example.dataset.unit),false)
    if(visibleKind(position,target)==='idol'&&!position.tiles[target]?.spent&&moveAction(target)){
      risk=target
      open('risk',true)
    }
  }
  root.dataset.ready='true'
  if(location.search.includes('qa=1'))Object.assign(window,{litolurk:{
    get game(){return game},get landing(){return shore?.match},get proposal(){return casting}, get busy(){return busy}, get saved(){return saved},get selected(){return selected},
    get view(){return state()||(shore?'landing':undefined)},get phase(){return phase},get current(){return beat()?.kind},get folded(){return folded},get ready(){return !starting}, get face(){return surface?.mode},
    stats:()=>surface?.stats(), point:(i:number)=>surface?.point(i), actions,
    play:(i:number)=>apply(choices()[i]), auto:()=>apply(botAction(g()),false),
    start:(o:GameOptions)=>start(newGame(o),'resume'),load:(text:string)=>{const a=unpack(text);return start(a.game,'resume',a.resume)},
    begin:(match:Game)=>start(match,'resume')
  }})
}
void boot()

