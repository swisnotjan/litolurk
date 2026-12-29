import type {Surface} from './types'

export interface Box {x:number,y:number,width:number,height:number}
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(n,max))

/** Position a short world-space caption in CSS pixels. Prefer an offset
 * above the subject. On narrow screens and at the edge use another side,
 * keeping the subject, the explorer marker and HUD controls readable. */
export function captionPoint(subject:{x:number,y:number},size:Pick<Box,'width'|'height'>,screen:Pick<Box,'width'|'height'>,blocked:Box[]){
  const {width:w,height:h}=size,at=subject
  const gap=clamp(Math.round(screen.width*.034),18,46)
  const bounds=(x:number,y:number)=>({x:clamp(x,7,screen.width-w-7),y:clamp(y,14,screen.height-h-7)})
  const options=[
    bounds(at.x-w/2,at.y-h-gap-16),bounds(at.x-w/2,at.y+gap),
    bounds(at.x+gap,at.y-h/2),bounds(at.x-w-gap,at.y-h/2),
    bounds(at.x+gap,at.y-h-gap),bounds(at.x-w-gap,at.y-h-gap),
    bounds(at.x+gap,at.y+gap),bounds(at.x-w-gap,at.y+gap)
  ]
  const overlap=(a:{x:number,y:number},b:Box)=>
    Math.max(0,Math.min(a.x+w,b.x+b.width+5)-Math.max(a.x,b.x-5))*
    Math.max(0,Math.min(a.y+h,b.y+b.height+6)-Math.max(a.y,b.y-5))
  const centre={x:at.x-gap*.7,y:at.y-gap,width:1.4*gap,height:1.6*gap}
  let best=options[0],lowest=Infinity
  for(const candidate of options){
    const cost=blocked.reduce((t,b)=>t+overlap(candidate,b),overlap(candidate,centre)*5)
    if(cost<lowest){lowest=cost;best=candidate}
    if(!cost)break
  }
  return best
}

let controls:Box[]=[]
let lastSource:Element|null=null,lastW=0,lastH=0
function hudRects(){
  const width=innerWidth,height=innerHeight
  const hud=document.querySelector('.hud')
  if(lastSource!==hud||lastW!==width||lastH!==height){
    lastSource=hud;lastW=width;lastH=height
    controls=Array.from(document.querySelectorAll('.hud .identity,.hud .crew,.hud .map-tools,.hud .end-cluster,.hud .turn-badge,.hud .turn-notice,.hud .camera-tools,.hud .field-help,.hud .rivals'))
      .map(e=>e.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0)
  }
  return controls
}
export function anchorCaption(surface:Pick<Surface,'point'>){
  const node=document.getElementById('signals')?.firstElementChild as HTMLElement|null
  if(!node||!node.dataset.anchor)return
  const pt=surface.point(Number(node.dataset.anchor))
  const width=innerWidth,height=innerHeight
  const pos=captionPoint(pt,{width:node.offsetWidth,height:node.offsetHeight},{width,height},hudRects())
  node.style.transform=`translate3d(${Math.round(pos.x)}px,${Math.round(pos.y)}px,0)`
  node.style.visibility=pt.x<0||pt.y<0||pt.x>width||pt.y>height?'hidden':''
}

/** Hovering one legal move must still leave the other destinations available
 * for comparison. Project the whole neighbourhood, then place the hint on
 * its nearest free side. The hit test stays on the 3D board. */
export function readingPoint(at:{x:number,y:number},size:Pick<Box,'width'|'height'>,bounds:Box,tiles:Box[],avoid:Box[]){
  const {width:w,height:h}=size
  const fit=(x:number,y:number)=>({
    x:clamp(x,bounds.x,bounds.x+bounds.width-w),
    y:clamp(y,bounds.y,bounds.y+bounds.height-h)
  })
  const l=Math.min(at.x-16,...tiles.map(t=>t.x))
  const r=Math.max(at.x+16,...tiles.map(t=>t.x+t.width))
  const t=Math.min(at.y-16,...tiles.map(t=>t.y))
  const b=Math.max(at.y+16,...tiles.map(t=>t.y+t.height))
  const options=[
    fit(at.x-w/2,t-h-11),fit(at.x-w/2,b+11),
    fit(r+11,at.y-h/2),fit(l-w-11,at.y-h/2),
    fit(r+11,at.y-h-18),fit(l-w-11,at.y-h-18),
    fit(r+11,at.y+18),fit(l-w-11,at.y+18),
    fit(at.x+18,at.y-h-18),fit(at.x-w-18,at.y-h-18),
    fit(at.x+18,at.y+18),fit(at.x-w-18,at.y+18)
  ]
  let best=options[0],lowest=Infinity
  for(const p of options){
    const area=(q:Box)=>Math.max(0,Math.min(p.x+w,q.x+q.width)-Math.max(p.x,q.x))*Math.max(0,Math.min(p.y+h,q.y+q.height)-Math.max(p.y,q.y))
    const cover=area({x:at.x-12,y:at.y-12,width:24,height:24})*150+
      tiles.reduce((n,q)=>n+area(q)*6,0)+avoid.reduce((n,q)=>n+area(q),0)
    const d=Math.hypot(p.x+w/2-at.x,p.y+h/2-at.y)
    const cost=cover+d
    if(cost<lowest){lowest=cost;best=p}
  }
  return best
}
export function mapHintPoint(surface:Pick<Surface,'point'>,ids:number[],cursor:{x:number,y:number},size:Pick<Box,'width'|'height'>,bounds:Box,hasDock:boolean){
  const tiles=ids.map(i=>{
    const p=surface.point(i)
    const ref=i>=100?54:i
    const d=Math.abs(surface.point(ref%10===9?ref-1:ref+1).x-surface.point(ref).x)
    return {x:p.x-d*.55,y:p.y-d*.83,width:d*1.1,height:d*1.31}
  })
  return readingPoint(cursor,size,bounds,tiles,hasDock?[]:hudRects())
}

