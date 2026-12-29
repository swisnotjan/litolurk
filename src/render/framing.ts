import type {Game} from '../sim'
import {xy} from './types'

/** Fit the perspective frustum to the usable part of the window, while the
 * island, water and picking coordinates still span the whole framebuffer. */
export function frameIsland(game:Game, viewport:DOMRect, w:number,h:number, fov:number){
  const area=viewport.width&&viewport.height?viewport:new DOMRect(0,0,w,h)
  const elevation=w/h<1.08?1.035:w<760||h<580?.92:.874
  const sin=Math.sin(elevation),cos=Math.cos(elevation)
  const focal=h/(2*Math.tan(fov*Math.PI/360))
  const bounds:{x:number,y:number,z:number}[]=[]
  function appendBox(x:number,z:number,dx:number,dz:number,height:number){
    for(const xx of [x-dx,x+dx])for(const zz of [z-dz,z+dz])for(const y of [-.24,height])
      bounds.push({x:xx,y,z:zz})
  }
  appendBox(0,0,5.08,5.08,1.05)
  // Keep the frame still across different starting gates. Either end of
  // every coastline can have a camp, including the near corner in perspective.
  for(const sign of [-1,1]){
    appendBox(sign*5.5,0,.58,5.08,1.08)
    appendBox(0,sign*5.5,5.08,.58,1.08)
  }
  let near=8,far=115,cx=0,cy=0
  for(let n=0;n<26;++n){
    const distance=(near+far)/2
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
    for(const p of bounds){
      const size=focal/(distance-p.y*sin-p.z*cos)
      const x=p.x*size,y=(p.y*cos-p.z*sin)*size
      minX=Math.min(minX,x);maxX=Math.max(maxX,x)
      minY=Math.min(minY,y);maxY=Math.max(maxY,y)
    }
    if(maxX-minX>area.width||maxY-minY>area.height)near=distance
    else{far=distance;cx=(minX+maxX)/2;cy=(minY+maxY)/2}
  }
  return {
    distance:far, elevation,
    shiftX:(2*area.x+area.width-2*cx)/w-1,
    shiftY:1-(2*area.y+area.height+2*cy)/h,
  }
}

