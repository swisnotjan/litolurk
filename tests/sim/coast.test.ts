import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newGame, SIDES, gateFor} from '../../src/sim'
import {arrowBerth,berth,coastHit,pickBerth,shores,sidesAt,stageCamps} from '../../src/coast'

test('Each shore can be reached from inside or outside the island, including both faces of each corner',()=>{
  assert.equal(shores.length,36)
  assert.equal(shores.flatMap(sidesAt).length,40)
  const g=newGame({seed:'coast'})
  for(const side of SIDES)for(let offset=0;offset<10;offset++){
    const tile=gateFor(side,offset),x=tile%10+.5,z=Math.floor(tile/10)+.5
    assert.deepEqual(coastHit(x,z),{tile,side:undefined})
    const hover=coastHit(x+(side==='east'?1:side==='west'?-1:0),z+(side==='north'?-1:side==='south'?1:0))
    assert.deepEqual(hover,{tile,side})
    const a=pickBerth(g.players[0],tile,hover?.side)!
    assert.deepEqual(a,{side,offset})
    const landed=stageCamps(g,a)
    const b=pickBerth(landed.players[0],tile)!
    if(sidesAt(tile).length===2){
      assert.notEqual(b.side,a.side)
      assert.equal(gateFor(b.side,b.offset),tile)
      assert.deepEqual(pickBerth(stageCamps(g,b).players[0],tile),a)
    }else assert.deepEqual(a,b)
  }
  for(const [x,z] of [[2,2],[4,5],[1,8.7],[-.2,10.3],[-1.001,4],[12,3],[4,11.02]])assert.equal(coastHit(x,z),null)
  for(const tile of [-1,11,45,88,100,101])assert.equal(pickBerth(g.players[0],tile),undefined)
})

test('All forty camp placements are connected by keyboard and preview exactly the final rivals and initiative',()=>{
  for(const players of [2,3,4] as const){
    const options={seed:'camp-'+players,players,faction:'warriors' as const}
    const match=newGame(options),before=structuredClone(match)
    const visit=[match],seen=new Set<string>()
    for(const state of visit){
      const p=state.players[0],here=berth(p),key=p.side+'-'+p.gate
      if(seen.has(key))continue
      seen.add(key)
      const actual=newGame({...options,...here})
      assert.deepEqual(state.players,actual.players)
      assert.equal(state.first,actual.first)
      assert.equal(state.rng,actual.rng)
      assert.deepEqual(state.tiles.filter(t=>t.open),actual.tiles.filter(t=>t.open))
      assert.equal(new Set(actual.players.map(p=>p.side)).size,players)
      for(const player of actual.players)assert.ok(!['rift','obstacle'].includes(actual.tiles[player.gate].kind))
      for(const arrow of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']){
        visit.push(stageCamps(state,arrowBerth(p,arrow)!))
      }
    }
    assert.equal(seen.size,40)
    assert.deepEqual(match,before)
  }
})
