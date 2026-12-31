import type {Building,Card,Faction,GameEvent,Resource,TileKind,Victory,Side,Difficulty,Game} from './sim'
import {RESOURCES} from './sim'
import {coord, names, prefs, signed, tr} from './state'
type Pair=[string,string]
type Label=TileKind|Card|Building|Faction|Side|Difficulty|'camp'|'unknown'|'xp'|'classic'|'blessing'|'decay'
const lex:Record<Label,Pair>={
  easy:['Новичок','Easy'],normal:['Знаток','Normal'],hard:['Мастер','Hard'],
  north:['Север','North'],south:['Юг','South'],west:['Запад','West'],east:['Восток','East'],
  food:['Еда','Food'],ore:['Руда','Ore'],wood:['Дерево','Wood'],xp:['Опыт','Experience'],
  empty:['Поляна','Clearing'],obstacle:['Препятствие','Boulders'],spirit:['Душа стихии','Elemental spirit'],
  idol:['Идол','Idol'],village:['Деревня','Village'],magic:['Магическая область','Mystic spring'],
  fertility:['Кайрит плодородия','Kairite of plenty'],ruins:['Руины','Ruins'],burial:['Погребение','Burial ground'],
  altar:['Алтарь воды','Water altar'],rift:['Разлом','Rift'],lightning:['Молния','Lightning'],cache:['Тайник','Hidden cache'],
  camp:['Лагерь','Camp'], unknown:['Неизведанная земля','Uncharted land'],
  farm:['Ферма','Farm'],mine:['Шахта','Mine'],sawmill:['Лесопилка','Sawmill'],academy:['Академия','Academy'],
  explorers:['Исследователи','Explorers'],merchants:['Торговцы','Merchants'],warriors:['Воины','Warriors'],builders:['Строители','Builders'],classic:['Классика','Classic'],
  blessing:['Благоденствие кайрита','Kairite blessing'],decay:['Распад кайрита','Kairite decay'],
  diary:['Из дневника тактика','Tactician’s journal'],welcome:['Приветствие','Greetings'],favor:['Снисхождение','Favour'],
  mischief:['Баловство','Mischief'],patience:['Терпение','Patience'],invention:['Изобретение','Invention'],
  composition:['Композиция','Composition'],devotion:['Угодничество','Devotion'],dream:['Мечтание','Reverie'],
  arrival:['Прибытие','Arrival'],duplicity:['Двоедушие','Duplicity'],blight:['Порча','Blight'],corrosion:['Коррозия','Corrosion'],
  distortion:['Искажение','Distortion'],banishment:['Воспрещение','Banishment'],detachment:['Отрешение','Abandonment'],gravity:['Притяжение','Gravity']
}
export function label(id:Label|null|undefined){
  const pair=lex[id||'unknown']
  return pair?.[prefs.language==='en'?1:0]||''
}
export const xpLabel=()=>tr('опыта','XP')
export function apLabel(n=0){
  const count=Math.abs(n),last=count%10
  const many=count%100>=11&&count%100<=14||last===0||last>=5
  return tr(many?'действий':last===1?'действие':'действия','AP')
}
export const levelLabel=(n:number)=>tr('Ур. ','Lv. ')+n
export const idolName=(i:number)=>[tr('Идол земли','Earth idol'),tr('Идол грозы','Storm idol'),tr('Идол огня','Fire idol'),tr('Идол воды','Water idol')][[33,36,63,66].indexOf(i)]||label('idol')
export const tileName=(kind:TileKind|'camp'|null,i:number)=>kind==='idol'?idolName(i):label(kind)
export const victory=(k:Victory|null)=>k==='xp'?tr('20 опыта','20 XP'):k==='idols'?tr('Высвобождены три идола','Three idols released'):tr('На острове осталась одна экспедиция','Last expedition standing')

