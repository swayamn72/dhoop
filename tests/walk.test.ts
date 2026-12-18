// tests/walk.test.ts
import { describe, expect, it } from 'vitest'
import { roads, site } from '../src/site'
import { shade, sunAt, type Point } from '../src/sun'
import { compareWalks, stops, walkGraph, ROAD_IDS, type Walk } from '../src/walk'

const DATE = '2026-03-21'
const NOON = 750
const key = (p: readonly number[]) => `${p[0]},${p[1]}`
const frac = (w: Walk) => (w.seconds > 0 ? w.sunSeconds / w.seconds : 0)

const pairs: [string, string][] = []
for (let i = 0; i < stops.length; i++)
  for (let j = i + 1; j < stops.length; j++) pairs.push([stops[i]!.id, stops[j]!.id])

function checkWalk(w: Walk, from: string, to: string) {
  const a = stops.find((s) => s.id === from)!.point
  const b = stops.find((s) => s.id === to)!.point
  expect(w.path[0]).toEqual(a)
  expect(w.path.at(-1)).toEqual(b)
  expect(new Set(w.path.map(key)).size).toBe(w.path.length)
  expect(w.seconds).toBeCloseTo(w.metres / 1.25, 6)
  expect(w.sunSeconds).toBeGreaterThanOrEqual(0)
  expect(w.sunSeconds).toBeLessThanOrEqual(w.seconds + 1e-9)
  expect(w.segments[0]!.a).toEqual(a)
  expect(w.segments.at(-1)!.b).toEqual(b)
  for (let i = 1; i < w.segments.length; i++) {
    expect(w.segments[i]!.a[0]).toBeCloseTo(w.segments[i - 1]!.b[0], 9)
    expect(w.segments[i]!.a[1]).toBeCloseTo(w.segments[i - 1]!.b[1], 9)
  }
  for (const s of w.segments)
    expect(Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1])).toBeLessThanOrEqual(4 + 1e-9)
}

describe('walk graph', () => {
  const g = walkGraph()

  it('keeps vertices inside the campus box', () => {
    for (const [x, z] of g.pts) {
      expect(x).toBeGreaterThanOrEqual(-190)
      expect(x).toBeLessThanOrEqual(170)
      expect(z).toBeGreaterThanOrEqual(0)
      expect(z).toBeLessThanOrEqual(190)
    }
  })

  it('has only real, unique, undirected road edges', () => {
    const real = new Set<string>()
    for (const r of ROAD_IDS) {
      const p = roads[r]!.path
      for (let k = 1; k < p.length; k++) {
        real.add(`${key(p[k - 1]!)}|${key(p[k]!)}`)
        real.add(`${key(p[k]!)}|${key(p[k - 1]!)}`)
      }
    }
    g.adj.forEach((edges, i) => {
      const targets = edges.map((e) => e.to)
      expect(new Set(targets).size).toBe(targets.length)
      for (const { to } of edges) {
        expect(to).not.toBe(i)
        expect(real.has(`${key(g.pts[i]!)}|${key(g.pts[to]!)}`)).toBe(true)
        expect(g.adj[to]!.some((e) => e.to === i)).toBe(true)
      }
    })
  })

  it.each(stops.map((s) => [s.id, s] as const))('stop %s is an existing vertex', (_, s) => {
    const i = g.index.get(key(s.point))
    expect(i).toBeDefined()
    expect(g.adj[i!]!.length).toBeGreaterThan(0)
  })
})

describe('compareWalks', () => {
  it.each(pairs)(
    '%s ↔ %s is connected with bounded sunny detour',
    (from, to) => {
      const { shortest, sunny, count } = compareWalks(from, to, DATE, NOON)
      checkWalk(shortest, from, to)
      checkWalk(sunny, from, to)
      expect(count).toBeGreaterThanOrEqual(1)
      expect(count).toBeLessThanOrEqual(78)
      expect(sunny.metres).toBeGreaterThanOrEqual(shortest.metres - 1e-9)
      expect(sunny.metres).toBeLessThanOrEqual(shortest.metres * 1.35 + 1e-6)
      expect(frac(sunny)).toBeGreaterThanOrEqual(frac(shortest) - 1e-9)
      if (Math.abs(frac(sunny) - frac(shortest)) <= 1e-9)
        expect(sunny.metres).toBeCloseTo(shortest.metres, 6)

      const back = compareWalks(to, from, DATE, NOON)
      expect(back.shortest.metres).toBeCloseTo(shortest.metres, 6)
      expect(back.count).toBe(count)
    },
    60_000,
  )

  it('checks each stretch at its arrival minute, even if shade moves during the walk', () => {
    const date = '2026-12-18'
    const minute = 480 // 8 AM IST, when long shadows cross the route during the walk
    const { sunny } = compareWalks('square', 'east', date, minute)
    const start = sunAt(site, date, minute)
    let elapsed = 0,
      changed = 0
    for (const { a, b, lit } of sunny.segments) {
      const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const seconds = Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.25
      const at = minute + Math.floor((elapsed + seconds / 2) / 60)
      expect(lit).toBe(shade(site, mid, sunAt(site, date, at)) === null)
      if (lit !== (shade(site, mid, start) === null)) changed++
      elapsed += seconds
    }
    expect(changed).toBeGreaterThan(0)
  })

  it('routes the lawn to the east lawn path through Central Avenue', () => {
    const { shortest } = compareWalks('lawn', 'east', DATE, NOON)
    expect(shortest.path.map(key)).toContain(key([66.4, 111.5]))
  })

  it('never extends the walk at night', () => {
    const { shortest, sunny } = compareWalks('library', 'east', DATE, 0)
    expect(sunny.sunSeconds).toBe(0)
    expect(sunny.metres).toBeCloseTo(shortest.metres, 6)
  })

  it('is deterministic', () => {
    expect(compareWalks('square', 'avenue', DATE, 600)).toEqual(
      compareWalks('square', 'avenue', DATE, 600),
    )
  })

  it('rejects same, unknown stops and bad minutes readably', () => {
    expect(() => compareWalks('cafe', 'cafe', DATE, NOON)).toThrow(/two different stops/)
    expect(() => compareWalks('cafe', 'gym', DATE, NOON)).toThrow(/Unknown stop "gym"/)
    expect(() => compareWalks('nope', 'cafe', DATE, NOON)).toThrow(/Unknown stop "nope"/)
    expect(() => compareWalks('cafe', 'lawn', DATE, 1440)).toThrow(/minute/)
    expect(() => compareWalks('cafe', 'lawn', DATE, 12.5)).toThrow(/minute/)
  })
})
