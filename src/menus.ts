import {tilePic} from './assets'
import {BUILDINGS,FACTIONS,TILE_COUNTS,BLESSING_COUNTS,DECAY_COUNTS,buildCost,type TileKind,type Game,type Card,type Difficulty} from './sim'
import {sidesAt} from './coast'
import {prefs, setup, tr, escape, coord, read, names} from './state'
import type {Resume} from './timeline'
import {ib,btn,icon,logo,picture,orn,toggle,choice,dialog,heading,avatar,printCost,type Glyph} from './ui'
import {label,passive,spell,cardRule,tileRule,buildingRule,flavor} from './text'
import {illustration} from './cards'

export const guideTabs=()=>[tr('Как играть','How to play'),tr('Клетки','Tiles'),tr('Лагерь','Camp'),tr('Карты','Cards'),tr('Фракции','Factions'),tr('Управление','Controls')]
export const languages=()=>`<div class="langs" role="group" aria-label="${tr('Язык','Language')}">${choice(prefs.language==='ru','lang-ru','RU','','lang="ru" aria-label="Русский"')}${choice(prefs.language==='en','lang-en','EN','','lang="en" aria-label="English"')}</div>`
export function goals(){
  const or=`<i>${tr('или','or')}</i>`
  return `<div class="victory-strip" role="group" aria-label="${tr('Условия победы','Victory conditions')}">
    <strong>${icon('trophy',17)}${tr('Победа','Win')}</strong>
    <div><span>${picture('xp')}${tr('20 опыта','20 XP')}</span>${or}<span>${picture('idol-2')}${tr('3 идола','3 idols')}</span>${or}<span>${icon('flag',19)}${tr('Последний отряд','Last team standing')}</span></div></div>`
}
const difficultyText=(d:Difficulty)=>({
  easy:tr('Часто рискует','Takes more risks'),
  normal:tr('Чередует стройку и бои','Balances building and combat'),
  hard:tr('Копит на улучшения и реже рискует','Saves for upgrades and takes fewer risks')
})[d]
function whereYouLeft(g:Game,mark:Resume|null){
  if(mark?.type==='opening')return tr('Первый бросок','Opening roll')
  if(!g.players[0].units.length)return tr('Отряд выбыл','Eliminated')
  if(g.active!==0)return tr('Ходит ','')+names(g.active)+tr('','’s turn')
  if(g.pending)return label(g.pending.source)
  if(mark?.type==='turn')return tr('Итог действия','Action in progress')
  return g.actions?tr('Ваш ход','Your turn')+' '+icon('bolt',15)+g.actions:tr('Конец хода','End turn')
}
export function menu(saved:Game|null,volatile=false,mark:Resume|null=null){
  const settings=tr('Настройки','Settings')
  const play=saved?tr('Продолжить','Continue'):read('played')?tr('Новая игра','New game'):tr('Играть','Play')
  return `<div class="home-stack">
    <h1>${logo()}</h1>
    <div class="island-rule" aria-hidden="true"><span></span>${picture('idol-2','crest')}<span></span></div>
    <nav class="home-actions" aria-label="${tr('Главное меню','Main menu')}">
      ${btn(saved?'continue':'new',play,'play','gold play')}
      ${saved?`<div class="saved-state">${tr('Раунд','Round')} ${saved.round} · ${volatile?tr('Только в этой вкладке','This tab only'):whereYouLeft(saved,mark)}</div>`:''}
      <div class="home-links">
        ${saved?btn('new',tr('Новая игра','New game'),'compass','text-btn'):
          btn('learn',tr('Обучение','Tutorial')+`<small>${tr('3 хода','3 turns')}</small>`,'compass','text-btn learn-link')}
        ${btn('guide',tr('Правила','Field guide'),'book','text-btn')}
      </div>
    </nav>
  </div>
  <nav class="menu-tools" aria-label="${settings}">${ib('settings',settings,'menu','glass',23,'aria-haspopup="dialog"')}</nav>
  <div class="about-link">${languages()}</div>`
}
export function initCover(){
  const target=document.getElementById('cover')!
  target.innerHTML='<div class="poster"></div>'
}
export function mainTools(){
  return `<div class="map-tools">${ib('pause',tr('Меню','Menu'),'menu','glass',23,'aria-haspopup="dialog" aria-keyshortcuts="P Escape"')}</div>`
}

