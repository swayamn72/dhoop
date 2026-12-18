import { site, greens, roads, randomSequence, type Spot } from './site'
import type { Point, Sun, Building, Tree } from './sun'

export type View = { width: number; height: number; center: Point; zoom: number; flat: boolean }
export const home: Point = [-20, 72]
export function camera(v: View) {
  const {
    width: w,
    height: h,
    flat,
    center: [ox, oz],
  } = v
  const small = w < 610
  const yaw = flat ? 0 : 0.19,
    c = Math.cos(yaw),
    s = Math.sin(yaw)
  const pitch = flat ? 1 : 0.74,
    lift = Math.sqrt(1 - pitch * pitch)
  const k = Math.min(w / (small ? 360 : 421), h / 222) * v.zoom
  const cx = w * 0.49,
    cy = h * (small ? 0.465 : 0.445)
  function screen([x, z]: Point, y = 0): Point {
    return [
      cx + ((x - ox) * c + (z - oz) * s) * k,
      cy + (((z - oz) * c - (x - ox) * s) * pitch - y * lift) * k,
    ]
  }
  function ground(px: number, py: number): Point {
    const u = (px - cx) / k,
      d = (py - cy) / (k * pitch)
    return [ox + c * u - s * d, oz + s * u + c * d]
  }
  return { screen, ground, k, pitch, c, s, lift, yaw }
}
type Ctx = CanvasRenderingContext2D
type Camera = ReturnType<typeof camera>

function path(g: Ctx, pts: Point[], close = true) {
  g.beginPath()
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    if (i) g.lineTo(p[0], p[1])
    else g.moveTo(p[0], p[1])
  }
  if (close) g.closePath()
}
function polygon(g: Ctx, pts: Point[], fill: string, line?: string, size = 0.45) {
  path(g, pts)
  g.fillStyle = fill
  g.fill()
  if (line) {
    g.strokeStyle = line
    g.lineWidth = size
    g.stroke()
  }
}
function line(g: Ctx, pts: Point[], color: string, size: number) {
  path(g, pts, false)
  g.strokeStyle = color
  g.lineWidth = size
  g.stroke()
}
function disk(g: Ctx, x: number, y: number, r: number, color: string) {
  g.beginPath()
  g.arc(x, y, r, 0, 2 * Math.PI)
  g.fillStyle = color
  g.fill()
}
function world(g: Ctx, cam: Camera) {
  const { c, s, k, pitch, screen } = cam
  const [x, y] = screen([0, 0])
  g.transform(k * c, -k * s * pitch, k * s, k * c * pitch, x, y)
}
function terrain(g: Ctx, cam: Camera) {
  g.save()
  world(g, cam)
  const random = randomSequence(13)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  g.fillStyle = '#e6e1c8'
  g.fillRect(-1500, -1500, 3000, 3000)
  for (const { id, path: p } of greens) {
    const square = id === 1393554759
    polygon(g, p, square ? '#e3af88' : '#bdd092', square ? '#d39877' : '#acc17e', 0.9)
    g.save()
    g.clip()
    g.strokeStyle = square ? '#f4d2ac60' : '#dae9a437'
    g.lineWidth = square ? 0.38 : 7
    for (let i = -350; i < 420; i += square ? 4 : 14) {
      g.beginPath()
      g.moveTo(i, -240)
      g.lineTo(i + 210, 330)
      g.stroke()
    }
    g.restore()
  }
  // Flecks of grass and gravel keep the ground readable at high zoom.
  for (let i = 0; i < 2800; i++) {
    g.fillStyle = i % 2 ? '#fffce653' : '#95876520'
    g.fillRect(random() * 620 - 310, random() * 455 - 170, 0.35 + random() * 1.15, 0.55)
  }
  for (const { path: p, width } of roads) line(g, p, '#cdc6ac', width + 2)
  for (const { path: p, width } of roads) line(g, p, '#fff7e3', width + 1.2)
  for (const { path: p, width } of roads) {
    if (width < 5) continue
    line(g, p, '#f7efd9', width - 0.7)
    if (width >= 7) {
      g.setLineDash([3.3, 3.8])
      line(g, p, '#d9cdb4', 0.45)
      g.setLineDash([])
    }
  }
  for (const b of site.buildings) {
    path(g, b.footprint)
    g.strokeStyle = '#bcac8e55'
    g.lineWidth = 4
    g.stroke()
    g.strokeStyle = '#fff3d9'
    g.lineWidth = 2
    g.stroke()
  }
  // Draw crossings at the central avenue junction.
  for (const [x, z] of [
    [52, 112],
    [68, 106],
    [57, 100],
    [-88, 164],
  ]) {
    g.save()
    g.translate(x, z)
    g.rotate(-0.36)
    g.fillStyle = '#d7ccb4'
    for (let i = -3; i <= 3; i++) g.fillRect(-2, i * 1.1, 4, 0.55)
    g.restore()
  }
  g.restore()
}

