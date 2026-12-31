import * as T from 'three'
import {Library, slab} from './library'

const waterY=-.565
const lo=0.01
function unit(n:number){const v=Math.sin(n*12.713+3.031)*33678.101;return v-Math.floor(v)}
export class Island {
  group=new T.Group()
  private waves:T.Texture
  private animated:((time:number)=>void)[]=[]
  private planes:T.BufferGeometry[]=[]
  private materials:T.Material[]=[]
  private ripple:T.MeshBasicMaterial
  constructor(readonly lib:Library){
    const g=this.group
    const tide=this.waves=lib.maps.get('sea')!
    tide.repeat.set(.94,.94);tide.offset.set(.03,.03)
    const waterGeo=new T.PlaneGeometry(46,38)
    const blue=new T.MeshPhysicalMaterial({map:tide,color:'#86cbf1',roughness:.24,
      specularIntensity:.32,specularColor:'#ffcf8c',bumpMap:tide,bumpScale:.78,emissive:'#126b67',emissiveMap:tide})
    this.planes.push(waterGeo);this.materials.push(blue)
    const sea=new T.Mesh(waterGeo,blue)
    sea.rotation.x=-Math.PI*.5;sea.position.y=waterY;sea.receiveShadow=true;g.add(sea)
    this.sunset()
    const rippleGeo=new T.PlaneGeometry()
    rippleGeo.rotateX(-Math.PI*.5)
    this.planes.push(rippleGeo)
    const sparkle=this.ripple=new T.MeshBasicMaterial({map:lib.maps.get('circle'),color:'#79ffff',transparent:true,opacity:.27,blending:T.AdditiveBlending,depthWrite:false})
    this.materials.push(sparkle)
    const rings:{x:number,z:number,r:number,k:number}[]=[]
    const ring=(x:number,z:number,r:number,k=1)=>rings.push({x,z,r,k})
    const put=(n:string,x:number,z:number,r:number,y=0,a=0)=>lib.place(g,n,x,waterY+y,z,r,a)
    // The foundation sits above the waterline. Each play tile is a separate beveled slab.
    const layers:[number,number,number,string,number][]=[
      [10.39,.25,-.44,'#153952',.115],[10.3,.14,-.329,'#ab6544',.06],
      [10.31,.135,-.272,'#efba73',.046],[10.17,.095,-.215,'#13253d',.045],
    ]
    for(const [w,h,y,color,r] of layers){
      const geo=slab(w,h,w,r)
      this.planes.push(geo)
      const block=new T.Mesh(geo,lib.std(color))
      block.receiveShadow=true;block.castShadow=true;block.position.y=y;g.add(block)
    }
    // The camp can move along the entire coastline until the player lands.
    // Keep an empty lane for all four edges, including the corner slots.
    const clear=(x:number,z:number,r=.86)=>{
      const ax=Math.abs(x),az=Math.abs(z)
      return Math.hypot(ax-5.5,Math.max(0,az-4.5))>r&&Math.hypot(az-5.5,Math.max(0,ax-4.5))>r
    }
    // Compositions authored from imported low-poly coast models.
    for(const [name,x,z] of [['coast-falls',-7.5,-3.35],['coast-ruins',7.54,-2.36]] as const){
      const shore=lib.model(name)
      const shift=Math.sign(x)*.52
      shore.position.set(x+shift,waterY,z);g.add(shore)
      ring(x+shift,z,5.04,.87)
      const falls=shore.getObjectByName('Falls')
      const foam=shore.getObjectByName('Foam')
      if(foam){
        const y=foam.position.y,sy=foam.scale.y
        this.animated.push(t=>{
          foam.position.y=y+.026*Math.sin(t*4.85)
          foam.scale.y=sy*(1+.11*Math.cos(t*3.23))
        })
      }
      if(falls){
        const y=falls.position.y
        this.animated.push(t=>{falls.position.y=y+.022*Math.sin(t*5.7)})
        lib.sprite(g,'soft','#64fffb',2.53,x+shift+.37,waterY+.26,z+1.07,.37)
        for(let i=0;i<6;i++){
          const mist=lib.sprite(g,'smoke','#a3ffff',.74,x+.07+i*.17,waterY+.28,z+1.3,.28)
          this.animated.push(t=>{
            const f=(t*.49+i/6)%1
            mist.position.y=waterY+.1+f*.42
            mist.position.x=x+shift+.4+.5*Math.sin(i*17)+f*.18
            mist.material.opacity=.35*Math.sin(f*Math.PI)
            mist.scale.setScalar(.52+f*.77)
          })
        }
      }else{
        const ember=lib.sprite(g,'light','#ffae3c',1.79,x+shift+.18,waterY+1.24,z-.19,.52)
        const shine=lib.sprite(g,'flare','#ffef96',1.65,x+shift+.18,waterY+1.22,z-.19,.9)
        this.animated.push(t=>{
          ember.material.opacity=.52+.074*Math.sin(t*1.6)
          shine.material.opacity=.51+.39*Math.max(0,Math.sin(t*1.6))**5
        })
      }
    }
    // Smaller foreground shores frame the playable board but never cover an entrance.
    const islet=(x:number,z:number,r:number,a:number)=>{
      put('islet',x,z,r,-.09,a)
      ring(x,z,r*1.26,.94)
      const y=r*.063-.045
      put('boulders',x+.12*r,z+.04*r,.54*r,y-.16,a)
      put('rock-moss',x-.15*r,z+.045*r,.46*r,y-.06,a+.6)
      const tree=put('palm-arch',x-.09*r,z-.03*r,.87*r,y,Math.sign(x)>0?Math.PI-.42:.53)
      const other=put('palm-straight',x+.17*r,z-.12*r,.61*r,y+.13,a+2.01)
      this.animated.push(t=>{tree.rotation.z=Math.sin(t*.92+a)*.023;other.rotation.z=Math.sin(t*.74+a+.27)*.036})
      for(let j=0;j<12;j++){
        const a2=j*2.39
        put(['bush','bush-round','grass','fern','flowers'][j%5],x+r*(.26*Math.sin(a2)+.04),z+r*.23*Math.cos(a2),r*(.09+.13*unit(j+x)),y+unit(j+z)*.1,a2)
      }
    }
    islet(-7.82,5.09,4.44,1.11)
    islet(7.83,5.34,3.8,-.3)
    islet(-4.38,-8.19,3.64,.8)
    islet(5.74,-8.55,2.77,.36)
    islet(-12.15,-.88,3.71,-1.7)
    islet(12.81,-.22,4.08,.7)
    for(const [x,z,r] of [[-7.18,-.34,.83],[-7.63,-.18,.43],[-8.26,1.47,.38],[-9.14,-1.23,.56],
      [8.44,.27,.68],[8.95,.11,.39],[6.36,2.18,.35],[6.65,2.43,.56],[9.93,-1.23,.79]]){
      put(r>.6?'boulders':'rock',x,z,r,-r*.15+.028,unit(z)*6)
      ring(x,z,r*1.96,.84)
    }
    for(let j=0;j<4;j++){
      const side=j<2?-1:1,front=j%2===0?-1:1
      for(let i=0;i<7;i++){
        const x=(4.76+.89*unit(j*15+i))*side,z=(5.93+.5*unit(j*15+i+34))*front
        if(!clear(x,z,1.29))continue
        put(i%3?'rock':'rock-moss',x,z,.37+.64*unit(i*13+j),-.094,i*1.15)
        if(i%2===0)put('bush',x,z,.37+.42*unit(i*3+j),.125,i)
      }
    }
    for(const [baseX,baseZ] of [[-6.64,.29],[6.44,.25],[-7.16,3.55]]){
      for(let i=0;i<5;i++){
        const a=i*2.39
        const x=baseX+.235*Math.sqrt(i)*Math.sin(a),z=baseZ+.21*Math.sqrt(i)*Math.cos(a)
        if(!clear(x,z,1.04))continue
        const l=put('lily',x,z,.18+unit(i*63)*.18,.021,a)
        this.animated.push(t=>{l.rotation.y=a+Math.sin(t*.33+i)*.13;l.position.y=waterY+.02+.01*Math.sin(t+i)})
      }
    }
    const vessel=(name:string,x:number,z:number,size:number,a:number)=>{
      const o=put(name,x,z,size,-.03,a)
      ring(x,z,size*.88,.72)
      this.animated.push(t=>{
        o.position.y=waterY-.035+Math.sin(t*1.41+x)*.042
        o.rotation.z=.04*Math.sin(t*1.26+z);o.rotation.y=a+Math.sin(t*.5+z)*.062
        o.position.x=x+.053*Math.sin(t*.37+x)
      })
    }
    vessel('sailboat',7.5,1.92,1.78,-.78)
    vessel('boat',-7.21,1.83,1.21,2)
    vessel('canoe',3.3,6.58,1.2,-1)
    const surf=new T.InstancedMesh(rippleGeo,sparkle,rings.length),pose=new T.Matrix4()
    surf.instanceMatrix.setUsage(T.DynamicDrawUsage)
    surf.frustumCulled=false
    g.add(surf)
    this.animated.push(time=>{
      for(let i=0;i<rings.length;i++){
        const {x,z,r,k}=rings[i],size=r*(1+Math.sin(time*1.52+x+z)*.055)
        surf.setMatrixAt(i,pose.makeScale(size,1,size*k).setPosition(x,waterY+lo,z))
      }
      surf.instanceMatrix.needsUpdate=true
    })
    // Broad, softly lit surf glints use Kenney's supplied transparent sprites.
    for(let i=0;i<32;i++){
      const side=i%2?1:-1
      const x=side*(5.32+unit(132+i)*5.22),z=unit(i*24+5)*13-6.5
      const size=.22+unit(i*38)*.58
      const spot=lib.sprite(g,i%4?'flare':'star',side<0?'#99fffa':'#ffce87',size,x,waterY+.047,z,.72)
      this.animated.push(t=>{spot.material.opacity=.08+Math.pow(Math.max(Math.sin(i*4.12+t*(.96+unit(i))),0),6)*.9;spot.position.x=x+Math.sin(t*.42+i)*.18})
    }
    this.batch()
  }
  private sunset(){
    // UVs follow the sunlit water between the two rocks on the cover.
    // Fade back into the lagoon at the outer edges of the reflection.
    const strip=new T.PlaneGeometry(8.35,7.36,6,6)
    const uv=strip.getAttribute('uv'),tint=[]
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i)
      const left=895+126*v,right=1091+85*Math.min(1,3.4*v)
      uv.setXY(i,(left+u*(right-left))/1672,1-(854-v*93)/940)
      tint.push(1,1,1,Math.sin(u*Math.PI)**1.37*Math.sin(v*Math.PI))
    }
    strip.setAttribute('color',new T.Float32BufferAttribute(tint,4))
    const mat=new T.MeshBasicMaterial({map:this.lib.maps.get('cover'),vertexColors:true,transparent:true,depthWrite:false})
    const trail=new T.Mesh(strip,mat)
    trail.rotation.x=-Math.PI/2;trail.position.set(2.5,waterY+.006,-8.21)
    trail.renderOrder=-2
    this.group.add(trail)
    this.planes.push(strip);this.materials.push(mat)
    this.animated.push(t=>{trail.position.x=2.5+Math.sin(.36*t)*.083;mat.opacity=.88+.05*Math.cos(.89*t)})
    for(let i=0;i<11;i++){
      const x=2.5+(unit(i+50)-.5)*2.65
      const sun=this.lib.sprite(this.group,'flare','#ffde8a',1,x,waterY+.041,-6.14-unit(i+7)*4.3,.7)
      sun.scale.set(.73+unit(i+3)*1.6,.24,1)
      this.animated.push(t=>{
        sun.position.x=x+.14*Math.sin(.82*t+i)
        sun.material.opacity=.16+.72*Math.max(0,Math.sin(t*1.05+i*3.48))**3
      })
    }
  }
  private batch(){
    // Only immobile instances are folded together. Moving objects keep their own transforms.
    const grouped=new Map<string,T.Mesh[]>()
    this.group.updateMatrixWorld(true)
    const stationary=new Set(['bush','bush-round','boulders','islet','fern','grass','flowers','rock-moss','rock'])
    for(const node of [...this.group.children]){
      if(!stationary.has(node.name))continue
      node.traverse(obj=>{
        if(!(obj instanceof T.Mesh)||Array.isArray(obj.material))return
        const id=obj.geometry.uuid+obj.material.uuid
        const group=grouped.get(id)??[]
        group.push(obj);grouped.set(id,group)
      })
    }
    for(const meshes of grouped.values()){
      if(meshes.length<2)continue
      const f=meshes[0]
      const batch=new T.InstancedMesh(f.geometry,f.material,meshes.length)
      batch.castShadow=true;batch.receiveShadow=true
      meshes.forEach((m,i)=>{batch.setMatrixAt(i,m.matrixWorld);m.removeFromParent()})
      batch.computeBoundingSphere()
      this.group.add(batch)
    }
  }
  tick(t:number){
    this.waves.offset.set(.03+.007*Math.sin(t*.22),.03+.009*Math.sin(t*.16))
    this.ripple.opacity=.22+Math.sin(t*1.22)*.041
    for(const animate of this.animated)animate(t)
  }
  dispose(){
    this.group.traverse(obj=>{
      if(obj instanceof T.Sprite)obj.material.dispose()
      if(obj instanceof T.InstancedMesh)obj.dispose()
    })
    this.materials.forEach(m=>m.dispose())
    this.planes.forEach(p=>p.dispose())
    this.group.removeFromParent()
  }
}

