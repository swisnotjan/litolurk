import fs from 'node:fs/promises'
import path from 'node:path'
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const root=path.resolve('docs')
await fs.mkdir(root,{recursive:true})
assert.equal(await fs.realpath(root),root)
const files=unzipSync(await fs.readFile('Litolurk-web.zip'))
assert.ok(files['index.html'])
for(const [name,data] of Object.entries(files)){
  assert.ok(/^[A-Za-z0-9_./-]+$/.test(name)&&!name.includes('..'))
  const file=path.resolve(root,name)
  assert.ok(file.startsWith(root+path.sep))
  await fs.mkdir(path.dirname(file),{recursive:true})
  assert.equal(await fs.realpath(path.dirname(file)),path.dirname(file))
  const prev=await fs.lstat(file).catch(()=>null)
  if(prev)assert.ok(prev.isFile()&&!prev.isSymbolicLink())
  await fs.writeFile(file,data)
}
for(const file of await fs.readdir('docs/assets')){
  if(/^(?:index|style)-[A-Za-z0-9_-]+\.(?:js|css)$/.test(file)&&!files['assets/'+file])await fs.unlink(path.join(root,'assets',file))
}
await fs.writeFile('docs/.nojekyll','')
console.log('GitHub Pages ready in docs/')
