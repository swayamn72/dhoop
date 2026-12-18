// src/sun.ts — Dhoop solar engine: sun position plus seat-level shadow casting.
//
// Copyright (c) Dhoop contributors. MIT License.
// Solar positions come from SunCalc (c) 2011-2015 Vladimir Agafonkin, BSD-2-Clause,
// https://github.com/mourner/suncalc.
//
// IMPORTANT: this is a clear-sky geometric forecast only. It does not model clouds, fog,
// haze or smog, and these dominate North-Indian winters. Never present these windows as a
// weather guarantee. Say "sun can reach this seat if the sky is clear".
//
// World frame: [x, z] in metres, with x = east, z = SOUTH and y = up. Times are IST (UTC+05:30,
// which has no DST) and are given as minutes since local midnight of a YYYY-MM-DD date.
import SunCalc from 'suncalc'

export type Point = [number, number]
export type Building = { name: string; footprint: Point[]; height: number }
export type Tree = { center: Point; radius: number; cy: number; ry: number }
export type Site = { lat: number; lng: number; buildings: Building[]; trees: Tree[] }
/** Unit vector from the observer towards the sun. Altitude and azimuth are in degrees; azimuth is clockwise from north. */
export type Sun = { x: number; y: number; z: number; altitude: number; azimuth: number }
/** Interval [start, end) in IST minutes, inside [0, 1440]. */
export type Window = { start: number; end: number }

const SEAT_Y = 0.65 // seat (eye/body) height in metres
const DAY_MIN = 1440
const IST_OFFSET_MS = 330 * 60_000
const EPS = 1e-9
const BOUNDARY_EPS2 = 1e-14 // (1e-7 m)^2: anything this close to an edge counts as "on" it
const TAU = 2 * Math.PI
const DEG = 180 / Math.PI
const CACHE_LIMIT = 16 // bounded LRU, so a long-running session can't grow memory without limit

const dayCache = new Map<string, readonly Sun[]>()

/** UTC epoch milliseconds of 00:00 IST on `date`. Throws on a malformed or impossible date. */
function istMidnightUtc(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) throw new RangeError(`Invalid date "${date}", expected YYYY-MM-DD`)
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const utc = Date.UTC(y, mo - 1, d)
  const back = new Date(utc)
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) {
    throw new RangeError(`Invalid calendar date "${date}"`)
  }
  return utc - IST_OFFSET_MS
}

/** Converts SunCalc output (radians, azimuth measured from south towards west) into our frame. */
function toSun(altitude: number, azimuthFromSouth: number): Sun {
  const az = (((azimuthFromSouth + Math.PI) % TAU) + TAU) % TAU // compass bearing from north
  const c = Math.cos(altitude)
  return {
    x: c * Math.sin(az),
    y: Math.sin(altitude),
    z: -c * Math.cos(az), // north is -z
    altitude: altitude * DEG,
    azimuth: az * DEG,
  }
}

/** Sun positions for every IST minute of `date`. Computed once per (lat, lng, date) and LRU-cached. */
function solarDay(lat: number, lng: number, date: string): readonly Sun[] {
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) {
    throw new RangeError(`Invalid coordinates ${lat},${lng}`)
  }
  const key = `${lat},${lng},${date}`
  const hit = dayCache.get(key)
  if (hit) {
    dayCache.delete(key) // refresh its LRU position
    dayCache.set(key, hit)
    return hit
  }
  const t0 = istMidnightUtc(date)
  const day = Array.from({ length: DAY_MIN }, (_, m) => {
    const p = SunCalc.getPosition(new Date(t0 + m * 60_000), lat, lng)
    return toSun(p.altitude, p.azimuth)
  })
  dayCache.set(key, day)
  if (dayCache.size > CACHE_LIMIT) {
    const oldest = dayCache.keys().next().value
    if (oldest !== undefined) dayCache.delete(oldest)
  }
  return day
}

