import {palette,tilePic} from './assets'
import {RESOURCES,XP_GOAL,IDOL_GOAL,buildingCount,cap,covers,idolChance,idolCost,income,isResource,legalActions,total,visibleKind,type Game,type Player,type GameEvent,type Action} from './sim'
import {coord,escape,example,names,prefs,signed,tr} from './state'
import {buildingRule,eventText,label,levelLabel,spell,tileName,tileRule,victory,xpLabel} from './text'
import {avatar,btn,dialog,heading,ib,icon,picture,printCost,res,title,type Glyph} from './ui'
import {mainTools,goals} from './menus'
import {forecast,possibleRifts,supplies} from './forecast'
import {turns,summarize} from './activity'
import {countdown} from './trials'
import {dock,incomeChange,atTile} from './dock'
export interface HudState {
  game:Game
  selected:number
  busy:boolean
  peeking:boolean
  banner?:string
  tip?:string
  changes?:number
  starting?:boolean
}
function score(p:Player,full=false){
  return `<span class="scoreline"><span${title(tr('Опыт экспедиции','Expedition XP'))}>${picture('xp')}<b>${p.xp}</b>${full?'<small>/20</small>':''}</span>
    <span${title(tr('Высвобождено идолов','Idols released'))}>${picture('idol-2')}<b>${p.idols}</b>${full?'<small>/3</small>':''}</span></span>`
}
export function stores(g:Game,id=0,button=false){
  const p=g.players[id],gross=income(g,id),limit=cap(p)
  const tag=button?'button':'div'
  const contents=RESOURCES.map(k=>label(k)+' '+p.resources[k]+'/'+limit).join(', ')
  return `<${tag} class="stores" ${button?`data-act="supply" aria-keyshortcuts="I"${title(tr('Запасы и добыча','Stores and production')+' · '+contents)}`:''}>${RESOURCES.map(k=>{
    const gain=Math.min(gross[k],limit-p.resources[k])
    const tip=`${label(k)} · ${p.resources[k]}/${limit}. ${tr('Добыча','Production')} +${gross[k]}. ${tr('На склад','Collected')} +${gain}`
    return `<span class="stock ${k}" data-stock="${k}"${title(tip)}>
    ${picture(k,'s-ico',label(k))}<span>${p.resources[k]}<small>/${limit}</small></span><i class="yield ${gross[k]?'earning':''} ${gross[k]>gain?'capped':''}">${gross[k]>gain?icon('bag',12):''}+${gain}</i></span>`
  }).join('')}</${tag}>`
}
export function supplyPanel(g:Game){
  const t=tr('Запасы','Supplies')
  const f=forecast(g),p=g.players[0],producers=supplies(g)
  const foot=RESOURCES.some(k=>f.waste[k]>0)
  return dialog(`${heading(t,'bag')}<div class="scrollable economy">
    <div class="flow-label">${p.skip?icon('wait',17)+' '+tr('После пропусков','After skipped turns')+' · '+p.skip:tr('К началу вашего хода','Next turn')}</div>
    ${RESOURCES.map(k=>{
      const sources=producers.filter(s=>s.kind===k).map(s=>`<button data-act="locate-${s.where}">${icon(s.building||'step',18)}${coord(s.where)} +${s.amount}</button>`)
      return `<article class="supply-line"><div>${picture(k,'pic')}<b>${label(k)}</b><span>${f.stock[k]} ${icon('right',16)} ${f.stock[k]+f.gain[k]}<small>/${f.limit}</small></span></div>
        <div class="producers">${sources.join('')||`<small>${tr('Нет добычи','No production')}</small>`}</div>
        ${f.waste[k]?`<small class="spare">${icon('bag',15)} ${tr('Не поместится','Over capacity')} · ${f.waste[k]}</small>`:''}</article>`
    }).join('')}
    <small>${foot&&p.level<3?tr('Улучшите лагерь, чтобы хранить больше.','Upgrade camp to store more.'):tr('На месторождении достаточно одного исследователя. Здание работает само.','One explorer per resource tile is enough. Buildings work on their own.')}</small></div>`,t,'supply')
}
function progress(p:Player){
  return `<span class="goal-progress" aria-hidden="true"><span><i style="width:${100*p.xp/XP_GOAL}%"></i></span><span>${Array.from({length:IDOL_GOAL},(_,i)=>`<i class="${p.idols>i?'got':''}"></i>`).join('')}</span></span>`
}
function people(p:Player){
  return `<span class="units-count">${icon('units',16)} ${p.units.length}</span>`
}
export function sideBar(g:Game){
  const player=g.players[0]
  const status=(p:Player)=>[
    names(p.id),levelLabel(p.level),`${xpLabel()} ${p.xp}/${XP_GOAL}`,
    tr('Идолы','Idols')+' '+p.idols+'/'+IDOL_GOAL,
    p.units.length?tr('Отряд','Team')+' '+p.units.length:tr('Выбыл','Eliminated')
  ].join(' · ')
  return `<div class="identity">
   <button class="player-name" data-act="scoreboard"${title(tr('Экспедиции','Expeditions')+' · '+status(player))}>
    <span class="portrait">${avatar(0)}<small>${levelLabel(player.level)}</small></span>
    <span class="p-info">${score(player,true)}${progress(player)}</span></button>
    ${stores(g,0,true)}</div>
  <div class="rivals">${g.players.slice(1).map(p=>`<button data-act="scoreboard" class="opp ${p.xp>=XP_GOAL-2||p.idols>=IDOL_GOAL-1?'threat':''} ${g.active===p.id?'acting':''} ${p.units.length?'':'eliminated'}" style="--team:${palette[p.id]}"${title(status(p))}>
    <span class="opp-data"><b>${names(p.id)} ${p.units.length?people(p):icon('skull',16)}</b>${score(p)}</span>${avatar(p.id)}</button>`).join('')}</div>`
}
function iconsFor(u:Player['units'][number],g:Game) {
  const pos=u.pos,kind=visibleKind(g,pos)
  if(pos>=100)return icon('tent',19)
  if(u.wait)return `<span class="wait-count">${icon('wait',16)}<em>${u.wait}</em></span>`
  if(isResource(kind)&&!g.tiles[pos].building)return picture(kind,'mini-res')
  if(g.tiles[pos]?.building)return icon(g.tiles[pos].building!.kind,17)
  return icon('step',17)
}
const unitTip=(n:number,u:Player['units'][number],g:Game)=>tr('Исследователь ','Explorer ')+(n+1)+' · '+coord(u.pos)+' · '+(u.wait?tr('Ожидание ','Waiting ')+u.wait:u.pos===100?tr('В лагере','At camp'):tileName(visibleKind(g,u.pos),u.pos))
export function hud(v:HudState){
  const g=v.game,p=g.players[0],active=g.active===0&&g.winner===null
  const actions=active?legalActions(g):[]
  const canAct=active&&!g.pending&&!v.busy&&g.winner===null
  const explored=active&&p.units.length>0&&g.actions===0
  const done=g.winner!==null
  const turnText=v.starting?tr('Высадка','Landing'):done?tr('Итоги','Results'):active?tr('Ваш ход','Your turn'):tr('Ходит '+names(g.active),names(g.active)+'’s turn')
  const round=tr('Раунд','Round')+' '+g.round
  const spellOk=actions.some(a=>a.type==='spell')
  const build=actions.some(a=>a.type==='build')
  const camp=actions.some(a=>['recruit','upgrade','research'].includes(a.type))
  const lock=canAct?'':'disabled'
  const selected=p.units.find(u=>u.id===v.selected)
  const slots=p.units.map((u,i)=>`<button class="unit ${u.id===v.selected?'chosen':''}" aria-pressed="${u.id===v.selected}" aria-keyshortcuts="${i+1}" data-act="unit-${u.id}"${title(unitTip(i,u,g))}><b>${i+1}</b>${iconsFor(u,g)}</button>`).join('')
  const track=active?g.actions:0
  const bar=Array.from({length:Math.max(3,Math.min(track,6))},(_,i)=>`<i class="${i<track?'on':''}"></i>`).join('')
  const notes=p.diaries?`<button class="buff" data-act="scoreboard"${title(tr('Дневник. Бонус к следующему бою','Journal. Bonus for your next battle')+' +'+p.diaries)}>${icon('diary',16)}+${p.diaries}</button>`:''
  const ap=active?`<div class="ap-bar"${title(tr('Действия отряда','Shared actions')+' · '+track+'. '+tr('Один шаг стоит одно действие.','One action per step.'))}>
     ${icon('bolt',17)}<strong>${track}</strong><div class="crystals" aria-hidden="true">${bar}</div></div>`:''
  const spellBtn=p.faction?ib('spell',label(p.faction)+' · '+(p.spellUsed?tr('Использовано','Spent'):spell(p.faction)),'spell','spell-btn '+(spellOk?'ready':p.spellUsed?'used':''),25,'aria-keyshortcuts="F"'):''
  const buildText=tr('Строить','Build'),campText=label('camp')
  return `<div class="hud ${v.starting?'before-first':''} ${active?'is-active':'is-bot'} ${v.peeking?'is-peeking':''} ${done?'reviewing':''}">
  ${sideBar(g)}${mainTools(v.changes)}
  <button class="turn-badge" data-act="journal" aria-keyshortcuts="J" aria-label="${round} · ${turnText} · ${tr('Журнал партии','Game log')}"><span>${round}</span><i aria-hidden="true"></i><b>${turnText}</b></button>
  <div class="field-status">${v.banner?`<div class="turn-notice">${v.banner}</div>`:''}</div>
  ${v.tip?`<div class="field-help">${v.tip}</div>`:''}
  <div class="crew">
    <div class="team"><div class="action-line">${ap}${notes}</div><div class="roster">${slots||icon('skull')}</div></div>
    <div class="verbs">${btn('build',buildText,'build','nav-game '+(build?'ready':''),title(buildText)+' aria-keyshortcuts="B"')}
    ${btn('camp',campText,'tent','nav-game '+(camp?'ready':''),title(campText)+' aria-keyshortcuts="C"')}${spellBtn}</div>
  </div>
  <div class="end-cluster">
    ${done?btn('results',tr('Итоги','Results'),'trophy','gold end'):active?
      btn('end',tr('Конец хода','End turn'),'right',explored?'gold end beacon':'end soft early',lock+' aria-keyshortcuts="Space"'):
      `<div class="bot-speed"><button data-act="cycleSpeed"${title(tr('Скорость хода','Bot turn speed')+' ×'+prefs.speed)}>${icon('fast',19)} ×${prefs.speed}</button></div>`}
  </div>
  ${active&&selected&&v.peeking?`<div class="peek-ribbon">${icon('eye')}<span>${tr('Выберите закрытую клетку','Choose a hidden tile')}</span>${ib('backPeek',tr('Назад к карте','Back to card'),'back','',18)}</div>`:''}
  </div>`
}

