import type { Blessing, Building, Decay, Faction, Player, Resource, Resources, Side, TileKind } from './types'

export const RESOURCES: readonly Resource[] = ['food', 'ore', 'wood']
export const BUILDINGS: readonly Building[] = ['farm', 'mine', 'sawmill', 'academy']
export const SIDES: readonly Side[] = ['south', 'west', 'north', 'east']
export const FACTIONS: readonly Faction[] = ['explorers', 'merchants', 'warriors', 'builders']
export const IDOL_TILES: readonly number[] = [33, 36, 63, 66]
export const TILE_COUNTS: Readonly<Record<TileKind, number>> = {
  empty: 30, obstacle: 14, spirit: 8, food: 6, ore: 6, wood: 6, idol: 4, village: 4,
  magic: 4, fertility: 4, ruins: 3, burial: 3, altar: 2, rift: 2, lightning: 2, cache: 2,
}
export const BLESSING_COUNTS: Readonly<Record<Blessing, number>> = {
  diary: 4, welcome: 3, favor: 3, mischief: 3, patience: 2, invention: 2, composition: 1,
  devotion: 1, dream: 1, arrival: 1, duplicity: 1,
}
export const DECAY_COUNTS: Readonly<Record<Decay, number>> = {
  blight: 7, corrosion: 7, distortion: 6, banishment: 5, detachment: 2, gravity: 2,
}

export const WAIT_TURNS: Partial<Record<TileKind, number>> = { magic: 3, fertility: 2, ruins: 4 }
export const OUTPUT: Record<Building, Resource | null> = {
  farm: 'food', mine: 'ore', sawmill: 'wood', academy: null,
}
export const MAX_UNITS = 5
export const ACTIONS_PER_TURN = 3
export const XP_GOAL = 20
export const IDOL_GOAL = 3
export const RESEARCH_COST = 15
export const RECRUIT_COST = all(10)

export function all(n: number): Resources {
  return { food: n, ore: n, wood: n }
}
export function cap(p: Player): number {
  return p.level * 5
}
export function buildAP(p: Player): number {
  return p.faction === 'builders' && p.level >= 2 ? 2 : 3
}
export function buildCost(kind: Building): Resources {
  if (kind === 'academy') return { food: 0, ore: 5, wood: 5 }
  return { ...all(3), [OUTPUT[kind]!]: 0 }
}
export function upgradeCost(p: Player): Resources {
  return all(cap(p))
}
export function idolCost(p: Player): Resources {
  return all(p.faction === 'warriors' ? 4 : 5)
}
/** In the optional faction rules, the camp contributes its level to the roll. */
export function idolBonus(p: Player): number {
  return p.diaries + (p.faction ? p.level : 0)
}
export const IDOL_TARGET = 9
/** Only the face which has already landed can narrow the possible outcomes. */
export function secondDie(first:number, bonus:number) {
  const need = IDOL_TARGET - first - bonus
  const faces = Math.max(0, Math.min(6, 7 - need))
  return {need, faces, maximum: first + bonus + 6}
}
/** Exact success probability after paying. 2d6 + bonus must exceed eight. */
export function idolChance(p: Player): number {
  const bonus = idolBonus(p)
  let outcomes = 0
  for (let a = 1; a <= 6; ++a) outcomes += secondDie(a, bonus).faces
  return outcomes / 36
}
export function total(r: Resources): number {
  return r.food + r.ore + r.wood
}
export function covers(r: Resources, cost: Resources): boolean {
  return r.food >= cost.food && r.ore >= cost.ore && r.wood >= cost.wood
}
export function isResource(kind: TileKind | null): kind is Resource {
  return kind === 'food' || kind === 'ore' || kind === 'wood'
}
