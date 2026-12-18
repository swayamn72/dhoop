import { canPin, site, spots } from './site'
import { daylight, windows, type Point, type Window } from './sun'

export const durations = [15, 30, 45, 60, 90]
export const firstDay = '2025-01-01',
  lastDay = '2035-12-31'
export type Plan = { date: string; minute: number; duration: number; spot: string; point?: Point }
export function validDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || s < firstDay || s > lastDay)
    return false
  const t = Date.parse(s + 'T00:00:00Z')
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s
}
export function validPlan(v: unknown): v is Plan {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  if (Object.keys(v).some((k) => !['date', 'minute', 'duration', 'spot', 'point'].includes(k)))
    return false
  const { date, minute, duration, spot, point } = v as Plan
  if (!validDate(date) || !Number.isInteger(minute) || !durations.includes(duration)) return false
  const { start, end } = daylight(site, date)
  if (minute < start || minute >= end) return false
  if (spot === 'pin')
    return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) && canPin(point)
  return !('point' in v) && spots.some((s) => s.id === spot)
}

export type Day = ReturnType<typeof forecast>
export function forecast(date: string) {
  return {
    date,
    daylight: daylight(site, date),
    spots: Object.fromEntries(spots.map((s) => [s.id, windows(site, s.point, date)])),
  }
}
export function availability(slots: Window[], minute: number, duration: number) {
  const active = slots.find((w) => w.start <= minute && minute < w.end)
  const remaining = active ? active.end - minute : 0
  const fits = remaining >= duration
  const next = slots.find((w) => w.start > minute && w.end - w.start >= duration)
  return { active, remaining, fits, next }
}
export function indiaTime() {
  const clock = new Date(Date.now() + 330 * 60000)
  return {
    date: clock.toISOString().slice(0, 10),
    minute: clock.getUTCHours() * 60 + clock.getUTCMinutes(),
  }
}
export const time = (m: number) =>
  `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m >= 720 ? 'PM' : 'AM'}`
export const span = (m: number) =>
  m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m} min`
export const dateLabel = (date: string) =>
  new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    weekday: 'short',
    timeZone: 'UTC',
  })
