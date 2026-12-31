import {test} from 'node:test'
import assert from 'node:assert/strict'
import {all,total,RESEARCH_COST,RESOURCES,researchPayments} from '../../src/sim'
import {allocate,limits,type Distribution} from '../../src/payment'

test('Across every possible warehouse, each legal research receipt is reachable with two sliders',()=>{
  let checked=0
  for(let food=0;food<=15;food++)for(let ore=0;ore<=15;ore++)for(let wood=0;wood<=15;wood++){
    const stock={food,ore,wood},payments=researchPayments(stock)
    if(!payments.length)continue
    for(const k of RESOURCES){
      const {min,max}=limits(stock,k)
      const offered=payments.map(p=>p[k])
      assert.equal(min,Math.min(...offered))
      assert.equal(max,Math.max(...offered))
      const [a,b]=RESOURCES.filter(x=>x!==k)
      const rates={food:0,ore:3,wood:1}
      const start={pay:payments.at(-1)!}
      for(const wanted of payments){
        const x=allocate(start,stock,rates,a,wanted[a])
        assert.equal(total(x.pay),RESEARCH_COST)
        for(const z of RESOURCES)assert.ok(x.pay[z]>=0&&x.pay[z]<=stock[z])
        const y=allocate(x,stock,rates,b,wanted[b])
        if(y.pay[a]!==wanted[a]||y.pay[b]!==wanted[b]||y.pay[k]!==wanted[k])assert.deepEqual(y.pay,wanted)
        checked++
      }
    }
  }
  assert.ok(checked>100000)
})
test('Dragging past a previous selection and back restores it',()=>{
  const stock=all(15),rates=all(1)
  let s:Distribution={pay:all(5)}
  s=allocate(s,stock,rates,'food',8)
  s=allocate(s,stock,rates,'ore',3)
  assert.deepEqual(s.pay,{food:8,ore:3,wood:4})
  s=allocate(s,stock,rates,'ore',15)
  assert.deepEqual(s.pay,{food:0,ore:15,wood:0})
  s=allocate(s,stock,rates,'ore',3)
  assert.deepEqual(s.pay,{food:8,ore:3,wood:4})
  s=allocate(s,stock,rates,'wood',9)
  assert.deepEqual(s.pay,{food:3,ore:3,wood:9})
})
