import type {Game} from '../sim'

/** The same location drives the last camera shot and the light on the board. */
export function finaleTile(game:Game,previous?:Game):number|undefined{
  const {winner,log,players}=game
  if(winner===null){
    if(players[0].units.length)return
    for(let i=log.length-1;i>=0;i--){
      if(log[i].player===0&&log[i].type==='death')return log[i].tile
    }
    return
  }
  const side=players[winner]
  // The final entries are either the last death, elimination and victory,
  // or the award's source, XP and victory. Earlier turns are irrelevant.
  const source=log.at(-3)
  if(game.reason==='survival'){
    if(source?.type==='death'&&source.player===0)return source.tile
    return side.units[0]?.pos??side.camp
  }
  if(source?.player===winner&&['idol','build','check'].includes(source.type)&&source.tile!==undefined)return source.tile
  // A guaranteed reward at ruins bypasses the check. The previous choice
  // identifies which waiting explorer finished, even with multiple sites.
  if(previous?.pending?.source==='explorers'&&source?.type==='spell'){
    const resolved=previous.players[winner].units.find(u=>u.wait&&game.tiles[u.pos]?.spent&&!previous.tiles[u.pos]?.spent)
    if(resolved)return resolved.pos
  }
  if(previous?.pending?.source==='dream'&&source?.type==='resources'){
    return side.units.find(u=>u.id===previous.pending?.unit)?.pos??side.camp
  }
  return side.camp
}
