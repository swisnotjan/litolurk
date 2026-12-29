import {unpack} from './timeline'

/** One document can hand an in-progress game to its own immediate reload.
 * Navigation to a different game or a fresh tab never imports this copy.
 * The persistent slot takes precedence, including a game finished elsewhere. */
export type SavedView={game:string,view:string|null}
const slot='litolurk.reload'
let documentId:number|undefined

export function parkForReload(copy:SavedView|null){
  try{
    sessionStorage.removeItem(slot)
    if(copy&&documentId)sessionStorage.setItem(slot,JSON.stringify({...copy,documentId,path:location.pathname}))
  }catch{/* Closing the page must also work if storage is blocked. */}
}

export function takeReload():SavedView|null{
  try{
    // Keep only an identifier in history. If the preceding page could not
    // access sessionStorage, any stranded snapshot belongs to an older page.
    const state=history.state
    if(state!==null&&(typeof state!=='object'||Array.isArray(state)))return null
    const previous=state?.litolurkDocument
    history.replaceState({...state,litolurkDocument:performance.timeOrigin},'')
    documentId=performance.timeOrigin
    const raw=sessionStorage.getItem(slot)
    if(!raw)return null
    sessionStorage.removeItem(slot)
    const nav=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined
    if(nav?.type!=='reload')return null
    const copy=JSON.parse(raw)
    if(!previous||copy?.documentId!==previous||copy.path!==location.pathname||typeof copy.game!=='string')return null
    return {game:copy.game,view:typeof copy.view==='string'?copy.view:null}
  }catch{return null}
}

export function openSlot(primary:SavedView|null,reload:SavedView|null){
  let invalid=false
  for(const entry of [primary,reload]){
    if(!entry)continue
    try{
      const data=unpack(entry.game)
      if(data.game.winner!==null)return null
      const view=entry.view??(entry.game===reload?.game?reload.view:null)
      return {...data,view,temporary:entry!==primary}
    }catch{invalid=true}
  }
  if(invalid)throw Error('Invalid saved game')
  return null
}