const tiles: Record<TileKind|'unknown'|'camp',Pair>={
  unknown:['Шаг откроет клетку. Если путь преградят камни, действие всё равно потратится.','Step here to reveal the tile. The step costs an action even if boulders block you.'],
  camp:['Здесь появляются новые исследователи. В лагерь можно вернуться через клетку у костра.','New explorers start here. Return to camp through the tile beside the fire.'],
  empty:['Поставьте сюда исследователя, чтобы построить любое здание.','An explorer here can build any structure.'],
  obstacle:['Только фракция «Исследователи» может пройти. Попытка шагнуть на скрытое препятствие стоит 1 действие.','Only the Explorers faction can cross. Finding boulders still costs 1 action.'],
  food:['В начале хода +1 еды с исследователем или +2 с фермой.','At the start of your turn, an explorer gathers 1 food. A farm produces 2 on its own.'],
  wood:['В начале хода +1 дерева с исследователем или +2 с лесопилкой.','At the start of your turn, an explorer gathers 1 wood. A sawmill produces 2 on its own.'],
  ore:['В начале хода +1 руды с исследователем или +2 с шахтой.','At the start of your turn, an explorer gathers 1 ore. A mine produces 2 on its own.'],
  spirit:['1–3 — распад. 4–6 — благоденствие.','1–3 — decay. 4–6 — blessing.'],
  idol:['Бой стоит по 5 каждого ресурса, воинам по 4. Наберите 9+ на двух кубиках с бонусами. Победа даёт 1–6 опыта и благоденствие. Поражение или нехватка запасов — гибель и распад.','Pay 5 of each resource, or 4 as Warriors. Roll 9+ on two dice with bonuses for 1–6 XP and a blessing. On defeat or if you cannot pay, lose the explorer and draw decay.'],
  village:['1–3 — до 5 единиц одного ресурса. 4–6 — благоденствие.','1–3 — up to 5 of one resource. 4–6 — blessing.'],
  magic:['Ждите 3 хода. 1–3 — распад. 4–6 — благоденствие.','Wait 3 turns. 1–3 — decay. 4–6 — blessing.'],
  fertility:['Ждите 2 хода. 1–3 — распад. 4–6 — по 1 каждого ресурса.','Wait 2 turns. 1–3 — decay. 4–6 — gain 1 of each resource.'],
  ruins:['Ждите 4 хода. 1–3 — распад. 4–6 — 2 опыта.','Wait 4 turns. 1–3 — decay. 4–6 — gain 2 XP.'],
  burial:['1–3 — распад. 4–6 — проход без потерь.','1–3 — decay. 4–6 — safe passage.'],
  altar:['1–3 — до 5 единиц одного ресурса. 4–6 — новобранец в лагере, если в отряде меньше пяти.','1–3 — up to 5 of one resource. 4–6 — a new explorer at camp if you have fewer than five.'],
  rift:['1–3 — гибель исследователя. 4–6 — проход без потерь.','1–3 — the explorer dies. 4–6 — safe passage.'],
  lightning:['Сразу возьмите карту распада.','Draw a decay card immediately.'],
  cache:['Сразу возьмите карту благоденствия.','Draw a blessing card immediately.']
}
export const tileRule=(id:TileKind|'camp'|null)=>tr(...tiles[id||'unknown'])
const abilities: Record<Faction,[Pair,Pair]>={
  explorers:[['Отряд проходит сквозь препятствия.','Your explorers can walk across boulders.'],['Заберите награду на клетке ожидания без броска.','Claim the reward at one occupied waiting site without rolling.']],
  merchants:[['Начните с 4 единиц каждого ресурса.','Start with 4 of each resource.'],['Обменяйте до 5 единиц одного ресурса на другой, 1 к 1.','Exchange up to 5 of one resource for another, one for one.']],
  warriors:[['Бой с идолом стоит по 4 каждого ресурса.','Pay only 4 of each resource to challenge an idol.'],['Получите благоденствие кайрита.','Draw a kairite blessing.']],
  builders:[['Со второго уровня лагеря стройка стоит 2 действия.','From camp level 2, building costs just 2 actions.'],['Бесплатно замените своё здание на подходящее для этой клетки.','Replace one of your buildings with another allowed on its tile, for free.']]
}
export const passive=(f:Faction)=>tr(...abilities[f][0])
export const spell=(f:Faction)=>tr(...abilities[f][1])
const buildings: Record<Building,Pair>={
  farm:['За ход +1 еды на поляне или +2 на клетке еды.','Produces 1 food per turn on a clearing or 2 on a food tile.'],
  mine:['За ход +1 руды на поляне или +2 на клетке руды.','Produces 1 ore per turn on a clearing or 2 on an ore tile.'],
  sawmill:['За ход +1 дерева на поляне или +2 на клетке дерева.','Produces 1 wood per turn on a clearing or 2 on a wood tile.'],
  academy:['Только на поляне. Сразу даёт 2 опыта.','Only on a clearing. Gain 2 XP immediately.']
}
export const buildingRule=(id:Building)=>tr(...buildings[id])