export function tip(g:Game,selected:number,legal:Action[]){
  const p=g.players[0]
  if(!prefs.tips||g.active!==0||g.pending||g.winner!==null)return ''
  const u=p.units.find(a=>a.id===selected)
  if(!u)return ''
  const box=(glyph:Glyph,msg:string)=>`<aside class="tip-card">${icon(glyph,20)}<span>${msg}</span></aside>`
  if(p.skip)return box('wait',tr('Пропуски хода','Turns to skip')+' · '+p.skip)
  if(!g.actions)return ''
  if(p.units.length===1&&legal.some(a=>a.type==='move'&&possibleRifts(g,a.to)))return box('skull',tr('Остался один. Берегитесь разломов!','Last explorer. Watch for rifts!'))
  if(legal.some(a=>a.type==='upgrade'))return box('upgrade',tr('Улучшение лагеря','Camp upgrade')+' · +'+Math.min(6,20-p.xp)+' '+xpLabel())
  if(legal.some(a=>a.type==='research')&&p.xp>=18)return box('trophy',tr('Исследование принесёт победу','Research to win'))
  if(u.wait)return box('wait',tr('Ходов до броска','Turns until roll')+' · '+u.wait)
  if(g.round<=3&&legal.some(a=>a.type==='build'&&a.tile===u.pos))return box('build',tr('Здесь можно строить','Build on this tile'))
  if(g.round<=3&&isResource(visibleKind(g,u.pos))&&!g.tiles[u.pos].building)return box('bag',tr('Останьтесь для добычи','Stay to gather'))
  if(g.round===1&&p.units.every(x=>x.pos===100)&&g.actions===3)return box('step',tr('Шагните на светящуюся клетку','Step onto the glowing tile'))
  if(g.round===2&&!total(income(g,0)))return box('trees',tr('Ищите еду, дерево и ископаемые','Find food, wood and ore'))
  return ''
}

