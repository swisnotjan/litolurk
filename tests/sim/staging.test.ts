import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {all,cap,idolChance,idolBonus,legalActions,RESOURCES,secondDie,step} from '../../src/sim'
import {chooseBlessing,chooseDecay,place,put,roll,setup} from './fixture'
import {sequence} from '../../src/timeline'

Object.assign(globalThis,{matchMedia:()=>({matches:false}),window:{},document:{baseURI:'http://localhost/'}})
after(()=>{for(const key of ['window','matchMedia','document'])Reflect.deleteProperty(globalThis,key)})
const {tradeSelection,tradePicker}=await import('../../src/trade')
const {riskPanel,rollPanel}=await import('../../src/trials')
const {eventGroup}=await import('../../src/actions')
const {prefs}=await import('../../src/state')
const {illustration}=await import('../../src/cards')
const {BLESSING_COUNTS,DECAY_COUNTS}=await import('../../src/sim')
const move={type:'move',unit:1,to:33} as const

test('odds before the throw and after each first face agree with all 288 combat outcomes',()=>{
  for(let bonus=0;bonus<=7;bonus++){
    const g=setup({faction:bonus?'explorers':null}),p=g.players[0]
    p.level=Math.max(1,Math.min(3,bonus))
    p.diaries=Math.max(0,bonus-p.level)
    p.resources=all(5)
    assert.equal(idolBonus(p),bonus)
    place(g,0,43,'empty')
    let wins=0
    for(let first=1;first<=6;first++){
      const {faces,need,maximum}=secondDie(first,bonus)
      let count=0
      for(let second=1;second<=6;second++){
        roll(g,first,second)
        const event=step(g,move).log.find(e=>e.id>=g.nextEvent&&e.type==='idol')!
        assert.deepEqual(event.dice,[first,second])
        assert.equal(event.success,first+second+bonus>=9)
        assert.equal(event.success,second>=need)
        if(event.success)count++
      }
      assert.equal(maximum,first+bonus+6)
      assert.equal(count,faces)
      wins+=count
    }
    assert.equal(idolChance(p),wins/36)
    const panel=riskPanel(g,1,33)
    assert.ok(panel.includes('>'+Math.round(wins*100/36)+'%</strong>'))
    assert.equal(panel.includes('data-act="deck-decay"'),wins<36)
  }
})

test('until settlement the same wager has identical HTML for every hidden outcome',()=>{
  const g=setup({faction:'explorers'})
  place(g,0,43,'empty')
  g.players[0].resources=all(5)
  for(const language of ['ru','en'] as const){
    prefs.language=language
    const frames=new Set<string>()
    for(const [a,b] of [[1,1],[3,4],[3,5],[6,6]]){
      roll(g,a,b)
      const beats=sequence(g,move).beats
      const i=beats.findIndex(b=>b.kind==='idol')
      const html=rollPanel(beats[i],'rolling',beats[i+1])
      assert.doesNotMatch(html,/rolled-sum|next-die|class="verdict"|hits|misses/)
      frames.add(html)
    }
    assert.equal(frames.size,1)
  }
  prefs.language='ru'
})

test('all 17 cards have distinct illustrated faces without exposing shuffled deck positions',()=>{
  const cards=[...Object.keys(BLESSING_COUNTS),...Object.keys(DECAY_COUNTS)] as Array<Parameters<typeof illustration>[0]>
  const prints=cards.map(illustration)
  assert.equal(prints.length,17)
  assert.equal(new Set(prints).size,prints.length)
  assert.ok(prints.every(markup=>/cards-[abc]\.webp/.test(markup)))
})

test('the two resource rows reach every trade and preserve quantity up to the new legal limit',()=>{
  for(const source of ['merchants','invention'] as const){
    const g=setup({faction:'merchants'}),p=g.players[0]
    g.pending={source}
    for(const level of [1,2,3]){
      p.level=level
      const max=cap(p)
      const values=[0,1,Math.floor(max/2),max-1,max]
      for(const food of values)for(const ore of values)for(const wood of values){
        p.resources={food,ore,wood}
        const before=JSON.stringify(g)
        const actions=legalActions(g)
        if(!actions.length){assert.equal(tradePicker(g,actions,-1),undefined);continue}
        const trades=actions.filter(a=>a.type==='convert')
        for(const entry of trades){
          const from=tradeSelection(actions,-1,'give',entry.from)
          const to=tradeSelection(actions,from,'take',entry.to)
          const pair=actions[to]
          assert.ok(pair.type==='convert')
          assert.equal(pair.from,entry.from)
          assert.equal(pair.to,entry.to)
          assert.equal(pair.amount,1)
          const index=actions.indexOf(entry)
          for(const k of RESOURCES){
            const i=tradeSelection(actions,index,'take',k)
            const limit=Math.min(p.resources[entry.from],max-p.resources[k],source==='merchants'?5:10)
            if(k===entry.from||!limit)assert.equal(i,index)
            else assert.deepEqual(actions[i],{type:'convert',from:entry.from,to:k,amount:Math.min(entry.amount,limit)})
          }
        }
        assert.equal(before,JSON.stringify(g))
      }
    }
  }
})

test('a chained draw never exposes the next card in the current illustration',()=>{
  const faces=new Set<string>()
  for(const decay of ['corrosion','gravity','distortion'] as const){
    const g=setup()
    put(g,94,'cache')
    chooseBlessing(g,'duplicity')
    chooseDecay(g,decay)
    const run=sequence(g,{type:'move',unit:1,to:94})
    const first=run.beats.find(b=>b.kind==='blessing')!
    const second=run.beats.find(b=>b.kind==='decay')!
    const head=eventGroup(first.after,first.events,-1,-1)
    const next=eventGroup(second.after,second.events,-1,-1)
    assert.ok(head.includes(illustration('duplicity')))
    assert.ok(!head.includes(illustration(decay)))
    assert.ok(next.includes(illustration(decay)))
    faces.add(head)
  }
  assert.equal(faces.size,1)
})
