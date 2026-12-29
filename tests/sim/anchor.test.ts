import assert from 'node:assert/strict'
import {test} from 'node:test'
import {captionPoint,readingPoint,type Box} from '../../src/render/anchor'

test('captions stay on screen at all four edges, including scaled maps',()=>{
  let checked=0
  for(const [width,height] of [[320,480],[375,667],[390,844],[480,320],[706,440],[768,1024],[1366,768],[1600,900],[2560,1440]]){
    const viewport={width,height}
    for(const fraction of [.15,.38,.65])for(const h of [27,38,53]){
      const size={width:Math.min(276,Math.ceil(width*fraction)),height:h}
      for(let x=0;x<=16;x++)for(let y=0;y<=16;y++){
        const point=captionPoint({x:x*width/16,y:y*height/16},size,viewport,[])
        assert.ok(point.x>=7&&point.y>=14)
        assert.ok(point.x+size.width<=width-7&&point.y+size.height<=height-7)
        ++checked
      }
    }
  }
  assert.equal(checked,23409)
})
test('a map preview avoids all legal neighbours and the pointer on every edge',()=>{
  const size={width:249,height:110}
  for(const [width,height] of [[320,568],[390,844],[720,450],[1366,768],[1600,940]]){
    const side=Math.min(71,Math.floor(width/12),Math.floor(height/12))
    for(let i=0;i<100;i++){
      const base={x:width/2+(i%10-4.5)*side,y:height/2+(Math.floor(i/10)-4.5)*side}
      const coordinates=[[0,0],[1,0],[-1,0],[0,-1],[0,1]].map(([x,y])=>({x:base.x+x*side,y:base.y+y*side}))
      const protectedArea=coordinates.map(({x,y})=>({x:x-side*.55,y:y-side*.83,width:side*1.1,height:side*1.31}))
      for(const cursor of coordinates){
        const p=readingPoint(cursor,size,{x:8,y:8,width:width-16,height:height-16},protectedArea,[])
        const safe=coordinates.every(({x,y})=>x<p.x-3||x>p.x+size.width+3||y<p.y-3||y>p.y+size.height+3)
        assert.ok(safe)
      }
    }
  }
})
test('on a phone the label moves away from controls and the character',()=>{
  const header:Box={x:0,y:0,width:390,height:152}
  const footer:Box={x:0,y:690,width:390,height:154}
  const view={width:390,height:844},size={width:242,height:33}
  for(const x of [18,195,372])for(const y of [162,190,340,510,676]){
    const p=captionPoint({x,y},size,view,[header,footer])
    assert.ok(p.y>=header.height+5)
    assert.ok(p.y+size.height<=footer.y-5)
    assert.ok(p.y>=y+10||p.y+size.height<y-8)
  }
})

