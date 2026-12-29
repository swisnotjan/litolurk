import * as T from 'three'
import {GLTFLoader, type GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {clone as cloneSkin} from 'three/addons/utils/SkeletonUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {asset,art,palette,tilePic} from '../assets'
import type {TileKind} from '../sim'

import {objects} from './catalog'
export {kinds} from './catalog'

/** Runtime library retains the source materials. Only Team materials are instanced per side. */
export class Library{
  models=new Map<string,GLTF>()
  maps=new Map<string,T.Texture>()
  sizes=new Map<string,T.Vector3>()
  private shared=new Map<string,T.Material>()
  private loader=new GLTFLoader()
  private imageLoader=new T.TextureLoader()
  ready?:Promise<void>
  private texture(key:string,src:string,color=true){
    if(this.maps.has(key))return this.maps.get(key)!
    const tex=this.imageLoader.load(src)
    if(color)tex.colorSpace=T.SRGBColorSpace
    tex.anisotropy=4
    this.maps.set(key,tex)
    return tex
  }
  load(progress?:(n:number)=>void){
    this.ready??=(async()=>{
      let done=0
      const group=[...new Set(objects)]
      const modelLoads=group.map(async name=>{
        try{
          const gltf=await this.loader.loadAsync(asset('models/'+name+'.glb'))
          this.models.set(name,gltf)
          gltf.scene.traverse(n=>{
            if(n instanceof T.Mesh){
              n.castShadow=true;n.receiveShadow=true
              if(n instanceof T.SkinnedMesh)n.frustumCulled=false
            }
          })
          const size=new T.Box3().setFromObject(gltf.scene).getSize(new T.Vector3())
          this.sizes.set(name,size)
        }catch(e){console.warn('Missing model',name,e)}
        progress?.(++done/group.length)
      })
      const imgs=['sea','slate','light','flare','star','smoke','circle','soft'].map(async name=>{
        const tex=await this.imageLoader.loadAsync(art(name,['sea','slate'].includes(name)?'webp':'png'))
        tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
        this.maps.set(name,tex)
      })
      // The board can be rendered just once when reduced motion is enabled.
      // Decode all six promo clearings before the first frame in that mode, too.
      const clearings=Array.from({length:6},async(_,i)=>{
        const key=tilePic('empty',i)
        const tex=await this.imageLoader.loadAsync(key)
        tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
        this.maps.set(key,tex)
      })
      await Promise.all([...modelLoads,...imgs,...clearings])
      if(!this.models.has('explorer')||!this.models.has('idol-2'))throw new Error('Missing essential models')
    })()
    return this.ready
  }
  model(name:string,team?:number){
    const src=this.models.get(name)
    if(!src) return new T.Group()
    const node=(name==='explorer'?cloneSkin(src.scene):src.scene.clone(true))
    if(team!==undefined)node.traverse(part=>{
      if(!(part instanceof T.Mesh))return
      const tint=(mat:T.Material)=>{
        if(mat.name!=='Team')return mat
        const key=mat.uuid+'-'+team
        if(!this.shared.has(key)){
          const local=mat.clone() as T.MeshStandardMaterial
          local.color.set(palette[team])
          this.shared.set(key,local)
        }
        return this.shared.get(key)!
      }
      part.material=Array.isArray(part.material)?part.material.map(tint):tint(part.material)
    })
    node.name=name
    return node
  }
  /** size is the desired largest dimension, with original proportions retained. */
  place(parent:T.Object3D,name:string,x:number,y:number,z:number,size:number,angle=0,team?:number){
    const node=this.model(name,team)
    const s=this.sizes.get(name)??new T.Vector3(1,1,1)
    node.scale.setScalar(size/Math.max(.0001,s.x,s.y,s.z))
    node.rotation.y=angle
    node.position.set(x,y,z)
    parent.add(node)
    return node
  }
  std(color:string,shade=false){
    const key='std'+color+shade
    if(!this.shared.has(key))this.shared.set(key,new T.MeshStandardMaterial({color,roughness:.82,vertexColors:shade}))
    return this.shared.get(key) as T.MeshStandardMaterial
  }
  flat(color:string){
    const key='flat'+color
    if(!this.shared.has(key))this.shared.set(key,new T.MeshBasicMaterial({color}))
    return this.shared.get(key) as T.MeshBasicMaterial
  }
  tile(type:TileKind|'camp'|null,i:number,spent=false){
    const choice=type===null?'slate':type==='empty'?tilePic(type,i):type
    const key='stone'+choice+spent
    if(!this.shared.has(key)){
      const closed=type===null
      const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.015})
      // Colour from the original palette on occupied tiles. The miniatures carry their glyph.
      if(closed||type==='empty'||type==='camp'){
        const src=closed?this.maps.get('slate'):this.texture(choice,tilePic(type==='camp'?'empty':type,type==='camp'?0:i))
        material.map=src??null
        material.color.set(closed?'#e7e1ff':'#ebf3cf')
      }else{
        const tones:Record<string,string>={spirit:'#78ab94',idol:'#344664',wood:'#b3bd54',ore:'#5293b6',food:'#f2cf79',
          obstacle:'#c78d60',village:'#bbd95d',ruins:'#bed267',burial:'#9b83ca',altar:'#7acdc5',magic:'#66bdd6',fertility:'#edca6d',rift:'#af6256',lightning:'#7352bd',cache:'#4eafae'}
        material.color.set(tones[type]||'#86b583')
        if(spent)material.color.lerp(new T.Color('#568e85'),.31)
      }
      this.shared.set(key,material)
    }
    return this.shared.get(key)!
  }
  sprite(parent:T.Object3D,texture:string,color:string,size:number,x:number,y:number,z:number,alpha:number,additive=true){
    const material=new T.SpriteMaterial({map:this.maps.get(texture),color,transparent:true,opacity:alpha,depthWrite:false,blending:additive?T.AdditiveBlending:T.NormalBlending})
    const sprite=new T.Sprite(material)
    sprite.scale.setScalar(size);sprite.position.set(x,y,z)
    parent.add(sprite)
    return sprite
  }
  dispose(){
    const visited=new Set<T.Material>()
    const free=(mat:T.Material)=>{
      if(visited.has(mat))return
      visited.add(mat)
      const map=(mat as T.MeshStandardMaterial).map
      if(map){
        if(typeof ImageBitmap!=='undefined'&&map.image instanceof ImageBitmap)map.image.close()
        map.dispose()
      }
      mat.dispose()
    }
    for(const entry of this.models.values())entry.scene.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      o.geometry.dispose()
      if(Array.isArray(o.material))o.material.forEach(free);else free(o.material)
    })
    this.shared.forEach(free);this.maps.forEach(t=>t.dispose())
  }
}

