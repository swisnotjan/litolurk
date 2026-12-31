import type {Game} from './sim'
import {ADJACENT} from './sim/map'
import {reversible,type Step} from './control'
import {sequence,type Beat,type Sequence} from './timeline'

/** Treat unopened tiles (even private peeks) as walls. An open event is
 * traversable: only its first visitor resolves it. A live idol never is.
 * Return only multi-step paths. Normal one-step play has its own controls. */
export function pathTo(game:Game, unit:number, target:number):number[]|undefined{
  const p=game.players[0],u=p.units.find(v=>v.id===unit)
  if(!u||u.wait||u.pos===target||game.active!==0||game.winner!==null||
    game.pending||game.queue.length||game.actions<2||target<0||target>p.camp)return
  const allowed=(tile:number)=>{
    if(tile===p.camp)return true
    const t=game.tiles[tile]
    return t?.open&&(t.kind!=='obstacle'||p.faction==='explorers')&&(t.kind!=='idol'||t.spent)
  }
  if(!allowed(target))return
  const visited=new Set([u.pos])
  const routes=[{at:u.pos,steps:[] as number[]}]
  for(const {at,steps} of routes){
    if(steps.length>=game.actions)break
    const exits=at===p.camp?[p.gate]:at===p.gate?[...ADJACENT[at],p.camp]:ADJACENT[at]
    for(const to of exits){
      if(visited.has(to)||!allowed(to))continue
      if(to===target)return steps.length?[...steps,to]:undefined
      visited.add(to)
      routes.push({at:to,steps:[...steps,to]})
    }
  }
}

export type March=Sequence & {trail:number[]}
/** Every step is executed by the original rules and must still be reversible.
 * The whole order is saved and undone atomically. Interpolation only affects
 * presentation. No new composite request is exposed to save files. */
export function march(game:Game,unit:number,to:number):March|undefined{
  const trail=pathTo(game,unit,to)
  if(!trail)return
  let final=game
  const beats:Beat[]=[]
  for(const square of trail){
    const step:Step={type:'move',unit,to:square}
    const s=sequence(final,step)
    if(!reversible(s))return
    final=s.final
    beats.push(...s.beats)
  }
  return {previous:game,final,beats,trail,request:{type:'move',unit,to:trail[0]}}
}