export function coastline(game:Game,rematch:boolean){
  const me=game.players[0],rivals=game.players.length-1
  const heading=tr('Выберите клетку на берегу','Choose a spot on the coast')
  const outfit=`${rivals} ${rivals===1?tr('бот','bot'):tr('бота','bots')} · ${label(game.difficulty)} · ${label(me.faction??'classic')}`
  const edit=btn('setup',outfit+icon('pen',16),undefined,'shore-options',`aria-label="${tr('Условия партии','Game options')} · ${outfit}" aria-haspopup="dialog"`)
  const corner=sidesAt(me.gate).length>1
  const gate=(corner?label(me.side)+' · ':'')+coord(me.gate)
  const land=tr('Высадиться','Land here')
  return `<section class="coast" aria-label="${heading}">
   ${ib('return',rematch?tr('К итогам','Back to results'):tr('В меню','Back to menu'),'left','shore-back glass',24,'aria-keyshortcuts="Escape"')}
   <header><h2>${heading}</h2>${rematch?'':edit}</header>
   <div id="carried-flag" aria-hidden="true" hidden>${icon('flag',17)}<span></span></div>
   <div class="shore-go">${btn('land',land+`<b>${gate}</b>`,'tent','gold',`aria-label="${land} · ${label(me.side)} · ${coord(me.gate)}" aria-keyshortcuts="Enter"`)}</div>
  </section>`
}
export function setupPanel(factionList=false){
  const cfg=setup
  const f=cfg.faction
  const rivals=tr('Соперники','Rivals')
  const skill=tr('Сложность','Difficulty')
  const mode=tr('Режим','Mode')
  const factions=tr('Фракции','Factions')
  const players=([2,3,4] as const).map(n=>choice(n===cfg.players,'p-'+n,`${n-1} ${n>2?tr('бота','bots'):tr('бот','bot')}`)).join('')
  const diff=(['easy','normal','hard'] as const).map(d=>choice(cfg.difficulty===d,'diff-'+d,label(d),'',`data-tip="${difficultyText(d)}" aria-description="${difficultyText(d)}"`)).join('')
  const factionChoice=choice(!!f,'factions',(f?icon(f,18)+label(f):factions)+icon('expand',17),'faction-choice',
    `aria-label="${f?factions+' · '+label(f):factions}" aria-expanded="${factionList}"${factionList?' aria-controls="faction-options"':''}`)
  const title=tr('Условия партии','Game options')
  return dialog(`${heading(title,'compass')}
   <div class="setup-body scrollable">
    <div class="opponents">
      <div class="setting-row"><span class="opponent-label">${rivals}<span class="face-list">${Array.from({length:cfg.players-1},(_,i)=>avatar(i+1)).join('')}</span></span><div class="segments" role="group" aria-label="${rivals}">${players}</div></div>
      <div class="setting-row"><span>${skill}</span><div class="segments" role="group" aria-label="${skill}">${diff}</div></div>
      <div class="setting-row mode"><span>${mode}</span><div class="segments" role="group" aria-label="${mode}">${choice(!f,'classic',label('classic'))+factionChoice}</div></div>
    </div>
    ${f?`<div class="setup-factions">
     ${factionList?`<div class="segments four" role="group" id="faction-options" aria-label="${factions}">${FACTIONS.map(a=>choice(f===a,'faction-'+a,icon(a,19)+label(a),'',`aria-description="${escape(passive(a)+' '+spell(a))}"`)).join('')}</div>`:''}
     <div class="faction-description"><p>${icon(f,18)}<span>${passive(f)}</span></p>
      <p>${icon('spell',18)}<span><b>${tr('Раз за партию','Once per game')}</b> · ${spell(f)}</span></p>
     </div></div>`:
    `<small class="fine">${tr('Без заклинаний и бонуса лагеря в бою.','No spells or camp bonus in combat.')}</small>`}
    <details class="advanced" id="map-settings"><summary>${icon('place',19)}<span>${tr('Код острова','Island code')}</span><small>${escape(cfg.seed)||tr('Случайный','Random')}</small>${icon('expand',18)}</summary>
    <div class="key-field"><label for="seed">${tr('Код острова','Island code')}</label><input id="seed" autocomplete="off" spellcheck="false" maxlength="32" value="${escape(cfg.seed)}" placeholder="${tr('Случайный','Random')}">${ib('random',tr('Другой остров','Randomise island'),'reroll','',19)}</div></details>
    </div><div class="dialog-foot">${btn('start',tr('Готово','Apply'),'check','gold')}</div>`,title,'setup')
}
function volume(k:'music'|'sounds'|'ambience',title:string,glyph:Glyph){
  return `<label class="volume">${icon(glyph,20)}<span>${title}</span><input type="range" min="0" max="100" step="1" value="${prefs[k]}" aria-label="${title}" data-range="${k}" style="--pct:${prefs[k]}%"><output>${prefs[k]}</output></label>`
}
export function settingsPanel(){
  const t=tr('Настройки','Settings'),full=document.fullscreenElement
  return dialog(`${heading(t,'settings')}<div class="options scrollable">
   <div class="setting-row"><span>${tr('Язык','Language')}</span>${languages()}</div>
   <div class="setting-row"><span>${tr('Экран','Display')}</span>${btn('full',full?tr('В окне','Windowed'):tr('Во весь экран','Full screen'),full?'small':'full','soft display-setting')}</div>
   <div class="audio-fields">${toggle(tr('Звук','Sound'),'mute',!prefs.muted)}
    ${prefs.muted?'':volume('music',tr('Музыка','Music'),'music')+volume('sounds',tr('Эффекты','Effects'),'volume')+volume('ambience',tr('Шум моря','Waves'),'waves')}</div>
    <div class="setting-row"><span>${tr('Графика','Graphics')}</span><div class="segments">${(['auto','high','low'] as const).map((q,i)=>choice(prefs.quality===q,'q-'+q,[tr('Авто','Auto'),tr('Высокая','High'),tr('Лёгкая','Low')][i])).join('')}</div></div>
    <div class="setting-row"><span>${tr('Скорость ботов','Bot speed')}</span><div class="segments">${[1,2,4].map(n=>choice(prefs.speed===n,'speed-'+n,'×'+n)).join('')}</div></div>
    ${toggle(tr('Быстрые броски','Quick rolls'),'quickRolls',prefs.quickRolls,tr('Без пауз перед броском и после','Roll and continue automatically'))}
    ${toggle(tr('Анимации','Motion'),'motion',prefs.motion)}
    ${toggle(tr('Подсказки на поле','Board hints'),'tips',prefs.tips)}
    ${toggle(tr('Предупреждать о потере действий','Confirm unused actions'),'confirmEnd',prefs.confirmEnd)}
   </div><div class="dialog-foot">${btn('load',tr('Загрузить партию','Load a save'),'load','low import-game')}${btn('about',tr('Об игре','About'),'info','low import-game')}</div>`,t,'settings')
}
export function aboutPanel(){
  const t=tr('Об игре','About')
  return dialog(`<div class="about-art">${logo()}</div><div class="about-content scrollable" tabindex="0">
    <p>${tr('В открытом океане обнаружили остров, которого нет ни на одной карте. Каждый раз, когда на него ступает человек, остров меняет очертания. В трещинах земли растут кайриты. Они приносят удачу и отнимают самое дорогое.','Far out at sea, sailors found an island that appears on no chart. Each time someone steps ashore, the land shifts. Kairites grow in the cracks. They offer good fortune and take what you hold most dear.')}</p>
    <p>${tr('Четыре идола в самом сердце острова хранят тайну разломов. Кто-то уже пытался их высвободить. От той экспедиции остались только страницы дневника.','Deep in the island, four idols guard the secret of the rifts. Someone tried to free them once. Only the scattered pages of their journal remain.')}</p>
    ${orn()}<h3>${tr('Остров Литолурк','Litolurk Island')}</h3>
    <p>${tr('Шрифт','Typeface')} · Harlampy</p>
    <small>${tr('Веб-версия на Three.js. Модели KayKit и Kenney, эффекты Kenney, значки Lucide. Иллюстрации и оригинальный звук созданы с ImageGen и Sound.','Web edition powered by Three.js. KayKit and Kenney models, Kenney sound effects, Lucide icons. Illustrations and original audio made with ImageGen and Sound.')}</small>
    </div>`,t,'about')
}

