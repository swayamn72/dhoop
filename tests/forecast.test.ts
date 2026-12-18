import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  availability,
  durations,
  forecast,
  indiaTime,
  validDate,
  validPlan,
  type Day,
} from '../src/forecast'
import { canPin, isBuilding, site, spots } from '../src/site'
import { daylight, shade, sunAt, windows, type Point, type Window } from '../src/sun'

const DATE = '2026-12-18'
let day: Day
let light: Window
beforeAll(() => {
  day = forecast(DATE)
  light = daylight(site, DATE)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('validDate', () => {
  it('accepts real in-range dates and range bounds', () => {
    for (const d of [DATE, '2025-01-01', '2035-12-31', '2028-02-29']) expect(validDate(d)).toBe(true)
  })
  it('rejects malformed, impossible and out-of-range dates', () => {
    for (const d of [
      '2026-02-30',
      '2027-02-29',
      '2026-13-01',
      '2024-12-31',
      '2036-01-01',
      '2026-1-18',
      '18-12-2026',
      '',
      20261218,
      null,
    ])
      expect(validDate(d)).toBe(false)
  })
})

describe('validPlan', () => {
  const base = () => ({ date: DATE, minute: light.start, duration: 30, spot: 'lawn' })
  it('accepts every named spot and every duration at sunrise', () => {
    for (const s of spots)
      for (const duration of durations) expect(validPlan({ ...base(), spot: s.id, duration })).toBe(true)
  })
  it('enforces the daylight boundaries [start, end)', () => {
    expect(validPlan({ ...base(), minute: light.start - 1 })).toBe(false)
    expect(validPlan({ ...base(), minute: light.end - 1 })).toBe(true)
    expect(validPlan({ ...base(), minute: light.end })).toBe(false)
  })
  it('rejects bad shapes and values', () => {
    for (const v of [
      null,
      [],
      'plan',
      { ...base(), extra: 1 },
      { ...base(), duration: 20 },
      { ...base(), minute: light.start + 0.5 },
      { ...base(), spot: 'nowhere' },
      { ...base(), date: '2026-02-30' },
      { ...base(), point: [96, 43] },
    ])
      expect(validPlan(v)).toBe(false)
  })
  it('validates pins against bounds and buildings', () => {
    let inside: Point | undefined
    for (let x = -200; x <= 200 && !inside; x += 4)
      for (let z = -88; z <= 212 && !inside; z += 4) if (isBuilding([x, z])) inside = [x, z]
    expect(inside).toBeDefined()
    expect(validPlan({ ...base(), spot: 'pin', point: spots[0].point })).toBe(true)
    expect(validPlan({ ...base(), spot: 'pin', point: inside })).toBe(false)
    for (const point of [
      undefined,
      [300, 0],
      [0, -91],
      [0, 216],
      [1],
      [1, 2, 3],
      [NaN, 0],
      [0, Infinity],
      ['1', '2'],
    ])
      expect(validPlan({ ...base(), spot: 'pin', point })).toBe(false)
  })
})

describe('site invariants', () => {
  it('every spot sits outdoors and is pinnable', () => {
    for (const s of spots) {
      expect(isBuilding(s.point), s.id).toBe(false)
      expect(canPin(s.point), s.id).toBe(true)
    }
  })
})

describe('forecast on Dec 18, 2026 IST', () => {
  it('is deterministic and covers every spot', () => {
    expect(forecast(DATE)).toEqual(day)
    expect(Object.keys(day.spots).sort()).toEqual(spots.map((s) => s.id).sort())
    expect(day.daylight).toEqual(light)
    expect(light.start).toBeGreaterThan(6 * 60)
    expect(light.end).toBeLessThan(18 * 60)
  })
  it('windows are ordered, disjoint and inside daylight', () => {
    for (const s of spots) {
      const ws = day.spots[s.id]
      expect(ws).toEqual(windows(site, s.point, DATE))
      ws.forEach((w, i) => {
        expect(w.start).toBeLessThan(w.end)
        expect(w.start).toBeGreaterThanOrEqual(light.start)
        expect(w.end).toBeLessThanOrEqual(light.end)
        if (i) expect(w.start).toBeGreaterThanOrEqual(ws[i - 1].end)
      })
    }
  })
  it('agrees with direct shade() samples', () => {
    for (const s of spots) {
      const ws = day.spots[s.id]
      for (const w of ws)
        expect(
          shade(site, s.point, sunAt(site, DATE, Math.floor((w.start + w.end) / 2))),
          s.id,
        ).toBeNull()
      for (let m = light.start + 10; m < light.end - 10; m += 25) {
        if (ws.some((w) => Math.abs(m - w.start) <= 2 || Math.abs(m - w.end) <= 2)) continue
        const sunny = shade(site, s.point, sunAt(site, DATE, m)) === null
        expect(sunny, `${s.id}@${m}`).toBe(ws.some((w) => w.start <= m && m < w.end))
      }
    }
  })
})

describe('availability', () => {
  const slots = [
    { start: 600, end: 660 },
    { start: 700, end: 720 },
    { start: 800, end: 900 },
  ] as Window[]
  it('handles start, last minute and exclusive end', () => {
    expect(availability(slots, 600, 60)).toMatchObject({
      active: slots[0],
      remaining: 60,
      fits: true,
      next: slots[2],
    })
    expect(availability(slots, 659, 15)).toMatchObject({
      active: slots[0],
      remaining: 1,
      fits: false,
      next: slots[1],
    })
    expect(availability(slots, 660, 30)).toEqual({
      active: undefined,
      remaining: 0,
      fits: false,
      next: slots[2],
    })
  })
  it('reports nothing after the last window or for empty slots', () => {
    expect(availability(slots, 900, 15)).toEqual({
      active: undefined,
      remaining: 0,
      fits: false,
      next: undefined,
    })
    expect(availability([], 700, 15)).toEqual({
      active: undefined,
      remaining: 0,
      fits: false,
      next: undefined,
    })
    expect(availability(slots, 800, 90).next).toBeUndefined()
  })
})

describe('indiaTime', () => {
  const at = (iso: string) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(iso))
    return indiaTime()
  }
  it('rolls over at IST midnight (18:30 UTC)', () => {
    expect(at('2026-12-17T18:29:00Z')).toEqual({ date: '2026-12-17', minute: 1439 })
    expect(at('2026-12-17T18:30:00Z')).toEqual({ date: DATE, minute: 0 })
    expect(at('2026-12-18T00:00:00Z')).toEqual({ date: DATE, minute: 330 })
    expect(at('2026-12-31T18:30:00Z')).toEqual({ date: '2027-01-01', minute: 0 })
  })
})
