import {type Action, type Game,type Resource,RESOURCES,legalActions,cap} from './sim'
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
const tradeLabel=(amount:number)=>tr('Обменять ','Exchange ')+amount
export function tradePicker(g:Game,options:Action[],index:number){
  const entries=routes(options)
  if(!entries.length)return
  const {a,i}=entries.find(e=>e.i===index)??entries[0]
  const max=pair(entries,a.from,a.to).length
  const stocks=g.players[0].resources,limit=cap(g.players[0])
  const row=(give:boolean)=>{
    const name=give?tr('Отдать','Give'):tr('Взять','Take')
    const k=give?a.from:a.to
    const buttons=RESOURCES.map(r=>{
      const enabled=entries.some(e=>give?e.a.from===r:e.a.from===a.from&&e.a.to===r)
      return choice(k===r,(give?'give-':'take-')+r,picture(r,'pic',label(r)),'',
        `aria-label="${name} · ${label(r)} · ${stocks[r]}/${limit}" ${enabled?'':'disabled'}`)
    })
    return `<div class="trade-line"><b>${name}</b>
      <div class="trade-res" role="group" aria-label="${name}">${buttons.join('')}</div>
      <span class="trade-delta">${stocks[k]}${icon('right',14)}<strong>${stocks[k]+(give?-1:1)*a.amount}</strong></span></div>`
  }
  const pass=options.findIndex(o=>o.type==='pass')
  // Keep the rows in place when changing the pair temporarily fixes the
  // quantity at one. If every pair is fixed, omit the entire slider row.
  const flexible=entries.some(e=>e.a.amount>1)
  const fixed=stocks[a.from]===1?tr('В запасе только 1','Only 1 available'):tr('Поместится только 1','Room for only 1')
  const body=`<div class="trade-picker">${row(true)}${row(false)}
    <div class="trade-amount" ${flexible?'':'hidden'}><input type="range" min="1" max="${max}" value="${a.amount}"
      id="trade-count" aria-label="${tr('Количество для обмена','Quantity to trade')}"
      style="--pct:${progress(a.amount,max)}" ${max===1?'hidden disabled':''}>
      ${max===1?`<small>${fixed}</small>`:`<output for="trade-count">${a.amount} / ${max}</output>`}</div></div>`
  const foot=(pass>=0?btn('apply-'+pass,tr('Пропустить','Pass'),undefined,'trade-pass low'):'')+
    btn('apply-'+i,tradeLabel(a.amount),'swap','confirm-trade gold')
  return {body,foot}
}
/** Update the receipt in place so dragging never destroys pointer capture. */
export function changeTradeAmount(g:Game,index:number,slider:HTMLInputElement){
  const panel=slider.closest<HTMLElement>('.panel')
  if(!panel||!g.pending||slider.disabled)return index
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
  const confirm=panel.querySelector<HTMLButtonElement>('.confirm-trade')!
  confirm.dataset.act='apply-'+selected.i
  confirm.querySelector('span')!.textContent=tradeLabel(amount)
  return selected.i
}