/** Sun at IST `minute` (an integer in [0, 1440)) of `date`. Returns a fresh copy that is safe to mutate. */
export function sunAt(site: Site, date: string, minute: number): Sun {
  if (!Number.isInteger(minute) || minute < 0 || minute >= DAY_MIN) {
    throw new RangeError(`minute must be an integer in [0, ${DAY_MIN}), got ${minute}`)
  }
  return { ...solarDay(site.lat, site.lng, date)[minute]! }
}

function onSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): boolean {
  const ex = bx - ax
  const ez = bz - az
  const len2 = ex * ex + ez * ez
  const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * ex + (pz - az) * ez) / len2)) : 0
  const dx = ax + t * ex - px
  const dz = az + t * ez - pz
  return dx * dx + dz * dz <= BOUNDARY_EPS2
}

/**
 * Strict point-in-polygon test using the even-odd rule, so concave polygons work.
 * Points on the boundary (within 0.1 µm) are OUTSIDE: a seat against a wall is not "in" the building.
 * The polygon may be open or closed; degenerate polygons with fewer than 3 vertices contain nothing.
 */
export function isInside(point: Point, footprint: Point[]): boolean {
  const [px, pz] = point
  const n = footprint.length
  if (n < 3) return false
  let inside = false
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [ax, az] = footprint[j]!
    const [bx, bz] = footprint[i]!
    if (onSegment(px, pz, ax, az, bx, bz)) return false
    if (az > pz !== bz > pz && px < ax + ((pz - az) * (bx - ax)) / (bz - az)) inside = !inside
  }
  return inside
}

/**
 * Distance along the unit sun ray at which it enters the extruded footprint, or null if it misses.
 * The ray rises monotonically, so it can only be inside the prism while t is in [0, tMax], where
 * tMax is where it clears the roof. We split that span at every wall crossing and test the midpoint
 * of each piece for strict insideness. This handles concave shapes, passing through vertices, and
 * grazing contact (tangent along an edge or at a vertex) without special cases.
 */
function buildingHit(b: Building, px: number, pz: number, sun: Sun): number | null {
  const rise = b.height - SEAT_Y
  if (!(rise > 0) || b.footprint.length < 3) return null // roof at or below the seat never shades it
  const tMax = rise / sun.y
  // Most of the campus is nowhere near the ray. Discard buildings whose
  // horizontal bounds do not overlap the segment from seat to roof height.
  const box = bounds.get(b)
  if (box) {
    const endX = px + tMax * sun.x,
      endZ = pz + tMax * sun.z
    if (
      Math.min(px, endX) > box.right ||
      Math.max(px, endX) < box.left ||
      Math.min(pz, endZ) > box.bottom ||
      Math.max(pz, endZ) < box.top
    )
      return null
  }
  if (isInside([px, pz], b.footprint)) return 0
  const cuts = [0, tMax]
  const fp = b.footprint
  for (let i = 0, j = fp.length - 1; i < fp.length; j = i++) {
    const [ax, az] = fp[j]!
    const [bx, bz] = fp[i]!
    const ex = bx - ax
    const ez = bz - az
    const denom = sun.x * ez - sun.z * ex // cross(u, e)
    if (Math.abs(denom) <= EPS * Math.hypot(ex, ez)) continue // parallel: neighbouring edges give the cuts
    const wx = ax - px
    const wz = az - pz
    const t = (wx * ez - wz * ex) / denom
    const s = (wx * sun.z - wz * sun.x) / denom
    if (s >= -EPS && s <= 1 + EPS && t > 0 && t < tMax) cuts.push(t)
  }
  cuts.sort((a, c) => a - c)
  for (let i = 0; i + 1 < cuts.length; i++) {
    const lo = cuts[i]!
    const hi = cuts[i + 1]!
    if (hi - lo < EPS) continue
    const mid = (lo + hi) / 2
    if (isInside([px + sun.x * mid, pz + sun.z * mid], fp)) return lo
  }
  return null
}