export function guide(tab:number,offerLesson=false) {
  const tabs=guideTabs(),name=tr('Правила','Field guide')
  const search=tab===1||tab===3
  if(search&&typeof document!=='undefined'){
    // Use the stable modal host. addEventListener deduplicates these handlers
    // when the tab changes, and they only handle the guide's own search field.
    const host=document.getElementById?.('modal')
    host?.addEventListener('input',guideFilter)
    host?.addEventListener('keydown',guideKeys)
  }
  const find=search?`<label class="field-search">${icon('inspect',18)}<input type="search" id="find-rule"
    autocomplete="off" spellcheck="false" enterkeyhint="search" aria-controls="field-body"
    aria-label="${tr('Поиск по названию или эффекту','Search by name or effect')}" placeholder="${tr('Найти','Search')}"></label>`:''
  const head=`<div class="dialog-h">${icon('book',26)}<h2>${name}</h2>${find}</div>`
  const filterStatus=search?`<div class="field-results sr" role="status"></div>`:''
  return dialog(`${head}
    <nav class="guide-tabs" aria-label="${name}">${tabs.map((t,i)=>choice(i===tab,'guide-'+i,t,'','aria-controls="field-body"')).join('')}</nav>
    <div id="field-body" class="guide-scroll scrollable" tabindex="0" role="region" aria-label="${tabs[tab]}">
      ${filterStatus}${guideBody(tab,offerLesson)}
    </div>`,name+' · '+tabs[tab],'guide')
}

