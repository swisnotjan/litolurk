import * as T from 'three'
import {Library, slab} from './library'
import {xy} from './types'
import type {Game} from '../sim'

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
  constructor(readonly lib:Library,game:Game){
    const g=this.group
    const tide=this.waves=lib.maps.get('sea')!
    tide.repeat.set(.94,.94);tide.offset.set(.03,.03)
    const waterGeo=new T.PlaneGeometry(46,38)
    const blue=new T.MeshBasicMaterial({map:tide,color:'#b6edef'})
    const shade=new T.ShadowMaterial({opacity:.34,color:'#081639',depthWrite:false})
    this.planes.push(waterGeo);this.materials.push(blue,shade)
    for(const [m,y] of [[blue,waterY],[shade,waterY+.002]] as const){
      const o=new T.Mesh(waterGeo,m)
      o.rotation.x=-Math.PI*.5;o.position.y=y;o.receiveShadow=true;g.add(o)
    }
    const rippleGeo=new T.PlaneGeometry()
    rippleGeo.rotateX(-Math.PI*.5)
    this.planes.push(rippleGeo)
    const sparkle=this.ripple=new T.MeshBasicMaterial({map:lib.maps.get('circle'),color:'#79ffff',transparent:true,opacity:.27,blending:T.AdditiveBlending,depthWrite:false})
    this.materials.push(sparkle)
    const ring=(x:number,z:number,r:number,k=1)=>{
      const o=new T.Mesh(rippleGeo,sparkle)
      o.position.set(x,waterY+lo,z);o.scale.set(r,1,k*r);g.add(o)
      this.animated.push(time=>{const sz=r*(1+Math.sin(time*1.52+x+z)*.055);o.scale.set(sz,1,sz*k)})
    }
    const put=(n:string,x:number,z:number,r:number,y=0,a=0)=>lib.place(g,n,x,waterY+y,z,r,a)
    // The foundation sits above the waterline. Each play tile is a separate beveled slab.
    const layers:[number,number,number,string,number][]=[
      [10.33,.25,-.44,'#1b4754',.16],[10.27,.14,-.329,'#a67b52',.06],
      [10.22,.135,-.272,'#e6bb76',.065],[10.15,.095,-.215,'#263450',.047],
    ]
    for(const [w,h,y,color,r] of layers){
      const geo=slab(w,h,w,r)
      this.planes.push(geo)
      const block=new T.Mesh(geo,lib.std(color))
      block.receiveShadow=true;block.castShadow=true;block.position.y=y;g.add(block)
    }
    const camps=game.players.map(p=>xy(game,p.camp))
    const clear=(x:number,z:number,r=.86)=>camps.every(p=>Math.hypot(p.x-x,p.z-z)>r)
    // Compositions authored from imported low-poly coast models.
    for(const [name,x,z] of [['coast-falls',-7.5,-3.35],['coast-ruins',7.54,-2.36]] as const){
      const shore=lib.model(name)
      const shift=clear(x*.73,z,1.56)?0:Math.sign(x)*.52
      shore.position.set(x+shift,waterY,z);g.add(shore)
      ring(x,z,5.04,.87)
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
    islet(-7.65,4.52,3.98,1.11)
    islet(7.84,4.37,4.35,-.3)
    islet(-3.85,-7.43,3.12,.8)
    islet(5.83,-7.89,3.95,.36)
    islet(-11.39,.36,4.47,-1.7)
    islet(11.45,-.22,4.39,.7)
    for(let i=0;i<22;i++){
      const side=i%2===0?1:-1
      const x=side*(5.5+unit(270+i)*4.5),z=unit(i+105)*11.8-5.8
      if(!clear(x,z,1.24))continue
      const r=.18+unit(90+i)*.76
      put(i%3===0?'boulders':'rock',x,z,r,-r*.15+.028,unit(i)*6)
      ring(x,z,r*1.7,.84)
    }
    for(let j=0;j<4;j++){
      const side=j<2?-1:1,front=j%2===0?-1:1
      for(let i=0;i<7;i++){
        const x=(4.76+.89*unit(j*15+i))*side,z=(5.28+.5*unit(j*15+i+34))*front
        if(!clear(x,z,1.29))continue
        put(i%3?'rock':'rock-moss',x,z,.37+.64*unit(i*13+j),-.094,i*1.15)
        if(i%2===0)put('bush',x,z,.37+.42*unit(i*3+j),.125,i)
      }
    }
    for(let j=0;j<3;j++){
      const sign=j===1?1:-1, base=j===2?3.2:-.38+j*.91
      for(let i=0;i<8;i++){
        const x=sign*(6.08+unit(i*13+j)*1.5),z=base+unit(i*7+6)*1.4
        if(!clear(x,z,1.04))continue
        const l=put('lily',x,z,.2+unit(i*63)*.24,.021,unit(i*12)*6)
        this.animated.push(t=>{l.rotation.y=i*13+Math.sin(t*.33+i)*.13;l.position.y=waterY+.02+.01*Math.sin(t+i)})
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
    vessel('sailboat',7.05,1.78,1.72,-.78)
    vessel('boat',-7.12,1.65,1.15,2)
    vessel('canoe',3.3,6.58,1.2,-1)
    // Broad, softly lit surf glints use Kenney's supplied transparent sprites.
    for(let i=0;i<39;i++){
      const side=i%2?1:-1
      const x=side*(5.32+unit(132+i)*5.22),z=unit(i*24+5)*13-6.5
      const size=.14+unit(i*38)*.43
      const spot=lib.sprite(g,i%4?'flare':'star','#cbfff5',size,x,waterY+.021,z,.72)
      this.animated.push(t=>{spot.material.opacity=.06+Math.pow(Math.max(Math.sin(i*4.12+t*(.96+unit(i))),0),6)*.8;spot.position.x=x+Math.sin(t*.42+i)*.18})
    }
    this.batch()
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

