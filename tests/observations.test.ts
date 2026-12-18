import { expect, it } from 'vitest'
import { shade, sunAt } from '../src/sun'
import { site, spots, canPin } from '../src/site'

// These are reproducible model outputs for a qualitative photo comparison.
// The reference images are not measurements at exact ground coordinates.
it('reproduces the early morning Bio-Tech Lawns projection', () => {
  const sun = sunAt(site, '2026-01-13', 485)
  expect(Math.round(sun.altitude)).toBe(9)
  expect(Math.round(sun.azimuth)).toBe(121)
  expect(shade(site, spots.find((s) => s.id === 'lawn')!.point, sun)).toBe('Tree canopy')
})
it('distinguishes the east side of the library from the open area near the café', () => {
  const sun = sunAt(site, '2026-02-10', 861)
  expect(Math.round(sun.altitude)).toBe(40)
  expect(canPin([-93, 105])).toBe(true)
  expect(shade(site, [-93, 105], sun)).toBe('Central Library')
  expect(canPin([-83, 105])).toBe(true)
  expect(shade(site, [-83, 105], sun)).toBe(null)
})
