import type {Hit} from './types'

export type Point={x:number,y:number}
type Contact=Point & {start:Point,target:Hit|null,drag:boolean,threshold:number,carry:boolean,held:boolean}
interface Controls {
  pick:(at:Point)=>Hit|null
  press:(hit:Hit,inspect?:boolean)=>void
  canCarry:(hit:Hit)=>boolean
  hover:(hit:Hit|null,at:Point,carrying?:boolean)=>void
  leave:()=>void
  zoom:()=>number
  transform:(from:Point,to:Point,scale:number,direct:boolean)=>void
}
const point=(e:MouseEvent)=>({x:e.clientX,y:e.clientY})
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const centre=(a:Point,b:Point)=>({x:(a.x+b.x)*.5,y:(a.y+b.y)*.5})

/** Both boards resolve a tap on release. A drag, pinch, hold, lost capture
 * or change of target consumes the press and can never spend an action. */
export class BoardGestures {
  private contacts=new Map<number,Contact>()
  private timer=0
  private pinchScale=1
  private touchUntil=0
  private abort=new AbortController()
  get active(){return this.contacts.size>0}
  get aiming(){
    if(this.contacts.size!==1)return false
    const contact=this.contacts.values().next().value
    return !!contact?.target&&!contact.drag
  }
  get signal(){return this.abort.signal}
  constructor(private node:HTMLElement,private input:Controls){
    const opts={signal:this.signal}
    const terminate=()=>{this.cancel();input.leave()}
    window.addEventListener('blur',terminate,opts)
    window.addEventListener('keydown',()=>{if(this.active)this.cancel()},opts)
    document.addEventListener('visibilitychange',()=>{if(document.hidden)terminate()},opts)
    window.addEventListener('pointerdown',e=>{
      if(this.active&&!node.contains(e.target as Node))this.cancel()
    },{...opts,capture:true})
    // Prevent an emulated click from activating a new control under a
    // finger that was already down when a sheet opened. The final camera
    // close-up is the sole scene whose tap is handled by the outer stage.
    node.addEventListener('touchstart',e=>{
      if(e.cancelable&&!node.closest('.last-shot'))e.preventDefault()
    },{...opts,passive:false})
    node.addEventListener('contextmenu',e=>{
      e.preventDefault()
      // Some mobile browsers synthesize contextmenu before a custom hold.
      if(e.pointerType==='touch'||!e.pointerType&&performance.now()<this.touchUntil)return
      terminate()
      const target=input.pick(point(e))
      if(target)input.press(target,true)
    },opts)
    node.addEventListener('pointerdown',e=>{
      if(e.button!==0&&e.button!==1)return
      if(e.button===1)e.preventDefault()
      const at=point(e),touch=e.pointerType==='touch'
      if(touch)this.touchUntil=performance.now()+1100
      const target=input.pick(at),carry=!!target&&e.button===0&&input.canCarry(target)
      const contact={...at,start:at,target,drag:false,threshold:touch?8:5,carry,held:false}
      this.contacts.set(e.pointerId,contact)
      this.stopHold()
      if(e.isTrusted)node.setPointerCapture(e.pointerId)
      if(this.contacts.size>1)this.beginPinch()
      else if(touch&&contact.target)this.timer=window.setTimeout(()=>{
        if(contact.carry){contact.held=true;return}
        const hit=this.releaseTarget(contact,contact)
        this.cancel()
        if(hit)input.press(hit,true)
      },480)
    },opts)
    node.addEventListener('pointermove',e=>{
      const at=point(e),current=this.contacts.get(e.pointerId)
      if(!current){
        if(!this.active&&e.pointerType!=='touch'&&!e.buttons)input.hover(input.pick(at),at)
        return
      }
      const prev={x:current.x,y:current.y}
      current.x=at.x;current.y=at.y
      if(!current.drag&&distance(at,current.start)<=current.threshold)return
      if(!current.drag){prev.x=current.start.x;prev.y=current.start.y}
      current.drag=true
      this.stopHold()
      // The flag is the only draggable piece. Its position is proposed
      // under the pointer and committed only on a valid single-pointer drop.
      if(current.carry){
        input.hover(this.dropTarget(at),at,true)
        node.style.cursor='grabbing'
        return
      }
      input.leave()
      if(this.contacts.size===1){
        input.transform(prev,at,1,true)
      }else if(this.contacts.size===2){
        const [a,b]=this.contacts.values()
        const other=a===current?b:a
        const ratio=Math.max(8,distance(at,other))*this.pinchScale/input.zoom()
        input.transform(centre(prev,other),centre(at,other),ratio,true)
      }
      node.style.cursor='grabbing'
    },opts)
    node.addEventListener('pointerup',e=>{
      const contact=this.contacts.get(e.pointerId)
      if(!contact)return
      this.stopHold()
      this.contacts.delete(e.pointerId)
      if(this.contacts.size===2)this.beginPinch()
      if(this.active)return
      node.style.cursor=''
      let hit:Hit|null=null
      if(e.button===0){
        if(contact.drag&&contact.carry){
          const dest=this.dropTarget(point(e))
          if(dest?.tile!==contact.target?.tile)hit=dest
        }else if(!contact.drag&&!contact.held)hit=this.releaseTarget(contact,point(e))
      }
      input.leave()
      if(hit)input.press(hit)
    },opts)
    node.addEventListener('pointercancel',terminate,opts)
    node.addEventListener('lostpointercapture',e=>{
      if(e.target===node&&this.contacts.has(e.pointerId))terminate()
    },opts)
    node.addEventListener('pointerleave',()=>input.leave(),opts)
    node.addEventListener('wheel',e=>{
      if(!e.deltaY||e.ctrlKey&&e.deltaMode!==WheelEvent.DOM_DELTA_PIXEL)return
      e.preventDefault()
      terminate()
      const at=point(e)
      const unit=e.deltaMode===WheelEvent.DOM_DELTA_LINE?16:e.deltaMode===WheelEvent.DOM_DELTA_PAGE?node.clientHeight:1
      const delta=Math.max(-180,Math.min(180,e.deltaY*unit))
      input.transform(at,at,Math.exp(-delta*.00138),false)
    },{...opts,passive:false})
  }
  private beginPinch(){
    for(const p of this.contacts.values()){
      if(p.carry)this.input.leave()
      p.carry=false;p.drag=true
    }
    const [a,b]=this.contacts.values()
    // Use the initial spacing rather than compounding per-pointer updates.
    // Parallel motion at the zoom limit must remain a pan.
    this.pinchScale=this.input.zoom()/Math.max(8,distance(a,b))
  }
  private dropTarget(at:Point){
    return this.node.contains(document.elementFromPoint(at.x,at.y))?this.input.pick(at):null
  }
  private releaseTarget(contact:Contact,at:Point){
    const started=contact.target
    if(!started||distance(at,contact.start)>contact.threshold)return null
    if(!this.node.contains(document.elementFromPoint(at.x,at.y)))return null
    const now=this.input.pick(at)
    return now?.tile===started.tile&&now.unit===started.unit?started:null
  }
  private stopHold(){
    clearTimeout(this.timer)
    this.timer=0
  }
  cancel(){
    this.stopHold()
    if([...this.contacts.values()].some(p=>p.carry))this.input.leave()
    this.contacts.clear()
    this.node.style.cursor=''
  }
  destroy(){this.cancel();this.abort.abort()}
}
