import type {Surface, BoardFocus,BoardActions,Hit} from './types'
import {xy,stepDirections} from './types'
import {BoardGestures,type Point} from './gestures'
import {visibleKind,type Game,type GameEvent} from '../sim'
import {coord, tr, byId} from '../state'
import {label, tileName} from '../text'
import {palette,tilePic} from '../assets'
import {icon} from '../ui'
import {coastHit,onShore} from '../coast'
import {anchorCaption} from './anchor'
/** Full rules and all interactions remain available when a browser has no usable WebGL. */
export class Table implements Surface{
  readonly mode='table' as const
  private root=document.createElement('div')
  private buttons:HTMLButtonElement[]=[]
  private gestures:BoardGestures
  private hovered?:HTMLButtonElement
  private zoom=1
  private tx=0
  private ty=0
  private cx=0
  private cy=0
  private side=0
  private paused=false
  private obs:ResizeObserver
  private zone=byId('map-zone')
  constructor(readonly node:HTMLElement,private game:Game,readonly cb:BoardActions){
    this.root.className='map-cells'
    this.root.tabIndex=0
    this.root.setAttribute('role','group')
    node.replaceChildren(this.root)
    for(let i=0;i<100+game.players.length;i++){
      const b=document.createElement('button')
      this.buttons.push(b)
      b.dataset.tile=String(i)
      const pos=xy(game,i)
      b.style.gridColumn=String(pos.x+6.5);b.style.gridRow=String(pos.z+6.5)
      b.className='flat-tile';b.tabIndex=-1
      // Keyboard/assistive clicks have no pointer sequence. Physical
      // gestures are resolved by the same recognizer as the 3D view.
      b.addEventListener('click',e=>{if(!e.detail&&!this.paused)this.cb.hit({tile:i})})
      this.root.append(b)
    }
    byId('marks').replaceChildren()
    this.gestures=new BoardGestures(node,{
      pick:p=>this.hit(p),
      canCarry:hit=>this.root.classList.contains('placing')&&hit.tile===this.game.players[0].gate,
      press:cb.hit,
      leave:()=>{this.clearHover();cb.leave()},
      hover:(hit,p,carrying)=>{
        const button=hit?this.buttons[hit.tile]:undefined
        if(button!==this.hovered){this.clearHover();this.hovered=button;button?.classList.add('at-pointer')}
        cb.hover(hit,p.x,p.y,carrying)
      },
      zoom:()=>this.zoom,
      transform:(from,to,scale)=>this.cameraAt(from,to,scale)
    })
    // A tile left focused after a mouse move would steal Space and
    // repeat the tile's action instead of opening the end-turn decision.
    node.addEventListener('pointerdown',e=>{
      if(e.button!==0)return
      e.preventDefault()
      this.root.focus({preventScroll:true})
    },{signal:this.gestures.signal})
    this.obs=new ResizeObserver(()=>this.resize())
    this.obs.observe(this.zone)
    this.update(game)
    this.resize()
  }
  update(game:Game,events:GameEvent[]=[]){
    if(this.game!==game)this.gestures.cancel()
    this.game=game
    if(!this.root.classList.contains('placing'))this.root.setAttribute('aria-label',tr('Карта острова. Стрелки и Enter для хода.','Island map. Use arrows and Enter to move.'))
    this.buttons.forEach((b,i)=>{
      const tile=game.tiles[i],player=game.players[i-100]
      if(player){
        const pos=xy(game,i)
        b.style.gridColumn=String(pos.x+6.5);b.style.gridRow=String(pos.z+6.5)
      }
      const kind=player?'camp':visibleKind(game,i)
      b.setAttribute('aria-label',coord(i)+' · '+tileName(kind,i))
      b.style.backgroundImage='url("'+tilePic(tile?.spent&&kind==='idol'?'spent':kind,i)+'")'
      const own=tile?.building?.owner??player?.id
      b.style.setProperty('--owner',own===undefined?'transparent':palette[own])
      b.classList.toggle('resolved',!!tile?.spent)
      const bld=tile?.building
      b.innerHTML=(bld?`<span class="ft-building" aria-label="${label(bld.kind)}">${icon(bld.kind,15)}</span>`:'')+
        game.players.flatMap(p=>p.units.filter(u=>u.pos===i).map(u=>`<span class="flat-guy" ${p.id===0?'data-hero="'+u.id+'"':''} style="--team:${palette[p.id]}">${u.wait?'·'+u.wait:p.units.indexOf(u)+1}</span>`)).join('')
    })
    const move=events.find(e=>e.type==='move'&&e.player===0)
    if(move?.tile!==undefined)this.track(move.tile)
  }
  clearHover(){
    this.hovered?.classList.remove('at-pointer')
    this.hovered=undefined
  }
  private hit(p:Point):Hit|null{
    if(this.root.classList.contains('placing')){
      const r=this.root.getBoundingClientRect()
      return coastHit((p.x-r.left)/r.width*12-1,(p.y-r.top)/r.height*12-1)
    }
    const target=document.elementFromPoint(p.x,p.y)
    const button=target?.closest<HTMLElement>('.flat-tile')
    if(!button||!this.root.contains(button))return null
    const unit=target?.closest<HTMLElement>('[data-hero]')
    return {tile:Number(button.dataset.tile),unit:unit?Number(unit.dataset.hero):undefined}
  }
  mark(f:BoardFocus){
    const steps=stepDirections(this.game,f)
    if(this.root.classList.contains('placing')!==!!f.coast){
      this.root.classList.toggle('placing',!!f.coast)
      this.root.setAttribute('aria-label',f.coast?
        tr('Место для лагеря. Меняйте берег стрелками. Enter для высадки.','Campsite. Use arrows to move and Enter to land.'):
        tr('Карта острова. Стрелки и Enter для хода.','Island map. Use arrows and Enter to move.'))
    }
    this.buttons.forEach((b,i)=>{
      b.classList.toggle('shore-cell',!!f.coast&&onShore(i))
      const marker=b.querySelector('.shore-flag')
      if(f.coast&&f.next.includes(i)){
        if(!marker)b.insertAdjacentHTML('beforeend',`<i class="shore-flag">${icon('flag',17)}</i>`)
      }else marker?.remove()
      b.classList.toggle('allowed',f.next.includes(i)&&(!f.peeking||!!f.station))
      b.classList.toggle('landing',!!f.approach&&f.next.includes(i))
      b.classList.toggle('changed',!!f.recent?.includes(i))
      const cue=f.hazards?.[i]
      const prior=b.querySelector('.map-hazard')
      if(prior&&!prior.classList.contains(cue||'absent'))prior.remove()
      if(cue&&!prior?.classList.contains(cue))b.insertAdjacentHTML('beforeend',`<i class="map-hazard ${cue}">${icon(cue,16)}</i>`)
      b.classList.toggle('target',i===f.pointing)
      const chosen=b.querySelector('[data-hero="'+f.selected+'"]')
      b.classList.toggle('sel',!!chosen&&f.active)
      b.querySelector('.flat-guy.chosen')?.classList.remove('chosen')
      if(chosen&&f.active&&!f.station&&!f.peeking)chosen.classList.add('chosen')
      const next=steps.get(i)
      const route=b.querySelector<HTMLElement>('.step-pointer')
      if(!next){route?.remove();return}
      const {dx,dz}=next
      const mark=route??document.createElement('span')
      if(!route){
        mark.className='step-pointer';mark.dataset.to=String(i)
        mark.innerHTML=icon('next',20)+icon('next',20)
        b.append(mark)
      }
      if(f.trail)mark.dataset.step=String(f.next.indexOf(i)+1)
      else delete mark.dataset.step
      mark.style.left=(50-dx*31)+'%'
      mark.style.top=(50-dz*31)+'%'
      mark.style.transform=`translate(-50%,-50%) rotate(${Math.atan2(dz,dx)}rad)`
    })
  }
  point(i:number){
    const box=this.buttons[i].getBoundingClientRect()
    return {x:box.x+box.width/2,y:box.y+box.height/2}
  }
  private applyView(){
    const limit=this.side*(this.zoom-1)*.5
    this.tx=Math.max(-limit,Math.min(limit,this.tx))
    this.ty=Math.max(-limit,Math.min(limit,this.ty))
    this.root.style.transform=`translate(-50%,-50%) translate(${this.tx}px,${this.ty}px) scale(${this.zoom})`
    anchorCaption(this)
  }
  private cameraAt(from:Point,to:Point,scale:number){
    const zoom=Math.max(1,Math.min(2.52,this.zoom*scale))
    this.tx=to.x-this.cx-(from.x-this.cx-this.tx)*zoom/this.zoom
    this.ty=to.y-this.cy-(from.y-this.cy-this.ty)*zoom/this.zoom
    this.zoom=zoom
    this.applyView()
  }
  camera(n:number){
    if(!n){this.zoom=1;this.applyView();return}
    const selected=this.root.querySelector<HTMLElement>('.sel')
    const p=n>0&&selected?this.point(Number(selected.dataset.tile)):{x:this.cx,y:this.cy}
    this.cameraAt(p,p,n>0?1.29:1/1.29)
  }
  track(tile:number,force=false){
    if(this.zoom===1)return
    const p=this.point(tile)
    if(!force&&Math.max(Math.abs(p.x-this.cx),Math.abs(p.y-this.cy))<this.side*.36)return
    this.tx+=this.cx-p.x;this.ty+=this.cy-p.y
    this.applyView()
  }
  resize(){
    const area=this.zone.getBoundingClientRect()
    const size=Math.max(50,Math.min(area.width,area.height))
    this.cx=area.left+area.width/2;this.cy=area.top+area.height/2
    if(this.side){this.tx*=size/this.side;this.ty*=size/this.side}
    this.side=size
    Object.assign(this.root.style,{left:this.cx+'px',top:this.cy+'px',width:size+'px',height:size+'px'})
    this.applyView()
  }
  prefs(){this.update(this.game)}
  suspend(v:boolean){this.paused=v;this.gestures.cancel();this.clearHover()}
  stats(){return {mode:'table',zoom:this.zoom}}
  destroy(){this.obs.disconnect();this.gestures.destroy();this.root.remove()}
}

