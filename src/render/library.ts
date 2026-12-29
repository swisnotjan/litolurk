import * as T from 'three'
import {GLTFLoader, type GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {clone as cloneSkin} from 'three/addons/utils/SkeletonUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {asset,art,palette,tilePic} from '../assets'
import type {TileKind} from '../sim'

import {objects} from './catalog'
export {kinds} from './catalog'

// Diffuse tints are applied once per GLB material. In particular the nearer
// palm crowns and rock faces frame the field in the blues of the shaded coast.
const shoreTint:Record<string,string>={
  'palm-arch':'#80c1b6','palm-straight':'#96cbbb',boulders:'#94b1bf',
  'rock-moss':'#73b5ab',rock:'#87aec9',islet:'#c6bea8',lily:'#6bd4b2'
}

/** Source materials are shared. Only Team materials are instanced per side. */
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
          const seen=new Set<T.Material>()
          gltf.scene.traverse(n=>{
            if(n instanceof T.Mesh){
              n.castShadow=true;n.receiveShadow=true
              if(n instanceof T.SkinnedMesh)n.frustumCulled=false
              for(const m of Array.isArray(n.material)?n.material:[n.material]){
                if(!(m instanceof T.MeshStandardMaterial)||seen.has(m))continue
                seen.add(m)
                if(shoreTint[name])m.color.multiply(new T.Color(shoreTint[name]))
                if(m.name==='Cascade'||m.name==='Spray')m.emissiveIntensity=1.65
                if(m.name==='TempleStone')m.emissive.set('#39200e')
                if(m.name==='Enamel')m.roughness=.43
                if(name==='explorer'&&m.name==='rogue_texture'){
                  m.emissiveMap=m.map
                  m.emissive.set('#8d7565')
                }
              }
            }
          })
          const size=new T.Box3().setFromObject(gltf.scene).getSize(new T.Vector3())
          this.sizes.set(name,size)
        }catch(e){console.warn('Missing model',name,e)}
        progress?.(++done/group.length)
      })
      const imgs=['sea','slate','cover','light','flare','star','smoke','circle','soft'].map(async name=>{
        const tex=await this.imageLoader.loadAsync(art(name,['sea','slate','cover'].includes(name)?'webp':'png'))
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
          // A lighter canvas leaves the team's hoods distinct when all three
          // explorers are standing shoulder to shoulder in front of the tent.
          if(name==='camp')local.color.lerp(new T.Color('#edca91'),.6)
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
      const material=new T.MeshStandardMaterial({vertexColors:true,roughness:closed?.68:.71,metalness:.015})
      // Colour from the original palette on occupied tiles. The miniatures carry their glyph.
      if(closed||type==='empty'||type==='camp'){
        const src=closed?this.maps.get('slate'):this.texture(choice,tilePic(type==='camp'?'empty':type,type==='camp'?0:i))
        material.map=src??null
        // Keep the engraved wave and brushwork of the painted slate. The
        // instance tint supplies its position in the light across the table.
        if(closed){
          material.color.setRGB(.19,1.54,1.19)
          material.map?.repeat.set(.89,.89)
          material.map?.offset.set(.055,.055)
          material.bumpMap=material.map
          material.bumpScale=.095
        }else material.color.set('#c1dbc8')
      }else{
        const tones:Record<string,string>={spirit:'#639c88',idol:'#192e47',wood:'#8aaf5b',ore:'#5085a1',food:'#e0bd79',
          obstacle:'#a97253',village:'#9fbd64',ruins:'#99b96b',burial:'#826e9c',altar:'#68b4ac',magic:'#51a5ba',fertility:'#cfaa58',rift:'#995449',lightning:'#55488a',cache:'#3e949e'}
        material.color.set(tones[type]||'#86b583')
        if(spent)material.color.lerp(new T.Color('#517b75'),.43)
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
      const weight=.31+side*.69
      const edge=side>.12&&side<.99?.19:0
      a.push(weight+edge,weight+edge,Math.min(1.13,weight*1.17+edge))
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

