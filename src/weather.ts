// src/weather.ts
export type WeatherHour = { cloud: number; code: number; visibility: number; sunSeconds: number }
export type Weather = { fetchedAt: number; hours: Record<string, WeatherHour> }
export type Condition = 'fog' | 'cloud' | 'mixed' | 'clear'
export type WeatherSummary = {
  condition: Condition
  cloud: number
  visibility: number
  sunMinutes: number
}

export const HOUR_KEY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):00$/
export const MAX_AGE_MS = 60 * 60_000
export const SKEW_MS = 5 * 60_000
const FOG_CODES = new Set([45, 48])
const FOG_VISIBILITY_M = 1000
const CLOUDY_PCT = 80
const NEGLIGIBLE_SUN_SHARE = 0.1
const CLEAR_SUN_SHARE = 0.75
const CLEAR_CLOUD_PCT = 30

const inRange = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max

export function isWeatherHour(v: unknown): v is WeatherHour {
  if (typeof v !== 'object' || v === null) return false
  const h = v as Record<string, unknown>
  return (
    inRange(h.cloud, 0, 100) &&
    inRange(h.code, 0, 99) &&
    Number.isInteger(h.code) &&
    inRange(h.visibility, 0, Number.MAX_VALUE) &&
    inRange(h.sunSeconds, 0, 3600)
  )
}

export function isWeather(v: unknown): v is Weather {
  if (typeof v !== 'object' || v === null) return false
  const { fetchedAt, hours } = v as Record<string, unknown>
  return (
    typeof fetchedAt === 'number' &&
    Number.isFinite(fetchedAt) &&
    typeof hours === 'object' &&
    hours !== null &&
    !Array.isArray(hours) &&
    Object.entries(hours).every(([k, h]) => HOUR_KEY.test(k) && isWeatherHour(h))
  )
}

/** IST is fixed +05:30 with no DST, so IST wall-clock minutes can be formatted as UTC. */
const keyAt = (wallMinutes: number): string =>
  new Date(wallMinutes * 60_000).toISOString().slice(0, 13) + ':00'

export function weatherFor(
  w: Weather | undefined,
  date: string,
  minute: number,
  duration: number,
  now = Date.now(),
): WeatherSummary | null {
  if (!w || !Number.isFinite(w.fetchedAt) || !Number.isFinite(now)) return null
  if (now - w.fetchedAt > MAX_AGE_MS || w.fetchedAt - now > SKEW_MS) return null

  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m || !Number.isInteger(minute) || minute < 0 || minute >= 1440) return null
  if (!Number.isInteger(duration) || duration <= 0 || duration > 1440) return null
  const dayMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  if (!Number.isFinite(dayMs) || new Date(dayMs).toISOString().slice(0, 10) !== date) return null

  const start = dayMs / 60_000 + minute
  const end = start + duration
  let covered = 0
  let cloudSum = 0
  let sun = 0
  let visibility = Infinity
  let fog = false

  for (let h = Math.floor(start / 60) * 60; h < end; h += 60) {
    const at = w.hours[keyAt(h)] // cloud, code, visibility: instantaneous at clock hour
    const next = w.hours[keyAt(h + 60)] // sunshine_duration: sum over the preceding hour
    if (!isWeatherHour(at) || !isWeatherHour(next)) continue
    const overlap = Math.min(end, h + 60) - Math.max(start, h)
    covered += overlap
    cloudSum += at.cloud * overlap
    sun += (next.sunSeconds / 3600) * overlap
    visibility = Math.min(visibility, at.visibility)
    fog ||= FOG_CODES.has(at.code) || at.visibility < FOG_VISIBILITY_M
  }
  if (covered !== duration) return null

  const cloud = Math.round(cloudSum / covered)
  const sunShare = sun / covered
  const condition: Condition = fog
    ? 'fog'
    : cloud >= CLOUDY_PCT || sunShare < NEGLIGIBLE_SUN_SHARE
      ? 'cloud'
      : sunShare >= CLEAR_SUN_SHARE && cloud < CLEAR_CLOUD_PCT
        ? 'clear'
        : 'mixed'
  return { condition, cloud, visibility, sunMinutes: Math.round(sun) }
}
