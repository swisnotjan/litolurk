import type {Game,GameEvent} from '../sim'

export interface Hit {
  tile:number
  unit?:number
}
export interface BoardActions {
  hit:(hit:Hit,inspect?:boolean)=>void
  hover:(hit:Hit|null,x:number,y:number)=>void
  leave:()=>void
  error:(e:unknown)=>void
}
export interface BoardFocus {
  selected:number
  next:number[]
  pointing:number|null
  peeking:boolean
  active:boolean
  approach?:boolean
  station?:'build'|'eye'|'spell'|'wait'|'skull'|'aim'|'battle'|'step'|'inspect'|'flag'
  recent?:number[]
  hazards?:Record<number,'battle'|'skull'>
  trial?:{tile:number,unit?:number,state:'ready'|'rolling'|'won'|'lost'|'other',reward:boolean}
}
export interface Surface{
  readonly mode:'webgl'|'table'
  update:(g:Game,events?:GameEvent[],factor?:number)=>void
  mark:(focus:BoardFocus)=>void
  camera:(amount:number)=>void
  track:(tile:number,force?:boolean)=>void
  point:(tile:number)=>{x:number,y:number}
  resize:()=>void
  prefs:()=>void
  suspend:(v:boolean)=>void
  stats:()=>Record<string,number|string>
  destroy:()=>void
}
export const xy=(game:Game,index:number)=>{
  if(index<100)return {x:index%10-4.5,z:Math.floor(index/10)-4.5}
  const p=game.players[index-100]
  if(!p)return {x:0,z:0}
  const g=p.gate
  return {x:g%10-4.5+(p.side==='west'?-1:p.side==='east'?1:0),z:Math.floor(g/10)-4.5+(p.side==='north'?-1:p.side==='south'?1:0)}
}

