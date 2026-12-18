// Supply an OSM v0.6 JSON map extract covering the bbox in docs/DATA.md.
// Only geometry and a small set of non-personal tags go into the app.
import { readFileSync, writeFileSync } from 'node:fs'
const { elements } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const lat = 28.5456,
  lng = 77.1926
const fix = (x) => Math.round(x * 10) / 10
const nodes = new Map(
  elements
    .filter((e) => e.type === 'node')
    .map((n) => [n.id, [fix((n.lon - lng) * 97860), fix((lat - n.lat) * 110830)]]),
)
const buildings = [],
  roads = [],
  greens = [],
  rows = []
for (const { nodes: refs, id, tags: t } of elements) {
  if (!refs || !t) continue
  const points = refs.map((key) => nodes.get(key))
  if (!points.every(Boolean) || !points.some(([x, z]) => Math.abs(x) < 330 && Math.abs(z) < 315))
    continue
  if (t.building && refs[0] === refs.at(-1)) {
    const levels = Number(t['building:levels']) || null
    buildings.push({ id, name: t.name || '', levels, footprint: points.slice(0, -1) })
  } else if (t.highway && !t.area && t.highway !== 'construction') {
    roads.push({ kind: t.highway, path: points })
  } else if (t.natural === 'tree_row') rows.push(points)
  else if (['park', 'garden', 'pitch'].includes(t.leisure) || t.landuse === 'grass')
    greens.push({ id, path: points })
}
writeFileSync(
  'src/campus.json',
  JSON.stringify({
    credit: '© OpenStreetMap contributors, ODbL 1.0',
    lat,
    lng,
    buildings,
    roads,
    greens,
    rows,
  }) + '\n',
)
console.log(buildings.length, roads.length, greens.length, rows.length)
