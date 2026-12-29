declare global {
  interface Window { __files?:Record<string,[string,string]> }
}

const cache = new Map<string,string>()
export function asset(path:string):string {
  const prior = cache.get(path)
  if (prior) return prior
  const pack = window.__files
  // CSS variables can be resolved relative to the bundled stylesheet in assets/.
  // Anchor them to the document, including deployments under a nested URL.
  if (!pack) return new URL(path,document.baseURI).href
  const entry=pack[path]
  if (!entry) throw Error('Missing local asset '+path)
  const [type,raw]=entry
  const binary=atob(raw)
  const bytes=new Uint8Array(binary.length)
  for(let i=0;i<bytes.length;i++) bytes[i]=binary.charCodeAt(i)
  const url=URL.createObjectURL(new Blob([bytes],{type}))
  cache.set(path,url)
  delete pack[path]
  return url
}

export function art(id:string, ext='svg'){return asset('art/'+id+'.'+ext)}
export function installArt(){
  const css = document.createElement('style')
  css.textContent=`@font-face{font-family:Harlampy;src:url("${asset('fonts/Harlampy-Game.woff2')}") format('woff2');font-style:normal;font-weight:400;font-display:swap;}`
  document.head.append(css)
  const icon = document.createElement('link')
  icon.rel='icon'
  icon.href=art('idol-2')
  document.head.append(icon)
  const root=document.documentElement
  for (const id of ['cover','faces','sea','slate','card-backs','card-stock']) root.style.setProperty('--'+id,'url("'+art(id,'webp')+'")')
  const cover=new Image()
  cover.src=art('cover','webp')
  return Promise.allSettled([document.fonts.load('22px Harlampy'), cover.decode()])
}

export const palette=['#ff6638','#469bff','#32d09b','#c77cff']
export const darks=['#a4351a','#1854a2','#12604c','#713795']
export function tilePic(kind:string | null, i=0){
  if (!kind || kind==='unknown') return art('slate','webp')
  const tiles:Record<string,number>={camp:273,empty:220+(i*7+Math.floor(i/10)*5)%6, obstacle:112,food:127,ore:126,wood:128,lightning:152,cache:153,
    spirit:[227,226,212,228][i%4],idol:236+Math.max(0,[33,36,63,66].indexOf(i)),village:114,ruins:115,
    magic:111,fertility:151,rift:116,altar:198,burial:219,spent:265,coast:113}
  return art('tile-'+(tiles[kind]??274))
}
