import type {Surface, BoardFocus,BoardActions,Hit} from './types'
import {xy} from './types'
import {visibleKind,type Game} from '../sim'
import {coord, tr, byId} from '../state'
import {label, tileName} from '../text'
import {palette,tilePic} from '../assets'
import {icon} from '../ui'
import {anchorCaption} from './anchor'
/** Full rules and all interactions remain available when a browser has no usable WebGL. */
export class Table implements Surface{
  readonly mode='table' as const
  private root=document.createElement('div')
  private buttons:HTMLButtonElement[]=[]
  private hold=0
  private paused=false
  private obs:ResizeObserver
  private zone=byId('map-zone')
  constructor(readonly node:HTMLElement,private game:Game,readonly cb:BoardActions){
    this.root.className='map-cells'
    node.replaceChildren(this.root)
    for(let i=0;i<100+game.players.length;i++){
      const b=document.createElement('button')
      this.buttons.push(b)
      b.dataset.tile=String(i)
      const pos=xy(game,i)
      b.style.gridColumn=String(pos.x+6.5);b.style.gridRow=String(pos.z+6.5)
      b.className='flat-tile';b.tabIndex=-1
      let long=false
      const hit=(e:Event):Hit=>{
        const pick=(e.target as Element)?.closest<HTMLElement>('[data-hero]')
        return {tile:i,unit:pick?Number(pick.dataset.hero):undefined}
      }
      b.addEventListener('pointerdown',e=>{
        long=false
        if(e.pointerType==='touch')this.hold=window.setTimeout(()=>{long=true;this.cb.hit(hit(e),true)},480)
      })
      b.addEventListener('click',e=>{if(!long&&!this.paused)this.cb.hit(hit(e))})
      b.addEventListener('contextmenu',e=>{e.preventDefault();if(!long)this.cb.hit(hit(e),true)})
      b.addEventListener('pointerup',()=>clearTimeout(this.hold))
      b.addEventListener('pointercancel',()=>clearTimeout(this.hold))
      b.addEventListener('pointerleave',()=>{clearTimeout(this.hold);this.cb.leave()})
      b.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')this.cb.hover(hit(e),e.clientX,e.clientY)})
      this.root.append(b)
    }
    byId('marks').replaceChildren()
    this.obs=new ResizeObserver(()=>this.resize())
    this.obs.observe(this.zone)
    this.update(game)
    this.resize()
  }
  update(game:Game){
    this.game=game
    this.buttons.forEach((b,i)=>{
      const tile=game.tiles[i],player=game.players[i-100]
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
  }
  mark(f:BoardFocus){
    this.buttons.forEach((b,i)=>{
      b.classList.toggle('allowed',f.next.includes(i)&&(!f.peeking||!!f.station))
      b.classList.toggle('landing',!!f.approach&&f.next.includes(i))
      b.classList.toggle('changed',!!f.recent?.includes(i))
      const cue=f.hazards?.[i]
      const prior=b.querySelector('.map-hazard')
      if(prior&&!prior.classList.contains(cue||'absent'))prior.remove()
      if(cue&&!prior?.classList.contains(cue))b.insertAdjacentHTML('beforeend',`<i class="map-hazard ${cue}">${icon(cue,16)}</i>`)
      b.classList.toggle('target',i===f.pointing)
      b.classList.toggle('sel',!!b.querySelector('[data-hero="'+f.selected+'"]')&&f.active)
    })
  }
  point(i:number){
    const box=this.buttons[i].getBoundingClientRect()
    return {x:box.x+box.width/2,y:box.y+box.height/2}
  }
  camera(){}
  track(){}
  resize(){
    const area=this.zone.getBoundingClientRect()
    const size=Math.max(50,Math.min(area.width,area.height))
    Object.assign(this.root.style,{left:(area.left+area.width/2)+'px',top:(area.top+area.height/2)+'px',width:size+'px',height:size+'px',transform:'translate(-50%,-50%)'})
    anchorCaption(this)
  }
  prefs(){this.update(this.game)}
  suspend(v:boolean){this.paused=v}
  stats(){return {mode:'table'}}
  destroy(){this.obs.disconnect();clearTimeout(this.hold);this.root.remove()}
}

