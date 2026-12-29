// Distributable static website. Keep every third-party notice and only the active game models.
// fflate ships with our installed Three.js distribution. It runs only in the build tool.
import {zipSync,unzipSync} from 'three/addons/libs/fflate.module.js'
import {tsImport} from 'tsx/esm/api'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {album} from './album.mjs'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const {objects}=await tsImport('../src/render/catalog.ts',import.meta.url)
const {newGame,botAction,step,saveGame,loadGame,visibleKind}=await tsImport('../src/sim/index.ts',import.meta.url)
const active=new Set(objects.map(k=>'models/'+k+'.glb'))
const root='dist',file='Litolurk-web.zip'
// A direct link for trying a wager. Replay public rules from a fixed island,
// never a local player's save. The runtime keeps this tab entirely in memory.
let match=newGame({seed:'flow-17',players:2,difficulty:'normal',faction:'explorers'})
const original=await fs.readFile(path.join(root,'index.html'),'utf8')
for(let n=0;n<550&&match.winner===null;n++){
  const action=botAction(match,match.active===0?'hard':match.difficulty)
  if(match.active===0&&match.players[0].idols===1&&action.type==='move'&&
      visibleKind(match,action.to)==='idol'&&!match.tiles[action.to].spent){
    const data=saveGame(match)
    assert.deepEqual(loadGame(data),match)
    const record=`<script type="application/json" id="playable-example" data-unit="${action.unit}" data-tile="${action.to}">${data.replaceAll('<','\\u003c')}</script>`
    await fs.writeFile(path.join(root,'encounter.html'),original.replace('</head>',()=>record+'</head>'))
    break
  }
  match=step(match,action)
}
const book=await album()
await fs.writeFile(path.join(root,'decks.html'),book.html)
const assets={}
for (const rel of (await fs.readdir(root,{recursive:true})).sort()){
  const key=rel.replaceAll('\\','/')
  const entry=path.join(root,rel)
  if(!(await fs.stat(entry)).isFile())continue
  if(key.endsWith('.glb')&&!active.has(key))continue
  if(key==='models/manifest.json'||key.endsWith('.otf'))continue
  if(!/^[a-zA-Z0-9_./-]+$/.test(key)||key.startsWith('/')||key.includes('..'))throw new Error('Review archive path '+key)
  assets[key]=await fs.readFile(entry)
}
for(const k of ['index.html','encounter.html','decks.html','THIRD-PARTY-NOTICES.txt','fonts/Harlampy-Game.woff2',...active])assert.ok(assets[k]?.length,k)
assert.ok(assets['encounter.html'].toString('utf8').includes('id="playable-example"'))
const html=assets['index.html'].toString('utf8')
for (const [,url] of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g))assert.ok(assets[url],url)
const body=zipSync(assets,{level:7,mtime:new Date(2026,0,1)})
await fs.writeFile(file,body)
const packed=unzipSync(await fs.readFile(file))
assert.deepEqual(Object.keys(packed).sort(),Object.keys(assets).sort())
for(const k of Object.keys(assets))assert.ok(assets[k].equals(packed[k]),'Archive mismatch '+k)
const hash=v=>createHash('sha256').update(v).digest('hex')
const digest={standalone:hash(await fs.readFile('Litolurk.html')),site:hash(body),files:Object.keys(assets).length,activeModels:active.size,bytes:body.length}
await fs.mkdir('qa/release',{recursive:true})
await fs.writeFile('qa/release/package.json',JSON.stringify(digest,null,2))
console.log(file, digest.files+' files, '+(digest.bytes/1048576).toFixed(2)+' MiB, archive verified')

