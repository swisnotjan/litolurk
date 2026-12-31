import {gateFor, SIDES, type Game, type Player, type Side} from './sim'

export type Berth = {side:Side, offset:number}
export const onShore = (i:number) => Number.isInteger(i) && i>=0 && i<100 && (i%10===0||i%10===9||i<10||i>=90)
export const shores = Array.from({length:100},(_,i)=>i).filter(onShore)

export function berth(p:Player):Berth{
  return {side:p.side,offset:p.side==='north'||p.side==='south'?p.gate%10:Math.floor(p.gate/10)}
}

/** Hit an edge tile, or its continuation immediately over the water. In a corner
 * the tile alone has no preferred side. Either outer margin is unambiguous. */
export function coastHit(x:number, z:number){
  if(x < -1 || x>=11 || z < -1 || z>=11)return null
  const side:Side|undefined=x<0?'west':x>=10?'east':z<0?'north':z>=10?'south':undefined
  if((x<0||x>=10)&&(z<0||z>=10))return null
  const cell=(n:number)=>Math.max(0,Math.min(9,Math.floor(n)))
  const tile=cell(x)+10*cell(z)
  return onShore(tile)?{tile,side}:null
}

export function sidesAt(tile:number):Side[]{
  if(!onShore(tile))return []
  const sides:Side[]=[]
  if(tile<10)sides.push('north')
  if(tile>=90)sides.push('south')
  if(tile%10===0)sides.push('west')
  if(tile%10===9)sides.push('east')
  return sides
}
export function pickBerth(p:Player, tile:number, explicit?:Side):Berth|undefined{
  const sides=sidesAt(tile)
  if(!sides.length)return
  // Keep the edge that the player is following. A second tap on the
  // same corner deliberately switches sides without a pop-up.
  const side=explicit&&sides.includes(explicit)?explicit:
    tile===p.gate&&sides.length>1?sides.find(s=>s!==p.side)!:
    sides.includes(p.side)?p.side:sides[0]
  return {side,offset:side==='north'||side==='south'?tile%10:Math.floor(tile/10)}
}
export function arrowBerth(p:Player,key:string):Berth|undefined{
  const row=Math.floor(p.gate/10),col=p.gate%10
  // An arrow along the coast moves one slot. Outward selects this face
  // of a corner, inward crosses the island at the same column or row.
  switch(key){
    case 'ArrowUp':
    case 'ArrowDown': {
      const up=key==='ArrowUp',side=up?'north':'south'
      if(col===0||col===9){
        const there=row+(up?-1:1)
        if(there>=0&&there<=9)return {side:col===0?'west':'east',offset:there}
      }
      return {side,offset:col}
    }
    case 'ArrowRight':
    case 'ArrowLeft': {
      const left=key==='ArrowLeft',side=left?'west':'east'
      if(row===0||row===9){
        const there=col+(left?-1:1)
        if(there>=0&&there<=9)return {side:row===0?'north':'south',offset:there}
      }
      return {side,offset:row}
    }
  }
}

/** All unrevealed terrain is face down during placement. Only move the
 * visible camps. Re-deal once with the finally confirmed safe entrances. */
export function stageCamps(game:Game, place:Berth):Game{
  const shift=SIDES.indexOf(place.side)-SIDES.indexOf(game.players[0].side)
  if(!shift&&game.players[0].gate===gateFor(place.side,place.offset))return game
  const players=game.players.map(p=>{
    const side=SIDES[(SIDES.indexOf(p.side)+shift+4)%4]
    const gate=gateFor(side,p.id===0?place.offset:berth(p).offset)
    return {...p,side,gate}
  })
  return {...game,players}
}
