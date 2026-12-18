// src/walk.ts
import { roads, site, distance, isBuilding } from './site'
import { sunAt, shade, indexBounds, type Point } from './sun'

export type Walk = {
  path: Point[]
  metres: number
  seconds: number
  sunSeconds: number
  segments: { a: Point; b: Point; lit: boolean }[]
}

export const stops: { id: string; name: string; point: Point }[] = [
  { id: 'library', name: 'Library west', point: [-148.6, 132] },
  { id: 'square', name: 'Red Square', point: [-130.5, 46.5] },
  { id: 'cafe', name: 'Café path', point: [-72, 124] },
  { id: 'lawn', name: 'Bio-Tech Lawns', point: [34.2, 25.3] },
  { id: 'avenue', name: 'Central Avenue', point: [66.4, 111.5] },
  { id: 'east', name: 'East lawn path', point: [161.6, 76.6] },
]

// Indices and stop coordinates refer to the bundled campus.json snapshot only.
// The bounded search is exhaustive on this small graph. Check candidate counts
// for all stop pairs before adding roads or increasing the detour allowance.
export const ROAD_IDS = [0, 1, 5, 8, 9, 19, 22, 23, 29, 45, 60, 61, 83, 92, 93, 95] as const
const SPEED = 1.25
const STEP = 4
const DETOUR = 1.35
const EPS = 1e-9

type Sun = ReturnType<typeof sunAt>
export type Graph = { pts: Point[]; index: Map<string, number>; adj: { to: number; len: number }[][] }

const key = (p: Point) => `${p[0]},${p[1]}`
const inBox = ([x, z]: Point) => x >= -190 && x <= 170 && z >= 0 && z <= 190
const lerp = (a: Point, b: Point, t: number): Point =>
  t >= 1 ? [b[0], b[1]] : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

function clearOfBuildings(a: Point, b: Point, len: number): boolean {
  for (let d = 1; d < len; d++) if (isBuilding(lerp(a, b, d / len))) return false
  return true
}

let graph: Graph | undefined

export function walkGraph(): Graph {
  if (graph) return graph
  const pts: Point[] = []
  const index = new Map<string, number>()
  const adj: { to: number; len: number }[][] = []
  const seen = new Set<string>()
  const vertex = (p: Point) => {
    const k = key(p)
    let i = index.get(k)
    if (i === undefined) {
      i = pts.length
      index.set(k, i)
      pts.push([p[0], p[1]])
      adj.push([])
    }
    return i
  }
  for (const r of ROAD_IDS) {
    const road = roads[r]
    if (!road) throw new Error(`Road ${r} is missing from the OSM snapshot`)
    for (let k = 1; k < road.path.length; k++) {
      const a = road.path[k - 1]!
      const b = road.path[k]!
      if (!inBox(a) || !inBox(b)) continue
      const len = distance(a, b)
      if (!(len > 0)) continue
      const edge = [key(a), key(b)].sort().join('|')
      if (seen.has(edge)) continue
      seen.add(edge)
      if (!clearOfBuildings(a, b, len)) continue
      const i = vertex(a)
      const j = vertex(b)
      adj[i]!.push({ to: j, len })
      adj[j]!.push({ to: i, len })
    }
  }
  return (graph = { pts, index, adj })
}

/** Distances to `dest` and next hop toward it (deterministic O(V²) Dijkstra). */
function dijkstra(g: Graph, dest: number) {
  const n = g.pts.length
  const dist: number[] = new Array<number>(n).fill(Infinity)
  const next: number[] = new Array<number>(n).fill(-1)
  const done: boolean[] = new Array<boolean>(n).fill(false)
  dist[dest] = 0
  for (;;) {
    let u = -1
    for (let i = 0; i < n; i++)
      if (!done[i] && dist[i]! < Infinity && (u < 0 || dist[i]! < dist[u]!)) u = i
    if (u < 0) break
    done[u] = true
    for (const { to, len } of g.adj[u]!) {
      if (dist[u]! + len < dist[to]! - EPS) {
        dist[to] = dist[u]! + len
        next[to] = u
      }
    }
  }
  return { dist, next }
}

