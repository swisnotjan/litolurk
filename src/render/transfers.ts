import {byId,prefs,signed} from '../state'
import {picture} from '../ui'
import {RESOURCES} from '../sim'
import {supplies} from '../forecast'
import type {Surface} from './types'
import type {Beat} from '../timeline'

let timer=0,frame=0
export function clearTransfers(){
  cancelAnimationFrame(frame);clearTimeout(timer)
  byId('transfers').replaceChildren()
}
/** A drawn card carries the island's own rune into the decision header.
 * The board and panel both move during this handoff. Follow their actual
 * positions so a touch rotation, zoom or short sheet never strands the rune. */
export function revealCard(surface:Surface,at:number|undefined){
  if(at===undefined||at<0||at>=100||!prefs.motion||prefs.quickRolls)return
  const gem=document.querySelector<HTMLImageElement>('.dock.encounter .dock-bar .gem')
  if(!gem)return
  const layer=byId('transfers'),rune=gem.cloneNode(false) as HTMLImageElement
  clearTransfers()
  rune.alt=''
  rune.className='rune-flight'
  rune.style.opacity='0'
  layer.append(rune)
  const begin=performance.now()
  const fly=(now:number)=>{
    if(!gem.isConnected||!rune.isConnected){rune.remove();return}
    const t=Math.max(0,Math.min(1,(now-begin)/555))
    const box=gem.getBoundingClientRect()
    const origin=surface.point(at)
    if(!box.width||origin.x<0||origin.x>innerWidth||origin.y<0||origin.y>innerHeight){rune.remove();return}
    const v=t*t*(3-2*t),arc=Math.sin(t*Math.PI)
    const x=origin.x+(box.left+box.width*.5-origin.x)*v
    const y=origin.y+(box.top+box.height*.5-origin.y)*v-arc*Math.min(innerHeight*.09,58)
    rune.style.width=box.width+'px'
    rune.style.height=box.height+'px'
    rune.style.opacity=String(Math.min(1,t*10,(1-t)*9))
    rune.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${.6+.4*v+arc*.95}) rotate(${-65*(1-v)}deg)`
    if(t<1)frame=requestAnimationFrame(fly)
    else{
      rune.remove()
      gem.animate([{transform:'scale(1)'},{transform:'scale(1.24)',offset:.28},{transform:'scale(1)'}],{duration:245,easing:'ease-out'})
    }
  }
  frame=requestAnimationFrame(fly)
}
/** Follow real production sites into the matching HUD counter. An occupied
 * warehouse slot is never credited twice. The engine is the sole source of
 * the signed amount, including fractional capacity on a double-yield site. */
export function transfer(surface:Surface,beat:Beat){
  const events=beat.events.filter(e=>e.player===0)
  const income=events.find(e=>e.type==='income')?.resources
  const delta=income||events.find(e=>e.type==='resources')?.resources
  if(!delta)return
  clearTransfers()
  const layer=byId('transfers')
  const sources=income?supplies(beat.after):[]
  const built=events.find(e=>e.type==='build')
  const travel=!!(prefs.motion&&!prefs.quickRolls)
  const legs:{start:number,tile:number,end:{x:number,y:number},node:HTMLElement}[]=[]
  const now=performance.now()
  for(const [index,k] of RESOURCES.entries()){
    if(!delta[k])continue
    const box=document.querySelector<HTMLElement>('.identity [data-stock="'+k+'"]')
    if(!box||!box.offsetWidth)continue
    const rect=box.getBoundingClientRect()
    const end={x:rect.x+rect.width*.5,y:rect.y+rect.height*.5}
    const receipt=document.createElement('span')
    receipt.className='deposit '+(delta[k]>0?'in':'out')
    receipt.dataset.quantity=k
    receipt.textContent=signed(delta[k])
    receipt.style.left=Math.round(end.x)+'px'
    receipt.style.top=Math.round(end.y)+'px'
    layer.append(receipt)
    if(!travel)continue
    let amount=delta[k]
    const sites=income?sources.filter(source=>source.kind===k):built?[{where:built.tile!,amount:1}]:[]
    for(const source of sites){
      if(income&&amount<=0)break
      const pt=surface.point(source.where)
      if(pt.x<0||pt.x>innerWidth||pt.y<0||pt.y>innerHeight)continue
      const node=document.createElement('span')
      node.className='transfer-token'
      node.innerHTML=picture(k)
      layer.append(node)
      legs.push({start:now+index*60+legs.length*32,tile:source.where,end,node})
      amount-=source.amount
    }
    receipt.style.animationDelay=(income?.45+index*.081:.03+index*.07)+'s'
  }
  if(travel&&legs.length){
    const tick=(ms:number)=>{
      let alive=false
      for(const leg of legs){
        const {start,tile,end,node}=leg
        const elapsed=Math.max(0,ms-start)
        const unit=Math.min(1,elapsed/570)
        if(unit>=1){node.remove();continue}
        alive=true
        if(ms<start)continue
        const point=surface.point(tile)
        const t=income?unit:1-unit
        const u=t*t*(3-2*t)
        const arc=Math.sin(t*Math.PI)
        const x=point.x+(end.x-point.x)*u
        const y=point.y+(end.y-point.y)*u-Math.min(60,innerHeight*.068)*arc
        node.style.opacity=String(Math.min(1,arc*5))
        node.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${.66+.48*arc})`
      }
      if(alive)frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
  }
  timer=window.setTimeout(clearTransfers,travel?1750:970)
}

