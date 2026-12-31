import {RESOURCES,visibleKind,type Action,type Game,type GameOptions} from './sim'
import type {Sequence} from './timeline'
import {forecast} from './forecast'

export type Step=Extract<Action,{type:'move'}>
type Intent={what:'select',id:number}|{what:'move',move:Step}|{what:'inspect'|'camp'|'unreachable'}

/** Hit areas for the figure and the square overlap on the perspective board.
 * Resolve both to the same decision. A crowded square never spends an action
 * or silently cycles the selection. Hover and Enter use this same resolver. */
export function tileIntent(g:Game,selected:number,i:number,move?:Step,protectHarvest=false):Intent{
  const p=g.players[0],occupants=p.units.filter(u=>u.pos===i)
  if(occupants.length){
    if(move||occupants.length>1||occupants[0].id===selected)return {what:'inspect'}
    return {what:'select',id:occupants[0].id}
  }
  if(move){
    const u=p.units.find(u=>u.id===selected)
    if(protectHarvest&&u&&!u.wait&&visibleKind(g,i)!=='idol'){
      const before=forecast(g),after=forecast(g,move)
      if(RESOURCES.some(k=>after.gross[k]<before.gross[k]))return {what:'inspect'}
    }
    return {what:'move',move}
  }
  if(i===p.camp)return {what:'camp'}
  if(i>=100||g.tiles[i]?.open||visibleKind(g,i))return {what:'inspect'}
  return {what:'unreachable'}
}

/** Only deterministic, ordinary human orders can be taken back. Stop at
 * the first reveal, roll, card, private peek, change of turn or victory —
 * even when a reveal did not require a draw or consume the RNG. */
export function reversible(s:Sequence){
  const {previous:g,request:a,final:after,beats}=s
  if(g.active||after.active||g.round!==after.round||g.pending||after.pending||
     g.queue.length||after.queue.length||g.winner!==null||after.winner!==null||
     g.rng!==after.rng||beats.length!==1||beats[0].kind!=='travel')return false
  if(a.type==='move'){
    if(a.to<100&&!g.tiles[a.to]?.open)return false
    const u=g.players[0].units.find(figure=>figure.id===a.unit)
    if(!u||u.wait)return false
  }else if(!['build','upgrade','research','recruit'].includes(a.type))return false
  return beats[0].events.length>0&&beats[0].events.every(e=>
    e.player===0&&!e.dice&&['move','build','resources','actions','upgrade','xp','recruit'].includes(e.type))
}
/** Recreate the start, never the exposed board. The layout, starting teams,
 * opening seat, decks and dice stream are independent of play history. */
export function islandOptions(match:Game,sameIsland:boolean):GameOptions{
  const p=match.players[0]
  const first=sameIsland?match.first:
    match.players.filter(team=>team.id!==match.winner).reduce((a,b)=>a.xp<=b.xp?a:b).id
  return {
    players:match.players.length as 2|3|4,first,difficulty:match.difficulty,
    faction:p.faction,side:p.side,offset:p.side==='north'||p.side==='south'?p.gate%10:Math.floor(p.gate/10),
    seed:sameIsland?match.seed:undefined
  }
}
