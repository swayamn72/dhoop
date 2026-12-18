import { expect, it } from 'vitest'
import { canPin, site, spots } from '../src/site'
import { nearby } from '../src/nearby'
import { daylight, shade, sunAt, windows } from '../src/sun'
import { availability } from '../src/forecast'
import { camera, home } from '../src/atlas'

const date = '2026-12-18'
it('moves a shaded student to an outdoor point that fits an entire hour', () => {
  const p = spots.find((s) => s.id === 'library')!.point
  expect(shade(site, p, sunAt(site, date, 855))).toBe('Tree canopy')
  const result = nearby(p, date, 855, 60)!
  expect(result.metres).toBeLessThanOrEqual(36)
  expect(canPin(result.point)).toBe(true)
  expect(availability(windows(site, result.point, date), 855, 60).fits).toBe(true)
  expect(nearby(p, date, daylight(site, date).end - 59, 60)).toBeNull()
})
it.each([false, true])('round trips all labelled map points in flat=%s', (flat) => {
  const view = camera({ width: 964, height: 702, zoom: 1.7, flat, center: home })
  for (const spot of spots) {
    const result = view.ground(...view.screen(spot.point))
    result.forEach((n, i) => expect(n).toBeCloseTo(spot.point[i], 7))
  }
})
