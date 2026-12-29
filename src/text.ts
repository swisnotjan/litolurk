import type {Building,Card,Faction,GameEvent,Resource,TileKind,Victory,Side,Difficulty,Game} from './sim'
import {RESOURCES} from './sim'
import {coord, names, prefs, signed, tr} from './state'
type Pair=[string,string]
type Label=TileKind|Card|Building|Faction|Side|Difficulty|'camp'|'unknown'|'xp'|'classic'|'blessing'|'decay'
const lex:Record<Label,Pair>={
  easy:['Новичок','Easy'],normal:['Знаток','Normal'],hard:['Мастер','Hard'],
  north:['Север','North'],south:['Юг','South'],west:['Запад','West'],east:['Восток','East'],
  food:['Еда','Food'],ore:['Ископаемые','Ore'],wood:['Дерево','Wood'],xp:['Опыт','Experience'],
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
export const xpLabel=()=>tr('ОП','XP')
export const apLabel=()=>tr('ОД','AP')
export const levelLabel=(n:number)=>tr('Ур. ','Lv. ')+n
export const idolName=(i:number)=>[tr('Идол земли','Earth idol'),tr('Идол грозы','Storm idol'),tr('Идол огня','Fire idol'),tr('Идол воды','Water idol')][[33,36,63,66].indexOf(i)]||label('idol')
export const tileName=(kind:TileKind|'camp'|null,i:number)=>kind==='idol'?idolName(i):label(kind)
export const victory=(k:Victory|null)=>k==='xp'?tr('20 опыта экспедиции','20 expedition XP'):k==='idols'?tr('Высвобождены три идола','Three idols released'):tr('На острове осталась одна экспедиция','Last expedition standing')

const tiles: Record<TileKind|'unknown'|'camp',Pair>={
  unknown:['Шаг сюда откроет клетку. Препятствие остановит исследователя, но действие потратится.','Move here to uncover this tile. A boulder stops the explorer but still costs one action.'],
  camp:['Здесь появляются исследователи. С острова в свой лагерь можно вернуться через клетку у входа.','New explorers appear here. Walk back into your camp through its entry tile.'],
  empty:['Здесь можно построить любое здание. Для стройки нужен ваш исследователь.','You can put any building here while one of your explorers is on this tile.'],
  obstacle:['Путь закрыт. Пройти может только фракция исследователей.','Impassable. Only the Explorers faction can cross boulders.'],
  food:['+1 еды в начале хода, пока здесь стоит исследователь. Ферма даёт +2 без него.','An explorer here gathers 1 food per turn. A farm produces 2 without a worker.'],
  wood:['+1 дерева в начале хода, пока здесь стоит исследователь. Лесопилка даёт +2 без него.','An explorer here gathers 1 wood per turn. A sawmill produces 2 without a worker.'],
  ore:['+1 ископаемых в начале хода, пока здесь стоит исследователь. Шахта даёт +2 без него.','An explorer here gathers 1 ore per turn. A mine produces 2 without a worker.'],
  spirit:['4–6 на кубике принесёт благоденствие. На 1–3 вас ждёт распад.','Roll 4–6 for a blessing. On 1–3, draw a decay card.'],
  idol:['Отдайте по 5 каждого ресурса и наберите 9 или больше на двух кубиках с бонусами. Победа даёт благоденствие и 1–6 опыта. При неудаче исследователь погибнет и вы получите распад.','Pay 5 of each resource. Roll 9 or more on two dice including bonuses for a blessing and 1–6 XP. On failure you lose the explorer and draw a decay.'],
  village:['4–6 принесёт благоденствие. При 1–3 жители подарят 5 единиц выбранного ресурса.','On 4–6, draw a blessing. On 1–3, the villagers give you 5 of any one resource.'],
  magic:['Останьтесь на 3 хода. На 4–6 получите благоденствие, на 1–3 получите распад.','Stay for 3 turns. Roll 4–6 for a blessing or 1–3 for a decay.'],
  fertility:['Останьтесь на 2 хода. На 4–6 получите по 1 каждого ресурса, на 1–3 получите распад.','Stay for 2 turns. Roll 4–6 to gain 1 of each resource or 1–3 for a decay.'],
  ruins:['Останьтесь на 4 хода. На 4–6 получите 2 опыта, на 1–3 получите распад.','Stay for 4 turns. Roll 4–6 for 2 XP or 1–3 for a decay.'],
  burial:['На 4–6 покиньте склеп невредимым. На 1–3 получите распад.','On 4–6, escape unharmed. On 1–3, draw a decay.'],
  altar:['На 4–6 в лагерь придёт новый исследователь, если их меньше пяти. На 1–3 получите 5 единиц одного ресурса.','On 4–6, a new explorer joins your camp, up to 5. On 1–3, gain 5 of one resource.'],
  rift:['На 4–6 исследователь пройдёт по краю. На 1–3 он погибнет.','Roll 4–6 to cross safely. On 1–3, the explorer falls into the rift.'],
  lightning:['Сразу получите карту распада кайрита.','Immediately draw a kairite decay.'],
  cache:['Сразу получите карту благоденствия кайрита.','Immediately draw a kairite blessing.']
}
export const tileRule=(id:TileKind|'camp'|null)=>tr(...tiles[id||'unknown'])
const abilities: Record<Faction,[Pair,Pair]>={
  explorers:[['Ваши исследователи проходят через препятствия.','Your explorers can walk across boulders.'],['Сразу получите награду на одной клетке с ожиданием, без броска.','Claim the reward at one occupied waiting site without rolling.']],
  merchants:[['В начале партии у вас по 4 каждого ресурса.','Start with 4 of each resource.'],['Обменяйте до 5 единиц одного ресурса на другой один к одному.','Exchange up to 5 of one resource for another, one for one.']],
  warriors:[['Бой с идолом стоит по 4 каждого ресурса.','Pay only 4 of each resource to challenge an idol.'],['Получите благоденствие кайрита.','Draw a kairite blessing.']],
  builders:[['Со второго уровня лагеря стройка стоит 2 действия.','From camp level 2, building costs just 2 actions.'],['Бесплатно замените своё здание другим, допустимым на этой клетке.','Replace one of your buildings with another allowed on its tile, for free.']]
}
export const passive=(f:Faction)=>tr(...abilities[f][0])
export const spell=(f:Faction)=>tr(...abilities[f][1])
const buildings: Record<Building,Pair>={
  farm:['На поляне даёт 1 еду за ход. На клетке еды даёт 2.','Produces 1 food each turn on a clearing, 2 on a food tile.'],
  mine:['На поляне даёт 1 ископаемое за ход. На клетке ископаемых даёт 2.','Produces 1 ore each turn on a clearing, 2 on an ore tile.'],
  sawmill:['На поляне даёт 1 дерево за ход. На клетке дерева даёт 2.','Produces 1 wood each turn on a clearing, 2 on a wood tile.'],
  academy:['Только на поляне. Сразу даёт 2 опыта.','Only on a clearing. Gain 2 XP immediately.']
}
export const buildingRule=(id:Building)=>tr(...buildings[id])

const cards: Record<Card,[Pair,Pair]>={
  diary:[['+1 к сумме кубиков в следующем бою с идолом. Отрывки складываются и сгорают после боя.','Add 1 to your next idol roll. Fragments stack and are spent after one fight.'],['Вымокшие страницы. Кто-то уже сражался с идолами.','The pages are soaked. Someone fought these idols before.']],
  welcome:[['Получите по 1 каждого ресурса.','Gain 1 of each resource.'],['«Всё дозволено, если на то есть польза».','“All is permitted if it serves a purpose.”']],
  favor:[['Получите 2 единицы одного ресурса.','Gain 2 of any one resource.'],['Трудовой молоток творит чудеса.','A trusty hammer works wonders.']],
  mischief:[['Ещё одно действие в этот ход.','Take 1 extra action this turn.'],['Внезапный прилив сил для новых открытий.','A sudden burst of energy for new discoveries.']],
  patience:[['Подсмотрите одну закрытую клетку. Её увидите только вы.','Peek at a hidden tile. Only you will see it.'],['То ли чутьё, то ли опыт.','Was it instinct or experience?']],
  invention:[['Обменяйте до 10 единиц одного ресурса на другой один к одному.','Convert up to 10 of one resource into another, one for one.'],['Дивный эликсир для важных свершений.','A curious elixir for great undertakings.']],
  composition:[['Постройте здание бесплатно или превратите свою постройку в другую.','Build for free or turn one of your buildings into another.'],['Озарение, способное исправить ошибки прошлого.','A flash of insight to undo a past mistake.']],
  devotion:[['Ещё 3 действия в этот ход.','Take 3 extra actions this turn.'],['Истинный лик второго дыхания.','So this is what a second wind feels like.']],
  dream:[['Обменяйте по 5 каждого ресурса на 2 опыта или возьмите 3 единицы одного ресурса.','Pay 5 of each resource for 2 XP or gain 3 of a single resource.'],['Материальность сознания и стяг веры.','A thought made real, a banner of belief.']],
  arrival:[['Верните погибшего исследователя в лагерь или возьмите 3 единицы одного ресурса.','Revive one fallen explorer at camp or gain 3 of a single resource.'],['«Лишь самым стойким и убеждённым покровительствует Сибуна».','“Sibuna watches over those who stand firm.”']],
  duplicity:[['Это ложное благоденствие. Возьмите карту распада.','A false blessing. Draw a decay card.'],['В этом кайрите нет покоя душ.','No soul rests inside this stone.']],
  blight:[['Потеряйте по 1 каждого ресурса. Нехватку покроют другие запасы.','Lose 1 of each resource. Other supplies cover any shortfall.'],['Дурное известие, конец порядка.','Bad tidings. The end of order.']],
  corrosion:[['Потеряйте 3 единицы одного ресурса. Нехватку покроют другие запасы.','Lose 3 of a single resource. Other supplies cover any shortfall.'],['Страшный рецепт разложения, доступный одной природе.','Nature alone knows this terrible recipe.']],
  distortion:[['Поменяйте местами запасы двух ресурсов.','Swap the amounts of two resources.'],['Неостановимая стихийная вспышка.','A wild and unstoppable flare.']],
  banishment:[['Исследователь возвращается в лагерь. Если он погиб, выберите другого.','Return the explorer to camp. If they fell, choose another.'],['Снизошедшее помутнение, настоящее проклятие.','A sudden fog of the mind. A true curse.']],
  detachment:[['Потеряйте одно своё здание. Если строений нет, отдайте 3 единицы одного ресурса.','Lose one of your buildings. If you have none, lose 3 of one resource.'],['«Мы сами не ведали помыслов своих деяний».','“Even we did not know our own intentions.”']],
  gravity:[['Пропустите следующий ход.','Skip your next turn.'],['Сила, сравнимая со стихийным оцепенением.','A force that stills the very air.']]
}
export const cardRule=(id:Card)=>tr(...cards[id][0])
export const flavor=(id:Card)=>tr(...cards[id][1])

export const stash=(k:Resource)=>({food:tr('еды','food'),wood:tr('дерева','wood'),ore:tr('ископаемых','ore')})[k]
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
    case 'actions':return signed(e.amount!)+' '+apLabel()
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

