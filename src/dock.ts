import {type Action, type Game, RESOURCES, cap, visibleKind, idolChance, type Resource} from './sim'
import {forecast,possibleRifts,hazardAt} from './forecast'
import {tileName,label,apLabel,xpLabel} from './text'
import {tr,escape,signed,coord} from './state'
import {btn,ib,icon,picture,res,type Glyph} from './ui'
import {tilePic} from './assets'

/** These views share the map. Only a separate interrupt (such as Pause)
 * takes modal focus and makes the rest of the app inert. */
export const dockViews=new Set(['supply','camp','build','free','research','spell','inspect','risk','encounter','throw','journal','scoreboard','end','deck'])
export const isDock=(name?:string)=>!!name&&dockViews.has(name)
export const pinButton=()=>ib('fold',tr('Свернуть и осмотреть поле','Collapse to inspect the board'),'fold','fold-panel',20)
let watchPanel:ResizeObserver|undefined
export function freeDock(root:HTMLElement){
  watchPanel?.disconnect()
  watchPanel=undefined
  root.style.removeProperty('--occupied')
}
export function dock(title:string,glyph:Glyph|string,body:string,cls:string,close='close',footer='',overline=''){
  return `<div class="veil dock ${cls}"><section class="panel" role="dialog" aria-label="${escape(title)}">
    <header class="dock-bar" tabindex="-1">
      ${glyph.startsWith('<')?glyph:icon(glyph as Glyph,25)}
      <div>${overline?`<small>${overline}</small>`:''}<h2>${title}</h2></div>
      ${pinButton()}${close?ib(close,tr('Закрыть','Close'),'close','dismiss',21):''}
    </header>
    <div class="shore scrollable">${body}</div>
    ${footer?`<div class="foot-actions">${footer}</div>`:''}
   </section></div>`
}
export function attachDock(overlay:HTMLElement,g:Game,folded:boolean,view:string,staged=false){
  const veil=overlay.querySelector<HTMLElement>('.veil')!,panel=veil.querySelector<HTMLElement>('.panel')!
  const title=panel.getAttribute('aria-label')||tr('Выбор','Your choice')
  if(!veil.classList.contains('dock')){
    // Adapt the field guide's standard card layout to the same map-side header.
    const close=panel.querySelector<HTMLElement>(':scope > .dismiss')
    const heading=panel.querySelector<HTMLElement>(':scope > .dialog-h')
    const glyph=heading?.querySelector('svg')?.outerHTML||icon(view==='inspect'?'inspect':'compass',22)
    const label=heading?.querySelector('h2')?.innerHTML||escape(title)
    const bar=document.createElement('header')
    bar.className='dock-bar';bar.tabIndex=-1
    bar.innerHTML=glyph+'<div><h2>'+label+'</h2></div>'+pinButton()
    if(close)bar.appendChild(close)
    heading?.remove()
    panel.prepend(bar)
    const scroll=panel.querySelector<HTMLElement>(':scope > .scrollable')
    if(scroll)scroll.classList.add('shore')
    else{
      const wrapper=document.createElement('div')
      wrapper.className='shore scrollable'
      for(const node of [...panel.children])if(node!==bar)wrapper.append(node)
      panel.append(wrapper)
    }
    veil.classList.add('dock')
    panel.removeAttribute('aria-modal')
    veil.removeAttribute('data-dismiss')
  }
  panel.inert=folded
  if(!folded){
    const root=overlay.parentElement!
    // Fit to the rendered sheet rather than its maximum height. Tiny cards
    // should leave all the remaining height to the island in portrait.
    const isPrint=veil.classList.contains('playing-card')
    let width=0,height=0
    const measure=()=>{
      if(isPrint&&(root.clientWidth!==width||root.clientHeight!==height)){
        width=root.clientWidth;height=root.clientHeight
        // Measured text, not a list of device models, decides when the
        // artwork moves beside the title to leave more room for choices.
        const body=panel.querySelector<HTMLElement>('.shore')!
        veil.classList.remove('mini')
        veil.classList.toggle('mini',body.scrollHeight>body.clientHeight+1)
      }
      const footSpace=isPrint&&matchMedia('(max-aspect-ratio:1/1)').matches?Math.max(0,parseFloat(getComputedStyle(veil).bottom)||0):0
      root.style.setProperty('--occupied',Math.ceil(panel.offsetHeight+footSpace)+'px')
    }
    measure()
    watchPanel=new ResizeObserver(measure)
    watchPanel.observe(panel)
    if(isPrint)watchPanel.observe(root)
  }
  const p=g.players[0],stock=p.resources
  const score=`<span class="dock-xp">${picture('xp','pic',label('xp'))}${p.xp}<small>/20</small> ${picture('idol-2','idol-pic',label('idol'))}<span data-idols>${p.idols}</span><small>/3</small></span>`
  const before=RESOURCES.map(k=>`<span data-stock="${k}">${picture(k,'pic',label(k))}<b>${stock[k]}</b><small>/${cap(p)}</small></span>`).join('')
  const act=g.active===0&&g.winner===null?`<span class="dock-ap" aria-label="${g.actions} ${apLabel(g.actions)}">${icon('bolt',16)}<b>${g.actions}</b></span>`:''
  const hideScores=view==='scoreboard'||staged
  const allowStock=view!=='supply'&&!staged
  overlay.insertAdjacentHTML('beforeend',`<aside class="map-strip">
    <div class="map-counts hud-plate">
    <button class="dock-stock" data-act="supply" aria-label="${tr('Запасы и добыча','Supplies')}" ${allowStock?'':'disabled'}>${before}</button>
    ${act}
    <button class="dock-goal" data-act="scoreboard" aria-label="${tr('Счёт и цели','Score and goals')}" ${hideScores?'disabled':''}>${score}</button>
    </div>
    ${ib('pause',tr('Меню','Menu'),'menu','glass map-pause',20)}
    </aside>
    ${folded?btn('fold',escape(title),'unfold','restore-dock gold'):''}`)
}
export function atTile(g:Game,i:number){
  const kind=i>=100?'camp':visibleKind(g,i)
  return `<span class="site-icon"><img src="${tilePic(kind,i)}" alt=""></span>`
}
export function previewDelta(g:Game,a:Action,includeMain=true){
  const now=g.players[0].resources
  const after=forecast(g,a)
  return RESOURCES.filter(k=>now[k]!==after.stock[k]&&(includeMain||a.type!=='resource'||k!==a.resource)).map(k=>
    `<span class="stock-change ${now[k]>after.stock[k]?'minus':'plus'}">${picture(k,'res-pic',label(k))}${now[k]}${icon('right',14)}${after.stock[k]}</span>`).join('')
}
export function incomeChange(g:Game,a:Action){
  const before=forecast(g),after=forecast(g,a)
  return RESOURCES.filter(k=>before.gross[k]!==after.gross[k]).map(k=>
    `<span class="rate-change ${after.gross[k]<before.gross[k]?'minus':'plus'}">${picture(k,'res-pic',label(k))}+${before.gross[k]} ${icon('right',14)} +${after.gross[k]}</span>`).join('')
}
export function stepTip(g:Game,a:Extract<Action,{type:'move'}>,steps=1){
  const i=a.to,p=g.players[0],u=p.units.find(u=>u.id===a.unit)!
  const kind=i>=100?'camp':visibleKind(g,i)
  const risk=kind==='idol'&&!g.tiles[i].spent
  const changes=u.wait?'':incomeChange(g,a)
  const cost=risk?previewDelta(g,a):''
  const hidden=kind?0:possibleRifts(g,i)
  const cue=hazardAt(g,i)
  const alert=u.wait?tr('Уход вызовет распад','Leaving triggers decay'):risk?cue==='skull'?tr('Гибель без броска','Death without a roll'):
    tr('Победа','Win')+' · '+Math.round(idolChance(p)*100)+'%':cue==='skull'?tr('1–3 · гибель','1–3 · explorer lost'):
    hidden&&p.units.length===1?tr('Возможен разлом · 1–3 выбывание','Possible rift · 1–3 eliminates you'):''
  return `<div class="walk-info">
   <div>${atTile(g,i)}<b>${kind?tileName(kind,i):tr('Открыть','Explore')} ${i<100?coord(i):''}</b><span>${icon('bolt',15)}−${steps}</span></div>
   ${alert?`<small>${icon(u.wait?'wait':cue||'warning',16)} ${alert}</small>`:''}
   ${changes?`<div><small>${tr('Добыча','Production')}</small>${changes}</div>`:''}
   ${cost?`<div>${cost}</div>`:''}</div>`
}
/** Show only known changes. Never paint a hidden kind, card or die. */
export function highlightForecast(g:Game,action:Action|null,steps=1){
  const root=document.getElementById('stage')!
  const after=action?forecast(g,action):null,before=after?forecast(g):null
  for(const el of root.querySelectorAll<HTMLElement>('.map-strip [data-stock], .identity [data-stock]')){
    const k=el.dataset.stock as Resource
    const n=after&&before?after.stock[k]-before.stock[k]:0
    const rate=after&&before?after.gross[k]-before.gross[k]:0
    // The top strip is storage. The production rate is already shown on
    // the building, site or explorer that changes it. Adding it to the price
    // would imply an immediate deposit and obscure the cost on small screens.
    const storage=el.closest('.dock-stock')
    const delta=storage?n:n||rate
    el.classList.toggle('preview-drop',delta<0)
    el.classList.toggle('preview-take',delta>0)
    if(storage&&n)el.dataset.change=signed(n)
    else delete el.dataset.change
  }
  const drop=action?.type==='move'?steps:Math.max(0,after&&before?before.ap-after.ap:0)
  for(const [j,c] of root.querySelectorAll('.crystals i.on').entries())c.classList.toggle('cost',j>=g.actions-drop&&drop>0)
}

