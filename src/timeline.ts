import {type Action, type Game, type GameEvent, step, saveGame, loadGame} from './sim'
import type {Cut} from './sim/engine'

export interface Beat {
  kind:Cut
  before:Game
  after:Game
  events:GameEvent[]
  /** Only the dice component sees this field before it finishes animating. */
  roll?:GameEvent
  unit?:number
  tile?:number
}
export interface Sequence {
  previous:Game
  request:Action
  final:Game
  beats:Beat[]
}
export type Resume = {type:'opening',index:number,settled:boolean} | {type:'turn',request:Action,index:number,settled:boolean}
export function throwsDice(beat:Beat){return beat.kind==='reward'||beat.kind==='check'||beat.kind==='idol'&&!!beat.roll?.dice?.length}
export function isCard(beat:Beat){return beat.kind==='blessing'||beat.kind==='decay'}
export function values(b:Beat){
  if(!b.roll)return []
  return b.kind==='reward'?[b.roll.amount!]:b.roll.dice||[]
}

/** One rules transaction, multiple presentation beats. Never recreate the
 * effects manually. In particular movement may be cancelled by a decay, a
 * single 'end' can resolve several sites, and the final award may end play. */
export function sequence(previous:Game,request:Action):Sequence {
  const starts:{kind:Cut,before:Game}[]=[{kind:'travel',before:previous}]
  const final=step(previous,request,(kind,before)=>{
    // A turn boundary may visit several units before it reaches a check.
    if(kind==='travel'&&starts.at(-1)?.kind==='travel')return
    starts.push({kind,before})
  })
  const beats:Beat[]=[]
  for(const [index,{kind,before}] of starts.entries()){
    const after=starts[index+1]?.before??final
    const events=after.log.filter(e=>e.id>=before.nextEvent)
    if(kind==='travel'&&!events.length&&starts.length>1&&after!==final)continue
    const roll=kind==='reward'?final.log.find(e=>e.id===before.nextEvent-1):
      kind==='idol'||kind==='check'?events.find(e=>e.type===kind):undefined
    const origin=roll??events.find(e=>e.type==='blessing'||e.type==='decay')??events.find(e=>e.unit!==undefined)
    const unit=origin?.unit
    const tile=origin?.tile??before.players[before.active].units.find(u=>u.id===unit)?.pos
    beats.push({kind,before,after,events,roll,unit,tile})
  }
  return {previous,final,request,beats}
}

export function openingRounds(g:Game):GameEvent[][]{
  const rounds:GameEvent[][]=[]
  const n=g.players.map(()=>0)
  for(const e of g.log){
    if(e.type!=='initiative')break
    const i=n[e.player]++
    ;(rounds[i]??=[]).push(e)
  }
  return rounds
}

/** Only a stable, validated game and a cursor are persisted, never a partial
 * simulation state. Replaying a committed input deterministically reconstructs
 * the same dice, costs and cards even after an offline reload. */
export function pack(g:Game,resume?:Resume|null){
  return resume?JSON.stringify({...g,presentation:resume}):saveGame(g)
}
export function unpack(raw:string):{game:Game,resume:Resume|null}{
  const parsed=loadGame(raw) as Game&{presentation?:Resume}
  const marker=parsed.presentation
  delete parsed.presentation
  if(marker&&Number.isInteger(marker.index)&&marker.index>=0&&typeof marker.settled==='boolean'&&parsed.winner===null){
    if(marker.type==='opening'&&parsed.round===1&&parsed.log.at(-1)?.type==='turn'&&openingRounds(parsed).length>marker.index)
      return {game:parsed,resume:{type:'opening',index:marker.index,settled:marker.settled}}
    if(marker.type==='turn'){
      try{
        const run=sequence(parsed,marker.request)
        if(run.beats[marker.index])return {game:parsed,resume:marker}
      }catch{/* An invalid presentation cursor cannot invalidate the underlying save. */}
    }
  }
  return {game:parsed,resume:null}
}

