import * as T from 'three'
import {prefs} from '../state'
import {sound} from '../sound'
import type {Library} from './library'

const smooth=(t:number)=>T.MathUtils.smoothstep(t,0,1)

/** Keep the original three-dimensional mask from the idol. The board may
 * already contain its small stone remnant while the mask is still in flight. */
export class ReleasedIdol{
  private readonly body=new T.Group()
  private readonly from=new T.Vector3()
  private readonly end=new T.Vector3()
  private readonly light:T.Sprite
  private readonly rays:T.Sprite
  private readonly wisps:T.Sprite[]=[]
  private readonly start:number
  private readonly span=1.07
  private counter?:HTMLElement
  constructor(parent:T.Group,head:T.Object3D,lib:Library,tint:string,now:number,private amount:number){
    this.start=now
    head.getWorldPosition(this.from)
    parent.worldToLocal(this.from)
    this.body.position.copy(this.from)
    parent.add(this.body)
    this.body.attach(head)
    this.light=lib.sprite(this.body,'soft',tint,1.88,0,.03,-.21,.52)
    this.rays=lib.sprite(this.body,'star','#fff9c9',.33,.24,.21,.23,0)
    for(let i=0;i<5;i++){
      const soft=i%2===0
      this.wisps.push(lib.sprite(parent,soft?'soft':'star',soft?tint:'#fff7b2',soft?.81:.27,0,0,0,0))
    }
  }
  // Bind synchronously when a new tray is mounted. A frame should never
  // show the updated score and then jump back to its previous value.
  holdScore(root:HTMLElement){
    if(!prefs.motion||prefs.quickRolls)return
    const count=root.querySelector<HTMLElement>('.map-strip [data-idols]')
    if(count&&count.textContent===String(this.amount)){
      this.counter=count
      count.textContent=String(this.amount-1)
    }
  }
  /** Intersect the counter with the view plane through the idol every frame.
   * Manual zoom, a rotation or a new dice tray can move the landing point. */
  tick(now:number,camera:T.PerspectiveCamera,width:number,height:number){
    if(!prefs.motion||prefs.quickRolls)return false
    const t=Math.max(0,Math.min(1,(now-this.start)/this.span))
    const lift=smooth(t/.32),fly=smooth((t-.36)/.64),arc=Math.sin(fly*Math.PI)
    const goal=document.querySelector<HTMLElement>('.map-strip .idol-pic')
    const box=goal?.getBoundingClientRect()
    const visible=!!box&&box.width>0&&box.height>0
    const to=this.end.copy(this.from)
    if(visible){
      to.project(camera)
      to.x=(box.left+box.width*.5)*2/width-1
      to.y=1-(box.top+box.height*.5)*2/height
      to.unproject(camera)
    }else to.y+=1.46
    // Swing clear of the other idol on the same column. Sample the curve
    // by time so the trail has the same length at 30, 60 and 120 Hz.
    const place=(point:T.Vector3,at:number)=>{
      const progress=smooth((at-.36)/.64)
      const wave=Math.sin(progress*Math.PI)
      point.lerpVectors(this.from,to,progress)
      point.y+=.8*smooth(at/.32)*(1-progress)+.23*wave
      point.x+=.77*wave
    }
    place(this.body.position,t)
    for(let i=0;i<this.wisps.length;i++){
      const s=this.wisps[i],k=(i+1)/this.wisps.length
      place(s.position,t-k*.21)
      s.material.opacity=arc*(.96-.55*k)
      s.material.rotation=t*5+i
    }
    this.body.rotation.set(-.42*lift,.36*Math.sin(t*5.2),-.19*arc)
    this.body.scale.setScalar((1+.23*lift)*(1-fly*(visible?.86:.999)))
    this.light.material.opacity=.56+.32*Math.sin(t*Math.PI)
    this.rays.material.opacity=Math.sin(t*Math.PI)**2
    this.rays.material.rotation=t*3.4
    if(t<1)return true
    this.finishCount()
    if(visible)sound.fx('shine',.86)
    if(visible)goal?.animate([
      {transform:'scale(1)'},{transform:'scale(1.48)',filter:'brightness(1.7)',offset:.28},{transform:'scale(1)'}
    ],{duration:420,easing:'ease-out'})
    return false
  }
  get position(){return this.body.position}
  private finishCount(){
    if(this.counter?.isConnected)this.counter.textContent=String(this.amount)
    this.counter=undefined
  }
  dispose(){
    this.finishCount()
    this.light.material.dispose()
    this.rays.material.dispose()
    for(const s of this.wisps){s.removeFromParent();s.material.dispose()}
    this.body.removeFromParent()
  }
}
