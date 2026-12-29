import {art, tilePic} from './assets'
import {BUILDINGS,FACTIONS,RESOURCES,SIDES,TILE_COUNTS,BLESSING_COUNTS,DECAY_COUNTS,buildCost, type Faction,type TileKind,type Game,type Card,type Side,type Difficulty} from './sim'
import {prefs, setup, tr, escape, names, coord} from './state'
import {ib,btn,icon,logo,picture,orn,toggle,choice,dialog,heading,avatar,printCost,type Glyph} from './ui'
import {label,passive,spell,cardRule,tileRule,buildingRule,flavor} from './text'

export const guideTabs=()=>[tr('Как играть','How to play'),tr('Клетки','Tiles'),tr('Лагерь','Camp'),tr('Кайриты','Kairites'),tr('Фракции','Factions'),tr('Управление','Controls')]
export const languages=()=>`<div class="langs" role="group" aria-label="${tr('Язык','Language')}">${choice(prefs.language==='ru','lang-ru','RU','','lang="ru" aria-label="Русский"')}${choice(prefs.language==='en','lang-en','EN','','lang="en" aria-label="English"')}</div>`
export function goals(){
  const or=`<i>${tr('или','or')}</i>`
  return `<div class="victory-strip" role="group" aria-label="${tr('Условия победы','Victory conditions')}">
    <strong>${icon('trophy',17)}${tr('Победа','Win')}</strong>
    <div><span>${picture('xp')}${tr('20 опыта','20 XP')}</span>${or}<span>${picture('idol-2')}${tr('3 идола','3 idols')}</span>${or}<span>${icon('flag',19)}${tr('Последний отряд','Last team standing')}</span></div></div>`
}
const difficultyText=(d:Difficulty)=>({
  easy:tr('Бот рискует и медленнее строит','Takes risks and builds slowly'),
  normal:tr('Бот сочетает стройку и бои','Balances building and combat'),
  hard:tr('Бот планирует развитие на несколько ходов','Plans upgrades several turns ahead')
})[d]
const howTo=()=>tr('Как играть','How to play')
const soundBtn=()=>ib('mute',prefs.muted?tr('Включить звук','Enable sound'):tr('Выключить звук','Mute sound'),prefs.muted?'mute':'sound','glass')
export function menu(saved:Game|null,volatile=false){
  return `<nav class="menu-tools">${languages()}${soundBtn()}${ib('settings',tr('Настройки','Settings'),'settings','glass')}${ib('full',tr('Во весь экран','Full screen'),document.fullscreenElement?'small':'full','glass')}</nav>
  <div class="home-stack">
    <h1>${logo()}</h1>
    <div class="island-rule" aria-hidden="true"><span></span>${picture('idol-2','crest')}<span></span></div>
    <nav class="home-actions">
      ${btn(saved?'continue':'new',saved?tr('Продолжить','Continue'):tr('Новая игра','New game'),'play','gold play')}
      ${saved?`<div class="saved-state">${tr('Раунд','Round')} ${saved.round} · ${volatile?tr('Только в этой вкладке','This tab only'):label(saved.difficulty)+' · '+tr('Игроков','Players')+' '+saved.players.length}</div>${btn('new',tr('Новая игра','New game'),'compass','text-btn')}`:''}
      ${!saved?btn('learn',tr('Обучение','Tutorial')+`<small>${tr('3 хода','3 turns')}</small>`,'compass','text-btn learn-link'):''}
      ${btn('guide',tr('Правила','Field guide'),'book','text-btn')}
    </nav>
  </div>
  <div class="about-link">${btn('about',tr('Об игре','About'),'info','low')}</div>`
}
export function initCover(){
  const target=document.getElementById('cover')!
  target.innerHTML=`<div class="poster"></div><div class="emberlight"></div><div class="lantern"></div>
  <div class="specks">${Array.from({length:44},(_,i)=>`<i style="left:${(i*67%103)}%;top:${28+(i*47%79)}%;--dur:${4+i%6}s;--d:-${(i*2.7)%7}s;--s:${2+i%4}px"></i>`).join('')}</div>`
}
export function mainTools(changes=0){
  return `<div class="map-tools">${ib('guide',howTo(),'book','glass')+ib('journal',tr('Журнал партии','Game log')+(changes?' · '+changes:''),'scroll','glass '+(changes?'unread':''),21,`data-changes="${changes}"`)+ib('pause',tr('Меню','Menu'),'menu','glass')}</div>`
}
export function setupPanel(overwrite:boolean){
  const cfg=setup
  const f=cfg.faction
  const players=([2,3,4] as const).map(n=>choice(n===cfg.players,'p-'+n,`${n-1} ${n>2?tr('бота','bots'):tr('бот','bot')}`)).join('')
  const diff=(['easy','normal','hard'] as const).map(d=>choice(cfg.difficulty===d,'diff-'+d,label(d))).join('')
  const title=tr('Новая экспедиция','New expedition')
  return dialog(`${heading(title,'compass')}
   <div class="setup-body scrollable">
    ${goals()}
    <div class="opponents"><div class="setting-row"><span class="opponent-label"><span class="face-list">${Array.from({length:cfg.players},(_,i)=>avatar(i)).join('')}</span>${tr('Соперники','Rivals')}</span><div class="segments">${players}</div></div>
    <div class="setting-row"><span>${tr('Сложность','Difficulty')}</span><div class="segments">${diff}</div></div>
    <small class="bot-approach">${difficultyText(cfg.difficulty)}</small></div>
    <div class="setting-row mode"><span>${tr('Правила','Rules')}</span><div class="segments">${choice(!f,'classic',label('classic'))+choice(!!f,'factions',tr('Фракции','Factions'))}</div></div>
    ${f?`<div class="setup-factions"><div class="segments four">${FACTIONS.map(a=>choice(f===a,'faction-'+a,icon(a,21)+label(a))).join('')}</div>
    <div class="faction-description">
     <p>${icon(f,18)}<span>${passive(f)}</span></p><p>${icon('spell',18)}<span><b>${tr('Раз за партию','Once per game')}</b> · ${spell(f)}</span></p></div></div>`:
    `<small class="fine">${tr('Равные условия. Без заклинаний и бонуса лагеря в бою.','Equal start. No spells or camp bonus in combat.')}</small>`}
    <details class="advanced" id="map-settings"><summary>${icon('place',19)}<span>${tr('Лагерь и карта','Camp and map')}</span><small>${label(cfg.side)} · ${coord(entry(cfg.side,cfg.offset))}</small>${icon('expand',18)}</summary>
    <div class="setting-row"><span>${tr('Берег','Shore')}</span><div class="segments">${[...SIDES].map(s=>choice(s===cfg.side,'side-'+s,label(s))).join('')}</div></div>
    <div class="positions">${Array.from({length:10},(_,i)=>choice(cfg.offset===i,'offset-'+i,coord(entry(cfg.side,i)))).join('')}</div>
    <div class="key-field"><label for="seed">${tr('Код острова','Island code')}</label><input id="seed" autocomplete="off" spellcheck="false" maxlength="32" value="${escape(cfg.seed)}" placeholder="${tr('Случайный','Random')}">${ib('random',tr('Другой остров','Randomise island'),'reroll','',19)}</div></details>
   </div><div class="dialog-foot">${overwrite?`<small class="safety">${icon('info',17)} ${tr('Заменит сохранённую партию','Replaces your saved game')}</small>`:''}${btn('start',tr('В путь','Set out'),'point','gold')}</div>`,title,'setup')
}
function entry(s:Side,i:number){return s==='south'?90+i:s==='north'?i:s==='west'?i*10:i*10+9}
function volume(k:'music'|'sounds'|'ambience',title:string,glyph:Glyph){
  return `<label class="volume">${icon(glyph,20)}<span>${title}</span><input type="range" min="0" max="100" step="1" value="${prefs[k]}" aria-label="${title}" data-range="${k}" style="--pct:${prefs[k]}%"><output>${prefs[k]}</output></label>`
}
export function settingsPanel(){
  const t=tr('Настройки','Settings')
  return dialog(`${heading(t,'settings')}<div class="options scrollable">
   <div class="setting-row"><span>${tr('Язык','Language')}</span>${languages()}</div>
   <div class="audio-fields">${toggle(tr('Звук','Sound'),'mute',!prefs.muted)}
    ${volume('music',tr('Музыка','Music'),'music')+volume('sounds',tr('Эффекты','Effects'),'volume')+volume('ambience',tr('Шум моря','Waves'),'waves')}</div>
    <div class="setting-row"><span>${tr('Графика','Graphics')}</span><div class="segments">${(['auto','high','low'] as const).map((q,i)=>choice(prefs.quality===q,'q-'+q,[tr('Авто','Auto'),tr('Высокая','High'),tr('Лёгкая','Low')][i])).join('')}</div></div>
    <div class="setting-row"><span>${tr('Скорость ботов','Bot speed')}</span><div class="segments">${[1,2,4].map(n=>choice(prefs.speed===n,'speed-'+n,'×'+n)).join('')}</div></div>
    ${toggle(tr('Быстрые броски','Quick rolls'),'quickRolls',prefs.quickRolls,tr('Автоматически, с короткой анимацией','Automatic, with shorter animations'))}
    ${toggle(tr('Анимации','Motion'),'motion',prefs.motion)}
    ${toggle(tr('Подсказки на поле','Board hints'),'tips',prefs.tips)}
    ${toggle(tr('Спрашивать при досрочном конце хода','Confirm early end of turn'),'confirmEnd',prefs.confirmEnd)}
    ${btn('load',tr('Загрузить сохранение','Import a save'),'load','low import-game')}
   </div><div class="dialog-foot">${btn('close',tr('Готово','Done'),'check','gold')}</div>`,t,'settings')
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
  const tabs=guideTabs()
  return dialog(`${heading(tr('Дневник экспедиции','Field guide'),'book')}
   <nav class="guide-tabs">${tabs.map((name,i)=>choice(i===tab,'guide-'+i,name)).join('')}</nav>
   <div class="guide-scroll scrollable" tabindex="0">${offerLesson&&tab===0?`<div class="teach-link">${btn('learn',tr('Пройти обучение','Play tutorial'),'resume','gold')}<small>${tr('Три хода на острове. Ваше сохранение останется на месте.','Three turns on the island. Your current save is safe.')}</small></div>`:''}${guideBody(tab)}</div>`,tabs[tab],'guide')
}
function guideBody(tab:number){
  const entry=(im:string,h:string,body:string,tag='')=>`<article class="guide-e">${im}<div><h3>${h}${tag?`<small>${tag}</small>`:''}</h3><p>${body}</p></div></article>`
  const gl=(g:Glyph)=>`<div class="guide-token">${icon(g,27)}</div>`
  const help=(glyph:Glyph,h:string,body:string)=>entry(gl(glyph),h,body)
  const tile=(k:TileKind|'camp')=>`<img class="guide-tile" alt="" src="${tilePic(k,k==='idol'?63:0)}">`
  const section=(name:string)=>`<h4 class="chapter">${name}</h4>`
  const note=(s:string)=>`<aside class="guide-note">${s}</aside>`
  if(tab===0)return goals()+
    entry(tile('camp'),tr('Начните с берега','Land on the shore'),tr('На весь отряд даётся 3 действия за ход. Шагните на подсвеченную клетку у лагеря. Меняйте исследователя по фигурке или номеру.','The team shares 3 actions each turn. Step onto the lit tile outside camp. Select another explorer by figure or number.'))+
    help('step',tr('Открывайте остров','Explore the island'),tr('Одно действие (ОД) — шаг по горизонтали или вертикали. Несколько фигур могут стоять вместе. Препятствия проходимы только для фракции исследователей.','One action point (AP) moves you one tile up, down, left or right. Figures can share a tile. Only the Explorers faction can cross boulders.'))+
    help('dice',tr('Проверяйте удачу','Try your luck'),tr('Перед броском посмотрите на оба исхода. Песочные часы показывают, сколько ходов ждать на клетке. Уход раньше срока вызовет распад. Остальной отряд может ходить.','Check both outcomes before rolling. An hourglass shows how many turns to wait on a tile. Leaving early triggers decay. Others can move while one waits.'))+
    entry(tile('food'),tr('Наладьте доход','Secure your income'),tr('Оставьте исследователей на ресурсных клетках до начала вашего следующего хода. На поляне или подходящем ресурсе постройте здание, чтобы освободить работника. За два здания и по 5 ресурсов улучшите лагерь и получите 6 опыта.','Keep explorers on resources until your next turn begins. Build on a clearing or matching resource to free the worker. With 2 buildings, pay 5 of each resource to upgrade camp and earn 6 XP.'))+
    entry(tile('idol'),tr('Подготовьтесь к бою','Prepare to fight'),tileRule('idol')+' '+tr('Без припасов поражение неизбежно. Листы дневника добавляют по 1 к броску.','Without supplies you lose automatically. Each journal fragment adds 1 to your roll.'))+
    help('flag',tr('Закончите ход','End your turn'),tr('Неиспользованные действия сгорают. В новой партии первым ходит набравший больше всех на двух кубиках. При реванше в дуэли начинает проигравший.','Unspent actions expire. The highest roll on two dice starts the first game. The loser starts a duel rematch.'))
  if(tab===1)return note(tr('На острове 96 закрытых клеток и 4 открытых идола. События срабатывают один раз. С идолом можно сразиться снова, пока он не высвобожден.','The island has 96 hidden tiles and 4 visible idols. Events happen once. You can challenge an idol again until it is released.'))+
    (Object.keys(TILE_COUNTS) as TileKind[]).map(k=>entry(tile(k),label(k),tileRule(k),'×'+TILE_COUNTS[k])).join('')
  if(tab===2)return note(tr('На клетке нужен свой исследователь. Стройка стоит 3 ОД, у строителей со II уровня — 2 ОД. Лимит — одно здание на клетку и по два каждого типа на отряд.','Station an explorer on the site. Building costs 3 AP, or 2 AP for Builders from camp level II. Each tile holds one building. Each team can own two of each kind.'))+
    BUILDINGS.map(b=>entry(gl(b),label(b),buildingRule(b),printCost(buildCost(b)))).join('')+
    section(tr('Развитие','Growth'))+
    help('upgrade',tr('Лагерь II и III','Camp II and III'),tr('Уровень II требует 2 постройки и по 5 каждого ресурса. Уровень III требует 4 постройки и по 10 каждого ресурса. Улучшение стоит 3 ОД и даёт 6 опыта. Склады вмещают 5, 10 и 15 единиц каждого ресурса.','Level II needs 2 buildings and 5 of each resource. Level III needs 4 buildings and 10 of each. Each upgrade costs 3 AP and grants 6 XP. Store up to 5, 10 and 15 of each resource respectively.'))+
    help('research',tr('Исследование','Research'),tr('За 3 ОД и любые 15 единиц ресурсов получите 2 опыта. Состав оплаты выбираете вы.','Spend 3 AP and any 15 resources to gain 2 XP. Choose the exact amounts to spend.'))+
    help('recruit',tr('Новый исследователь','New explorer'),tr('Отдайте 3 ОД и по 10 каждого ресурса. Новый исследователь появляется в лагере. Максимум 5 в экспедиции. Потеря всех исследователей означает выбывание.','Pay 3 AP and 10 of each resource. A new explorer joins at camp, up to 5 in total. Lose your last explorer and you are eliminated.'))+
    note(tr('Несколько своих исследователей на одном месторождении вместе добывают 1 ресурс. Постройка заменяет их и даёт 2 ресурса своему владельцу.','Explorers from the same team on one deposit gather 1 resource in total. Building there replaces them and gives the owner 2 per turn.'))
  if(tab===3){
    const deck=(type:'blessing'|'decay',amount:number,items:Partial<Record<Card,number>>)=>section(label(type)+' · '+amount)+
      (Object.keys(items) as Card[]).map(k=>entry(picture(type,'guide-gem'),label(k),cardRule(k)+`<em>${flavor(k)}</em>`,'×'+items[k])).join('')
    return note(tr('Эффекты применяются сразу. Когда требуется решение, выберите вариант на карте. Нехватку при вынужденной потере покрывают из других запасов.','Effects apply immediately. When a card needs a decision, pick an option. Other supplies cover shortfalls during forced losses.'))+deck('blessing',22,BLESSING_COUNTS)+deck('decay',29,DECAY_COUNTS)
  }
  if(tab===4)return note(tr('Дополнительный режим. У каждой фракции есть постоянное преимущество и одно бесплатное заклинание на партию. Уровень лагеря прибавляется к боевому броску против идола.','Optional mode. Each faction has a permanent trait and a free spell usable once per game. Add camp level to rolls against idols.'))+
    FACTIONS.map(f=>entry(gl(f),label(f),passive(f)+`<em>${spell(f)}</em>`)).join('')
  return help('click',tr('Выбор и шаг','Select and move'),tr('Щёлкните по своему исследователю, затем по соседней подсвеченной клетке. Наведите курсор на клетку для подсказки. Удерживайте палец или щёлкните правой кнопкой для осмотра.','Select your explorer, then a highlighted neighbour. Hover for a hint. Long press or right-click to inspect a tile.'))+
    help('pan',tr('Камера','Camera'),tr('Перетаскивайте поле, вращайте колесо мыши или сводите два пальца для масштаба. Кнопка с прицелом вернёт общий вид.','Drag to pan. Zoom with the wheel or pinch with two fingers. The target button fits the whole board.'))+
    help('hand',tr('Клавиши','Keys'),tr('1–5 выбирают исследователя. Стрелки выбирают клетку, Shift + Enter открывает осмотр, Enter подтверждает шаг. Пробел завершает ход. Во время броска Enter и пробел управляют кубиками.','1–5 select an explorer. Use the arrow keys to aim, Shift + Enter to inspect and Enter to move. Space ends your turn. During rolls, Enter and Space control the dice.'))+
    help('fast',tr('Быстрый доступ','Shortcuts'),tr('B — стройка, C — лагерь, F — заклинание, I — запасы, J — журнал, H — правила. V сворачивает панель, 0 возвращает общий вид. P ставит игру на паузу, Esc возвращает назад.','B builds, C opens camp, F opens your spell, I shows supplies, J opens the log and H the guide. V folds a panel. 0 resets the view, P pauses, Esc goes back.'))+
    help('save',tr('Сохранения','Saving'),tr('Партия сохраняется в этом браузере после каждого действия. В меню партии можно скачать отдельное сохранение. Загрузить его можно через настройки.','The game saves in this browser after each action. Download a separate save from the match menu and import it in Settings.'))
}

