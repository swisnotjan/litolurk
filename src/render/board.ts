import * as T from 'three'
import {prefs,byId,tr} from '../state'
import {palette} from '../assets'
import {visibleKind,type Game,type GameEvent} from '../sim'
import type {BoardActions,BoardFocus,Hit,Surface} from './types'
import {xy,stepDirections} from './types'
import {BoardGestures,type Point} from './gestures'
import '../css/targets.css'
import {Library} from './library'
import {Island} from './island'
import {Pieces} from './pieces'
import {icon} from '../ui'
import {coastHit} from '../coast'
import {frameIsland} from './framing'
import {finaleTile} from './focus'
import {anchorCaption} from './anchor'
const clamp=T.MathUtils.clamp
const pointOnBoard=new T.Plane(new T.Vector3(0,1,0),-.05)
const screenCenter={shiftX:0,shiftY:0}

type Marker={el:HTMLElement,tile:number,unit?:number,step?:{x:number,z:number,turn:number},centre?:Point,radius?:number,size?:number}
export class Board implements Surface{
  readonly mode='webgl' as const
  private renderer:T.WebGLRenderer
  private view=new T.PerspectiveCamera(26,1,.08,128)
  private world=new T.Scene()
  private sun=new T.DirectionalLight('#ffce86',3.46)
  private pieces:Pieces
  private island:Island
  private markers:Marker[]=[]
  private width=0
  private height=0
  private dt=0
  private last=0
  private elapsed=0
  private lastRender=0
  private first=0
  private frames=0
  private fps=0
  private low=false
  private on=true
  private dirty=true
  private raf=0
  private fovDistance=24
  private shift=0
  private horizontal=0
  private framing?:ReturnType<typeof frameIsland>
  private zone=byId('map-zone')
  private elevation=.888
  private zoom=1
  private desiredZoom=1
  private shot?:{tile:number,zoom:number,x:number,z:number,final?:{start:number,end:number}}
  private winningTile?:number
  private cancelled=-1
  private tilt=0
  private dx=0
  private dz=0
  private targetX=0
  private targetZ=0
  private ray=new T.Raycaster()
  private gestures:BoardGestures
  private obs:ResizeObserver
  private hovered=-1
  private focus:BoardFocus={selected:0,next:[],pointing:null,peeking:false,active:true}
  private runningLow=0
  private memory:string
  static context(){
    return document.createElement('canvas').getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance',stencil:false})
  }
  holdIdolScore(root:HTMLElement){this.pieces.spirit?.holdScore(root)}
  constructor(readonly node:HTMLElement,readonly library:Library,private game:Game,readonly cb:BoardActions,context:WebGL2RenderingContext){
    this.renderer=new T.WebGLRenderer({canvas:context.canvas as HTMLCanvasElement,context,alpha:false,antialias:true,powerPreference:'high-performance',stencil:false})
    this.renderer.outputColorSpace=T.SRGBColorSpace
    this.renderer.setClearColor(0x092e49)
    const gl=this.renderer.getContext()
    const dbg=navigator.userAgent.includes('Firefox/')?null:gl.getExtension('WEBGL_debug_renderer_info')
    this.memory=String(gl.getParameter(dbg?.UNMASKED_RENDERER_WEBGL??gl.RENDERER))
    this.renderer.shadowMap.type=T.PCFSoftShadowMap
    // The low sun behind the sanctuary puts the lit rims on the far side of the
    // pieces. A cool sky and a soft front light keep the faces readable.
    this.sun.position.set(6.1,10.75,-6.65)
    this.sun.castShadow=true
    const cam=this.sun.shadow.camera
    Object.assign(cam,{left:-12.5,right:12.5,top:11.5,bottom:-11.5,near:.1,far:38});cam.updateProjectionMatrix()
    this.sun.shadow.mapSize.set(2048,2048)
    this.sun.shadow.intensity=.78
    this.sun.shadow.bias=-.00017;this.sun.shadow.normalBias=.016
    const bounce=new T.HemisphereLight('#acd9ff','#839ee8',1.31)
    const fill=new T.DirectionalLight('#fff0e5',1.64);fill.position.set(-3.6,3.8,6.9)
    this.world.add(this.sun,this.sun.target,bounce,fill)
    this.island=new Island(library)
    this.pieces=new Pieces(library,game)
    this.world.add(this.island.group,this.pieces.group)
    const c=this.renderer.domElement
    c.className='map-canvas';c.tabIndex=0
    node.replaceChildren(c)
    this.prefs()
    this.obs=new ResizeObserver(()=>this.resize())
    this.obs.observe(node)
    this.obs.observe(this.zone)
    this.gestures=this.pointer()
    this.frame(performance.now())
  }
  prefs(){
    const before=this.low
    this.low=prefs.quality==='low'||(prefs.quality==='auto'&&(/swiftshader|llvmpipe|basic render/i.test(this.memory)||navigator.hardwareConcurrency<5||this.runningLow>=3))
    this.renderer.shadowMap.enabled=!this.low
    this.sun.castShadow=!this.low
    if(before!==this.low)this.world.traverse(o=>{if(o instanceof T.Mesh&&!Array.isArray(o.material))o.material.needsUpdate=true})
    this.renderer.domElement.setAttribute('aria-label',tr('Карта острова. Стрелки и Enter для хода.','Island map. Use arrows and Enter to move.'))
    this.resize()
  }
  resize(immediate=false){
    const w=this.width=this.node.clientWidth,h=this.height=this.node.clientHeight
    if(!w||!h)return
    const maxPixels=this.low?1.18e6:prefs.quality==='high'?5.2e6:3.64e6
    const ratio=Math.min(devicePixelRatio||1,this.low?1.16:2,Math.sqrt(maxPixels/(w*h)))
    if(this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(w,h,false)
    this.view.aspect=w/h
    const was=this.framing
    const target=this.framing=frameIsland(this.game,this.zone.getBoundingClientRect(),w,h,this.view.fov)
    if(immediate||!was||!prefs.motion||!this.on||was.elevation!==target.elevation){
      this.elevation=target.elevation
      const {shiftX,shiftY}=this.shot?.final?screenCenter:target
      this.shift=shiftY;this.horizontal=shiftX
      this.fovDistance=target.distance
    }
    this.dirty=true
    this.updateCamera(immediate?1:0)
    this.positionMarkers()
  }
  private limit(){
    const dx=Math.min(5.83,(this.desiredZoom-1)*6.2),dz=Math.min(5.94,(this.desiredZoom-1)*6.9)
    this.targetX=clamp(this.targetX,-dx,dx)
    this.targetZ=clamp(this.targetZ,-dz,dz)
  }
  private updateCamera(amount:number){
    const f=this.framing
    if(f){
      // The HUD leaves the screen for the last shot, including on landscape phones.
      const {shiftX,shiftY}=this.shot?.final?screenCenter:f
      this.horizontal+=(shiftX-this.horizontal)*amount
      this.shift+=(shiftY-this.shift)*amount
      this.fovDistance+=(f.distance-this.fovDistance)*amount
    }
    this.limit()
    this.zoom+=(this.desiredZoom-this.zoom)*amount
    // The projected distance to the board is proportional to 1 / zoom.
    // Follow the same fraction of that distance, so successive wheel
    // events stay anchored even while a previous zoom is easing in.
    const travel=this.shot?amount:amount*this.desiredZoom/this.zoom
    this.dx+=(this.targetX-this.dx)*travel
    this.dz+=(this.targetZ-this.dz)*travel
    const d=this.fovDistance/this.zoom
    const emphasis=this.shot&&prefs.motion?.115:0
    this.tilt+=(emphasis-this.tilt)*amount
    const pitch=this.elevation-this.tilt
    this.view.position.set(this.dx,Math.sin(pitch)*d,this.dz+Math.cos(pitch)*d)
    this.view.lookAt(this.dx,0,this.dz)
    this.view.updateProjectionMatrix()
    this.view.projectionMatrix.elements[8]=-this.horizontal
    this.view.projectionMatrix.elements[9]=-this.shift
    this.view.projectionMatrixInverse.copy(this.view.projectionMatrix).invert()
    this.view.updateMatrixWorld(true)
  }
  update(game:Game,events:GameEvent[]=[],factor=1){
    if(game.winner!==this.game.winner)this.winningTile=game.winner===null?undefined:finaleTile(game,this.game)
    if(this.game!==game)this.gestures.cancel()
    this.game=game;this.dirty=true
    this.pieces.update(game,events,factor)
    const ev=events.find(e=>e.type==='move'&&e.player===0)
    if(ev?.tile!==undefined)this.track(ev.tile)
    this.markersFor()
  }
  mark(f:BoardFocus){
    if(!f.trial&&this.game.winner===null&&this.game.players[0].units.length)this.cancelled=-1
    const t=f.trial
    const automatic=prefs.motion&&!prefs.quickRolls
    const finale=automatic&&this.shot?.final
    if(!finale&&t&&automatic&&this.cancelled!==t.tile){
      this.shot??={tile:t.tile,zoom:this.desiredZoom,x:this.targetX,z:this.targetZ}
      const {x,z}=xy(this.game,t.tile)
      this.targetX=x;this.targetZ=z
      this.desiredZoom=Math.max(this.shot.zoom,t.state==='ready'?2.03:t.state==='rolling'?2.49:2.29)
    }else if(!finale&&this.shot)this.restoreCamera()
    if(!!this.focus.coast!==!!f.coast){
      this.clearHover()
      this.renderer.domElement.setAttribute('aria-label',f.coast?
        tr('Место для лагеря. Меняйте берег стрелками. Enter для высадки.','Campsite. Use arrows to move and Enter to land.'):
        tr('Карта острова. Стрелки и Enter для хода.','Island map. Use arrows and Enter to move.'))
    }
    this.focus=f
    this.pieces.mark(f);this.markersFor();this.dirty=true
  }
  /** One final look at the deciding site. A drag, pinch or wheel gesture
   * relinquishes this shot through the same path as an encounter. */
  finale(durationMs:number){
    if(!prefs.motion||prefs.quickRolls||durationMs<=0||this.shot?.final)return
    const tile=this.winningTile??finaleTile(this.game)
    if(tile===undefined)return
    this.pieces.finale(tile,durationMs)
    if(this.cancelled===tile||this.gestures.active)return
    this.shot??={tile,zoom:this.desiredZoom,x:this.targetX,z:this.targetZ}
    this.shot.tile=tile;this.shot.final={start:this.elapsed,end:this.elapsed+durationMs/1000}
    const {x,z}=xy(this.game,tile)
    this.targetX=x;this.targetZ=z
    this.desiredZoom=Math.max(this.shot.zoom,this.zoom,2.43)
    this.markersFor();this.dirty=true
  }
  private restoreCamera(manual=false){
    if(!this.shot)return
    const s=this.shot
    if(manual){
      this.cancelled=s.tile
      this.desiredZoom=this.zoom
      this.targetX=this.dx;this.targetZ=this.dz
    }else{
      this.desiredZoom=s.zoom;this.targetX=s.x;this.targetZ=s.z
    }
    this.shot=undefined;this.dirty=true
  }
  private markersFor(){
    const stamps=new Map<number,number>()
    if(!this.focus.coast)this.game.players.forEach(p=>p.units.forEach(u=>stamps.set(u.pos,(stamps.get(u.pos)||0)+1)))
    const root=byId('marks')
    const list:typeof this.markers=[]
    const badges=document.createDocumentFragment()
    for(const [tile,count] of stamps){
      const teams=this.game.players.filter(p=>p.units.some(u=>u.pos===tile))
      const waiting=teams.find(p=>p.units.some(u=>u.pos===tile&&u.wait))
      const wait=waiting?.units.find(u=>u.pos===tile&&u.wait)?.wait??0
      const mine=this.game.players[0].units
      const index=this.focus.active&&!this.focus.peeking?mine.findIndex(u=>u.pos===tile&&u.id===this.focus.selected):-1
      if((wait||count>1)&&!this.shot){
        const badge=document.createElement('span')
        badge.className='pin'+(index>=0?' you':'')+(wait?' waiting':'')+(tile>=100?' camp-pin':'')
        badge.style.setProperty('--team',palette[(waiting??teams[0]).id])
        badge.innerHTML=wait?icon('wait',13)+wait:icon('units',13)+String(count)
        badges.append(badge);list.push({el:badge,tile})
      }
      if(index>=0&&(tile<100||count===1||!this.focus.approach)&&!this.focus.station&&!this.focus.trial){
        const pointer=document.createElement('span')
        pointer.className='pin pointer-pin'
        pointer.innerHTML=`<b>${index+1}</b>`
        badges.append(pointer);list.push({el:pointer,tile,unit:this.focus.selected})
      }
    }
    const f=this.focus
    const directions=stepDirections(this.game,f)
    for(const tile of f.next){
      const step=directions.get(tile)
      if(step){
        const el=document.createElement('span')
        el.className='step-pointer'
        if(f.trail)el.dataset.step=String(f.next.indexOf(tile)+1)
        el.dataset.to=String(tile)
        el.innerHTML=icon('next',20)+icon('next',20)
        // Keep the upper arrow clear of the explorer's raised hood.
        // On occupied terrain tuck the signs beside the prop. Only use
        // visible information to choose their positions.
        const {dx,dz}=step,at=xy(this.game,tile)
        const kind=tile>=100?'camp':visibleKind(this.game,tile)
        const prop=!!kind&&(kind!=='empty'||!!this.game.tiles[tile]?.building)
        const x=at.x+(f.trail?-.36*dx:prop?-.31*(dx+dz):-.12*dx)
        const z=at.z+(f.trail?-.36*dz:prop?-.24*dz+.18*Math.abs(dx):dz===-1?-.22:-.13*dz)
        badges.append(el);list.push({el,tile,step:{x,z,turn:Math.atan2(dz,dx)}})
        continue
      }
      const cue=f.hazards?.[tile]
      if(cue){
        const tag=document.createElement('span')
        tag.className='pin map-hazard '+cue
        tag.innerHTML=icon(cue,16)
        badges.append(tag);list.push({el:tag,tile})
        continue
      }
      if(!f.approach&&!f.station||f.station==='battle')continue
      const mark=document.createElement('span')
      const mode=f.station??'step'
      mark.className='pin map-target '+mode+(tile===f.pointing?' key':'')+(f.approach?' landing':'')
      mark.innerHTML=icon(mode,18)
      badges.append(mark);list.push({el:mark,tile})
    }
    for(const tile of f.recent||[]){
      if(f.next.includes(tile)||stamps.has(tile))continue
      const dot=document.createElement('i')
      dot.className='pin notice-dot'
      badges.append(dot);list.push({el:dot,tile})
    }
    root.replaceChildren(badges)
    this.markers=list
    this.positionMarkers()
  }
  private positionMarkers(){
    if(this.focus.trial){
      const target=this.point(this.focus.trial.tile)
      const edge=byId('edges')
      edge.style.setProperty('--focus-x',Math.round(target.x)+'px')
      edge.style.setProperty('--focus-y',Math.round(target.y-13)+'px')
      const spirit=this.pieces.spirit
      edge.classList.toggle('releasing',!!spirit)
      if(spirit){
        const {x,y,z}=spirit.position,mask=this.project(x,y,z)
        edge.style.setProperty('--mask-x',Math.round(mask.x)+'px')
        edge.style.setProperty('--mask-y',Math.round(mask.y)+'px')
      }
    }
    for(const m of this.markers){
      const pos=xy(this.game,m.tile)
      if(m.step||m.unit){
        // Pin the number to the source square rather than cover the head
        // of a particular figure in a stack.
        const {x,z,turn}=m.step??{x:pos.x-.38,z:pos.z-.40,turn:0}
        const p=this.project(x,.05,z)
        const span=this.project(x+1,.05,z).x-p.x
        const size=Math.round(m.step?clamp(span*.39,14,28):clamp(span*.44,15,25))
        if(m.size!==size){
          m.el.style.width=size+'px'
          if(m.unit)m.el.style.fontSize=Math.round(size*.72)+'px'
          m.size=size
        }
        m.centre=p;m.radius=size*(m.unit ? .47 : .28)
        m.el.style.transform=`translate3d(${Math.round(p.x)}px,${Math.round(p.y)}px,0) translate(-50%,-50%) rotate(${turn}rad)`
        continue
      }
      const central=m.el.classList.contains('map-target')
      const corner=m.el.classList.contains('notice-dot')
      const danger=m.el.classList.contains('map-hazard')
      const p=central?this.point(m.tile):danger?this.project(pos.x+.31,.12,pos.z-.37):corner?this.project(pos.x+.36,.10,pos.z-.34):
        this.project(pos.x+(m.tile<100?.19:0),.09,pos.z+.337)
      if(danger||central){
        m.centre=p
        m.radius=(danger?clamp(this.width*.018,17,25):clamp(this.width*.0238,18,32))*.47
      }
      const scale=m.el.classList.contains('you')?clamp((this.project(pos.x+1,.05,pos.z).x-this.point(m.tile).x)/40,.72,1):1
      m.el.style.transform=`translate3d(${Math.round(p.x)}px,${Math.round(p.y)}px,0) translate(-50%,-55%) scale(${scale})`
    }
    anchorCaption(this)
  }
  private project(x:number,y:number,z:number){
    const v=new T.Vector3(x,y,z).project(this.view)
    return {x:(1+v.x)*this.width/2,y:(1-v.y)*this.height/2}
  }
  point(tile:number){
    const {x,z}=xy(this.game,tile)
    return this.project(x,.05,z)
  }
  track(tile:number,force=false){
    if(this.desiredZoom===1&&!force)return
    const p=this.point(tile),region=this.zone.getBoundingClientRect()
    const margin=Math.min(region.width,region.height)*.14
    if(!force&&p.x>region.left+margin&&p.x<region.right-margin&&p.y>region.top+margin&&p.y<region.bottom-margin)return
    const {x,z}=xy(this.game,tile)
    this.targetX=x;this.targetZ=z
    this.dirty=true
  }
  private unproject(x:number,y:number){
    const mouse=new T.Vector2(x/this.width*2-1,-y/this.height*2+1)
    this.ray.setFromCamera(mouse,this.view)
    return this.ray.ray.intersectPlane(pointOnBoard,new T.Vector3())||new T.Vector3()
  }
  private hit(x:number,y:number):Hit|null{
    // A pin can extend beyond its square on a small screen. Its visible
    // centre still means the marked square, even at a perspective angle.
    for(const m of this.markers)if(m.centre&&m.radius&&Math.hypot(x-m.centre.x,y-m.centre.y)<m.radius)
      return {tile:m.tile,unit:m.unit}
    const v=this.unproject(x,y)
    if(this.focus.coast)return coastHit(v.x+5,v.z+5)
    let id=-1
    if(v.x>=-5&&v.x<5&&v.z>=-5&&v.z<5)id=Math.floor(v.x+5)+Math.floor(v.z+5)*10
    else for(const player of this.game.players){
      const cp=xy(this.game,player.camp)
      if(Math.abs(cp.x-v.x)<=.514&&Math.abs(cp.z-v.z)<=.514){id=player.camp;break}
    }
    let distance=Infinity,picked:Hit|undefined
    const unitWidth=this.project(v.x+1,v.y,v.z).x-x
    for(const h of this.pieces.heroes.values()){
      if(h.remove||h.team!==0)continue
      const pos=h.group.position
      const aim=this.project(pos.x,.04+h.scale*.43,pos.z)
      const gap=Math.hypot(aim.x-x,(aim.y-y)*.8)
      if(gap<unitWidth*.364*h.scale&&gap<distance){
        picked={tile:h.tile,unit:h.uid};distance=gap
      }
    }
    // A neighbouring tile remains actionable at its centre even if a hood grazes its edge.
    if(picked&&picked.tile!==id&&id>=0&&this.focus.next.includes(id)){
      const a=this.point(id)
      if(Math.hypot(x-a.x,y-a.y)<unitWidth*.26)return {tile:id}
    }
    return picked??(id>=0?{tile:id}:null)
  }
  clearHover(){
    this.hovered=-1
    this.pieces.hoverAt(-1)
    this.dirty=true
  }
  private pointer(){
    const c=this.renderer.domElement
    const gestures=new BoardGestures(c,{
      pick:p=>this.hit(p.x,p.y),
      canCarry:hit=>!!this.focus.coast&&hit.tile===this.game.players[0].gate,
      press:this.cb.hit,
      leave:()=>{this.clearHover();this.cb.leave()},
      hover:(hit,p,carrying)=>{
        const tile=hit?.tile??-1
        if(tile!==this.hovered){this.pieces.hoverAt(tile);this.hovered=tile;this.dirty=true}
        c.style.cursor=hit?this.focus.coast&&hit.tile===this.game.players[0].gate?'grab':'pointer':this.zoom>1.01?'grab':'default'
        this.cb.hover(hit,p.x,p.y,carrying)
      },
      zoom:()=>this.zoom,
      transform:(from,to,scale,direct)=>this.cameraAt(from,to,scale,direct)
    })
    const opts={signal:gestures.signal}
    c.addEventListener('webglcontextlost',e=>{e.preventDefault();this.suspend(true);this.cb.error(new Error('WebGL context lost'))},opts)
    document.addEventListener('visibilitychange',()=>{this.last=performance.now();this.dirty=true},opts)
    return gestures
  }
  /** Preserve the board point beneath a mouse or the midpoint of two
   * fingers. The ray's extent scales with camera height above the plane.
   * Use the rendered pose even during consecutive wheel events. */
  private cameraAt(from:Point,to:Point,scale:number,direct=false){
    this.restoreCamera(true)
    this.desiredZoom=clamp((direct?this.zoom:this.desiredZoom)*scale,1,2.52)
    const start=this.unproject(from.x,from.y)
    const end=from===to?start:this.unproject(to.x,to.y)
    const pitch=this.elevation-this.tilt
    const h=this.fovDistance*Math.sin(pitch),axis=.05/Math.tan(pitch)
    const factor=(h/this.desiredZoom-.05)/(h/this.zoom-.05)
    this.targetX=start.x-(end.x-this.dx)*factor
    this.targetZ=start.z-(end.z-this.dz-axis)*factor-axis
    this.limit()
    if(direct||!prefs.motion)this.updateCamera(1)
    this.dirty=true
  }
  camera(n:number){
    this.restoreCamera(true)
    if(n===0){this.desiredZoom=1;this.targetX=0;this.targetZ=0}
    else{
      const unit=this.game.players[0].units.find(u=>u.id===this.focus.selected)
      const p=unit&&n>0?this.point(unit.pos):{x:this.width/2,y:this.height/2}
      this.cameraAt(p,p,n>0?1.29:1/1.29)
    }
    this.dirty=true
  }
  private frame=(ms:number)=>{
    if(!this.on)return
    this.raf=requestAnimationFrame(this.frame)
    if(document.hidden||!this.width||!this.height)return
    const motion=prefs.motion
    const f=this.framing!
    const {shiftX,shiftY}=this.shot?.final?screenCenter:f
    const moving=Math.abs(shiftX-this.horizontal)>.00025||Math.abs(shiftY-this.shift)>.00025||Math.abs(f.distance-this.fovDistance)>.003||Math.abs(this.desiredZoom-this.zoom)>.001||Math.abs(this.targetX-this.dx)>.002||Math.abs(this.targetZ-this.dz)>.002
    if(!this.dirty&&!moving){
      if(!motion&&!this.pieces.moving)return
      if(ms-this.lastRender<(this.low?32:15.5))return
    }
    this.lastRender=ms
    this.dt=Math.min((ms-(this.last||ms))*.001,.18)
    this.last=ms
    this.elapsed+=this.dt
    if(this.shot?.final&&this.elapsed>=this.shot.final.end){this.restoreCamera();this.markersFor()}
    const rate=this.shot?.final?6.4*Math.min(1,(this.elapsed-this.shot.final.start)/.26):this.shot?5.8:12
    // Keep the square under a stationary finger while the camera is
    // easing back from a drawer. Movement, a second contact or release
    // gives the camera back immediately. The world keeps animating.
    if(!this.gestures.aiming&&(moving||this.dirty||this.tilt>.001&&!this.shot))this.updateCamera(motion?1-Math.exp(-rate*this.dt):1)
    this.island.tick(motion?this.elapsed:0)
    this.pieces.tick(this.elapsed,this.dt,motion,this.view,this.width,this.height)
    this.positionMarkers()
    this.renderer.render(this.world,this.view)
    this.dirty=this.tilt>.001&&!this.shot
    if(!this.first)this.first=ms
    ++this.frames
    if(ms-this.first>=1100){
      this.fps=Math.round(1000*this.frames/(ms-this.first))
      if(!this.low&&motion&&prefs.quality==='auto'&&this.fps<28){
        this.runningLow++
        if(this.runningLow>=3)this.prefs()
      }else if(!this.low&&this.fps>=40)this.runningLow=0
      this.first=ms;this.frames=0
    }
  }
  suspend(v:boolean){
    this.on=!v;cancelAnimationFrame(this.raf)
    if(v&&this.shot?.final)this.restoreCamera()
    this.gestures.cancel()
    this.clearHover()
    if(v){this.first=0;this.frames=0}
    else {this.dirty=true;this.last=performance.now();this.raf=requestAnimationFrame(this.frame)}
  }
  stats(){return {mode:this.mode,quality:this.low?'low':'high',fps:this.fps,calls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,
    zoom:this.zoom,geometries:this.renderer.info.memory.geometries,textures:this.renderer.info.memory.textures,gpu:this.memory,
    lift:this.pieces.spirit?.position.y??0,lids:this.pieces.cells.filter(c=>c.lid).length}}
  destroy(){
    this.suspend(true);this.gestures.destroy();this.obs.disconnect()
    byId('edges').classList.remove('releasing')
    this.island.dispose();this.pieces.dispose();this.sun.shadow.dispose()
    this.renderer.dispose()
    if(!this.renderer.getContext().isContextLost())this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
    byId('marks').replaceChildren()
  }
}

