import {all, income, type Action, type Game, type GameOptions, type Unit} from './sim'
import {signed, tr} from './state'
import {icon,dialog,btn,orn,picture} from './ui'

/* These are moves on an ordinary island. No dice, terrain, or rewards are changed. */
export const lessonOptions:GameOptions={players:2,seed:'Coral-925',first:0,side:'south',offset:4,difficulty:'easy',faction:'explorers'}
const clearing=94, farm=84, sites=[93,95]
export interface Instruction {
  title:string
  text:string
  targets:string[]
  /** All selectable explorers, with the current one first for move validation. */
  units:number[]
  moves:number[]
  command?:'build'|'end'
}

export function instruction(g:Game,selected:number):Instruction {
  const turn=g.round
  const p=g.players[0]
  const task:Instruction={title:'',text:'',targets:[],units:[],moves:[]}
  const say=(title:string,text:string):Instruction=>({...task,title,text})
  if(turn>3)return task
  if(g.active!==0)return say(tr('Ход Миры','Mira’s turn'),turn===1
    ?tr('Наберите 20 опыта, высвободите трёх идолов или останьтесь последним отрядом.',
        'Reach 20 XP, free 3 idols or be the last team standing.')
    :tr('Мира исследует северный берег.','Mira explores the north shore.'))

  const current=p.units.find(u=>u.id===selected)
  task.units=p.units.filter(u=>u!==current).map(u=>u.id)
  if(current)task.units.unshift(current.id)
  if(!g.actions){
    task.command='end'
    task.targets=['end']
    if(turn===1)return say(tr('Действия закончились','Out of actions'),
      tr('Завершите ход. В начале следующего получите +1 к запасу еды.','End your turn. You’ll get 1 food next turn.'))
    if(turn===2)return say(tr('Ферма · +2 еды за ход','Farm · +2 food per turn'),
      tr('Ферма работает без исследователя. На склад попадёт только 1 из 2.','The farm works on its own. Only 1 of 2 food will fit.'))
    return say(tr('Оба ресурса найдены','Both resources found'),
      tr('Завершите ход, чтобы получить добычу.','End your turn to collect your supplies.'))
  }
  if(turn===2){
    task.command='build'
    task.targets=['build']
    return say(tr('Еда 3 → 4','Food 3 → 4'),
      tr('Постройте ферму на E9 за 3 действия. Она даст 2 еды за ход.','Build a farm on E9 for 3 actions. It yields 2 food each turn.'))
  }

  // Highlight another explorer only when the current one cannot advance the goal.
  function offer(routes:(u:Unit)=>number[]){
    task.moves=current?routes(current):[]
    if(!task.moves.length)task.targets=p.units.filter(u=>routes(u).length).map(u=>'unit-'+u.id)
  }
  if(turn===1){
    if(g.actions===2){
      offer(u=>u.pos===clearing?[farm]:[])
      return say(tr('Шаг стоит 1 действие','A step costs 1 action'),task.moves.length
        ?tr('Шагните с поляны на клетку выше.','Move one tile up from the clearing.')
        :tr('Выберите исследователя на поляне.','Select the explorer on the clearing.'))
    }
    offer(u=>u.pos===p.camp?[clearing]:[])
    if(g.actions===3)return say(tr('3 действия на всех','3 shared actions'),
      tr('Шагните на светящуюся клетку у лагеря.','Step onto the glowing tile by your camp.'))
    return say(tr('Еда · +1 за ход','Food · +1 per turn'),task.moves.length
      ?tr('Потратьте последнее действие на высадку.','Use your last action to go ashore.')
      :tr('Оставьте здесь добытчика. Выберите любого в лагере.','Leave this explorer here. Choose anyone in camp.'))
  }

  // Each unoccupied site needs one step from E10. A spare step can bring
  // either the farmer or the reserve to E10, even if it is already occupied.
  const vacant=sites.filter(tile=>!p.units.some(u=>u.pos===tile))
  offer(u=>{
    if(u.pos===clearing)return vacant
    if((u.pos===farm||u.pos===p.camp)&&g.actions>vacant.length)return [clearing]
    return []
  })
  if(g.actions===3)return say(tr('Еда 4 → 5 · склад полон','Food 4 → 5 · storage full'),
    tr('Найдите дерево и ископаемые за 3 шага.','Find wood and ore in 3 steps.'))
  const goal=vacant.length===2?tr('Найдите оба ресурса','Find both resources'):
    income(g,0).wood?tr('Найдите ископаемые','Find ore'):tr('Найдите дерево','Find wood')
  return say(goal,task.moves.length
    ?tr('На каждом ресурсе нужен исследователь.','Leave one explorer on each resource.')
    :tr('Выберите другого исследователя.','Choose another explorer.'))
}

export function accepts(s:Instruction,a:Action){
  if(a.type==='move')return a.unit===s.units[0]&&s.moves.includes(a.to)
  if(a.type==='build')return s.command==='build'&&a.tile===farm&&a.building==='farm'
  return s.command==='end'&&a.type==='end'
}

export function lessonHint(g:Game,selected:number){
  const task=instruction(g,selected)
  return `<aside class="lesson hud-plate" role="status"><header>${icon('book',19)}<span>${tr('Обучение','Tutorial')} · ${g.round}/3</span></header>
   <h3>${task.title}</h3><p>${task.text}</p></aside>`
}

export function lessonComplete(g:Game,overwrite:boolean){
  // The log records what actually fit, while income() includes discarded food.
  const gain=g.log.find(e=>e.round===g.round&&e.player===0&&e.type==='income')?.resources??all(0)
  const title=tr('Добыча за ход','Collected this turn')
  return dialog(`<h2>${title}</h2>
   <div class="lesson-yield">${picture('food','pic',tr('Еда','Food'))} ${signed(gain.food)} ${picture('wood','pic',tr('Дерево','Wood'))} ${signed(gain.wood)} ${picture('ore','pic',tr('Ископаемые','Ore'))} ${signed(gain.ore)}</div>
   ${income(g,0).food>gain.food?`<small>${tr('Склад еды полон.','Food storage is full.')}</small>`:''}
   ${orn()}<h3>${icon('camp',22)} ${tr('Лагерь II · +6 опыта','Camp II · +6 XP')}</h3>
   <p>${tr('Постройте второе здание и накопите по 5 каждого ресурса.','Build a second building and save 5 of each resource.')}</p>
   ${overwrite?`<small>${tr('Продолжение заменит сохранение. Выход в меню сохранит прежнюю партию.','Continuing replaces your save. Return to the menu to keep it.')}</small>`:''}
   <div class="confirm-foot">${btn('quit',tr('В меню','Menu'),undefined,'soft')}${btn('keep',tr('Продолжить','Continue'),'play','gold')}</div>`,title,'confirm lesson-end','')
}

