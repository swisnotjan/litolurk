import {
  Volume2,VolumeX,Settings,BookOpen, BookOpenText, Compass,Play, ArrowLeft, ArrowRight,ArrowUp,ArrowDown,
  ChevronLeft,ChevronRight,ChevronDown, X, Menu, Pause, Sun, Moon, Check, Plus,Minus,
  Tent, TentTree, Hammer, Axe, Pickaxe, Wheat, GraduationCap, Mountain, Map as IslandMap, Flag,
  Sprout,UserRoundPlus, UsersRound, Footprints, Flame, Zap, FastForward,Hourglass, History,
  Info, CircleHelp, Eye, Sparkles, ScrollText, BookMarked, Scroll, Dices, TriangleAlert,
  Trophy, Shield, Heart, Skull, CircleDot, Crosshair, LocateFixed, Maximize,Minimize, ZoomIn,ZoomOut,
  Move, Undo2, LockKeyhole, Rabbit, RotateCcw, RefreshCw, Clock3, HandCoins, WandSparkles,
  ChevronsUp, Gem,HeartPulse,ArrowRightLeft, NotebookPen, Hand, Mouse, MousePointer2,
  Binoculars, Layers, Navigation, Gauge, Waves, MapPinned, Bell, Pencil, List, Languages,
  LogOut, House, Save, Swords, Search, Wind, PackageOpen, FileDown, FileUp, Backpack, Music, Crown,
  AudioLines, CirclePlay, Bird, CircleCheck, PanelRightClose, PanelRightOpen, Trees, type IconNode
} from 'lucide'
import {art, palette} from './assets'
import {escape, tr, prefs} from './state'
import {RESOURCES,type Resources,type Resource} from './sim'
export const glyphs={
  sound:Volume2,mute:VolumeX,settings:Settings,book:BookOpen,read:BookOpenText,compass:Compass,play:Play,
  left:ArrowLeft,right:ArrowRight,up:ArrowUp,down:ArrowDown,prev:ChevronLeft,next:ChevronRight,expand:ChevronDown,
  close:X,menu:Menu,pause:Pause,sun:Sun,moon:Moon,check:Check,plus:Plus,minus:Minus,tent:Tent,camp:TentTree,build:Hammer,
  sawmill:Axe,mine:Pickaxe,farm:Wheat,academy:GraduationCap,mountain:Mountain,map:IslandMap,flag:Flag,leaf:Sprout,
  recruit:UserRoundPlus,units:UsersRound,step:Footprints,flame:Flame,bolt:Zap,fast:FastForward,wait:Hourglass,
  clock:Clock3,history:History,info:Info,help:CircleHelp,eye:Eye,magic:Sparkles,scroll:ScrollText,xp:BookMarked,
  diary:Scroll,dice:Dices,warning:TriangleAlert,trophy:Trophy,shield:Shield,heart:Heart,skull:Skull,dot:CircleDot,
  aim:Crosshair,reset:LocateFixed,full:Maximize,small:Minimize,zoomIn:ZoomIn,zoomOut:ZoomOut,pan:Move,back:Undo2,
  lock:LockKeyhole,quick:Rabbit,restart:RotateCcw,reroll:RefreshCw,trade:HandCoins,spell:WandSparkles,upgrade:ChevronsUp,
  crystal:Gem,heal:HeartPulse,swap:ArrowRightLeft,research:NotebookPen,hand:Hand,mouse:Mouse,click:MousePointer2,
  explore:Binoculars,tiles:Layers,point:Navigation,speed:Gauge,waves:Waves,place:MapPinned,bell:Bell,pen:Pencil,
  list:List,lang:Languages,leave:LogOut,home:House,save:Save,battle:Swords,inspect:Search,wind:Wind,
  cache:PackageOpen,load:FileUp,download:FileDown,bag:Backpack,music:Music,crown:Crown,volume:AudioLines,
  resume:CirclePlay,bird:Bird,ok:CircleCheck,fold:PanelRightClose,unfold:PanelRightOpen,trees:Trees,
  explorers:Compass,merchants:HandCoins,warriors:Swords,builders:Hammer
}
export type Glyph=keyof typeof glyphs
const paths=new Map<IconNode,string>()
export function icon(name:Glyph, size=22,cls=''){
  const nodes=glyphs[name]
  if(!nodes) return ''
  let shape=paths.get(nodes)
  if(!shape){
    shape=nodes.map(([tag,props])=>`<${tag} ${Object.entries(props).map(([k,v])=>`${k}="${v}"`).join(' ')}/>`).join('')
    paths.set(nodes,shape)
  }
  return `<svg aria-hidden="true" class="i ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`
}
export function picture(name:string,cls='pic',alt=''){
  return `<img draggable="false" class="${cls}" src="${art(name)}" alt="${escape(alt)}">`
}
export function logo(){
  return picture(prefs.language==='ru'?'logo':'logo-en','wordmark',tr('Литолурк','Litolurk'))
}
export const avatar=(id:number,cls='')=>`<span class="avatar av${id} ${cls}" style="--team:${palette[id]}" aria-hidden="true"><i></i></span>`
export function title(label:string){
  return ` aria-label="${escape(label)}" data-tip="${escape(label)}"`
}
export function btn(act:string,name:string,glyph?:Glyph,cls='',attrs=''){
  return `<button type="button" class="btn ${cls}" data-act="${act}" ${attrs}>${glyph?icon(glyph):''}<span>${name}</span></button>`
}
export function ib(act:string,name:string,glyph:Glyph,cls='',sz=21,extra=''){
  return `<button type="button" class="ib ${cls}" data-act="${act}"${title(name)} ${extra}>${icon(glyph,sz)}</button>`
}
export const orn=(c='')=>`<span class="orn ${c}" aria-hidden="true"><i></i><b></b><i></i></span>`
export function toggle(label:string,act:string,checked:boolean,info?:string){
  return `<button type="button" data-act="${act}" class="toggle" role="switch" aria-checked="${checked}"><span>${label}${info?`<small>${info}</small>`:''}</span><i></i></button>`
}
export function choice(active:boolean,act:string,label:string,add='',attrs=''){
  return `<button class="choice ${add}" data-act="${act}" aria-pressed="${active}" ${attrs}>${label}</button>`
}
export function die(n:number,delay=0){
  // Opposite faces add up to seven. The front is exactly the value the engine rolled.
  const [right,top]=[[2,3],[6,3],[2,6],[2,1],[1,3],[5,3]][n-1]
  const faces=[n,right,7-n,7-right,top,7-top]
  return `<span class="die" style="--delay:${delay}ms" role="img" aria-label="${n}"><span class="cube">${faces.map(v=>picture('die-'+v,'die-face')).join('')}</span></span>`
}
export const printCost=(r:Resources,avail?:Resources,showZero=false)=>`<span class="res-inline">${RESOURCES.filter(k=>r[k]||showZero).map(k=>res(k,r[k],avail && r[k]>avail[k])).join('')}</span>`
export const res=(k:Resource,n:string|number,bad=false)=>`<span class="res ${bad?'lack':''}">${picture(k,'res-pic',tr(({food:'Еда',ore:'Ископаемые',wood:'Дерево'})[k],k))}${n}</span>`
export function dialog(body:string,label:string,cls='',closeAct='close'){
  return `<div class="veil ${cls}" data-dismiss="${closeAct}"><section class="panel" role="dialog" aria-modal="true" aria-label="${escape(label)}">
    ${closeAct?ib(closeAct,tr('Закрыть','Close'),'close','dismiss',22):''}${body}</section></div>`
}
export function heading(name:string,glyph?:Glyph,subtitle?:string){
  return `<header class="dialog-h">${glyph?icon(glyph,27):''}<h2>${name}</h2>${subtitle?`<small>${subtitle}</small>`:''}</header>`
}

