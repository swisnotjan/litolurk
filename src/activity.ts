import {RESOURCES,all,type GameEvent} from './sim'

export interface TurnRecord {
  id:number
  player:number
  round:number
  events:GameEvent[]
  opening:boolean
}
/** Preserve every event and its order, including a partial turn if the log
 * has reached its limit. Only the list of turns is newest-first. */
export function turns(log:GameEvent[]):TurnRecord[] {
  const blocks:TurnRecord[]=[]
  for(const e of log){
    const prev=blocks.at(-1),opening=e.type==='initiative'
    if(!prev||e.type==='turn'||e.type==='skip'||e.round!==prev.round||opening!==prev.opening||!opening&&e.player!==prev.player){
      blocks.push({id:e.id,round:e.round,player:e.player,events:[e],opening})
    }else prev.events.push(e)
  }
  return blocks.reverse()
}
/** Public facts only. Never inspect a hidden tile, queue, deck or actual RNG. */
export function summarize(events:GameEvent[]){
  const net=all(0)
  let xp=0,idols=0,dead=0,arrivals=0,revealed=0,built=0,demolished=0
  for(const e of events){
    if(e.resources)for(const k of RESOURCES)net[k]+=e.resources[k]
    if(e.type==='xp')xp+=e.amount!
    if(e.type==='idol'&&e.success)++idols
    if(e.type==='death')++dead
    if(e.type==='recruit'||e.type==='heal')++arrivals
    if(e.type==='reveal')++revealed
    if(e.type==='build')++built
    if(e.type==='destroy')++demolished
  }
  const main=events.find(e=>e.type==='victory')||events.find(e=>e.type==='eliminated')||
    events.find(e=>e.type==='idol')||events.find(e=>e.type==='death'||e.type==='upgrade')||
    events.find(e=>e.type==='build'||e.type==='destroy'||e.type==='check'||e.type==='spell'||e.type==='skip')||
    events.find(e=>e.type==='reveal'||e.type==='return'||e.type==='blocked'||e.type==='peek'||e.type==='wait')||
    events.find(e=>e.type==='move')||events.at(-1)
  return {net,xp,idols,dead,arrivals,revealed,built,demolished,main}
}
/** Stable saves for a mandatory choice store the log up to the choice. Use
 * only the originating check and cards, never a previous, unrelated reward. */
export function pendingHistory(log:GameEvent[],source?:string):GameEvent[]{
  if(!source)return []
  const tail=log.at(-1)
  if(!tail||tail.player!==0)return []
  let i=log.length-1
  if(tail.type==='check'&&tail.kind===source)return [tail]
  if(tail.card!==source||tail.type!=='blessing'&&tail.type!=='decay')return []
  // Banishment of a waiting explorer causes a second decay. A newly
  // chosen explorer can be different from the one who drew banishment.
  while(log[i]?.type==='decay'&&log[i-1]?.type==='return'&&log[i-2]?.type==='abandon'&&
      log[i-3]?.card==='banishment'&&log[i-3].player===0&&
      log[i-1].unit===log[i].unit&&log[i-2].unit===log[i].unit)i-=3
  if(log[i-1]?.player===0&&log[i-1].card==='duplicity')--i
  const p=log[i-1]
  if(p&&p.player===0){
    if(p.type==='check'||p.type==='idol')--i
    else if((p.type==='xp'||p.type==='death')&&log[i-2]?.type==='idol'&&log[i-2].player===0)i-=2
  }
  return log.slice(i)
}

/** Some cards have no preceding die. Recover the cause from public events,
 * both during a live reveal and after restoring a pending choice. */
export function cardCause(log:GameEvent[],events:GameEvent[]){
  const first=events.find(e=>e.type==='blessing'||e.type==='decay')
  if(!first)return
  const i=log.findIndex(e=>e.id===first.id)
  const prev=log[i-1]
  if(!prev||prev.player!==first.player)return
  if(prev.type==='spell')return {source:'spell' as const}
  if(prev.type==='abandon'&&prev.unit===first.unit)return {source:'leave' as const,tile:prev.tile}
  if(prev.type==='return'&&prev.unit===first.unit&&log[i-2]?.type==='abandon')return {source:'leave' as const,tile:prev.from}
  const discovery=log[i-2]
  if(prev.type==='move'&&prev.unit===first.unit&&discovery?.player===first.player&&discovery.type==='reveal'&&
      discovery.unit===prev.unit&&discovery.tile===prev.tile&&(discovery.kind==='cache'||discovery.kind==='lightning'))
    return {source:discovery.kind,tile:prev.tile}
}

