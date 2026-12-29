import {
  ACTIONS_PER_TURN, IDOL_GOAL, RECRUIT_COST, RESOURCES, TILE_COUNTS, XP_GOAL, OUTPUT, isResource, all, buildAP, buildCost,
  buildingCount, cap, covers, idolChance, idolCost, income, upgradeCost, visibleKind,
  type Action, type Game, type Resources, type Resource, type Building,
} from './sim'
import { loss } from './sim/engine'

export type Forecast = {
  stock: Resources
  limit: number
  gross: Resources
  gain: Resources
  waste: Resources
  ap: number
  xp: number
  idols: number
  units: number
  buildings: number
}

/** Entering an idol after leaving a countdown is a committed move. A card
 * choice comes in between, and can leave the explorer unable to pay. */
export function queuedBattle(g: Game, action?: Action) {
  const next = g.queue[0], p = g.players[0]
  if (g.active !== 0 || next?.type !== 'enter' || !p.units.some(u => u.id === next.unit && u.pos === next.from)) return
  if (visibleKind(g, next.tile) !== 'idol' || g.tiles[next.tile]!.spent) return
  const price = idolCost(p)
  const stock = action ? forecast(g, action).stock : p.resources
  return { tile: next.tile, price, funded: covers(stock, price), last: p.units.length === 1 }
}
/** No rifts at a landing place. No location or probability is inferred
 * from the generator. Only public tiles and the player's own peeks count. */
export function possibleRifts(g: Game, tile: number) {
  if(tile>=100||visibleKind(g,tile)!==null||g.players.some(p=>p.gate===tile))return 0
  let left=TILE_COUNTS.rift
  for(let i=0;i<100;i++)if(visibleKind(g,i)==='rift')left--
  return Math.max(0,left)
}
export interface Source {where:number,amount:number,kind:Resource,building?:Building}
/** Only a face-up idol or a rift seen by this player can mark a step. */
export function hazardAt(g:Game,tile:number){
  if(tile>=100||g.tiles[tile]?.spent)return
  const k=visibleKind(g,tile)
  if(k==='rift'&&!g.tiles[tile].open)return 'skull'
  if(k==='idol')return covers(g.players[0].resources,idolCost(g.players[0]))?'battle':'skull'
}
/** The same public sources feed the stores inspector and the deposit animation. */
export function supplies(g:Game,id=0):Source[]{
  const sources:Source[]=[]
  const p=g.players[id]
  for(const [where,t] of g.tiles.entries()){
    if(!t.open)continue
    const b=t.building
    if(b){
      if(b.owner!==id)continue
      const kind=OUTPUT[b.kind]
      if(kind)sources.push({where,kind,amount:kind===t.kind?2:1,building:b.kind})
    }else if(isResource(t.kind)&&p.units.some(u=>u.pos===where)){
      sources.push({where,kind:t.kind,amount:1})
    }
  }
  return sources
}

/** Preview a legal human action, stopping before any draw, roll or queued effect.
 * Stock is immediate. Income assumes the resulting positions last until collection. */
export function forecast(g: Game, action?: Action): Forecast {
  const human = g.players[0]!
  const stock = { ...human.resources }
  const p = { ...human, resources: stock, units: human.units.map(u => ({ ...u })) }
  // Give the shared income rules a local board without copying hidden tile kinds,
  // the random stream, decks, queue or opponents' private information.
  const view: Game = Object.create(g, {
    players: { value: [p] },
    tiles: { value: g.tiles.slice() },
  })
  const active = g.active === 0 && g.winner === null
  let ap = active ? g.actions : 0
  let units = p.units.length
  function pay(cost: Resources) {
    for (const k of RESOURCES) stock[k] -= cost[k]
  }

  if (active && action) switch (action.type) {
    case 'move':
    case 'return': {
      const u = p.units.find(u => u.id === action.unit)!
      if (action.type === 'return') {
        u.pos = p.camp
        break
      }
      --ap
      // Leaving a timed site triggers a decay that can cancel the queued move.
      if (u.wait) break
      const to = action.to
      const kind = visibleKind(g, to, 0)
      if (kind === 'obstacle' && p.faction !== 'explorers') break
      // Assume an unknown step succeeds but give no income for an unrevealed site.
      u.pos = to
      if (kind === null) break
      const tile = g.tiles[to]!
      if (!tile.open) view.tiles[to] = { ...tile, open: true }
      if (kind === 'idol' && !tile.spent) {
        const cost = idolCost(p)
        if (!covers(stock, cost)) --units
        else {
          pay(cost)
          if (idolChance(p) === 1) ++p.idols
        }
      }
      break
    }
    case 'build':
    case 'freeBuild':
    case 'destroy': {
      if (action.type === 'build') {
        ap -= buildAP(p)
        pay(buildCost(action.building))
      }
      const building = action.type === 'destroy' ? null : { owner: 0, kind: action.building }
      view.tiles[action.tile] = { ...g.tiles[action.tile]!, building }
      if (building?.kind === 'academy') p.xp += 2
      break
    }
    case 'upgrade':
      ap -= ACTIONS_PER_TURN
      pay(upgradeCost(p))
      p.level = p.level === 1 ? 2 : 3
      p.xp += 6
      break
    case 'recruit':
    case 'heal':
      if (action.type === 'recruit') {
        ap -= ACTIONS_PER_TURN
        pay(RECRUIT_COST)
      }
      ++units
      break
    case 'research':
    case 'dream':
      if (action.type === 'research') ap -= ACTIONS_PER_TURN
      pay(action.type === 'research' ? action.pay : all(5))
      p.xp += 2
      break
    case 'resource': {
      const amount = g.pending!.amount!
      if (amount < 0) pay(loss(stock, { [action.resource]: -amount }))
      else stock[action.resource] += amount
      break
    }
    case 'convert':
      stock[action.from] -= action.amount
      stock[action.to] += action.amount
      break
    case 'swap':
      [stock[action.from], stock[action.to]] = [stock[action.to], stock[action.from]]
      break
    case 'expedite': {
      const u = p.units.find(u => u.id === action.unit)!
      const kind = visibleKind(g, u.pos, 0)
      if (kind === 'fertility') for (const k of RESOURCES) ++stock[k]
      if (kind === 'ruins') p.xp += 2
      break
    }
    case 'end': ap = 0; break
    case 'peek':
    case 'spell':
    case 'pass': break
    default: action satisfies never
  }

  const limit = cap(p)
  const gross = income(view, 0)
  const gain = all(0)
  const waste = all(0)
  for (const k of RESOURCES) {
    stock[k] = Math.min(stock[k], limit)
    gain[k] = Math.min(gross[k], limit - stock[k])
    waste[k] = gross[k] - gain[k]
  }
  const xp = Math.min(p.xp, XP_GOAL)
  if (!units || xp === XP_GOAL || p.idols === IDOL_GOAL) ap = 0
  return { stock, limit, gross, gain, waste, ap, xp, idols: p.idols, units, buildings: buildingCount(view, 0) }
}