function guideKeys(event:KeyboardEvent){
  const input=event.target
  if(!(input instanceof HTMLInputElement)||input.id!=='find-rule'||event.isComposing)return
  if(event.key==='Escape'&&input.value){
    event.preventDefault()
    event.stopPropagation()
    input.value=''
    guideFilter(event)
  }else if(event.key==='Enter'){
    event.preventDefault()
    event.stopPropagation()
    document.getElementById('field-body')?.focus({preventScroll:true})
  }
}
function guideFilter(event:Event){
  const input=event.target
  if(!(input instanceof HTMLInputElement)||input.id!=='find-rule')return
  const list=document.getElementById('field-body')!
  const clean=(s:string)=>s.toLowerCase().replaceAll('ё','е')
  const words=clean(input.value).trim().split(/\s+/).filter(Boolean)
  let count=0
  for(const group of list.querySelectorAll<HTMLElement>('.field-group')){
    const name=clean(group.querySelector('.field-heading')!.textContent!)
    const wholeGroup=words.every(word=>name.includes(word))
    const before=count
    for(const entry of group.querySelectorAll<HTMLElement>('.guide-e')){
      const value=clean(entry.textContent!)
      entry.hidden=!wholeGroup&&!words.every(word=>value.includes(word))
      if(!entry.hidden)++count
    }
    group.hidden=before===count
  }
  const status=list.querySelector<HTMLElement>('.field-results')!
  status.classList.toggle('sr',count>0)
  status.textContent=count?tr('Найдено · ','Results · ')+count:tr('Ничего не найдено','No matches')
  list.classList.toggle('filtering',!!words.length)
  list.scrollTop=0
}