function resolve(id: string): { id: string; name: string; point: Point } {
  const stop = stops.find((s) => s.id === id)
  if (!stop)
    throw new Error(`Unknown stop "${id}"; expected one of: ${stops.map((s) => s.id).join(', ')}`)
  return stop
}

function evaluate(
  g: Graph,
  ids: number[],
  date: string,
  minute: number,
  lit: Map<string, boolean>,
  suns: Map<number, Sun>,
): Walk {
  const path = ids.map((i) => g.pts[i]!)
  const segments: Walk['segments'] = []
  let metres = 0
  let seconds = 0
  let sunSeconds = 0
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1]!
    const b = path[k]!
    const len = distance(a, b)
    const n = Math.max(1, Math.ceil(len / STEP))
    const dt = len / n / SPEED
    for (let i = 0; i < n; i++) {
      const m = Math.min(1439, minute + Math.floor((seconds + dt / 2) / 60))
      const ck = `${key(a)}>${key(b)}#${i}@${m}`
      let isLit = lit.get(ck)
      if (isLit === undefined) {
        if (!suns.has(m)) suns.set(m, sunAt(site, date, m))
        isLit = shade(site, lerp(a, b, (i + 0.5) / n), suns.get(m)!) === null
        lit.set(ck, isLit)
      }
      segments.push({ a: lerp(a, b, i / n), b: lerp(a, b, (i + 1) / n), lit: isLit })
      seconds += dt
      if (isLit) sunSeconds += dt
    }
    metres += len
  }
  return { path, metres, seconds, sunSeconds, segments }
}

const fraction = (w: Walk) => (w.seconds > 0 ? w.sunSeconds / w.seconds : 0)

export function compareWalks(
  from: string,
  to: string,
  date: string,
  minute: number,
): { shortest: Walk; sunny: Walk; count: number } {
  if (from === to) throw new Error(`Choose two different stops (got "${from}" twice)`)
  if (!Number.isInteger(minute) || minute < 0 || minute > 1439)
    throw new RangeError(`minute must be an integer IST minute 0-1439, got ${minute}`)
  const a = resolve(from)
  const b = resolve(to)
  const g = walkGraph()
  indexBounds(site)
  const s = g.index.get(key(a.point))
  const t = g.index.get(key(b.point))
  if (s === undefined) throw new Error(`Stop "${a.id}" is not a vertex of the walk graph`)
  if (t === undefined) throw new Error(`Stop "${b.id}" is not a vertex of the walk graph`)

  const { dist, next } = dijkstra(g, t)
  if (dist[s] === Infinity) throw new Error(`No walkable path from "${a.id}" to "${b.id}"`)

  const shortestIds = [s]
  for (let u = s; u !== t;) shortestIds.push((u = next[u]!))

  const limit = dist[s]! * DETOUR + 1e-6
  const candidates: number[][] = []
  const onPath = new Uint8Array(g.pts.length)
  const stack = [s]
  const dfs = (u: number, used: number) => {
    if (u === t) {
      candidates.push([...stack])
      return
    }
    for (const { to: v, len } of g.adj[u]!) {
      if (onPath[v] || used + len + dist[v]! > limit) continue
      onPath[v] = 1
      stack.push(v)
      dfs(v, used + len)
      stack.pop()
      onPath[v] = 0
    }
  }
  onPath[s] = 1
  dfs(s, 0)

  const lit = new Map<string, boolean>()
  const suns = new Map<number, Sun>()
  const shortest = evaluate(g, shortestIds, date, minute, lit, suns)
  let sunny = shortest
  for (const ids of candidates) {
    const w = evaluate(g, ids, date, minute, lit, suns)
    const df = fraction(w) - fraction(sunny)
    if (df > EPS || (Math.abs(df) <= EPS && w.metres < sunny.metres - EPS)) sunny = w
  }
  return { shortest, sunny, count: candidates.length }
}
