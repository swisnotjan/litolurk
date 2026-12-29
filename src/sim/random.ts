/** Small, serializable PRNG for shuffles and d6 rolls. The bot never reads it.
 * Separate streams keep the map, initiative, deck shuffles and die rolls independent.
 */
export interface Random { rng: number }

export function stream(seed: string, label: string): Random {
  let n = 2166136261
  for (const c of label + '|' + seed) n = Math.imul(n ^ c.codePointAt(0)!, 16777619)
  return { rng: n >>> 0 }
}
// Mulberry32 by Tommy Ettinger, CC0. Source and rationale:
// https://gist.github.com/tommyettinger/46a874533244883189143505d203312c
export function next(r: Random): number {
  r.rng = (r.rng + 0x6d2b79f5) >>> 0
  let t = Math.imul(r.rng ^ (r.rng >>> 15), 1 | r.rng)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export function d6(r: Random): number {
  return Math.floor(next(r) * 6) + 1
}
export function shuffle<T>(r: Random, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; --i) {
    const j = Math.floor(next(r) * (i + 1))
    const v = list[i]!
    list[i] = list[j]!
    list[j] = v
  }
  return list
}
export function deck<T extends string>(counts: Readonly<Record<T, number>>): T[] {
  return (Object.keys(counts) as T[]).flatMap(key => Array<T>(counts[key]).fill(key))
}