/** A bevel catches the directional light separately from the printed top. */
export function slab(width:number,h:number,depth:number,rad:number,shade=false){
  const g=new RoundedBoxGeometry(width,h,depth,2,rad)
  g.clearGroups()
  if(shade){
    const n=g.getAttribute('normal'), pos=g.getAttribute('position'),uv=g.getAttribute('uv')
    const a=[]
    for(let i=0;i<pos.count;i++){
      const side=Math.max(0,n.getY(i))
      // Project the unmodified artwork across the whole bevel without repeating it on the sides.
      uv.setXY(i,.5+.938*pos.getX(i)/width,.5-.938*pos.getZ(i)/depth)
      const weight=.43+side*.57
      const edge=side>.12&&side<.99?.11:0
      a.push(weight+edge,weight+edge,Math.min(1,weight*1.14+edge))
    }
    g.setAttribute('color',new T.Float32BufferAttribute(a,3))
  }
  return g
}
export function lineGeometry(w:number,d:number,r:number,thickness:number){
  function outline(inset:number){
    const shape=new T.Shape()
    const x=w/2-inset,y=d/2-inset,cr=Math.max(.001,r-inset)
    shape.moveTo(x-cr,y)
    shape.lineTo(-x+cr,y);shape.quadraticCurveTo(-x,y,-x,y-cr)
    shape.lineTo(-x,-y+cr);shape.quadraticCurveTo(-x,-y,-x+cr,-y)
    shape.lineTo(x-cr,-y);shape.quadraticCurveTo(x,-y,x,-y+cr)
    shape.lineTo(x,y-cr);shape.quadraticCurveTo(x,y,x-cr,y)
    return shape
  }
  const shape=outline(0);shape.holes.push(outline(thickness))
  const geo=new T.ShapeGeometry(shape,6)
  geo.rotateX(-Math.PI/2)
  return geo
}