export function info(g:Game,i:number,detail=false){
  const kind=i>=100?'camp':visibleKind(g,i)
  const tile=g.tiles[i]
  const building=tile?.building
  const title=tileName(kind,i)
  const here=g.players.flatMap(p=>p.units.filter(u=>u.pos===i).map(u=>({p,u})))
  const waiting=here.find(v=>v.u.wait>0)
  const known=kind!==null
  let body=tileRule(kind)
  if(!known&&(g.players[0].faction==='explorers'||g.players[0].gate===i))body=tr('Шаг сюда откроет клетку.','Step here to reveal this tile.')
  if(!known&&possibleRifts(g,i))body+=' '+tr('Возможен разлом. На 1–3 исследователь погибнет.','A rift is possible. On 1–3 the explorer falls.')
  if(building)body=label(building.kind)+' · '+names(building.owner)+'. '+buildingRule(building.kind)
  else if(kind==='camp')body=names(i-100)+' · '+levelLabel(g.players[i-100].level)+'. '+body
  else if(tile?.spent)body=(kind==='idol'?tr('Идол уже высвобожден.','Idol already released.'):tr('Событие завершилось. Здесь безопасно.','The event is over. You can cross safely.'))
  else if(kind==='idol'){
    const p=g.players[0],funded=covers(p.resources,idolCost(p))
    body=tr('Цена боя','Battle cost')+' · '+printCost(idolCost(p),p.resources)+'<br>'+(funded?
      tr('Победа','Win')+' · '+Math.round(100*idolChance(p))+'%':tr('Сейчас исследователь погибнет без броска.','Right now, the explorer will die without rolling.'))
  }
  const content=!detail&&!known?'':waiting&&kind&&kind!=='camp'?countdown(g,kind,waiting.p.id,waiting.u.wait,detail):`<p>${body}</p>`
  return `<div class="info-tile"><div class="info-title"><img src="${tilePic(kind,i)}" alt=""><div><small>${i<100?coord(i)+' · ':''}${tile?.spent?tr('Исследовано','Resolved'):known&&!tile?.open&&i<100?tr('Только вы','Private'):i<100?tr('Остров','Island'):tr('Экспедиция','Expedition')}</small><h3>${title}</h3></div></div>${content}
   ${here.length?`<div class="visitors">${here.map(({p,u})=>`<span style="--team:${palette[p.id]}">${names(p.id)} · ${p.units.indexOf(u)+1}</span>`).join('')}</div>`:''}</div>`
}
export function inspectPanel(g:Game,i:number,move?:Action,readOnly=false){
  const hasMine=g.players[0].units.filter(u=>u.pos===i)
  const tiles=hasMine.map(u=>btn('select-'+u.id,tr('Выбрать ','Select ')+(g.players[0].units.indexOf(u)+1),'step','soft')).join('')
  const extra=move?btn('walk-'+i,tr('Шаг сюда','Move here'),'step','gold'):i===100?btn('camp',label('camp'),'tent','gold'):''
  const shift=move?.type==='move'?incomeChange(g,move):''
  const option=shift?`<div class="forecast-row">${tr('Добыча после шага','Production after step')} ${shift}</div>`:''
  const nav=!readOnly&&g.winner===null?tiles+extra:''
  const inspect=info(g,i,true)
  const title=tileName(i>=100?'camp':visibleKind(g,i),i)
  const safe=i<100&&g.tiles[i].spent
  const overline=coord(i)+(safe?' · '+tr('Исследовано','Resolved'):i<100&&!g.tiles[i].open&&visibleKind(g,i)?' · '+tr('Только вы','Private'):'')
  return dock(title,atTile(g,i),inspect+option,'inspect','close',nav,overline)
}
export function scorePanel(g:Game){
  const t=tr('Экспедиции','Expeditions')
  return dialog(`${heading(t,'trophy')}<div class="score-list scrollable">${goals()}
  ${g.players.map(p=>`<article class="player-score" style="--team:${palette[p.id]}">
    <div>${avatar(p.id)}<span><b>${names(p.id)} · ${levelLabel(p.level)}</b><small>${p.faction?label(p.faction):p.id?label(g.difficulty):tr('Ваша команда','Your team')}</small></span>${score(p,true)}${people(p)}</div>
    ${p.units.length?`${stores(g,p.id)}<div class="score-notes">${icon('build',17)} ${buildingCount(g,p.id)} ${icon('diary',17)} +${p.diaries}
      ${p.faction?`<span>${icon('spell',16)} ${p.spellUsed?tr('Использовано','Used'):tr('Доступно','Unused')}</span>`:''}
      ${p.skip?`<span>${tr('Пропуски','Skips')} ${p.skip}</span>`:''}</div>`:`<p>${tr('Экспедиция выбыла','Eliminated')}</p>`}
    </article>`).join('')}
  <div class="fine">${tr('Под запасами — прибавка в начале хода.','Each supply shows its next deposit.')}</div></div>`,t,'scoreboard')
}
function digest(events:GameEvent[],g:Game){
  const s=summarize(events)
  const mark=(img:string,value:number,negative=false)=>value?`<span class="${negative?'cost':''}">${img}${signed(negative?-value:value)}</span>`:''
  const score=mark(picture('xp','pic',xpLabel()),s.xp)+mark(picture('idol-2','pic',label('idol')),s.idols)+
    mark(icon('units',16),s.arrivals)+mark(icon('skull',16),s.dead,true)+mark(icon('build',16),s.built)+mark(icon('build',16),s.demolished,true)
  const e=s.main!
  const money=RESOURCES.map(k=>s.net[k]?res(k,signed(s.net[k]),s.net[k]<0):'').join('')
  let labelText='',effect=''
  if(e.type==='idol'){
    const sum=e.dice?.length?e.dice.reduce((t,n)=>t+n,e.bonus||0):0
    effect=`<span class="${e.success?'':'cost'}">${icon(e.success?'ok':'skull',16)} ${sum?icon('dice',15)+' '+sum:tr('Без боя','No roll')}</span>`
    labelText=coord(e.tile!)+' · '+tileName('idol',e.tile!)
  }else if(e.type==='check'){
    labelText=coord(e.tile!)+' · '+tileName(e.kind!,e.tile!)
    effect=icon('dice',16)+' '+e.dice![0]
  }else if(e.type==='reveal'||e.type==='move'){
    labelText=s.revealed>1?icon('eye',16)+' '+tr('Открыто клеток','Tiles revealed')+' · '+s.revealed:eventText(e,g)
  }else if(e.type!=='resources'&&e.type!=='income'&&e.type!=='xp'&&e.type!=='actions')labelText=eventText(e,g)
  return `<span class="digest">${labelText?`<span class="digest-title">${labelText} ${effect}</span>`:''}
    ${score||money?`<span class="turn-total">${score}${score&&money?'<i></i>':''}${money}</span>`:' '}</span>`
}
export function journal(g:Game){
  const t=tr('Журнал партии','Game log')
  const rows:string[]=[]
  let round=-1
  const blocks=turns(g.log)
  for(const [index,turn] of blocks.entries()){
    if(round!==turn.round){
      rows.push(`<h4 class="chapter">${tr('Раунд','Round')} ${turn.round}</h4>`);round=turn.round
    }
    const p=turn.player,opening=turn.opening
    const heading=opening?`${icon('dice',22)}<b>${tr('Первый ход','First move')} · ${names(g.first)}</b>`:
      `<span class="turn-author">${avatar(p)}<b>${names(p)}</b></span>${digest(turn.events,g)}`
    const lines=turn.events.map(e=>`<div class="log-row e-${e.type}">${opening?`<span style="--team:${palette[e.player]}">${names(e.player)}</span>`:''}<p>${eventText(e,g)}</p>${e.tile!==undefined?ib('locate-'+e.tile,tr('На поле','Show tile')+' · '+coord(e.tile),'place','',16):''}</div>`).join('')
    rows.push(`<details data-turn="${turn.id}" class="turn-block" style="--team:${palette[p]}" ${!index&&turn.events.length>2?'open':''}>
      <summary>${heading}${icon('expand',18)}</summary><div class="event-trail">${lines}</div></details>`)
  }
  return dock(t,'scroll',`<div class="log-head">${tr('Остров','Island')} <span>${escape(g.seed)}</span> · ${label(g.difficulty)}</div><div class="log-body">${rows.join('')}</div>`,'journal')
}
export function pausePanel(g:Game,table:boolean,training=false,volatile=false){
  const t=tr('Пауза','Paused')
  return dialog(`${heading(t,'pause')}<div class="pause-stats">${tr('Раунд','Round')} ${g.round} · ${label(g.difficulty)} · ${g.players[0].faction?tr('Фракции','Factions'):label('classic')}</div>
    <div class="pause-options scrollable">
    ${btn('close',tr('Продолжить','Resume'),'play','gold')}
    ${btn('settings',tr('Настройки','Settings'),'settings','text-btn')}
    ${btn('guide',tr('Как играть','How to play'),'book','text-btn')}
    ${example&&!training?`<small class="save-hint">${tr('Пробная партия. Обновление страницы вернёт вас к идолу.','Practice game. Reloading returns you to the idol.')}</small>`:''}
    ${volatile&&!training?`<small class="save-hint">${tr('Автосохранение недоступно. Перед закрытием вкладки скачайте партию.','Autosave is unavailable. Download a save before closing this tab.')}</small>`:''}
    ${training?`<small>${tr('Обучение не заменяет вашу партию.','The tutorial leaves your saved game intact.')}</small>`:btn('save',tr('Скачать сохранение','Download save'),'download','text-btn')}
    ${btn('quit',tr('Главное меню','Main menu'),'home','text-btn')}
    <small>${table?tr('Режим без WebGL · 2D','WebGL unavailable · 2D')+' · ':''}${tr('Код острова','Island code')} ${escape(g.seed)}</small></div>`,t,'pause')
}
export function endPanel(g:Game,eliminated=false){
  const win=g.winner===0
  const winner=g.winner??0
  const title=eliminated?tr('Отряд выбыл','Eliminated'):win?tr('Победа','Victory'):tr('Поражение','Defeat')
  const reason=eliminated?tr('Не осталось исследователей.','No explorers remain on your team.'):
    (win?'':names(winner)+' · ')+(g.reason==='survival'?tr('Последний отряд на острове','Last team standing'):victory(g.reason))
  // The final roll is a record of the encounter, so show the settled faces.
  const clash=g.log.at(-3),xp=g.log.at(-2)
  const decisive=clash?.type==='idol'&&clash.player===g.winner&&clash.success&&xp?.type==='xp'
  const face=(n:number)=>`<span class="die" role="img" aria-label="${n}">${picture('die-'+n,'final-face')}</span>`
  const finalDice=decisive?`<div class="final-roll" role="group" aria-label="${tr('Решающий бросок','Decisive roll')}">
    <span>${coord(clash.tile!)}</span><div class="dice">${clash.dice!.map(face).join('')}</div>
    ${clash.bonus?`<span>+${clash.bonus}</span>`:''}${icon('right',17)}${face(clash.amount!)}<span>+${xp.amount} ${xpLabel()}</span></div>`:''
  const standings=[...g.players].sort((a,b)=>a.id===winner?-1:b.id===winner?1:b.xp-a.xp)
  return dialog(`<header class="end-moment">
    <div class="end-cap" aria-hidden="true">${icon(win?'trophy':eliminated?'skull':'flag',34)}</div>
    <h2>${title}</h2><p class="end-reason">${reason}</p>${finalDice}
    </header>
    <div class="results-list" role="list">${standings.map(p=>`<div role="listitem" class="${p.id===g.winner?'champion':''}">${avatar(p.id)}<b>${names(p.id)}</b>${p.id===g.winner?icon('crown',19):''}${score(p,true)}${people(p)}</div>`).join('')}</div>
    <p class="fine">${tr('Раунд','Round')} ${g.round} · ${tr('Остров','Island')} ${escape(g.seed)}</p>
    <div class="end-controls">${eliminated?btn('spectate',tr('Досмотреть','Spectate'),'eye','gold'):btn('rematch',tr('Реванш','Rematch'),'restart','gold')}
      ${btn('quit',tr('В меню','Menu'),'home','soft')}</div>
    <div class="end-links">
      ${eliminated?'':btn('review',tr('Осмотреть поле','View final board'),'eye','low review-board')}
      ${btn('journal',tr('Журнал','Log'),'scroll','low')}
    </div>`,title,'finish '+(win?'victorious':''),'')
}

