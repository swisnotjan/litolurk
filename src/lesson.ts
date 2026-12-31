import {all, income, RESOURCES, type Action, type Game, type GameOptions, type Unit} from './sim'
import {signed, tr} from './state'
import {icon,dialog,btn,orn,res} from './ui'
import {goals} from './menus'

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

/** On a new turn, focus the person who can carry out the next step. Never
 * override a manual selection mid-turn. At handoff leave both gatherers put. */
export function lessonLeader(g:Game){
  const crew=g.players[0].units
  if(g.round===2)return crew.find(u=>u.pos===farm)?.id
  if(g.round===3)return crew.find(u=>u.pos===clearing)?.id
  if(g.round===4)return crew.find(u=>!sites.includes(u.pos))?.id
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
    if(turn===1)return say(tr('Все 3 действия потрачены','All 3 actions spent'),
      tr('Завершите ход. В начале следующего получите 1 еду.','End your turn to collect 1 food next turn.'))
    if(turn===2)return say(tr('Ферма · +2 еды за ход','Farm · +2 food per turn'),
      tr('Ферма работает сама. На складе место лишь для 1 еды.','The farm runs on its own. Only 1 food will fit.'))
    return say(tr('Оба ресурса найдены','Both resources found'),
      tr('Завершите ход, чтобы получить дерево и руду.','End your turn to collect wood and ore.'))
  }
  if(turn===2){
    task.command='build'
    task.targets=['build']
    return say(tr('Еда 3 → 4','Food 3 → 4'),
      tr('Постройте ферму за 3 действия. Она даст 2 еды за ход.','Build a farm for 3 actions. It gives 2 food per turn.'))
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
        ?tr('Шагните на клетку выше.','Move one tile up.')
        :tr('Выберите исследователя на поляне.','Select the explorer on the clearing.'))
    }
    offer(u=>u.pos===p.camp?[clearing]:[])
    if(g.actions===3)return say(tr('3 действия на всех','3 shared actions'),
      tr('Шагните на светящуюся клетку у лагеря.','Step onto the glowing tile by your camp.'))
    return say(tr('Еда · +1 за ход','Food · +1 per turn'),task.moves.length
      ?tr('Выведите второго исследователя на поляну.','Move the second explorer to the clearing.')
      :tr('Оставьте его здесь. Выберите другого в лагере.','Leave this explorer here. Pick another at camp.'))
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
    tr('Найдите дерево и руду за 3 шага.','Find wood and ore in 3 steps.'))
  const goal=vacant.length===2?tr('Найдите оба ресурса','Find both resources'):
    income(g,0).wood?tr('Найдите руду','Find ore'):tr('Найдите дерево','Find wood')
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
   <div class="lesson-yield">${RESOURCES.filter(k=>gain[k]>0).map(k=>res(k,signed(gain[k]))).join(' ')}</div>
   ${income(g,0).food>gain.food?`<small>${tr('Склад еды полон.','Food storage is full.')}</small>`:''}
   ${orn()}<h3>${icon('camp',22)} ${tr('Лагерь II · +6 опыта','Camp II · +6 XP')}</h3>
   <p>${tr('Постройте второе здание и накопите по 5 каждого ресурса.','Build a second building and save 5 of each resource.')}</p>
   ${goals()}
   ${overwrite?`<small>${tr('«Продолжить» заменит сохранение. «В меню» сохранит прежнюю партию.','Continuing replaces your save. Choose Menu to keep it.')}</small>`:''}
   <div class="confirm-foot">${btn('quit',tr('В меню','Menu'),undefined,'soft')}${btn('keep',tr('Продолжить','Continue'),'play','gold')}</div>`,title,'confirm lesson-end','')
}

