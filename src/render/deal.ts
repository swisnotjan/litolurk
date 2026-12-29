import type {Surface} from './types'
import type {Beat} from '../timeline'
import {RESOURCES} from '../sim'
import {cardBack} from '../cards'
import {byId,prefs,tr} from '../state'
import {sound} from '../sound'

type End=(complete:boolean)=>void
let stop:End|undefined
export function cancelDeal(){stop?.(false)}
export function skipDeal(){
  if(!stop)return false
  stop(true)
  return true
}
const clamp=(v:number,lo=0,hi=1)=>Math.max(lo,Math.min(v,hi))
const mix=(from:number,to:number,t:number)=>from+(to-from)*t
function ease(t:number,from:number,to:number){
  const k=clamp((t-from)/(to-from))
  return k*k*(3-2*k)
}

/** The front is the actual decision, with its one set of legal actions.
 * A temporary, inert pack gets the exact same transform as that front at
 * the edge of the turn. No second choice or second game transaction. */
export function dealCard(surface:Surface,at:number|undefined,beat:Beat,display:(play:boolean)=>void){
  cancelDeal()
  const deck=beat.kind==='decay'?'decay':'blessing'
  const dock=document.querySelector<HTMLElement>('.dock.playing-card')
  const face=dock?.querySelector<HTMLElement>('.panel')
  const heading=dock?.querySelector<HTMLElement>('.dock-bar')
  if(!dock||!face||!heading||face.inert)return display(true)
  if(!prefs.motion||prefs.quickRolls){
    display(true)
    sound.fx('card',.6);sound.fx(deck,.86)
    return
  }
  const layer=byId('transfers')
  const box=face.getBoundingClientRect()
  if(!box.width||!box.height)return display(true)
  const releaseCounters=holdCounters(beat)
  let published=false
  const publish=(play:boolean)=>{
    if(published)return
    published=true
    releaseCounters(play)
    display(play)
  }
  const pack=document.createElement('div')
  pack.className='card-flight '+deck
  const back=cardBack(deck)
  pack.innerHTML=`<div class="draw-light"></div><div class="stack">${back.repeat(4)}</div>
    <div class="lifted">${back}</div>`
  layer.append(pack)
  const stack=pack.querySelector<HTMLElement>('.stack')!
  const lifted=pack.querySelector<HTMLElement>('.lifted')!
  const light=pack.querySelector<HTMLElement>('.draw-light')!
  const w=box.width,h=box.height,cx=box.left+w*.5,cy=box.top+h*.5
  const vertical=innerWidth<=innerHeight
  const heroX=vertical?innerWidth*.5:Math.min(innerWidth*.67,cx)
  const heroY=innerHeight*.49
  const full=Math.min(1.11,innerHeight*.855/h,innerWidth*.90/w)
  const packWidth=Math.min(w*.51,innerWidth*.32,innerHeight*.259)
  const site=at!==undefined&&at>=0&&at<100?at:undefined
  const px=(v:number)=>v+'px'
  stack.style.width=px(packWidth)
  lifted.style.width=px(w)
  lifted.style.height=px(h)
  // The actual buttons cannot be pressed while face down or in flight.
  // Tapping the landing area reveals immediately, never spending a resource.
  const instant=document.createElement('button')
  instant.type='button'
  instant.className='show-card'
  instant.ariaLabel=tr('Сразу открыть карту','Reveal card now')
  instant.style.cssText=`top:${face.offsetTop}px;left:${face.offsetLeft}px;width:${w}px;height:${h}px`
  const focused=face.contains(document.activeElement)
  // A tap on the moving print has the same effect as one on the slot.
  // Leave the rest of the map available for inspecting the position.
  const touch=document.createElement('div')
  touch.className='touch-print'
  touch.setAttribute('aria-hidden','true')
  touch.style.cssText=`top:${-dock.getBoundingClientRect().top}px;left:${-dock.getBoundingClientRect().left}px;width:${w}px;height:${h}px`
  dock.append(instant,touch)
  if(focused)instant.focus({preventScroll:true})
  face.inert=true
  dock.classList.add('dealing')
  face.style.visibility='hidden'
  let frame=0,previous=performance.now(),time=0,pulled=false,turned=false
  const reveal=()=>{
    if(turned)return
    turned=true
    sound.tension(false)
    sound.fx(deck,.96)
  }
  const resize=()=>finish(true)
  const finish:End=complete=>{
    if(stop!==finish)return
    stop=undefined
    cancelAnimationFrame(frame)
    window.removeEventListener('resize',resize)
    if(complete)reveal()
    else sound.tension(false)
    publish(complete)
    pack.remove()
    dock.classList.remove('dealing','face-up')
    face.style.removeProperty('visibility')
    face.style.removeProperty('transform')
    face.inert=false
    const restore=instant===document.activeElement
    instant.remove();touch.remove()
    if(complete&&restore&&heading.isConnected)heading.focus({preventScroll:true})
  }
  stop=finish
  instant.onclick=touch.onclick=()=>finish(true)
  window.addEventListener('resize',resize)
  sound.tension(true)
  sound.fx('deal',.62)
  const draw=(now:number)=>{
    if(!face.isConnected||!pack.isConnected){finish(false);return}
    // Avoid losing the entire flip to a single slow frame on a phone.
    time+=clamp(now-previous,0,66);previous=now
    const t=clamp(time/1240)
    if(t>=1){finish(true);return}
    const enter=ease(t,0,.19),pluck=ease(t,.145,.55),turn=ease(t,.342,.65),land=ease(t,.715,.983)
    const drop=ease(t,.30,.62)
    // The map slides aside while the decision opens. Follow the actual
    // projected square until the card leaves the pack.
    const point=site!==undefined&&t<.62?surface.point(site):null
    const x0=clamp(point?.x??innerWidth*.31,packWidth*.71,innerWidth-packWidth*.71)
    const y0=clamp(point?.y??innerHeight*.58,packWidth,innerHeight-packWidth)
    const x1=vertical?Math.min(x0,innerWidth*.285):clamp(x0+packWidth*.73,innerWidth*.22,heroX-packWidth*.8)
    const y1=vertical?clamp(y0,innerHeight*.31,innerHeight*.51):clamp(y0,innerHeight*.36,innerHeight*.68)
    const sx=mix(x0,x1,enter),sy=mix(y0,y1,enter)
    const slope=vertical?.73:1
    const spread=enter*(1-drop)
    const angle=-14*slope
    const pileSize=(.54+.46*enter)*(1-.24*drop)
    stack.style.opacity=String(Math.min(1,enter*2)*(1-drop))
    stack.style.transform=`translate3d(${sx}px,${sy+drop*21}px,0) translate(-50%,-50%) perspective(900px) rotateZ(${angle}deg) rotateX(17deg) scale(${pileSize})`
    stack.style.setProperty('--fan',String(spread))
    light.style.opacity=String(.88*ease(t,.02,.4)*(1-ease(t,.72,1)))
    if(!pulled&&t>=.17){pulled=true;sound.fx('card',.92)}
    if(t<.145){
      touch.style.transform=`translate3d(${sx-w*.5}px,${sy-h*.5}px,0) rotateZ(${angle}deg) scale(${packWidth*pileSize/w},${packWidth*1.5*pileSize/h})`
      frame=requestAnimationFrame(draw);return
    }
    const x=mix(mix(sx,heroX,pluck),cx,land)
    const y=mix(mix(sy,heroY,pluck)-Math.sin(pluck*Math.PI)*Math.min(68,innerHeight*.067),cy,land)
    const rz=mix(mix(angle,4,pluck)-6*turn,0,land)
    const rotation=mix(17,-4,pluck)*(1-land)
    const wide=mix(mix(packWidth*pileSize/w,full,pluck),1,land)
    const tall=mix(mix(packWidth*1.5*pileSize/h,full,pluck),1,land)
    const side=turn<.5
    const transform=`perspective(1250px) rotateZ(${rz}deg) rotateX(${rotation}deg) rotateY(${turn*180-(side?0:180)}deg) scale(${wide},${tall})`
    touch.style.transform=`translate3d(${x-w*.5}px,${y-h*.5}px,0) ${transform}`
    if(side){
      lifted.style.visibility='visible'
      lifted.style.transform=`translate3d(${x-w*.5}px,${y-h*.5}px,0) ${transform}`
    }else{
      if(!turned){
        lifted.style.visibility='hidden'
        face.style.visibility='visible'
        dock.classList.add('face-up')
        reveal()
      }
      face.style.transform=`translate3d(${x-cx}px,${y-cy}px,0) ${transform}`
      if(t>=.655)publish(true)
    }
    frame=requestAnimationFrame(draw)
  }
  frame=requestAnimationFrame(draw)
}

/** The strip was mounted from the stable, saved position. Rewind just its
 * changing numerals until the print turns, and restore on every exit. */
function holdCounters({before,after}:Beat){
  const changes:{node:HTMLElement,from:number,to:number}[]=[]
  const hold=(selector:string,from:number,to:number)=>{
    if(from===to)return
    const node=document.querySelector<HTMLElement>('.map-strip '+selector+' b')
    if(!node)return
    node.textContent=String(from)
    changes.push({node,from,to})
  }
  for(const key of RESOURCES)hold(`[data-stock="${key}"]`,before.players[0].resources[key],after.players[0].resources[key])
  hold('.dock-ap',before.actions,after.actions)
  return (play:boolean)=>{
    changes.forEach(({node,from,to},i)=>{
      node.textContent=String(to)
      if(!play||!prefs.motion||prefs.quickRolls)return
      node.parentElement?.animate([
        {transform:'translateY(0)'},{transform:'translateY(-3px)',color:to>from?'#abffe0':'#ffb09b',offset:.27},{transform:'translateY(0)'}
      ],{duration:480,delay:i*73,easing:'ease-out'})
    })
  }
}
