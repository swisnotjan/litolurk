import {RESEARCH_COST,RESOURCES,total,type Resources,type Resource} from './sim'

export type Distribution={
  pay:Resources
  editing?:Resource
  pinned?:{key:Resource,amount:number}
}

export function limits(stock:Resources,k:Resource){
  return {min:Math.max(0,RESEARCH_COST-(total(stock)-stock[k])),max:Math.min(stock[k],RESEARCH_COST)}
}

/** Every choice of two sliders determines the third. Keep the previous one
 * at the requested amount wherever possible, including on the way back from
 * a bound during a drag. Before a second slider is touched, leave a balanced
 * stock after the next harvest, just as in the initial suggestion. */
export function allocate(state:Distribution,stock:Resources,rates:Resources,key:Resource,amount:number):Distribution{
  const {min,max}=limits(stock,key)
  const value=Math.min(max,Math.max(min,Math.round(amount)))
  const pinned=state.editing===key?state.pinned:
    state.editing?{key:state.editing,amount:state.pay[state.editing]}:undefined
  const rest=RESOURCES.filter(k=>k!==key)
  const a=pinned?.key??rest[0],b=rest.find(k=>k!==a)!
  const remaining=RESEARCH_COST-value
  const target=pinned?.amount??Math.floor((remaining+stock[a]+rates[a]-stock[b]-rates[b])/2)
  const pay={...state.pay}
  pay[key]=value
  pay[a]=Math.max(0,remaining-stock[b],Math.min(remaining,stock[a],target))
  pay[b]=remaining-pay[a]
  return {pay,editing:key,pinned}
}
