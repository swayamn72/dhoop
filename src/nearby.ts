import { canPin, distance, roads, site } from './site'
import { daylight, shade, sunAt, type Point } from './sun'

// 2 m grid inside 36 m. Only suggest open ground away from mapped roads,
// trunks and walls. This is a straight-line suggestion, not a walking route.
const offsets: Point[] = []
for (let x = -36; x <= 36; x += 2)
  for (let z = -36; z <= 36; z += 2) {
    if (Math.hypot(x, z) <= 36 && (x || z)) offsets.push([x, z])
  }
offsets.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
const streets = roads.filter((r) => r.width >= 5)
function open(p: Point) {
  if (!canPin(p) || site.trees.some((t) => distance(t.center, p) < 1.5)) return false
  if (
    !(
      [
        [-1, 0],
        [1, 0],
        [0, 1],
        [0, -1],
      ] as Point[]
    ).every(([dx, dz]) => canPin([p[0] + dx, p[1] + dz]))
  )
    return false
  return !streets.some((r) =>
    r.path.some((a, i) => {
      if (!i) return false
      const b = r.path[i - 1],
        dx = b[0] - a[0],
        dz = b[1] - a[1]
      const u = Math.min(
        1,
        Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)),
      )
      return distance(p, [a[0] + dx * u, a[1] + dz * u]) < r.width / 2 + 1
    }),
  )
}
export function nearby(origin: Point, date: string, minute: number, duration: number) {
  if (minute + duration > daylight(site, date).end) return null
  const samples = Array.from({ length: duration }, (_, i) => sunAt(site, date, minute + i))
  const last = samples.pop()!
  // Reject spots that lose their light by the end before checking every minute.
  for (const [dx, dz] of offsets) {
    const p: Point = [origin[0] + dx, origin[1] + dz]
    if (!open(p) || shade(site, p, last) || samples.some((sun) => shade(site, p, sun))) continue
    const octant = (Math.round((Math.atan2(dx, -dz) * 4) / Math.PI) + 8) % 8
    return {
      point: p,
      metres: Math.round(Math.hypot(dx, dz)),
      direction: ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][
        octant
      ],
    }
  }
  return null
}
