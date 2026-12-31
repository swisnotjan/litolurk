import type { Difficulty, Faction, Side } from './sim'
export type Language='ru'|'en'
export interface Prefs{
  language: Language
  music:number
  sounds:number
  ambience:number
  muted:boolean
  motion:boolean
  quickRolls:boolean
  quality:'auto'|'high'|'low'
  speed:1|2|4
  tips:boolean
  confirmEnd:boolean
}
export interface Setup {
  players:2|3|4
  difficulty:Difficulty
  side:Side
  offset:number
  faction:Faction|null
  seed:string
}
// A playable example ships with an embedded save. Its moves and settings stay
// in this document, even in browsers that share storage between local files.
export const example=typeof document==='undefined'?null:document.getElementById?.('playable-example')??null
const scratch=example?new Map<string,string>():null
export function read(key:string):string|null {
  if(scratch)return scratch.get(key)??null
  try{return localStorage.getItem('litolurk.'+key)}catch{return null}
}
export function write(key:string, value:string|null){
  if(scratch){
    if(value===null)scratch.delete(key)
    else scratch.set(key,value)
    return true
  }
  try{if(value===null)localStorage.removeItem('litolurk.'+key);else localStorage.setItem('litolurk.'+key,value);return true}catch{return false}
}
// Older versions or a partial storage write may leave just one field invalid.
// Validate each field before using it in a control, audio gain, or game option.
function stored(key:string):Record<string,unknown>{
  try{
    const raw=JSON.parse(read(key)||'{}')
    if(raw&&typeof raw==='object'&&!Array.isArray(raw))return raw
  }catch{}
  return {}
}
function pick<const T extends readonly unknown[]>(v:unknown,valid:T):T[number]{
  return valid.includes(v)?v:valid[0]
}
const bool=(v:unknown,initial:boolean)=>typeof v==='boolean'?v:initial
const inRange=(v:unknown,limit:number,initial:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=limit?v:initial
const p=stored('prefs'),s=stored('setup')
// Only introductory hints fade away. Tactical warnings stay available in
// every match. Keep the change in memory even if storage is unavailable.
export let familiar=read('familiar')==='1'
export function knowBasics(known=true){
  if(known===familiar)return
  familiar=known
  write('familiar',known?'1':null)
}
export const prefs:Prefs={
  language:pick(p.language,['ru','en']),
  music:inRange(p.music,100,55),sounds:inRange(p.sounds,100,72),ambience:inRange(p.ambience,100,43),
  muted:bool(p.muted,false),motion:bool(p.motion,!matchMedia('(prefers-reduced-motion: reduce)').matches),
  quality:pick(p.quality,['auto','high','low']),speed:pick(p.speed,[1,2,4]),
  quickRolls:bool(p.quickRolls,false),
  tips:bool(p.tips,true),confirmEnd:bool(p.confirmEnd,true)
}
export const setup:Setup={
  players:pick(s.players,[2,3,4]),difficulty:pick(s.difficulty,['normal','easy','hard']),
  side:pick(s.side,['south','west','north','east']),offset:inRange(s.offset,9,4),
  faction:pick(s.faction,['explorers','merchants','warriors','builders',null]),seed:''
}
export const remember=()=>{write('prefs',JSON.stringify(prefs));write('setup',JSON.stringify({...setup,seed:''}))}
export function tr(ru:string,en:string){return prefs.language==='ru'?ru:en}
export function escape(text:unknown){
  return String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
}
export function signed(n:number){return (n>0?'+':'')+String(n).replace('-','−')}
export function coord(i:number){return i>=100?tr('Лагерь','Camp'):String.fromCharCode(65+i%10)+(Math.floor(i/10)+1)}
export const names=(id:number)=>[tr('Вы','You'),tr('Мира','Mira'),tr('Рун','Rune'),tr('Олаф','Olaf')][id] || ''
export const byId=(id:string)=>document.getElementById(id)!