const cards: Record<Card,[Pair,Pair]>={
  diary:[['+1 за каждый отрывок в следующем бою с идолом. Все отрывки сгорят даже без броска.','Each fragment adds 1 to your next idol roll. The fight uses them all, even if you cannot roll.'],['Вымокшие страницы. Кто-то уже сражался с идолами.','The pages are soaked. Someone fought these idols before.']],
  welcome:[['Получите по 1 каждого ресурса.','Gain 1 of each resource.'],['«Всё дозволено, если на то есть польза».','“All is permitted if it serves a purpose.”']],
  favor:[['Возьмите до 2 единиц одного ресурса.','Take up to 2 of one resource.'],['Трудовой молоток творит чудеса.','A trusty hammer works wonders.']],
  mischief:[['Ещё одно действие в этот ход.','Take 1 extra action this turn.'],['Внезапный прилив сил для новых открытий.','A sudden burst of energy for new discoveries.']],
  patience:[['Посмотрите одну закрытую клетку. Её увидите только вы.','Peek at a hidden tile. Only you can see it.'],['То ли чутьё, то ли опыт.','Was it instinct or experience?']],
  invention:[['Обменяйте до 10 единиц одного ресурса на другой, один к одному. Можно пропустить.','Trade up to 10 of one resource for another, one for one. You may pass.'],['Дивный эликсир для важных свершений.','A curious elixir for great undertakings.']],
  composition:[['Бесплатно постройте здание или замените своё. Если возможна только замена, можно отказаться.','Build or replace one of your buildings for free. You may pass if only a replacement is possible.'],['Озарение, способное исправить ошибки прошлого.','A flash of insight to undo a past mistake.']],
  devotion:[['Ещё 3 действия в этот ход.','Take 3 extra actions this turn.'],['Истинный лик второго дыхания.','So this is what a second wind feels like.']],
  dream:[['Отдайте по 5 каждого ресурса за 2 опыта или возьмите до 3 единиц одного ресурса. При полном складе можно отказаться.','Spend 5 of each resource for 2 XP or take up to 3 of one resource. You may pass if storage is full.'],['Материальность сознания и стяг веры.','A thought made real, a banner of belief.']],
  arrival:[['Верните погибшего в лагерь, если в отряде есть место, или возьмите до 3 единиц одного ресурса.','Revive a fallen explorer at camp if the team has room, or take up to 3 of one resource.'],['«Лишь самым стойким и убеждённым покровительствует Сибуна».','“Sibuna watches over those who stand firm.”']],
  duplicity:[['Это ложное благоденствие. Возьмите карту распада.','A false blessing. Draw a decay card.'],['В этом кайрите нет покоя душ.','No soul rests inside this stone.']],
  blight:[['Отдайте по 1 каждого ресурса. Нехватку покроют из самых больших запасов.','Lose 1 of each resource. Your largest remaining stocks cover any shortfall.'],['Дурное известие, конец порядка.','Bad tidings. The end of order.']],
  corrosion:[['Отдайте 3 единицы выбранного ресурса. Нехватку покроют из самых больших запасов.','Choose a resource and lose 3. Your largest remaining stocks cover any shortfall.'],['Страшный рецепт разложения, доступный одной природе.','Nature alone knows this terrible recipe.']],
  distortion:[['Поменяйте местами запасы двух ресурсов.','Swap the amounts of two resources.'],['Неостановимая стихийная вспышка.','A wild and unstoppable flare.']],
  banishment:[['Верните исследователя в лагерь. Если он погиб, выберите другого. Прерванное ожидание вызовет ещё один распад.','Return the explorer to camp. If they died, choose another. Interrupting a wait triggers another decay.'],['Снизошедшее помутнение, настоящее проклятие.','A sudden fog of the mind. A true curse.']],
  detachment:[['Снесите одно своё здание на выбор. Если зданий нет, отдайте 3 единицы выбранного ресурса, как при коррозии.','Choose one of your buildings to demolish. If you have none, lose 3 of one resource as with Corrosion.'],['«Мы сами не ведали помыслов своих деяний».','“Even we did not know our own intentions.”']],
  gravity:[['Пропустите следующий ход.','Skip your next turn.'],['Сила, сравнимая со стихийным оцепенением.','A force that stills the very air.']]
}
export const cardRule=(id:Card)=>tr(...cards[id][0])
export const flavor=(id:Card)=>tr(...cards[id][1])