// Project each roof and wall along the solar ray onto a horizontal seat plane.
// Draw opaque into a separate layer for a single tint even where shadows overlap.
function shadows(g: Ctx, cam: Camera, sun: Sun) {
  g.save()
  world(g, cam)
  const dx = -sun.x / sun.y,
    dz = -sun.z / sun.y
  const color = '#363e59'
  g.fillStyle = color
  for (const { footprint: p, height } of site.buildings) {
    const cap = p.map(([x, z]) => [x + dx * (height - 0.65), z + dz * (height - 0.65)] as Point)
    polygon(g, cap, color)
    g.strokeStyle = color
    g.lineWidth = 0.28
    for (let i = 0; i < p.length; i++) {
      const j = (i + 1) % p.length
      path(g, [p[i], p[j], cap[j], cap[i]])
      g.fill()
      g.stroke()
    }
  }
  const tilt = Math.atan2(dz, dx)
  for (const {
    center: [x, z],
    cy,
    radius,
    ry,
  } of site.trees) {
    g.beginPath()
    const major = Math.hypot(radius, ry * Math.hypot(dx, dz))
    g.ellipse(x + dx * (cy - 0.65), z + dz * (cy - 0.65), major, radius, tilt, 0, Math.PI * 2)
    g.fill()
  }
  g.restore()
}
function building(g: Ctx, b: Building, cam: Camera, index: number) {
  const { screen, k, lift, c, s } = cam
  const height = b.height * k * lift
  const p = b.footprint.map((v) => screen(v))
  const roof = p.map(([x, y]) => [x, y - height] as Point)
  const warm = index % 5 === 1 || index % 9 === 2
  if (height > 0) {
    const faces = p.map((a, i) => ({ i, y: a[1] + p[(i + 1) % p.length][1] })).sort((a, b) => a.y - b.y)
    for (const { i } of faces) {
      const j = (i + 1) % p.length,
        a = p[i],
        d = p[j],
        dx = d[0] - a[0],
        dy = d[1] - a[1]
      const length = Math.hypot(dx, dy) / k
      if (length < 0.15) continue
      const light = Math.abs(dx) > Math.abs(dy)
      polygon(
        g,
        [a, d, roof[j], roof[i]],
        warm ? (light ? '#db986e' : '#b4775a') : light ? '#ddc6a5' : '#baa890',
        '#b39a7d',
        0.45,
      )
      g.save()
      g.transform(dx / length, dy / length, 0, -height / b.height, ...a)
      g.fillStyle = light ? '#907e64' : '#796d5d'
      g.fillRect(0, 0.05, length, 0.7)
      const stories = Math.max(1, Math.round(b.height / 3.6)),
        bays = Math.floor(length / 3)
      for (let floor = 0; floor < stories; floor++) {
        const bottom = ((floor + 0.31) * b.height) / stories
        g.fillStyle = '#ffffff4d'
        g.fillRect(0, bottom - 0.25, length, 0.3)
        for (let n = 0; n < bays; n++) {
          const x = ((n + 0.2) * length) / bays
          g.fillStyle = light ? '#85796b' : '#6f695e'
          g.fillRect(x, bottom, (length / bays) * 0.56, 1.55)
          g.fillStyle = '#dfe3d638'
          g.fillRect(x, bottom, (length / bays) * 0.56, 0.92)
        }
      }
      g.restore()
    }
  }
  polygon(g, roof, warm ? '#efbe8a' : '#fbedd4', '#b39b7c', Math.max(0.6, k * 0.48))
  g.save()
  g.clip()
  g.strokeStyle = warm ? '#ffdbac' : '#fffaf0'
  g.lineWidth = 2.2 * k
  g.stroke()
  const rnd = randomSequence(index + 43)
  const long = b.footprint
    .map(([x, z], i) => {
      const [u, v] = b.footprint[(i + 1) % p.length]
      return { x, z, dx: u - x, dz: v - z, len: Math.hypot(u - x, v - z) }
    })
    .sort((l, r) => r.len - l.len)[0]
  if (long.len > 16) {
    const { x, z, dx, dz, len } = long
    const [sx, sy] = screen([x, z], b.height)
    g.transform(k * c, -k * s * cam.pitch, k * s, k * c * cam.pitch, sx, sy)
    g.rotate(Math.atan2(dz, dx))
    for (const side of [1, -1]) {
      g.fillStyle = '#95754840'
      g.fillRect(0, 1.2 * side, len, 0.32)
      for (let i = 4; i < len - 5; i += 10 + rnd() * 23) {
        const wide = 3 + rnd() * 4
        g.fillStyle = '#bdaa8d'
        g.fillRect(i + 0.54, side * 6 + 0.85, wide, side * 4)
        g.fillStyle = '#fff6e1'
        g.fillRect(i, side * 6, wide, side * 4)
        g.fillStyle = '#dccbad'
        g.fillRect(i + 0.6, side * 6.6, wide - 1.2, side * 2.8)
      }
    }
  }
  g.restore()
}
const colors = [
  ['#758844', '#95ac55', '#bdd070'],
  ['#849049', '#a4b257', '#d0d675'],
  ['#6b854c', '#92a861', '#b5c875'],
  ['#718350', '#8fa461', '#b9ca80'],
  ['#c68236', '#e8a241', '#fac659'],
  ['#ae612e', '#de7b36', '#ffae4d'],
  ['#90984b', '#bbba59', '#dddd76'],
  ['#4e7751', '#679563', '#8fb36b'],
]
function tree(g: Ctx, t: Tree, cam: Camera, i: number) {
  const { k, screen, lift } = cam
  const [x, y] = screen(t.center, t.cy)
  const r = k * t.radius,
    random = randomSequence(1000 + i * 77633)
  const [dark, green, light] = colors[Math.floor(random() * colors.length)]
  if (lift) {
    line(
      g,
      [
        [x, y],
        [x, y + t.cy * lift * k],
      ],
      '#8a6943',
      Math.max(1, k * 0.65),
    )
  }
  g.save()
  g.translate(x, y)
  g.scale(r, Math.hypot(r * cam.pitch, k * t.ry * lift))
  disk(g, 0, 0.08, 1, dark)
  disk(g, -0.08, -0.06, 0.94, green)
  for (let j = 0; j < 8; j++) {
    const theta = j * 2.4
    const v = 0.18 + random() * 0.53
    const dx = Math.cos(theta) * v,
      dz = Math.sin(theta) * v
    disk(g, dx, dz, 0.24 + random() * 0.21, dx + dz < -0.24 ? light : dx + dz > 0.6 ? dark : green)
  }
  disk(g, -0.33, -0.51, 0.33, light)
  disk(g, -0.14, -0.68, 0.13, '#fffbd254')
  g.restore()
}

