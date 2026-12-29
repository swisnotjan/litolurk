import {test} from 'node:test'
import assert from 'node:assert/strict'
import {all,step,newGame,saveGame,type Game,type Action,botAction,legalActions} from '../../src/sim'
import {openingRounds,sequence,pack,unpack,throwsDice,values} from '../../src/timeline'
import {setup,place,unit,put,roll,firstTile,chooseBlessing,chooseDecay} from './fixture'

function examine(g:Game,a:Action){
  const before=JSON.stringify(g)
  const result=step(g,a)
  const run=sequence(g,a)
  assert.equal(JSON.stringify(g),before)
  assert.deepEqual(run.final,result)
  const ids=result.log.filter(e=>e.id>=g.nextEvent).map(e=>e.id)
  assert.deepEqual(run.beats.flatMap(b=>b.events.map(e=>e.id)),ids)
  for(const beat of run.beats){
    if(throwsDice(beat)){
      assert.equal(beat.before.winner,null)
      assert.ok(beat.before.log.every(e=>e.id<beat.before.nextEvent))
      if(beat.kind==='reward'){
        assert.equal(beat.before.log.at(-1)?.type,'idol')
        assert.equal(beat.before.log.at(-1)?.amount,undefined)
      }else{
        assert.ok(!beat.before.log.some(e=>e.id===beat.roll!.id))
        assert.ok(!beat.before.tiles[beat.tile!].spent)
        assert.ok(beat.before.players[beat.before.active].units.some(u=>u.pos===beat.tile))
      }
    }
  }
  return run
}
const go=(g:Game,to=g.players[0].gate)=>examine(g,{type:'move',unit:unit(g).id,to})
test('unseen village can reveal its identity without leaking a die, card, income or status',()=>{
  const g=setup()
  firstTile(g,'village');chooseBlessing(g,'diary');roll(g,4)
  const seq=go(g)
  assert.deepEqual(seq.beats.map(b=>b.kind),['travel','check','blessing'])
  const [approach,dice,card]=seq.beats
  assert.ok(approach.after.tiles[94].open)
  assert.equal(dice.before.actions,2)
  assert.equal(dice.before.pending,null)
  assert.equal(dice.before.players[0].diaries,0)
  assert.deepEqual(values(dice),[4])
  assert.equal(card.before.players[0].diaries,0)
  assert.equal(card.after.players[0].diaries,1)
  assert.equal(dice.before.log.at(-1)!.type,'move')
  roll(g,3)
  const other=go(g)
  assert.equal(other.beats[1].before.pending,null)
  assert.equal(other.final.pending!.source,'village')
})
test('idol fee, combat, XP roll and kairite are four separate beats',()=>{
  const g=setup({faction:'explorers'});place(g,0,43,'empty')
  g.players[0].resources=all(5);g.players[0].diaries=1
  chooseBlessing(g,'devotion');roll(g,2,5,4)
  const run=go(g,33)
  assert.deepEqual(run.beats.map(b=>b.kind),['travel','idol','reward','blessing'])
  const [walk,fight,xp,card]=run.beats
  assert.deepEqual(walk.after.players[0].resources,all(0))
  assert.equal(fight.before.players[0].diaries,1)
  assert.equal(fight.before.players[0].idols,0)
  assert.equal(fight.after.players[0].diaries,0)
  assert.equal(fight.after.players[0].idols,1)
  assert.deepEqual(values(fight),[2,5])
  assert.equal(fight.roll!.amount,undefined)
  assert.equal(fight.after.players[0].xp,0)
  assert.deepEqual(values(xp),[4])
  assert.equal(xp.after.players[0].xp,4)
  assert.equal(card.before.actions,2)
  assert.equal(card.after.actions,5)
  assert.equal(run.final.log.find(e=>e.type==='idol')!.amount,4)
})
test('shortage never fabricates a die, elimination waits and no card is drawn',()=>{
  const g=setup({faction:'warriors'})
  place(g,0,43,'empty');g.players[0].units.length=1
  const run=go(g,33)
  assert.ok(!run.beats.some(throwsDice))
  assert.equal(run.beats[1].before.players[0].units.length,1)
  assert.equal(run.beats[1].after.winner,1)
  assert.equal(run.final.reason,'survival')
  assert.ok(!run.beats.some(b=>b.kind==='decay'))
})
test('a winning roll still stages the third die and caps XP',()=>{
  const g=setup({faction:'warriors'});place(g,0,43,'empty')
  g.players[0].xp=19;g.players[0].resources=all(4);roll(g,6,6,5)
  const run=go(g,33)
  assert.deepEqual(run.beats.map(b=>b.kind),['travel','idol','reward'])
  assert.deepEqual(values(run.beats[2]),[5])
  assert.equal(run.beats[2].before.winner,null)
  assert.equal(run.final.winner,0)
  assert.equal(run.final.players[0].xp,20)
})
test('departure decay can cancel a move or leave an unfunded idol with no roll',()=>{
  const g=setup()
  place(g,0,43,'magic');unit(g).wait=2;g.players[0].resources=all(5)
  chooseDecay(g,'banishment')
  let run=go(g,33)
  assert.deepEqual(run.beats.map(b=>b.kind),['travel','decay'])
  assert.equal(run.final.players[0].units[0].pos,100)
  chooseDecay(g,'blight')
  run=go(g,33)
  assert.deepEqual(run.beats.map(b=>b.kind),['travel','decay','travel','idol','decay'])
  assert.equal(run.beats[1].after.players[0].units[0].pos,43)
  assert.deepEqual(run.beats[3].before.players[0].resources,all(4))
  assert.deepEqual(values(run.beats[3]),[])
})
test('multiple checks at turn start do not reveal or resolve each other early',()=>{
  const g=setup();place(g,0,80,'fertility');place(g,1,81,'ruins')
  unit(g,0).wait=1;unit(g,1).wait=1
  g.active=1;roll(g,4,5)
  const run=examine(g,{type:'end'})
  assert.deepEqual(run.beats.map(b=>b.kind),['travel','check','check'])
  const [_,a,b]=run.beats
  assert.equal(unit(a.before,1).wait,1)
  assert.deepEqual(b.before.players[0].resources,all(4))
  assert.equal(b.before.players[0].xp,0)
  assert.equal(b.after.players[0].xp,2)
})
test('a choice pre-empts subsequent checks until it is actually made',()=>{
  const g=setup()
  place(g,0,40,'magic');place(g,1,41,'ruins');unit(g,0).wait=unit(g,1).wait=1
  chooseBlessing(g,'favor');g.active=1;roll(g,5,1)
  const seq=examine(g,{type:'end'})
  assert.deepEqual(seq.beats.map(b=>b.kind),['travel','check','blessing'])
  assert.equal(seq.final.pending?.source,'favor')
  assert.equal(unit(seq.final,1).wait,1)
  const next=examine(seq.final,{type:'resource',resource:'wood'})
  assert.deepEqual(next.beats.map(b=>b.kind),['travel','check','decay'])
  assert.equal(next.beats[1].before.players[0].resources.wood,5)
})
test('opening splits only tied leaders and retains equal rolls',()=>{
  let found=0
  for(let i=0;i<200;++i){
    const g=newGame({seed:i,players:4})
    const rounds=openingRounds(g)
    assert.equal(rounds[0].length,4)
    if(rounds.length>1)found++
    rounds.forEach((list,j)=>{
      const sum=(e:typeof list[number])=>e.dice![0]+e.dice![1]
      const max=Math.max(...list.map(sum))
      const leaders=list.filter(e=>sum(e)===max).map(e=>e.player)
      assert.deepEqual(leaders,rounds[j+1]?.map(e=>e.player)??[g.first])
    })
    const marker={type:'opening' as const,index:rounds.length-1,settled:false}
    assert.deepEqual(unpack(pack(g,marker)).resume,marker)
  }
  assert.ok(found>0)
})
test('every idle and revealed moment round trips from the stable previous save',()=>{
  const g=setup({faction:'warriors'});place(g,0,43,'empty')
  g.players[0].resources=all(5);roll(g,4,5,3);chooseBlessing(g,'diary')
  const seq=go(g,33)
  for(const [index,b] of seq.beats.entries())for(const settled of [false,true]){
    const marker={type:'turn' as const,request:seq.request,index,settled}
    const {game,resume}=unpack(pack(g,marker))
    assert.deepEqual(resume,marker)
    assert.equal(saveGame(game),saveGame(g))
    const replay=sequence(game,marker.request)
    assert.deepEqual(replay.beats[index],b)
    assert.deepEqual(replay.final,seq.final)
  }
  assert.equal(unpack(pack(g,{type:'turn',request:{type:'upgrade'},index:0,settled:false})).resume,null)
  assert.equal(unpack(pack(g,{type:'opening',index:9,settled:false})).resume,null)
})
test('the traced and normal engine keep the same events and outcomes through complete matches',()=>{
  for(let i=0;i<6;++i){
    let g=newGame({seed:'direct-'+i,players:[2,3,4][i%3] as 2|3|4,faction:i%2?'explorers':null})
    let n=0
    while(g.winner===null&&n++<1000)g=examine(g,botAction(g)).final
    assert.notEqual(g.winner,null)
  }
})