export const stash=(k:Resource)=>({food:tr('еды','food'),wood:tr('дерева','wood'),ore:tr('руды','ore')})[k]
export function resourceMessage(e:GameEvent){
  return RESOURCES.filter(r=>e.resources?.[r]).map(r=>signed(e.resources![r])+' '+stash(r)).join('  ·  ')
}
export function eventText(e:GameEvent,g:Game):string{
  const c=e.tile===undefined?'':coord(e.tile)
  const kind=tileName(e.kind||null,e.tile??-1)
  const dice=e.dice?.length?e.dice.join(' + ')+(e.bonus?' + '+e.bonus:'')+
    (e.dice.length>1?' = '+e.dice.reduce((a,b)=>a+b,e.bonus||0):''):''
  const either=e.kind==='village'||e.kind==='altar'
  const recruited=e.kind==='altar'&&e.success&&g.log.some(n=>n.id===e.id+1&&n.player===e.player&&n.type==='recruit')
  const branch=e.success?e.kind==='village'?label('blessing'):recruited?tr('Пополнение','Recruitment'):tr('Отряд полон','Team full'):tr('Припасы','Supplies')
  const roll=(either?branch:e.success?tr('Успех','Success'):tr('Неудача','Failure'))+' · '+(dice||tr('не хватило припасов','short of supplies'))
  switch (e.type){
    case 'turn': return tr('Начало хода','Turn begins')
    case 'skip': return tr('Ход пропущен','Turn skipped')
    case 'initiative':return (e.success?tr('Первый ход','Goes first'):tr('Жребий','Opening roll'))+' · '+dice
    case 'resources':return resourceMessage(e)
    case 'income':return tr('Доход','Income')+' · '+resourceMessage(e)
    case 'move':return coord(e.from!)+' → '+c
    case 'reveal':return c+' · '+kind
    case 'blocked':return c+' · '+tr('Путь закрыт','Path blocked')
    case 'check':case 'idol':return c+' · '+kind+' · '+roll
    case 'wait':return kind+' · '+tr('Осталось ходов','Turns left')+' '+e.amount
    case 'abandon':return c+' · '+tr('Уход до проверки','Left before the check')
    case 'death':return c+' · '+tr('Исследователь погиб','Explorer lost')
    case 'eliminated':return tr('Экспедиция выбыла','Expedition eliminated')
    case 'victory':return tr('Победа','Victory')+' · '+victory(e.reason!)
    case 'blessing':case 'decay':return label(e.type)+' · '+label(e.card)
    case 'actions':return signed(e.amount!)+' '+apLabel(e.amount)
    case 'xp':return signed(e.amount!)+' '+xpLabel()
    case 'peek':return tr('Тайный взгляд','Peek')+' · '+c
    case 'return':return tr('Возвращение в лагерь','Returned to camp')
    case 'build':return c+' · '+label(e.building)
    case 'destroy':return tr('Снос','Demolition')+' · '+label(e.building)
    case 'upgrade':return label('camp')+' · '+levelLabel(e.amount!)
    case 'recruit':return tr('В лагере новый исследователь','An explorer joins the camp')
    case 'spell':return label(g.players[e.player]?.faction)+' · '+tr('Заклинание','Spell')
    case 'heal':return tr('Исследователь спасён','Explorer revived')
    case 'diary':return tr('Бонус дневника','Journal bonus')+' +'+e.amount
    default:return names(e.player)
  }
}