function guideBody(tab:number,offerLesson:boolean){
  const entry=(im:string,h:string,body:string,tag='')=>`<article class="guide-e">${im}<div><h3>${h}${tag?`<small>${tag}</small>`:''}</h3><p>${body}</p></div></article>`
  const gl=(g:Glyph)=>`<div class="guide-token">${icon(g,25)}</div>`
  const help=(glyph:Glyph,h:string,body:string,tag='')=>entry(gl(glyph),h,body,tag)
  const tile=(k:TileKind|'camp')=>`<img class="guide-tile" alt="" src="${tilePic(k,k==='idol'?63:0)}">`
  const section=(name:string,body:string,cls='')=>`<section class="field-group ${cls}"><h4 class="field-heading">${name}</h4>${body}</section>`
  const note=(s:string)=>`<aside class="guide-note">${s}</aside>`
  const grid=(s:string)=>`<div class="field-grid">${s}</div>`
  if(tab===0){
    const lesson=offerLesson?btn('learn',tr('Обучение','Tutorial')+`<small>${tr('3 хода · без потери партии','3 turns · keeps your save')}</small>`,'resume','field-lesson'):''
    return `<div class="field-start">${goals()}${lesson}</div>`+grid(
      entry(tile('camp'),tr('Выберите берег','Pick a shore'),tr('Выберите место лагеря и нажмите «Высадиться». Начинает отряд с наибольшей суммой на двух кубиках.','Pick a campsite and choose Land here. The highest total on two dice goes first.'))+
      help('bolt',tr('3 действия на отряд','3 actions per team'),tr('Выберите номер фигуры и подсвеченную клетку у лагеря. Шаг по горизонтали или вертикали стоит 1 действие.','Pick an explorer by number, then a lit tile. Each step up, down, left or right costs 1 action.'))+
      entry(tile('food'),tr('Наладьте добычу','Gather supplies'),tr('Оставьте исследователя на еде, руде или дереве. В начале вашего хода он добудет 1 ресурс.','Leave an explorer on food, ore or wood to gather 1 at the start of your turn.'))+
      help('build',tr('Постройте здание','Build on a resource'),tr('Пока исследователь на ресурсе, нажмите «Строить». Здание само добывает по 2 за ход.','Open Build while your explorer is there. A building on a resource tile produces 2 per turn on its own.'))+
      help('upgrade',tr('Улучшите лагерь','Upgrade your camp'),tr('Постройте 2 здания. В лагере отдайте по 5 каждого ресурса за II уровень и 6 опыта.','Once you own 2 buildings, spend 5 of each resource at camp for 6 XP.'))+
      help('wait',tr('Следите за часами','Watch the hourglass'),tr('Часы отсчитывают ходы до броска. Уход раньше срока вызовет распад. Пока ждёте, ходите остальными.','The hourglass counts down to a roll. Leaving early triggers decay. Your other explorers can still move.'))+
      entry(tile('idol'),tr('Бой с идолом','Face an idol'),tr('Нужно по 5 каждого ресурса, воинам по 4. Без них исследователь погибнет без броска. Цель — 9+ на двух кубиках с бонусами.','Bring 5 of each resource, or 4 as Warriors. Without them the explorer dies. Aim for 9+ on two dice with bonuses.'))+
      help('flag',tr('Передайте ход','End your turn'),tr('Нажмите «Конец хода». Действия не переносятся. Отряд без исследователей выбывает.','Choose End turn. Unused actions are lost. Losing your last explorer eliminates your team.'))
    )
  }
  if(tab===1){
    const tiles=(title:string,types:TileKind[])=>section(title,grid(types.map(k=>{
      const body=tileRule(k).replace(/(1–3|4–6) — /g,'<b class="field-roll">$1</b> ')
      return entry(tile(k),label(k),body,'×'+TILE_COUNTS[k])
    }).join('')))
    return note(tr('96 закрытых клеток, 4 открытых идола. События срабатывают один раз. Идола можно атаковать до победы.','96 hidden tiles, 4 visible idols. Events happen once. You can fight an idol until someone releases it.'))+
      tiles(tr('Местность и добыча','Terrain and supplies'),['empty','obstacle','food','ore','wood'])+
      tiles(tr('При открытии','On discovery'),['cache','lightning','village','altar','spirit','burial','rift'])+
      tiles(tr('Ожидание','Countdowns'),['fertility','magic','ruins'])+
      tiles(tr('Бой','Combat'),['idol'])
  }
  if(tab===2){
    const each=(n:number)=>printCost({food:n,ore:n,wood:n})
    return note(tr('Стройка, улучшение, исследование и наём стоят по 3 действия. Строители со II уровня тратят на стройку 2.','Building and camp orders cost 3 actions each. Builders pay 2 to build from camp level II.'))+
      section(tr('Стройка','Construction'),`<p class="field-lead">${tr('На месте стройки нужен ваш исследователь. Лимит — одно здание на клетку и по два каждого вида на отряд.','Move an explorer to the site. Each tile holds one building. You can own two of each kind.')}</p>`+
        grid(BUILDINGS.map(b=>entry(gl(b),label(b),buildingRule(b),printCost(buildCost(b)))).join('')))+
      section(tr('Лагерь','Camp'),grid(
        help('upgrade',tr('Лагерь II','Camp II'),tr('Нужны 2 здания. +6 опыта, склад по 10 каждого ресурса.','Requires 2 buildings. Gain 6 XP and store 10 of each resource.'),each(5))+
        help('upgrade',tr('Лагерь III','Camp III'),tr('Нужны 4 здания. +6 опыта, склад по 15 каждого ресурса.','Requires 4 buildings. Gain 6 XP and store 15 of each resource.'),each(10))+
        help('research',tr('Исследование','Research'),tr('Отдайте 15 ресурсов в любой пропорции за 2 опыта.','Spend any mix of 15 resources to gain 2 XP.'))+
        help('recruit',tr('Нанять','Recruit'),tr('Со II уровня. Новобранец появится в лагере. В отряде до 5 человек.','From level II. Add an explorer at camp, up to 5 in total.'),each(10))
      ))+
      note(tr('Лагерь I хранит по 5 каждого ресурса. Излишки теряются. Все ваши фигуры на клетке вместе добывают 1 ресурс. Здание заменяет эту добычу и работает только на владельца.','Camp I holds 5 of each resource. Excess is lost. Each team gathers 1 per resource tile, even with several explorers. A building replaces that income and produces only for its owner.'))
  }
  if(tab===3){
    const deck=(type:'blessing'|'decay',items:Partial<Record<Card,number>>)=>{
      const total=Object.values(items).reduce((a,b)=>a+b,0)
      const title=picture(type,'pic')+label(type)+' · '+total
      return section(title,grid((Object.keys(items) as Card[]).map(k=>{
        const print=`<span class="field-print" title="${escape(flavor(k))}">${illustration(k)}</span>`
        return entry(print,label(k),cardRule(k),'×'+items[k])
      }).join('')),type)
    }
    return note(tr('Состав колод в начале партии. Эффект срабатывает сразу или после вашего выбора.','Starting deck contents. Cards take effect immediately or once you choose an option.'))+
      deck('blessing',BLESSING_COUNTS)+deck('decay',DECAY_COUNTS)
  }
  if(tab===4)return note(tr('Перед высадкой выберите «Фракции» в условиях партии. Уровень лагеря прибавится к броску против идола. Заклинание бесплатно, один раз за партию.','Select Factions in game options before landing. Add camp level to idol rolls. Each faction has one free spell per game.'))+
    FACTIONS.map(f=>entry(gl(f),label(f),passive(f)+`<em>${icon('spell',17)}<span><span class="sr">${tr('Заклинание. ','Spell. ')}</span>${spell(f)}</span></em>`)).join('')
  const keys=(...items:[string,string][])=>`<div class="field-keys">${items.map(([k,a])=>`<div><kbd>${k}</kbd>${a}</div>`).join('')}</div>`
  return grid(
    help('place',tr('Высадка','Landing'),tr('Нажмите на подсвеченный край или используйте стрелки. Повторное нажатие в углу меняет берег. Enter подтверждает выбор.','Tap a lit edge or use the arrow keys. Tap a corner again to switch shores. Press Enter to confirm.'))+
    help('step',tr('Выбор и шаг','Select and move'),tr('Выберите фигуру или её номер, затем соседнюю клетку по горизонтали или вертикали. Если там стоит ваш исследователь, выберите его или «Шаг сюда».','Pick a figure or its number, then an adjacent tile. If a teammate is there, select them or choose Move here. Figures can share a tile.'))+
    help('point',tr('Несколько шагов','Longer paths'),tr('Нажмите на дальнюю открытую клетку. Если действий хватает, появится путь и кнопка «Дойти». Закрытые клетки и бои в маршрут не входят.','Select a revealed tile farther away. If you have enough actions, check the route and choose Walk here. Paths avoid hidden tiles and battles.'))+
    help('inspect',tr('Осмотр','Inspect'),tr('Удерживайте палец на клетке или щёлкните правой кнопкой мыши. Запасы показывают добычу, номер раунда открывает журнал.','Press and hold a tile or right-click to inspect. Select supplies to see production, or the round to open the log.'))+
    help('pan',tr('Камера','Camera'),tr('Перетаскивайте поле. Для масштаба используйте колёсико или жест двумя пальцами.','Drag the board to pan. Zoom with the wheel or pinch with two fingers.'))+
    help('back',tr('Отмена · Z','Undo · Z'),tr('Отменяйте шаг, весь маршрут, строительство и действия в лагере. После открытия клетки, броска, карты, заклинания, конца хода или перезагрузки отмена недоступна.','Undo a step, a whole path, a building or a camp order. Reveals, rolls, cards, spells, ending a turn and reloading clear undo history.'))+
    help('save',tr('Сохранение','Save'),tr('Игра сохраняется в браузере после каждого действия. Скачайте копию в меню партии. Загрузить её можно в настройках.','Your browser saves each action. Download a copy from the game menu and load it in Settings.'))
  )+
    section(tr('Клавиши','Keys'),keys(
      ['1–5',tr('Выбрать фигуру','Select explorer')],[tr('Стрелки','Arrows'),tr('Выбрать клетку','Aim at tile')],['Enter',tr('Нажать на клетку','Select tile')],
      ['Shift + Enter',tr('Осмотреть','Inspect')],[tr('Пробел','Space'),tr('Завершить ход','End turn')],['0',tr('Весь остров','Whole island')],
      ['B',tr('Строить','Build')],['C',label('camp')],['F',tr('Заклинание','Spell')],['I',tr('Запасы','Supplies')],['J',tr('Журнал','Log')],['H',tr('Правила','Field guide')],
      ['V',tr('Свернуть панель','Fold panel')],['P',tr('Пауза','Pause')],['Esc',tr('Назад','Back')]
    )+`<p class="field-lead">${tr('Во время броска Enter и пробел запускают кубики, показывают результат и продолжают игру.','During a roll, use Enter or Space to roll, reveal the result and continue.')}</p>`)+
    section(tr('После партии','After a game'),grid(
      help('compass',tr('Новый остров','New island'),tr('Снова выберите берег. Первым ходит проигравший отряд с наименьшим опытом.','Pick a new landing. The losing team with the least XP goes first.'))+
      help('restart',tr('Тот же остров','Same island'),tr('Вы начнёте сначала с теми же лагерями, картами и порядком ходов.','Start over with the same camps, decks and turn order.'))
    ))
}