export function drawMap(
  canvas: HTMLCanvasElement,
  mask: HTMLCanvasElement,
  v: View,
  sun: Sun,
  focus?: Spot,
) {
  const d = Math.min(2, window.devicePixelRatio || 1)
  const cam = camera(v)
  const w = Math.round(v.width * d),
    h = Math.round(v.height * d)
  if (w < 1 || h < 1) return
  for (const layer of [canvas, mask]) {
    if (layer.width !== w) layer.width = w
    if (layer.height !== h) layer.height = h
    const g = layer.getContext('2d')!
    g.setTransform(d, 0, 0, d, 0, 0)
    g.clearRect(0, 0, v.width, v.height)
  }
  const g = canvas.getContext('2d')!
  terrain(g, cam)
  const mg = mask.getContext('2d')!
  shadows(mg, cam, sun)
  g.globalAlpha = 0.28 + Math.max(0, 0.12 - sun.y * 0.2)
  g.drawImage(mask, 0, 0, v.width, v.height)
  g.globalAlpha = 1
  g.lineJoin = 'round'
  const layers: { depth: number; paint: () => void }[] = []
  site.buildings.forEach((b, i) => {
    const depth = Math.max(...b.footprint.map((p) => cam.screen(p)[1]))
    layers.push({ depth, paint: () => building(g, b, cam, i) })
  })
  site.trees.forEach((t, i) => {
    const [x, depth] = cam.screen(t.center)
    if (x < -60 || x > v.width + 60 || depth < -60 || depth > v.height + 100) return
    layers.push({ depth, paint: () => tree(g, t, cam, i) })
  })
  layers.sort((a, b) => a.depth - b.depth).forEach((l) => l.paint())
  if (sun.altitude < 24) {
    g.fillStyle = 'rgba(255,154,49,' + Math.max(0, (24 - sun.altitude) * 0.008) + ')'
    g.fillRect(0, 0, v.width, v.height)
  }
  if (focus) {
    const [x, y] = cam.screen(focus.point)
    disk(g, x, y, 22, '#ff8d1740')
    disk(g, x, y, 14, '#ff902749')
  }
}