/** Distance along the ray at which it enters the ellipsoidal canopy (0 if the seat is inside), or null. */
function treeHit(tree: Tree, px: number, pz: number, sun: Sun): number | null {
  const { center, radius: r, cy, ry } = tree
  if (!(r > 0 && ry > 0)) return null
  // Scale space so the canopy becomes a unit sphere. The ray parameter t is unchanged.
  const ox = (px - center[0]) / r
  const oy = (SEAT_Y - cy) / ry
  const oz = (pz - center[1]) / r
  const dx = sun.x / r
  const dy = sun.y / ry
  const dz = sun.z / r
  const a = dx * dx + dy * dy + dz * dz
  const halfB = ox * dx + oy * dy + oz * dz
  const c = ox * ox + oy * oy + oz * oz - 1
  const disc = halfB * halfB - a * c
  if (disc <= 0) return null // miss, or tangent graze
  const sq = Math.sqrt(disc)
  const far = (-halfB + sq) / a
  if (far <= EPS) return null // canopy is behind the seat, or the ray is just leaving its surface
  return Math.max((-halfB - sq) / a, 0)
}

/**
 * Why the seat at `point` (height 0.65 m) is not in direct sun, or null if it is.
 * Returns 'Night' when the sun is at or below the geometric horizon. Otherwise it returns the
 * NEAREST occluder along the ray: a building name or 'Tree canopy'. The sun-at-horizon case is
 * treated as night, to match `daylight`.
 */
export function shade(site: Site, point: Point, sun: Sun): string | null {
  if (!(sun.y > 0)) return 'Night'
  const [px, pz] = point
  let best = Infinity
  let reason: string | null = null
  for (const b of site.buildings) {
    const t = buildingHit(b, px, pz, sun)
    if (t !== null && t < best) {
      best = t
      reason = b.name
    }
  }
  for (const tree of site.trees) {
    const t = treeHit(tree, px, pz, sun)
    if (t !== null && t < best) {
      best = t
      reason = 'Tree canopy'
    }
  }
  return reason
}

/**
 * Contiguous sunny intervals for the seat over the whole IST day, sampled at 1-minute resolution
 * from cached solar positions. Each sample covers [m, m+1).
 * These are clear-sky windows, not a promise of sunshine; see the header note.
 */
export function windows(site: Site, point: Point, date: string): Window[] {
  indexBounds(site)
  const day = solarDay(site.lat, site.lng, date)
  const out: Window[] = []
  let start = -1
  for (let m = 0; m <= DAY_MIN; m++) {
    const sunny = m < DAY_MIN && shade(site, point, day[m]!) === null
    if (sunny && start < 0) start = m
    else if (!sunny && start >= 0) {
      out.push({ start, end: m })
      start = -1
    }
  }
  return out
}
const bounds = new WeakMap<Building, { left: number; right: number; top: number; bottom: number }>()
// Campus footprints are static. Reindex on entry to each batch of probes so
// even an edited site gets a fresh bounding box before ray casting.
export function indexBounds(site: Site) {
  for (const b of site.buildings) {
    const xs = b.footprint.map((p) => p[0]),
      zs = b.footprint.map((p) => p[1])
    bounds.set(b, {
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...zs),
      bottom: Math.max(...zs),
    })
  }
}

/**
 * First contiguous run of IST minutes with the sun's centre above the geometric horizon (y > 0).
 * SunCalc's position has no refraction, so this starts a few minutes after the almanac sunrise
 * (-0.833°) and ends a few minutes before the almanac sunset. Returns {start: 0, end: 0} if the sun never rises.
 */
export function daylight(site: Site, date: string): Window {
  const day = solarDay(site.lat, site.lng, date)
  const start = day.findIndex((s) => s.y > 0)
  if (start < 0) return { start: 0, end: 0 }
  let end = start
  while (end < DAY_MIN && day[end]!.y > 0) end++
  return { start, end }
}
