import {type Card, BLESSING_COUNTS} from './sim'
import {art} from './assets'
import {pinButton} from './dock'
import {escape} from './state'
import {label} from './text'
import {picture} from './ui'

/** Face positions in the three six-print paintings. This is purely artwork.
 * No shuffled deck, seed or future reward is passed to the renderer. */
const prints:Record<Card|'cache',readonly [string,number]>={
  diary:['a',0],welcome:['a',1],favor:['a',2],mischief:['a',3],patience:['a',4],invention:['a',5],
  composition:['b',0],devotion:['b',1],dream:['b',2],arrival:['b',3],duplicity:['b',4],cache:['b',5],
  blight:['c',0],corrosion:['c',1],distortion:['c',2],banishment:['c',3],detachment:['c',4],gravity:['c',5]
}
const stock=['card-backs','card-stock','cards-a','cards-b','cards-c']
let prepared=false
/** Let the cover and board load first. Predecode both decks at low priority,
 * so even a short connection never has to block the actual game. */
export function prepareCards(){
  if(prepared)return
  prepared=true
  for(const name of stock){
    const sheet=new Image()
    sheet.fetchPriority='low'
    sheet.src=art(name,'webp')
    void sheet.decode().catch(()=>{prepared=false})
  }
}
export function illustration(card:Card|'cache'){
  const [sheet,index]=prints[card]
  const x=index%3,y=Math.floor(index/3)
  return `<span class="card-print" aria-hidden="true"><i>
    <img alt="" draggable="false" src="${art('cards-'+sheet,'webp')}" style="left:${-x*100}%;top:${-y*100}%">
    </i></span>`
}
export function cardBack(type:'blessing'|'decay'){
  return `<i class="card-back ${type}" aria-hidden="true">${picture(type,'seal')}</i>`
}
export function playingCard(card:Card,badge:string,content:string,footer:string){
  const good=card in BLESSING_COUNTS
  const name=label(card)
  return `<div class="veil dock encounter playing-card ${good?'blessed':'faded'}" data-card="${card}">
    <section class="panel" role="dialog" aria-label="${escape(name)}">
      ${illustration(card)}
      <header class="dock-bar" tabindex="-1">
        <small class="card-origin">${picture(good?'blessing':'decay','gem')}${badge}</small>
        <h2>${name}</h2>${pinButton()}
      </header>
      <div class="shore scrollable">${content}</div>
      ${footer?`<div class="foot-actions">${footer}</div>`:''}
    </section>
  </div>`
}
