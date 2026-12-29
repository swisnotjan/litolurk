import {type Action, type Game,type Resource,RESOURCES,legalActions} from './sim'
import {tr} from './state'
import {label} from './text'
import {btn,choice,icon,picture} from './ui'

type Route=Extract<Action,{type:'convert'}>
type Entry={a:Route,i:number}
function routes(options:Action[]){
  const entries:Entry[]=[]
  options.forEach((a,i)=>{if(a.type==='convert')entries.push({a,i})})
  return entries
}
function pair(entries:Entry[],from:Resource,to:Resource){
  return entries.filter(({a})=>a.from===from&&a.to===to)
}
/** Resolve the gesture to an existing action. No UI rule duplicates the
 * engine's cap, available supplies or the card/spell limit. */
export function tradeSelection(options:Action[],index:number,side:'give'|'take',key:Resource){
  const entries=routes(options)
  const current=(entries.find(e=>e.i===index)??entries[0])?.a
  if(!current)return index
  const from=side==='give'?key:current.from
  const to=side==='take'?key:current.to
  // Picking the present target as source tries the reverse trade first.
  let list=pair(entries,from,to)
  if(side==='give'&&!list.length){
    const target=entries.find(e=>e.a.from===from&&e.a.to===current.from)
      ??entries.find(e=>e.a.from===from)
    if(target)list=pair(entries,from,target.a.to)
  }
  return (list.find(e=>e.a.amount===current.amount)??list.at(-1))?.i??index
}
const progress=(amount:number,max:number)=>max===1?'100%':(amount-1)*100/(max-1)+'%'
export function tradePicker(g:Game,options:Action[],index:number){
  const entries=routes(options)
  if(!entries.length)return
  const {a,i}=entries.find(e=>e.i===index)??entries[0]
  const max=pair(entries,a.from,a.to).length
  const stocks=g.players[0].resources
  const row=(give:boolean)=>{
    const name=give?tr('Отдать','Give'):tr('Взять','Take')
    const k=give?a.from:a.to
    const buttons=RESOURCES.map(r=>{
      const enabled=entries.some(e=>give?e.a.from===r:e.a.from===a.from&&e.a.to===r)
      return choice(k===r,(give?'give-':'take-')+r,picture(r,'pic',label(r)),'',
        `aria-label="${name} · ${label(r)}" ${enabled?'':'disabled'}`)
    })
    return `<div class="trade-line"><b>${name}</b>
      <div class="trade-res" role="group" aria-label="${name}">${buttons.join('')}</div>
      <span class="trade-delta">${stocks[k]}${icon('right',14)}<strong>${stocks[k]+(give?-1:1)*a.amount}</strong></span></div>`
  }
  const pass=options.findIndex(o=>o.type==='pass')
  const body=`<div class="trade-picker">${row(true)}${row(false)}
    <div class="trade-amount"><input type="range" min="1" max="${max}" value="${a.amount}"
      id="trade-count" aria-label="${tr('Количество для обмена','Quantity to trade')}"
      style="--pct:${progress(a.amount,max)}" ${max===1?'disabled':''}>
      <output for="trade-count">${a.amount} / ${max}</output></div></div>`
  const foot=(pass>=0?btn('apply-'+pass,tr('Пропустить','Pass'),undefined,'trade-pass low'):'')+
    btn('apply-'+i,tr('Обменять','Exchange'),'swap','confirm-trade gold')
  return {body,foot}
}
/** Update the receipt in place so dragging never destroys pointer capture. */
export function changeTradeAmount(g:Game,index:number,slider:HTMLInputElement){
  const panel=slider.closest<HTMLElement>('.panel')
  if(!panel||!g.pending)return index
  const entries=routes(legalActions(g))
  const current=entries.find(e=>e.i===index)??entries[0]
  if(!current)return index
  const {from,to}=current.a
  const selected=pair(entries,from,to).find(e=>e.a.amount===slider.valueAsNumber)
  if(!selected)return index
  const amount=selected.a.amount
  const stock=g.players[0].resources
  const [give,take]=panel.querySelectorAll<HTMLElement>('.trade-delta strong')
  give.textContent=String(stock[from]-amount)
  take.textContent=String(stock[to]+amount)
  slider.style.setProperty('--pct',progress(amount,Number(slider.max)))
  panel.querySelector<HTMLOutputElement>('.trade-amount output')!.value=amount+' / '+slider.max
  panel.querySelector<HTMLElement>('.confirm-trade')!.dataset.act='apply-'+selected.i
  return selected.i
}
