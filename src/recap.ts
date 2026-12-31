import {XP_GOAL,IDOL_GOAL,RESEARCH_COST,total,type Game,type GameEvent,type Action} from './sim'
import {tr,escape,names,signed} from './state'
import {label} from './text'
import {avatar,icon,picture,type Glyph} from './ui'

/** Gap AFTER the preceding animation, in ms at 1×. Keep a recognizable
 * hand-off and a beat for score changes. A move already had a 510 ms
 * animation, and rolled results already had their own hold. */
export function botDelay(g:Game,action:Action):number {
  const last=g.log.at(-1)
  if(!last||last.type==='turn'||last.type==='income')return 510
  if(last.type==='xp'||last.type==='death'||last.type==='eliminated')return 550
  if(last.type==='build'||last.type==='destroy'||last.type==='recruit'||last.type==='heal')return 325
  if(g.pending||last.type==='spell'||last.type==='actions')return 215
  if(last.type==='blocked'||last.type==='wait')return 285
  if(action.type==='end')return 90
  return 155
}

/** Every source is already in public history. Research has no dedicated
 * event. The other payment that directly awards XP is the Dream card. */
export function awardSource(events:GameEvent[],at:number):{name:string,glyph:Glyph}|undefined {
  const xp=events[at],e=events[at-1]
  if(xp?.type!=='xp'||!e||e.player!==xp.player)return
  if(e.type==='idol')return {name:label('idol'),glyph:'battle'}
  if(e.type==='build'&&e.building==='academy')return {name:label('academy'),glyph:'academy'}
  if(e.type==='upgrade')return {name:tr('Улучшение лагеря','Camp upgrade'),glyph:'upgrade'}
  if(e.type==='check'&&e.kind==='ruins'||e.type==='spell')return {name:label('ruins'),glyph:'magic'}
  if(e.type==='resources'&&e.resources&&total(e.resources)===-RESEARCH_COST){
    const prev=events[at-2]
    return prev?.player===xp.player&&prev.type==='blessing'&&prev.card==='dream'?
      {name:label('dream'),glyph:'moon'}:{name:tr('Исследование','Research'),glyph:'research'}
  }
}

/** Read backward from the player's most recent real turn. A skipped turn
 * never hands back control. Cross any number of skips, including two turns
 * by the same rival, without reaching into our previous playable turn. */
function rivalsSinceTurn(g:Game){
  let end=g.log.length-1
  while(end>=0&&(g.log[end].type!=='turn'||g.log[end].player!==0))end--
  let start=end
  while(start>0){
    const e=g.log[start-1]
    if(e.type==='initiative'||e.player===0&&e.type!=='skip')break
    start--
  }
  return g.log.slice(start,end)
}

function rivalChange(g:Game,id:number,events:GameEvent[]){
  const p=g.players[id]
  const count=(type:GameEvent['type'])=>events.filter(e=>e.type===type).length
  const xp=events.reduce((sum,e)=>sum+(e.type==='xp'?e.amount??0:0),0)
  const idols=events.filter(e=>e.type==='idol'&&e.success).length
  const gone=count('death'),friends=count('recruit')+count('heal')
  const made=count('build'),lost=count('destroy')
  const remaining=p.units.length
  const change=(rank:number,caption:string,token:string,delta:string,detail='',total='')=>
    ({rank,id,caption,token,delta,total,description:[names(id),caption,detail||delta].filter(Boolean).join(' · ')})
  if(count('eliminated'))return change(100,tr('Отряд выбыл','Eliminated'),icon('skull',18),'')
  if(idols||xp){
    const gain=events.findIndex(e=>e.type==='xp')
    const source=count('xp')===1?awardSource(events,gain):undefined
    const action=source?.glyph==='upgrade'?tr('Лагерь ур. ','Camp lv. ')+p.level:source?.name||label('xp')
    const score=label('xp')+' '+signed(xp)+' · '+p.xp+'/'+XP_GOAL
    const detail=idols?tr('Идолы','Idols')+' '+signed(idols)+' · '+p.idols+'/'+IDOL_GOAL+' · '+score:score
    const rank=(p.idols>=IDOL_GOAL-1||p.xp>=XP_GOAL-2?90:60)+(idols?6:0)
    return change(rank,idols?tr('Идолы','Idols'):action,picture(idols?'idol-2':'xp'),signed(idols||xp),
      detail,idols?p.idols+'/'+IDOL_GOAL:p.xp+'/'+XP_GOAL)
  }
  if(gone)return change(50,tr('Потери','Losses'),icon('skull',18),signed(-gone),
    signed(-gone)+' · '+tr('Осталось','Remaining')+' '+remaining)
  if(friends)return change(40,tr('Пополнение','Recruited'),icon('recruit',18),signed(friends))
  if(made||lost){
    const building=events.find(e=>e.type===(made?'build':'destroy'))?.building
    const caption=made===1&&building?label(building):made?tr('Стройка','Construction'):tr('Снос','Demolition')
    return change(30,caption,icon(building||'build',18),signed(made||-lost))
  }
  if(count('skip'))return change(20,tr('Ход пропущен','Turn skipped'),icon('wait',18),'')
}

/** One non-blocking shortcut, never a new mandatory screen. Leave quiet
 * journeys quiet. The header, board and journal already show routine moves. */
export function recap(g:Game):string {
  if(g.winner!==null||g.active!==0||g.pending||!g.players[0].units.length)return ''
  const history=rivalsSinceTurn(g)
  const changes=g.players.slice(1).flatMap(p=>{
    const row=rivalChange(g,p.id,history.filter(e=>e.player===p.id))
    return row?[row]:[]
  }).sort((a,b)=>b.rank-a.rank)
  if(!changes.length)return ''
  const hint=changes.map(r=>r.description).join('. ')+'. '+tr('Открыть журнал','Open game log')
  const entries=changes.map(({id,caption,token,delta,total})=>`<span class="recap-item">
    ${avatar(id)}<span class="recap-event">${delta?'':names(id)+' · '}${caption}</span><b>${token}${delta}</b>
    ${total?`<span class="recap-score">${icon('right',14)} ${total}</span>`:''}</span>`).join('')
  return `<button type="button" class="turn-recap" data-act="journal" aria-keyshortcuts="J" data-rivals="${changes.length}" aria-label="${escape(hint)}">${entries}${icon('scroll',16,'recap-link')}</button>`
}
