import * as T from 'three'
import {onShore} from '../coast'
import {IDOL_TILES,visibleKind,type Game,type GameEvent,type Player,type TileKind,type Unit} from '../sim'
import {palette} from '../assets'
import {prefs} from '../state'
import {Library,kinds,slab,lineGeometry} from './library'
import {xy,type BoardFocus} from './types'
import {ReleasedIdol} from './release'

const up=.046
const tones=['#ffc66d','#ce8aff','#ff7934','#34ffd6']
const gateColors=['#963f2f','#2b578f','#206956','#65477d']
const baseColors=['#833629','#224274','#15544d','#5f3971']
const progress=(t:number)=>Math.max(0,Math.min(1,t))
const ease=(t:number)=>t*t*(3-2*t)
const freeSprites=(group:T.Object3D)=>group.traverse(n=>{if(n instanceof T.Sprite)n.material.dispose()})

interface Cell{
  id:number
  group:T.Group
  slab:T.Mesh
  frame:T.Mesh
  land:T.Group
  key:string
  anim?:{start:number,length:number,make:()=>void,built:boolean}
  arrival?:{start:number,length:number}
  departure?:{start:number,length:number}
  lid?:{start:number,length:number,mixer:T.AnimationMixer,duration:number}
  custom:((t:number)=>void)[]
}
interface Hero{
  group:T.Group
  body:T.Object3D
  base:T.Mesh
  rim:T.Mesh
  mixer:T.AnimationMixer
  clip:string
  clips:Record<string,T.AnimationAction>
  uid:number
  team:number
  tile:number
  scale:number
  direction:number
  pose?:{start:number,length:number,from:T.Vector3,to:T.Vector3,dying:boolean}
  remove:number
  idle:number
}
function spread(n:number,index:number,hasProp:boolean,camp:boolean){
  if(n===1)return [hasProp?.21:0,hasProp?.205:0]
  if(n===2)return [index===0?-.219:.219,hasProp?.183:0]
  if(n===3&&camp)return [[0,.252],[-.299,.047],[.299,.047]][index]!
  if(n===3)return [[0,.212],[-.278,hasProp?.086:-.154],[.278,hasProp?.086:-.154]][index]!
  const a=2*Math.PI*index/n+.12
  const rad=camp?.369:.324
  return [rad*Math.cos(a),rad*Math.sin(a)+(hasProp?.055:0)]
}
export class Pieces{
  group=new T.Group()
  spirit?:ReleasedIdol
  cells:Cell[]=[]
  heroes=new Map<number,Hero>()
  private frameGeo=lineGeometry(.97,.97,.109,.043)
  private blockGeo=slab(.962,.244,.962,.059,true)
  private backs:T.InstancedMesh
  private shadowGeo=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  private contacts:T.InstancedMesh
  private shadowMat:T.MeshBasicMaterial
  private baseGeo=new T.CylinderGeometry(.242,.254,.066,28)
  private rimGeo=new T.RingGeometry(.234,.266,36).rotateX(-Math.PI/2)
  private dotGeo=new T.RingGeometry(.092,.123,32).rotateX(-Math.PI/2)
  private dotInner=new T.CircleGeometry(.048,20).rotateX(-Math.PI/2)
  private keyGlow=new T.Group()
  private castLight=new T.Group()
  private lantern=new T.PointLight('#ffba69',0,2.55)
  private wave:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>
  private impact?:{tile:number,start:number,length:number,lost:boolean,final:boolean}
  private castingSince=0
  private gesture?:{uid:number,clip:string,length:number}
  private pointGlow=new T.Mesh(this.frameGeo)
  private highlights=new T.Group()
  private hover=-1
  private focus:BoardFocus={selected:-1,next:[],pointing:null,peeking:false,active:true}
  private now=0
  private bursts:{node:T.Sprite,t:number,duration:number,start:T.Vector3,v:T.Vector3,arc:number,size:number}[]=[]
  private animatingUntil=0
  private pulse:T.MeshBasicMaterial
  private halo:T.MeshBasicMaterial
  private effectMats:T.Material[]=[]
  private showtime=0
  private selectedRing:T.Mesh
  private selectMat:T.MeshBasicMaterial
  private status:Game
  constructor(readonly lib:Library,game:Game){
    this.status=game
    this.backs=new T.InstancedMesh(this.blockGeo,lib.tile(null,0),100)
    this.backs.castShadow=true;this.backs.receiveShadow=true
    this.shadowMat=new T.MeshBasicMaterial({map:lib.maps.get('soft'),color:'#0a162a',transparent:true,opacity:.71,depthWrite:false})
    this.contacts=new T.InstancedMesh(this.shadowGeo,this.shadowMat,104)
    this.group.add(this.backs,this.contacts)
    const base=lib.flat('#ffd471')
    const pulse=this.pulse=new T.MeshBasicMaterial({color:'#fff5ad',transparent:true,opacity:.85,depthWrite:false})
    this.halo=new T.MeshBasicMaterial({map:lib.maps.get('soft'),color:'#ffdd69',transparent:true,opacity:.3,depthWrite:false,blending:T.AdditiveBlending})
    this.selectMat=new T.MeshBasicMaterial({color:'#fff8bc',transparent:true,opacity:.9,depthWrite:false})
    this.wave=new T.Mesh(this.shadowGeo,new T.MeshBasicMaterial({map:lib.maps.get('circle'),transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    this.wave.visible=false
    this.selectedRing=new T.Mesh(this.frameGeo,this.selectMat)
    this.selectedRing.position.y=up+.016;this.selectedRing.visible=false
    this.effectMats.push(pulse,this.selectMat,this.halo,this.wave.material)
    this.pointGlow.material=lib.flat('#fff8d2');this.pointGlow.visible=false
    this.group.add(this.pointGlow,this.highlights,this.keyGlow,this.selectedRing,this.castLight,this.lantern,this.wave)
    for(let i=0;i<100+game.players.length;i++){
      const group=new T.Group()
      const {x,z}=xy(game,i)
      group.position.set(x,0,z)
      const block=new T.Mesh(this.blockGeo,lib.tile(null,i))
      block.castShadow=true;block.receiveShadow=true;block.position.y=up-.122
      const land=new T.Group()
      land.position.y=up
      const frame=new T.Mesh(this.frameGeo,base)
      frame.position.y=up+.008;frame.visible=false
      const cell={id:i,group,slab:block,frame,land,key:'',custom:[]}
      group.add(block,frame,land);this.group.add(group)
      this.cells.push(cell)
    }
    this.update(game)
  }
  private batches(){
    const pose=new T.Matrix4(),tint=new T.Color()
    let hidden=0,shadows=0
    for(const c of this.cells){
      const flip=!!c.anim
      const closed=c.slab.material===this.backs.material
      c.slab.visible=flip||!closed
      const {x,z}=c.group.position
      if(!flip&&closed){
        // A broad patch of sky light crosses the board from the northeast.
        // The tint depends only on position, never on a hidden tile's contents.
        const warmth=(x-z+9)/18
        const light=.62+.46*warmth+.21*(1-(x*x+z*z)/41)
        tint.setRGB(.37+1.43*warmth,.62+.6*warmth,1.04-.14*warmth).multiplyScalar(light)
        if(this.focus.coast){
          if(onShore(c.id))tint.setRGB(.38,1.93,1.72)
          else tint.multiplyScalar(.72)
        }
        this.backs.setColorAt(hidden,tint)
        this.backs.setMatrixAt(hidden++,pose.makeTranslation(x,up-.122,z))
      }
      if(flip||closed)continue
      const kind=visibleKind(this.status,c.id)
      const building=this.status.tiles[c.id]?.building
      if(!building&&kind==='empty')continue
      const camp=c.id>=100
      const occupied=!camp&&this.status.players.some(p=>p.units.some(u=>u.pos===c.id))
      const size=(camp||building||kind==='obstacle'?1.54:kind==='idol'?1.34:1.04)*(occupied?.73:1)
      pose.makeScale(size,1,size*.865)
      pose.setPosition(x-(occupied?.191:0),up+.004,z-(camp?.13:occupied?.20:0))
      this.contacts.setMatrixAt(shadows++,pose)
    }
    this.backs.count=hidden;this.contacts.count=shadows
    if(this.backs.instanceColor)this.backs.instanceColor.needsUpdate=true
    for(const batch of [this.backs,this.contacts]){
      batch.instanceMatrix.needsUpdate=true
      batch.computeBoundingSphere()
    }
  }
  private ornament(c:Cell,kind:TileKind|'camp'|null,spent:boolean,game:Game,openAt?:number){
    const lib=this.lib,i=c.id,land=c.land
    const tile=game.tiles[i], building=tile?.building
    const camp=i>=100?game.players[i-100]:undefined
    const peeking=tile&&!tile.open&&!!kind
    const hasFigure=game.players.some(p=>p.units.some(u=>u.pos===i))
    freeSprites(land);land.clear();c.custom=[];c.lid=undefined
    c.slab.material=camp?lib.std(gateColors[camp.id],true):lib.tile(kind,i,spent)
    c.frame.visible=!!(camp||building||peeking)
    if(c.frame.visible)c.frame.material=lib.flat(peeking?'#94fff5':palette[camp?.id??building?.owner??0])
    c.frame.scale.setScalar(.977)
    const add=(name:string,x:number,z:number,r:number,a=0,y=0,team?:number)=>lib.place(land,name,x,y,z,r,a,team)
    const flag=(team:number,x:number,z:number,size:number)=>{
      const flag=add('flag',x,z,size,1.3,.032,team)
      flag.traverse(n=>{
        if(!(n instanceof T.Mesh)||n.material.name!=='Team')return
        const base=n.rotation.y
        c.custom.push(t=>{n.rotation.y=base+.106*Math.sin(t*3.4+i)+.046*Math.sin(t*5.1+i)})
      })
    }
    const glow=(x:number,y:number,z:number,size:number,tint:string,amount:number)=>{
      const s=lib.sprite(land,'light',tint,size,x,y,z,amount)
      c.custom.push(t=>{s.material.opacity=amount*(.97+.16*Math.sin(i+t*2.7))})
      return s
    }
    if(!kind)return
    if(camp){
      const team=camp.id
      const pad=new T.Mesh(this.blockGeo,lib.std('#494d5d',true))
      pad.scale.set(1.02,1.3,1.02);pad.position.y=-.385;pad.castShadow=true;pad.receiveShadow=true
      land.add(pad)
      const fireX=hasFigure?.337:.283,fireZ=hasFigure?-.172:.111
      add('camp',-.097,-.215,camp.level===3?.79:.697,.16,0,team)
      const flame=add('campfire',fireX,fireZ,hasFigure?.222:.276,.15,.008).getObjectByName('Flame')
      flag(team,.321,-.305,camp.side==='south'?.59:.705)
      if(camp.level>=2)add('crate',-.3,hasFigure?-.105:.162,.232,.21)
      if(camp.level>=3)add('crate',-.246,hasFigure?-.06:.252,.18,.092,.17)
      if(flame)c.custom.push(t=>{flame.scale.y=1+.096*Math.sin(7*t)+.06*Math.sin(13*t)})
      glow(fireX,.201,fireZ,.64,'#ffb343',.66)
      return
    }
    if(kind==='camp')return
    const j=(i*48191%101)/101
    if(building){
      const h=building.kind==='academy'||building.kind==='farm'?.9:.83
      const house=add(building.kind,hasFigure?-.168:0,hasFigure?-.168:0,h,-.27+j*.51,.007,building.owner)
      if(hasFigure)house.scale.multiplyScalar(.73)
      const fan=house.getObjectByName('building_windmill_top_fan_yellow')
      const saw=house.getObjectByName('building_lumbermill_saw_yellow')
      if(fan){const z=fan.rotation.z;c.custom.push(t=>{fan.rotation.z=z+t*.87+j*6})}
      if(saw){const x=saw.rotation.x;c.custom.push(t=>{saw.rotation.x=x+t*3.12})}
      flag(building.owner,.297,-.28,.565)
      return
    }
    if(kind==='empty'){
      if(!hasFigure){
        add(i%4===0?'flowers':'grass',-.28+.51*j,-.267,.192+j*.09,j*3)
        if(i%3===0)add('rock-small',.235,-.13,.144,.5)
      }
      return
    }
    if(kind==='idol'){
      const id=IDOL_TILES.indexOf(i)
      const body=add(spent?'released':'idol-'+id,hasFigure?-.175:0,hasFigure?-.21:-.035,spent?.52:hasFigure?.98:1.04,-.035,.001)
      if(!spent){
        const head=body.getObjectByName('Head')
        const tint=tones[id]
        const {x,z}=body.position
        glow(x,.27,z+.14,1.28,tint,.31)
        lib.sprite(land,'soft',tint,2.52,x,.27,z-.28,.4)
        const halo=lib.sprite(land,'star','#fff5a9',.22,.31,.73,.01,.9)
        const y=head?.position.y??0
        c.custom.push(t=>{
          if(head){head.position.y=y+.046*Math.sin(t*1.83+i);head.rotation.y=.108*Math.sin(t*.94+i)}
          halo.material.opacity=Math.max(0,Math.sin(t*2.3+i))**5
          halo.position.x=x+.35*Math.sin(t*.64+i);halo.position.y=.6+.34*Math.cos(t*.64+i);halo.position.z=z
        })
      }
      return
    }
    const size:Partial<Record<TileKind,number>>={wood:.706,ore:.685,food:.729,obstacle:.818,spirit:.664,magic:.7,fertility:.63,altar:.665,ruins:.68,rift:.8,village:.741,cache:.648,burial:.668,lightning:.6}
    const name=kind==='spirit'?'spirit-'+i%4:kinds[kind]
    const lift=kind==='spirit'||kind==='lightning'?.125:0
    const r=(size[kind]??.69)*(hasFigure?.703:1)*(spent&&kind!=='village'?.842:1)
    const model=add(name,hasFigure?-.197:0,hasFigure?-.207:0,r,(j-.5)*.484,lift+.018)
    if(kind==='village'||kind==='ruins'||kind==='obstacle'){
      add(kind==='ruins'?'fern':'bush',.271,-.21,.262,j*6)
      add('grass',-.163,.249,.19,i)
    }
    if(kind==='cache'&&spent){
      const clip=lib.models.get('cache')?.animations.find(a=>a.name==='open')
      if(clip){
        const mixer=new T.AnimationMixer(model)
        const a=mixer.clipAction(clip)
        a.clampWhenFinished=true;a.setLoop(T.LoopOnce,1).play()
        if(openAt===undefined)mixer.update(clip.duration)
        else{
          c.lid={start:openAt,length:.26,mixer,duration:clip.duration}
          this.animatingUntil=Math.max(this.animatingUntil,openAt+.26)
        }
      }
    }
    if(lift||kind==='magic'||kind==='altar'||kind==='fertility'){
      const top=model.getObjectByName('Orb')??model.getObjectByName('Water')??model.getObjectByName('Mote')??model
      const y=top.position.y
      c.custom.push(t=>{top.position.y=y+(spent?.015:.048)*Math.sin(t*2+i)})
    }
  }
  private clip(h:Hero,key:string,oneshot=false){
    if(h.clip===key||!h.clips[key])return
    const prev=h.clips[h.clip]
    const next=h.clips[key].reset()
    next.clampWhenFinished=oneshot;next.setLoop(oneshot?T.LoopOnce:T.LoopRepeat,oneshot?1:Infinity)
    next.play()
    if(prev){prev.fadeOut(.092);next.fadeIn(.082)}
    h.clip=key
  }
  private createHero(u:Unit,p:Player) {
    const group=new T.Group(),lib=this.lib
    const body=lib.place(group,'explorer',0,.068,0,.926,-.2,p.id)
    const base=new T.Mesh(this.baseGeo,lib.std(baseColors[p.id]))
    base.position.y=.031;base.castShadow=true;base.receiveShadow=true
    const rim=new T.Mesh(this.rimGeo,lib.flat(palette[p.id]))
    rim.position.y=.064
    const contact=new T.Mesh(this.shadowGeo,this.shadowMat)
    contact.position.y=.003
    contact.scale.set(1.08,1,1.03)
    group.add(base,rim,contact);this.group.add(group)
    const mixer=new T.AnimationMixer(body)
    const clips:Record<string,T.AnimationAction>={}
    for(const c of lib.models.get('explorer')!.animations)clips[c.name]=mixer.clipAction(c)
    const h:Hero={group,body,base,rim,mixer,clips,clip:'',uid:u.id,team:p.id,tile:u.pos,scale:1,direction:0,remove:0,idle:0}
    this.clip(h,'Idle');mixer.update(.11*u.id)
    this.heroes.set(u.id,h)
    return h
  }
  private removeHero(h:Hero){
    h.mixer.stopAllAction();h.mixer.uncacheRoot(h.body)
    h.group.removeFromParent()
    this.heroes.delete(h.uid)
  }
  private burst(tile:number,color:string,n=8,speed=1,path:'spark'|'rise'|'fall'='spark',delay=0){
    if(!prefs.motion)return
    const start=this.cells[tile].group.position.clone()
    start.y=path==='fall'?.58:path==='rise'?.38:.12
    const tempo=speed*(prefs.quickRolls?1.7:1)
    for(let i=0;i<n;i++){
      const phase=i*2.4+tile*4, variation=(i*3%7)/6
      const size=(path==='spark'?.21:.27)+.14*variation
      const node=this.lib.sprite(this.group,'star',color,size,start.x,start.y,start.z,0)
      const r=.49+.47*variation
      const v=new T.Vector3(Math.cos(phase)*r,path==='fall'?-.54:path==='rise'?.91+.78*variation:.26,Math.sin(phase)*r)
      const t=this.now+(delay+i*.013)/tempo
      const duration=((path==='spark'?.43:.69)+.21*variation)/tempo
      this.bursts.push({node,t,duration,start,v,arc:path==='rise'?.13:.25+.2*variation,size})
    }
  }
  private accent(tile:number,lost:boolean,length=.89,final=false){
    if(!prefs.motion||prefs.quickRolls)return
    this.impact={tile,start:this.now,length,lost,final}
    this.animatingUntil=Math.max(this.animatingUntil,this.now+length)
  }
  finale(tile:number,durationMs:number){
    const {winner,log}=this.status
    const last=log.at(-3)
    const lost=winner===null||last?.type==='death'&&last.player===0
    this.accent(tile,lost,durationMs/1000,true)
    if(lost)return
    this.burst(tile,'#ffe8a3',18,1,'rise',.18)
    for(const h of this.heroes.values())if(h.team===winner&&!h.remove){
      this.clip(h,'Cheer');h.idle=this.now+1.6
    }
  }
  update(game:Game,events:GameEvent[]=[],factor=1){
    this.status=game
    const now=this.now
    const animated=prefs.motion&&events.length>0
    const move=events.find(e=>e.type==='move')
    const all=game.players.flatMap(p=>p.units.map(u=>({p,u})))
    const finale=animated&&events.some(e=>e.type==='victory'||e.type==='eliminated'&&e.player===0)
    const speed=finale?1:Math.max(1,factor)
    for(const c of this.cells){
      const i=c.id
      const tile=game.tiles[i]
      const camp=game.players[i-100]
      if(camp){
        const point=xy(game,i)
        if(point.x!==c.group.position.x||point.z!==c.group.position.z){
          c.group.position.set(point.x,0,point.z)
          if(prefs.motion){
            c.arrival={start:now,length:.28}
            this.animatingUntil=Math.max(this.animatingUntil,now+.28)
          }
        }
      }
      const kind=camp?'camp':visibleKind(game,i)
      const occupied=all.some(({u})=>u.pos===i)
      const key=[kind,tile?.open,tile?.spent,tile?.building?.kind,tile?.building?.owner,camp?.level,occupied].join(':')
      if(key===c.key)continue
      c.key=key
      const rotate=animated&&events.some(e=>e.type==='reveal'&&e.tile===i)
      const placed=animated&&events.some(e=>(e.type==='build'&&e.tile===i)||(e.type==='upgrade'&&e.player===camp?.id))
      c.arrival=placed?{start:now,length:.425/speed}:undefined
      c.land.scale.setScalar(1);c.land.position.set(0,up,0)
      c.departure=animated&&kind==='idol'&&!occupied&&events.some(e=>e.type==='death'&&e.tile===i)?
        {start:now,length:1.07/speed}:undefined
      if(placed)this.animatingUntil=Math.max(this.animatingUntil,now+.425/speed)
      const openAt=rotate&&kind==='cache'&&tile?.spent&&!prefs.quickRolls&&game.active===0?now+.315:undefined
      if(animated&&!prefs.quickRolls&&kind==='idol'&&tile?.spent&&
        events.some(e=>e.type==='idol'&&e.player===0&&e.tile===i&&e.success)){
        const head=c.land.getObjectByName('Head')
        if(head){
          this.spirit?.dispose()
          this.spirit=new ReleasedIdol(this.group,head,this.lib,tones[IDOL_TILES.indexOf(i)],now,game.players[0].idols)
          this.animatingUntil=Math.max(this.animatingUntil,now+1.1)
        }
      }
      const make=()=>this.ornament(c,kind,!!tile?.spent,game,openAt)
      if(rotate){
        c.anim={start:now,length:.39/speed,make,built:false}
        this.animatingUntil=Math.max(this.animatingUntil,now+.47/speed)
      }else{
        c.anim=undefined;c.group.rotation.x=0;c.group.position.y=0;make()
      }
    }
    this.batches()
    for(const [id,h] of [...this.heroes]){
      if(all.some(({u})=>u.id===id))continue
      if(h.remove)continue
      const death=events.find(e=>e.type==='death'&&e.unit===id)
      if(death&&animated){
        // A figure already facing the idol must fall in its own place.
        // Only a move that has not reached the site still needs a walking pose.
        if(h.tile===death.tile){
          h.pose=undefined
          this.clip(h,'Death_A',true)
        }else{
          const to=this.cells[death.tile!].group.position.clone();to.y=up
          h.pose={start:now,length:.32/speed,from:h.group.position.clone(),to,dying:true}
          this.clip(h,'Walking_B')
        }
        h.mixer.timeScale=speed
        h.remove=now+1.07/speed
        this.animatingUntil=Math.max(this.animatingUntil,h.remove)
      }else this.removeHero(h)
    }
    for(const {p,u} of all){
      const current=this.heroes.get(u.id)
      const h=current??this.createHero(u,p)
      const stack=all.filter(other=>other.u.pos===u.pos)
      const i=stack.findIndex(other=>other.u.id===u.id)
      const camp=u.pos>=100
      const occupied=camp||game.tiles[u.pos]?.kind!=='empty'||!!game.tiles[u.pos]?.building
      const [x,z]=spread(stack.length,i,occupied,camp)
      h.direction=camp&&stack.length>1?-x*1.35:p.id%2===0?.34:-.34
      const base=xy(game,u.pos),target=new T.Vector3(base.x+x,up+.006,base.z+z)
      h.scale=stack.length===1?(camp?.74:occupied?.862:.935):Math.max(.34,Math.min(.717,1.105/Math.sqrt(stack.length)))
      const from=h.group.position.clone()
      const walked=h.tile!==u.pos
      h.tile=u.pos
      if(current&&animated&&target.distanceTo(from)>.035){
        const length=(walked?.438:.23)/speed
        h.pose={start:now,length,from,to:target,dying:false}
        if(walked){
          h.body.rotation.y=Math.atan2(target.x-from.x,target.z-from.z)
          this.clip(h,speed>1.3?'Running_A':'Walking_B')
          this.animatingUntil=Math.max(this.animatingUntil,now+length)
        }
      }else if(!h.pose||!animated){
        h.pose=undefined
        h.group.position.copy(target)
        h.group.scale.setScalar(h.scale)
      }
      if(!current&&animated)this.burst(u.pos,'#fff78a',7,speed)
      if(events.some(e=>(e.type==='upgrade'&&e.player===p.id)||(e.type==='victory'&&game.winner===p.id))){
        this.clip(h,'Cheer');h.idle=now+1.6
      }
      else if(events.some(e=>e.type==='build'&&e.tile===u.pos)){
        this.clip(h,'Interact',true);h.idle=now+1.08
      }
      if(move?.unit===u.id&&game.tiles[move.tile!]?.spent)h.idle=now+.2
    }
    for(const e of events)if(e.tile!==undefined){
      if(e.type==='build'||e.type==='peek')this.burst(e.tile,'#ffe877',8,speed,'spark',e.type==='build'?.22:0)
      if(e.type==='idol'&&e.success)this.burst(e.tile,'#ffe595',14,speed,'rise')
      if(e.type==='death'){
        this.burst(e.tile,'#ff6640',10,speed,'fall')
        this.accent(e.tile,true,.89/speed)
      }
      if(e.type==='blocked')this.burst(e.tile,'#fdb991',5,speed)
      if(e.type==='reveal')this.burst(e.tile,'#b3fffc',5,speed,'spark',.21)
    }
  }
  private trial(next:BoardFocus['trial']){
    const previous=this.focus.trial
    if(previous?.tile===next?.tile&&previous?.unit===next?.unit&&previous?.state===next?.state&&previous?.reward===next?.reward)return
    this.gesture=undefined
    freeSprites(this.castLight)
    this.castLight.clear()
    if(!next||!prefs.motion||prefs.quickRolls)return
    const {tile,state,reward,unit}=next
    const active=state==='rolling'
    const resolved=state==='won'||state==='other'||state==='lost'
    const color=state==='won'?'#ffe8a5':state==='other'?'#a2edff':state==='lost'?'#ff7056':reward?'#ffe786':'#ffe6a4'
    this.castingSince=this.now
    this.castLight.position.copy(this.cells[tile].group.position)
    this.castLight.position.y=up
    const aura=this.lib.sprite(this.castLight,'soft',color,2.93,0,.39,-.27,.39)
    aura.renderOrder=2
    if(!resolved){
      for(let i=0;i<6;i++)this.lib.sprite(this.castLight,'star',color,.19,.48,.1,0,.72)
    }else if(!this.impact?.final){
      if(state!=='other')this.accent(tile,state==='lost')
      if((this.status.tiles[tile]?.kind!=='idol'||reward)&&!this.heroes.get(unit??-1)?.remove){
        this.burst(tile,color,reward?12:8,1,state==='lost'?'fall':reward?'rise':'spark')
      }
    }
    if(unit&&(active||resolved)){
      this.gesture={uid:unit,clip:active?reward?'PickUp':'Interact':state==='lost'?'Hit_A':'Cheer',length:active?1.13:1.55}
    }
    this.animatingUntil=Math.max(this.animatingUntil,this.now+1.6)
  }
  private light(t:number,motion:boolean){
    // Keep a single non-shadow-casting source in the scene. Moving it avoids
    // recompiling every material as an encounter opens or resolves.
    const focus=this.focus
    const lamp=this.lantern
    const trial=motion&&!prefs.quickRolls?focus.trial:undefined
    const hero=focus.active&&!focus.peeking?this.heroes.get(focus.selected):undefined
    const target=focus.station==='battle'?focus.pointing:null
    const flash=this.impact
    this.wave.visible=false
    if(flash&&(!motion||prefs.quickRolls||t>=flash.start+flash.length))this.impact=undefined
    const at=this.impact?.tile??trial?.tile??target
    const pos=at!=null?this.cells[at].group.position:hero?.group.position
    if(!pos){lamp.intensity=0;return}
    const lost=this.impact?.lost??(trial?.state==='lost')
    lamp.color.setHex(lost?0xff4928:trial?.state==='other'?0x75e7ff:0xffbd63)
    const dt=t-this.castingSince
    let power=at==null?.32:trial?.state==='rolling'?1.32+.54*(1-Math.exp(-dt*2)):.95
    let height=1.09
    if(this.impact){
      const {start,length,final}=this.impact
      const u=progress((t-start)/length),pulse=Math.sin(Math.PI*Math.sqrt(u))**2
      const radius=lost?2.45-1.6*ease(u):.68+(final?2.9:2.44)*(1-(1-u)**3)
      this.wave.visible=true
      this.wave.position.set(pos.x,up+.031,pos.z)
      this.wave.scale.set(radius,1,radius)
      this.wave.material.color.setHex(lost?0xff5338:0xffd469)
      this.wave.material.opacity=pulse*(lost?.35:final?.19:.28)
      height=lost?1.05-.36*ease(u):1.02+.46*ease(u)
      power+=(final?2.36:1.75)*pulse
    }
    lamp.position.set(pos.x-.27,height,pos.z+.59)
    lamp.intensity=power
  }
  mark(f:BoardFocus){
    this.trial(f.trial)
    const coastChanged=!!f.coast!==!!this.focus.coast
    this.focus=f
    if(coastChanged)this.batches()
    this.highlights.clear()
    this.keyGlow.clear()
    this.selectedRing.visible=false
    for(const h of this.heroes.values()){
      const sel=f.active&&h.uid===f.selected
      h.rim.material=this.lib.flat(sel?'#fffdab':palette[h.team])
      h.rim.scale.setScalar(sel?1.26:1)
      if(sel){
        this.selectedRing.position.copy(this.cells[h.tile].group.position)
        this.selectedRing.position.y=up+.021;this.selectedRing.visible=true
      }
    }
    if(f.coast){
      this.selectedRing.position.copy(this.cells[100].group.position)
      this.selectedRing.position.y=up+.021;this.selectedRing.visible=true
    }
    if(f.active&&!f.peeking){
      for(const to of f.next){
        const pos=this.cells[to].group.position
        const border=new T.Mesh(this.frameGeo,f.hazards?.[to]==='skull'?this.lib.flat('#ff805c'):this.pulse)
        border.position.set(pos.x,up+.025,pos.z)
        this.highlights.add(border)
        const aura=new T.Mesh(this.shadowGeo,this.halo)
        aura.scale.setScalar(1.37)
        aura.position.set(pos.x,up+.018,pos.z)
        this.keyGlow.add(aura)
        if(to<100&&!visibleKind(this.status,to)&&(f.station||f.approach)){
          for(const geom of [this.dotGeo,this.dotInner]){
            const mark=new T.Mesh(geom,this.lib.flat('#fff4ab'))
            mark.position.set(pos.x,up+.024,pos.z)
            this.highlights.add(mark)
          }
        }
      }
    }
    this.hoverAt(this.hover)
  }
  hoverAt(id:number){
    this.hover=id
    const tile=id>=0?id:this.focus.pointing
    const c=tile!==null?this.cells[tile]:null
    this.pointGlow.visible=!!c
    if(c){
      this.pointGlow.position.copy(c.group.position);this.pointGlow.position.y=up+.036
      this.pointGlow.material=this.lib.flat(this.focus.next.includes(c.id)?'#ffffff':'#9cffff')
    }
  }
  tick(t:number,delta:number,motion:boolean,camera:T.PerspectiveCamera,width:number,height:number){
    this.now=t
    this.showtime+=motion?delta:0
    const clock=this.showtime
    let changed=false
    this.pulse.opacity=motion?.82+.17*Math.sin(clock*4.6):1
    this.halo.opacity=motion?.26+.073*Math.sin(clock*4.6):.245
    this.selectMat.opacity=motion?.8+.19*Math.cos(clock*3.1):1
    const trial=this.focus.trial
    this.light(t,motion)
    if(this.spirit&&!this.spirit.tick(t,camera,width,height)){
      this.spirit.dispose()
      this.spirit=undefined
    }
    this.castLight.visible=motion&&!prefs.quickRolls
    if(this.castLight.visible&&this.castLight.children.length&&trial){
      const dt=t-this.castingSince,active=trial.state==='rolling',stage=this.castLight.children as T.Sprite[]
      stage[0].material.opacity=stage.length===1?.19+.4*Math.exp(-dt*3):active?.38+.09*Math.sin(dt*5):.21+.04*Math.sin(dt*2.7)
      for(let i=1;i<stage.length;i++){
        const star=stage[i],fraction=(dt*(active?.69:.29)+i/6)%1
        const angle=i*2.51+dt*(active?3.5:1.2)
        const radius=.69-.2*fraction
        star.position.set(Math.sin(angle)*radius,.05+fraction*1.04,Math.cos(angle)*radius)
        star.material.opacity=.86*Math.sin(fraction*Math.PI)
        star.material.rotation=angle*.5
      }
    }
    for(const c of this.cells){
      if(c.anim){
        const a=c.anim, pct=motion?progress((t-a.start)/a.length):1
        if(!a.built&&pct>=.5){a.built=true;a.make()}
        c.group.position.y=.338*Math.sin(Math.PI*pct)
        c.group.rotation.x=Math.PI*(ease(pct)-(pct<.5?0:1))
        if(pct>=1){c.anim=undefined;changed=true}
      }
      if(c.lid){
        const {start,length,mixer,duration}=c.lid
        const pct=motion&&!prefs.quickRolls?progress((t-start)/length):1
        mixer.setTime(pct*duration)
        if(pct>=1)c.lid=undefined
      }
      if(c.arrival){
        const u=motion?progress((t-c.arrival.start)/c.arrival.length):1
        // A newly placed miniature settles onto its own square, with a much smaller second bounce.
        const bounce=(u-.68)/.32
        c.land.position.y=up+(u<.68 ? .42*(1-(u/.68)**2) : .056*4*bounce*(1-bounce))
        c.land.scale.setScalar(.44+.56*ease(progress(u/.52)))
        if(u>=1){c.arrival=undefined;c.land.position.y=up}
      }
      if(c.departure){
        const u=motion?progress((t-c.departure.start)/c.departure.length):1
        const room=.175*(1-ease(progress((u-.65)/.35)))
        c.land.position.set(-room,up,-room)
        if(u>=1)c.departure=undefined
      }
      if(motion)for(const animate of c.custom)animate(clock)
    }
    if(changed)this.batches()
    for(const h of this.heroes.values()){
      if(h.remove&&(t>=h.remove||!motion)){this.removeHero(h);continue}
      const selected=h.uid===this.focus.selected&&this.focus.active
      const size=h.scale*(selected?1.13:1)
      const pose=h.pose
      if(pose){
        const u=motion?progress((t-pose.start)/pose.length):1
        h.group.position.lerpVectors(pose.from,pose.to,ease(u))
        h.group.position.y+=Math.sin(u*Math.PI)*.136
        if(u>=1){
          h.pose=undefined
          if(pose.dying)this.clip(h,'Death_A',true)
          else if(h.idle<t)this.clip(h,'Idle')
        }
      }else if(!h.remove){
        if(this.gesture?.uid===h.uid){
          this.clip(h,this.gesture.clip,true)
          h.idle=t+this.gesture.length
          this.gesture=undefined
        }
        if(t>h.idle&&h.clip!=='Idle')this.clip(h,'Idle')
        const dir=motion&&trial?.unit===h.uid&&['ready','rolling'].includes(trial.state)?-2.44:h.direction
        h.body.rotation.y=motion?T.MathUtils.lerp(h.body.rotation.y,dir,1-Math.exp(-7*delta)):dir
      }
      const scale=h.remove&&t>h.remove-.17?Math.max(.001,size*(h.remove-t)/.17):size
      h.group.scale.setScalar(motion?T.MathUtils.lerp(h.group.scale.x,scale,1-Math.exp(-21*delta)):scale)
      if(motion)h.mixer.update(delta*(h.pose?1.71:.89))
    }
    for(let i=this.bursts.length-1;i>=0;i--){
      const b=this.bursts[i],u=(t-b.t)/b.duration
      if(u>=1||!motion){b.node.removeFromParent();b.node.material.dispose();this.bursts.splice(i,1);continue}
      if(u<0)continue
      b.node.position.copy(b.start).addScaledVector(b.v,u*(2-u))
      b.node.position.y=b.start.y+b.v.y*u+4*b.arc*u*(1-u)
      b.node.material.opacity=Math.min(1,u*7,(1-u)*2)
      b.node.material.rotation=u*1.6
      b.node.scale.setScalar(b.size*(1-.45*u))
    }
  }
  get moving(){return this.now<this.animatingUntil}
  dispose(){
    this.spirit?.dispose()
    freeSprites(this.group)
    for(const h of [...this.heroes.values()])this.removeHero(h)
    this.backs.dispose();this.contacts.dispose();this.shadowMat.dispose()
    for(const g of [this.frameGeo,this.blockGeo,this.baseGeo,this.rimGeo,this.dotGeo,this.dotInner,this.shadowGeo])g.dispose()
    this.effectMats.forEach(m=>m.dispose())
    this.group.removeFromParent()
  }
}

