import fs from 'node:fs'
import path from 'node:path'
import {tsImport} from 'tsx/esm/api'
const {objects}=await tsImport('../src/render/catalog.ts',import.meta.url)
const active=new Set(objects.map(k=>k+'.glb'))
for(const name of active)if(!fs.existsSync('dist/models/'+name))throw Error('Missing model '+name)
// Standalone files travel without the dist folder. Carry the license texts with the game.
const notices=['dist/credits','dist/models/credits'].flatMap(dir=>
 fs.readdirSync(dir).filter(n=>n.endsWith('.txt')).sort().map(n=>
  '--- '+n+' ---\n'+fs.readFileSync(path.join(dir,n),'utf8').trim())).join('\n\n')
fs.writeFileSync('dist/THIRD-PARTY-NOTICES.txt',notices+'\n')
const html=fs.readFileSync('dist/index.html','utf8')
const all=fs.readdirSync('dist/assets')
const src=(ext)=>fs.readFileSync('dist/assets/'+all.find(f=>f.endsWith(ext)),'utf8')
const types={webp:'image/webp',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2',glb:'model/gltf-binary',mp3:'audio/mpeg'}
const assets={}
for (const f of fs.readdirSync('dist',{recursive:true})){
  const ext=path.extname(f).slice(1)
  if(!(ext in types)||f.includes('credits'))continue
  if(ext==='glb'&&!active.has(path.basename(f)))continue
  assets[f.replaceAll('\\','/')]=[types[ext],fs.readFileSync('dist/'+f).toString('base64')]
}
const escaped=src('.js').replaceAll(/<\/script/gi,'<\\/script')
const inline=html.replace(/<script [^>]+src="[^"]+"[^>]*><\/script>/,'')
 .replace('</head>',()=>'<script type="text/plain" id="third-party-notices">'+notices.replaceAll(/<\/script/gi,'<\\/script')+'</script></head>')
 .replace(/<link [^>]*href="[^"]+\.css"[^>]*>/,()=>'<style>'+src('.css')+'</style>')
 .replace('</body>',()=>'<script>window.__files='+JSON.stringify(assets)+'</script><script type="module">'+escaped+'</script></body>')
if(!inline.includes('window.__files')||!inline.includes('The MIT License')||inline.includes('src="./assets/'))throw Error('Standalone packaging incomplete')
fs.writeFileSync('Litolurk.html',inline)
console.log('Litolurk.html —',Object.keys(assets).length,'assets,',(Buffer.byteLength(inline)/1048576).toFixed(2),'MB. Works over file://')
