import map from './campus.json'
import { isInside, type Point, type Tree, type Site } from './sun'

export type Spot = { id: string; name: string; point: Point; description: string }
export const spots: Spot[] = [
  {
    id: 'lawn',
    name: 'Bio-Tech Lawns',
    point: [96, 43],
    description: 'Open grass between the tree rows, east of the main building.',
  },
  {
    id: 'square',
    name: 'Red Square',
    point: [-120, 45],
    description: 'The open courtyard south of Block 2, across from the library.',
  },
  {
    id: 'library',
    name: 'Library Green',
    point: [-151, 134],
    description: 'The grass just beyond the southwest corner of Central Library.',
  },
  {
    id: 'cafe',
    name: 'Nescafé Corner',
    point: [-83, 105],
    description: 'Outside the coffee kiosk between Central Library and Dogra Hall.',
  },
  {
    id: 'garden',
    name: 'Avenue Walk',
    point: [27, 115],
    description: 'A tree-lined stretch of Central Avenue near the south lawn.',
  },
]
const heights: Record<number, number> = {
  44408525: 23,
  358757485: 12,
  1097568674: 14,
  272259458: 13,
  1097564988: 4,
  1097564985: 3,
  1097564986: 3,
}
const buildings = map.buildings.map((b) => ({
  name: b.name || 'Nearby building',
  footprint: b.footprint as Point[],
  height: heights[b.id] ?? (b.levels ?? 3) * 3.6,
}))

export const roads = map.roads.map((r) => ({
  ...r,
  path: r.path as Point[],
  width: ['footway', 'path', 'steps', 'pedestrian', 'cycleway'].includes(r.kind)
    ? 2.8
    : r.kind === 'service'
      ? 5
      : 8,
}))
export const greens = map.greens as { id: number; path: Point[] }[]
export function distance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}
function toSegment(p: Point, a: Point, b: Point) {
  const x = b[0] - a[0],
    z = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1)))
  return distance(p, [a[0] + t * x, a[1] + t * z])
}

export const isBuilding = (p: Point) => buildings.some((b) => isInside(p, b.footprint))
export function inBounds(p: Point) {
  return Math.abs(p[0]) <= 205 && p[1] >= -90 && p[1] <= 215
}
export const canPin = (p: Point) => inBounds(p) && !isBuilding(p)
export const pinSpot = (point: Point): Spot => ({
  id: 'pin',
  name: 'Dropped pin',
  point,
  description: 'An outdoor point you picked on the map. Check access on campus.',
})

// Deterministic estimates so the API, map and offline forecasts see identical trees.
export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
function vegetation() {
  const trees: Tree[] = []
  const random = randomSequence(122)
  function plant(center: Point, r: number) {
    const ry = r * (0.86 + random() * 0.5)
    if (isBuilding(center) || trees.some((t) => distance(center, t.center) < (t.radius + r) * 0.68))
      return
    if (spots.some((s) => distance(s.point, center) < r + 1)) return
    trees.push({ center, radius: r, cy: ry + 2.4, ry })
  }
  for (const path of map.rows) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        dx = path[i][0] - x,
        dz = path[i][1] - z
      const n = Math.ceil(Math.hypot(dx, dz) / 9)
      for (let j = 0; j < n; j++) plant([x + (dx * j) / n, z + (dz * j) / n], 3.2 + random() * 1.6)
    }
  }
  for (let i = 0; i < 710; i++) {
    const p: Point = [random() * 560 - 280, random() * 400 - 150]
    const r = 2.2 + random() * 3.3
    if (greens.some((g) => isInside(p, g.path))) continue
    if (
      roads.some((road) =>
        road.path.some((b, i) => i > 0 && toSegment(p, road.path[i - 1], b) < road.width / 2 + 1.4),
      )
    )
      continue
    if (
      buildings.some((b) =>
        b.footprint.some((a, i) => toSegment(p, a, b.footprint[(i + 1) % b.footprint.length]) < r * 0.9),
      )
    )
      continue
    plant(p, r)
  }
  return trees
}
export const site: Site = { lat: map.lat, lng: map.lng, buildings, trees: vegetation() }
export function coordinates([x, z]: Point) {
  return [(site.lat - z / 110830).toFixed(6), (site.lng + x / 97860).toFixed(6)].join(',')
}
