// Build both editions from the labels, print positions and card supply used
// in the game. The web edition reuses the site's files and needs no storage.
import {register} from 'tsx/esm/api'
import {createHash} from 'node:crypto'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')

async function readDecks(){
 const unregister=register()
 const decks=[]
 // The asset resolver only needs a document base. Keep this isolated to
 // the Node build process and leave the browser entry point unchanged.
 const restore=['matchMedia','window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)])
 try{
  globalThis.matchMedia=()=>({matches:false})
  const {label,cardRule,flavor}=await import('../src/text.ts')
  const {prefs}=await import('../src/state.ts')
  const {BLESSING_COUNTS,DECAY_COUNTS}=await import('../src/sim/index.ts')
  globalThis.window={}
  globalThis.document={baseURI:'https://archive.invalid/'}
  const {illustration}=await import('../src/cards.ts')
  for(const [id,counts] of Object.entries({blessing:BLESSING_COUNTS,decay:DECAY_COUNTS})){
   const cards=Object.entries(counts).map(([code,n])=>{
    const [,sheet,left,top]=illustration(code).match(/art\/(cards-[abc])\.webp" style="left:(-?\d+)%;top:(-?\d+)%"/)
    const card={code,n,sheet,left:+left,top:+top}
    for(const lang of ['ru','en']){
     prefs.language=lang
     const words=[label(code),cardRule(code),flavor(code)]
     assert.ok(words.every(w=>!!w&&!/[<>]/.test(w)))
     card[lang]=words
    }
    return card
   })
   prefs.language='ru'
   const ru=label(id)
   prefs.language='en'
   const en=label(id)
   decks.push({id,cards,ru,en,total:cards.reduce((sum,c)=>sum+c.n,0)})
  }
  return decks
 }finally{
  for(const [key,d] of restore){
   if(d)Object.defineProperty(globalThis,key,d)
   else delete globalThis[key]
  }
  unregister()
 }
}

export async function album(inline=false){
 const decks=await readDecks()
 const all=decks.flatMap(d=>d.cards)
 assert.equal(all.length,17)
 assert.equal(new Set(all.map(c=>[c.sheet,c.left,c.top].join('/'))).size,17)
 assert.deepEqual(decks.map(d=>d.total),[22,29])
 const sources={}
 const media=async(key,filename,mime)=>{
  const bytes=await fs.readFile('public/'+filename)
  assert.ok((await fs.readFile('dist/'+filename)).equals(bytes))
  sources[key]=hash(bytes)
  if(!inline)return './'+filename
  return 'data:'+mime+';base64,'+bytes.toString('base64')
 }
 const images={}
 for(const key of ['card-stock','card-backs','cards-a','cards-b','cards-c','sea'])images[key]=await media(key,'art/'+key+'.webp','image/webp')
 for(const key of ['blessing','decay','logo','logo-en'])images[key]=await media(key,'art/'+key+'.svg','image/svg+xml')
 const font=await media('font','fonts/Harlampy-Game.woff2','font/woff2')
 const html=(await fs.readFile('tools/decks.tpl.html','utf8')).replace('@@FONT@@',font).replace('@@DATA@@',()=>JSON.stringify({decks,images}))
 assert.doesNotMatch(html,/https?:\/\//)
 return {html,assets:sources,cards:all.length,copies:decks.map(d=>d.total),languages:['ru','en']}
}
