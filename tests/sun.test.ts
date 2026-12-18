// tests/sun.test.ts — Dhoop solar engine tests. MIT License.
import { describe, it, expect } from 'vitest';
import {
  sunAt,
  shade,
  windows,
  isInside,
  daylight,
  type Building,
  type Point,
  type Site,
  type Sun,
  type Tree,
  type Window,
} from '../src/sun';

const DELHI = { lat: 28.6139, lng: 77.209 };
const KOLKATA = { lat: 22.5726, lng: 88.3639 };
const WINTER = '2025-12-21';
const SUMMER = '2025-06-21';
const RAD = Math.PI / 180;

const hm = (h: number, m = 0): number => h * 60 + m;
const site = (buildings: Building[] = [], trees: Tree[] = [], where = DELHI): Site => ({
  ...where,
  buildings,
  trees,
});
const box = (name: string, x0: number, z0: number, x1: number, z1: number, height: number): Building => ({
  name,
  footprint: [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ],
  height,
});
/** Synthetic sun built with the engine's convention: x east, z south, azimuth clockwise from north. */
function makeSun(altitude: number, azimuth: number): Sun {
  const c = Math.cos(altitude * RAD);
  return {
    x: c * Math.sin(azimuth * RAD),
    y: Math.sin(altitude * RAD),
    z: -c * Math.cos(azimuth * RAD),
    altitude,
    azimuth,
  };
}
function peak(s: Site, date: string): { minute: number; sun: Sun } {
  let best = { minute: 0, sun: sunAt(s, date, 0) };
  for (let m = 1; m < 1440; m++) {
    const sun = sunAt(s, date, m);
    if (sun.altitude > best.sun.altitude) best = { minute: m, sun };
  }
  return best;
}

// U-shaped block whose notch (x in [-2, 2], z in [-4, 1]) opens to the north (-z).
const U_SHAPE: Point[] = [
  [-6, -4],
  [-2, -4],
  [-2, 1],
  [2, 1],
  [2, -4],
  [6, -4],
  [6, 4],
  [-6, 4],
];
const DIAMOND: Point[] = [
  [0, 2],
  [1, 3],
  [0, 4],
  [-1, 3],
];

describe('solar physics and IST', () => {
  it('returns unit vectors consistent with altitude and azimuth', () => {
    const s = site();
    for (let m = 0; m < 1440; m += 37) {
      const sun = sunAt(s, WINTER, m);
      expect(Math.hypot(sun.x, sun.y, sun.z)).toBeCloseTo(1, 12);
      expect(sun.y).toBeCloseTo(Math.sin(sun.altitude * RAD), 12);
      expect(sun.x).toBeCloseTo(Math.cos(sun.altitude * RAD) * Math.sin(sun.azimuth * RAD), 12);
      expect(sun.z).toBeCloseTo(-Math.cos(sun.altitude * RAD) * Math.cos(sun.azimuth * RAD), 12);
      expect(sun.azimuth).toBeGreaterThanOrEqual(0);
      expect(sun.azimuth).toBeLessThan(360);
    }
  });

  it('puts Delhi winter-solstice noon due south at about 38° around 12:19 IST', () => {
    const { minute, sun } = peak(site(), WINTER);
    expect(minute).toBeGreaterThanOrEqual(hm(12, 10));
    expect(minute).toBeLessThanOrEqual(hm(12, 28));
    expect(Math.abs(sun.altitude - (90 - DELHI.lat - 23.44))).toBeLessThan(0.4);
    expect(Math.abs(sun.azimuth - 180)).toBeLessThan(1.5);
    expect(sun.z).toBeGreaterThan(0.78); // south is +z
    expect(Math.abs(sun.x)).toBeLessThan(0.03);
  });

  it('puts Delhi summer-solstice noon near the zenith, still slightly south', () => {
    const { sun } = peak(site(), SUMMER);
    expect(Math.abs(sun.altitude - (90 - DELHI.lat + 23.44))).toBeLessThan(0.4);
    expect(sun.z).toBeGreaterThan(0);
  });

  it('uses one IST clock for all of India: Kolkata solar noon is about 45 min before Delhi', () => {
    const diff = peak(site(), WINTER).minute - peak(site([], [], KOLKATA), WINTER).minute;
    expect(diff).toBeGreaterThanOrEqual(40);
    expect(diff).toBeLessThanOrEqual(50);
  });

  it('has the sun east in the morning, west in the afternoon, and down at midnight', () => {
    const s = site();
    const am = sunAt(s, WINTER, hm(9));
    expect(am.x).toBeGreaterThan(0);
    expect(am.z).toBeGreaterThan(0);
    expect(am.azimuth).toBeGreaterThan(90);
    expect(am.azimuth).toBeLessThan(180);
    const pm = sunAt(s, WINTER, hm(15));
    expect(pm.x).toBeLessThan(0);
    expect(pm.azimuth).toBeGreaterThan(180);
    expect(pm.azimuth).toBeLessThan(270);
    expect(sunAt(s, WINTER, 0).altitude).toBeLessThan(-60);
    expect(shade(s, [0, 0], sunAt(s, WINTER, 1439))).toBe('Night');
  });

  it('is continuous across local midnight, month and year boundaries', () => {
    const s = site();
    const a = sunAt(s, '2025-12-31', 1439);
    const b = sunAt(s, '2026-01-01', 0);
    expect(Math.abs(a.altitude - b.altitude)).toBeLessThan(0.5);
    const c = sunAt(s, '2026-02-28', 1439);
    const d = sunAt(s, '2026-03-01', 0);
    expect(Math.abs(c.altitude - d.altitude)).toBeLessThan(0.5);
  });

  it('computes geometric daylight for Delhi on the winter solstice', () => {
    const s = site();
    const day = daylight(s, WINTER);
    expect(day.start).toBeGreaterThanOrEqual(hm(7, 5));
    expect(day.start).toBeLessThanOrEqual(hm(7, 25));
    expect(day.end).toBeGreaterThanOrEqual(hm(17, 15));
    expect(day.end).toBeLessThanOrEqual(hm(17, 35));
    expect(day.end - day.start).toBeGreaterThanOrEqual(600);
    expect(day.end - day.start).toBeLessThanOrEqual(622);
    expect(sunAt(s, WINTER, day.start - 1).y).toBeLessThanOrEqual(0);
    expect(sunAt(s, WINTER, day.start).y).toBeGreaterThan(0);
    expect(sunAt(s, WINTER, day.end - 1).y).toBeGreaterThan(0);
    expect(sunAt(s, WINTER, day.end).y).toBeLessThanOrEqual(0);
    const june = daylight(s, SUMMER);
    expect(june.end - june.start).toBeGreaterThan(day.end - day.start + 180);
  });

  it('rejects invalid dates, minutes and coordinates', () => {
    const s = site();
    expect(() => sunAt(s, '2025-02-30', 600)).toThrow(RangeError);
    expect(() => sunAt(s, '21-12-2025', 600)).toThrow(RangeError);
    expect(() => sunAt(s, WINTER, 1440)).toThrow(RangeError);
    expect(() => sunAt(s, WINTER, -1)).toThrow(RangeError);
    expect(() => sunAt(s, WINTER, 1.5)).toThrow(RangeError);
    expect(() => daylight({ ...s, lat: 95 }, WINTER)).toThrow(RangeError);
  });

  it('returns defensive copies and stays correct after cache eviction', () => {
    const s = site();
    const first = sunAt(s, WINTER, hm(12));
    first.altitude = 999;
    first.x = 42;
    const again = sunAt(s, WINTER, hm(12));
    expect(again.altitude).toBeLessThan(90);
    expect(again.x).not.toBe(42);
    for (let d = 1; d <= 40; d++) {
      const date = d <= 31 ? `2025-01-${String(d).padStart(2, '0')}` : `2025-02-${String(d - 31).padStart(2, '0')}`;
      sunAt(s, date, hm(12));
    }
    expect(sunAt(s, WINTER, hm(12))).toEqual(again);
  });
});

describe('isInside', () => {
  const square: Point[] = [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ];

  it('classifies a convex polygon, treating the boundary as outside', () => {
    expect(isInside([2, 2], square)).toBe(true);
    expect(isInside([5, 2], square)).toBe(false);
    expect(isInside([4, 2], square)).toBe(false);
    expect(isInside([0, 0], square)).toBe(false);
    expect(isInside([2, 4], square)).toBe(false);
  });

  it('handles concave polygons and degenerate input', () => {
    expect(isInside([0, -1], U_SHAPE)).toBe(false); // in the notch, inside the bounding box
    expect(isInside([-4, 0], U_SHAPE)).toBe(true);
    expect(isInside([0, 3], U_SHAPE)).toBe(true);
    expect(isInside([4, -3], U_SHAPE)).toBe(true);
    expect(isInside([0, 0], [[0, 0], [1, 1]])).toBe(false);
    expect(isInside([0, 0], [])).toBe(false);
  });
});

describe('shade geometry', () => {
  const south30 = makeSun(30, 180);
  const north30 = makeSun(30, 0);

  it('reports Night at or below the horizon', () => {
    expect(shade(site(), [0, 0], makeSun(0, 180))).toBe('Night');
    expect(shade(site(), [0, 0], makeSun(-5, 180))).toBe('Night');
  });

  it('is sunny on an empty site', () => {
    expect(shade(site(), [0, 0], south30)).toBeNull();
  });

  it('shades with a building towards the sun, not one behind', () => {
    const s = site([box('Block A', -5, 2, 5, 6, 10)]);
    expect(shade(s, [0, 0], south30)).toBe('Block A');
    expect(shade(s, [0, 0], north30)).toBeNull();
  });

  it('lets a high sun clear a low building but not a low sun', () => {
    const s = site([box('Wall', -5, 2, 5, 6, 1.5)]);
    expect(shade(s, [0, 0], south30)).toBeNull();
    expect(shade(s, [0, 0], makeSun(10, 180))).toBe('Wall');
  });

  it('never lets a building no taller than the seat cast shade', () => {
    const s = site([box('Bench', -1, -1, 1, 1, 0.5)]);
    expect(shade(s, [0, 0], makeSun(5, 90))).toBeNull();
  });

  it('shades a seat inside a tall building, even with the sun overhead', () => {
    const s = site([box('Hall', -5, -5, 5, 5, 8)]);
    expect(shade(s, [0, 0], makeSun(90, 180))).toBe('Hall');
  });

  it('treats a seat against a wall as outside', () => {
    const s = site([box('Block', -5, 2, 5, 6, 10)]);
    expect(shade(s, [0, 2], south30)).toBe('Block'); // the ray immediately enters the building
    expect(shade(s, [0, 2], north30)).toBeNull(); // the sunny face of the wall
  });

  it('handles a concave U-shaped footprint correctly', () => {
    const s = site([{ name: 'U Block', footprint: U_SHAPE, height: 20 }]);
    const seat: Point = [0, -1];
    expect(shade(s, seat, north30)).toBeNull(); // out through the open notch
    expect(shade(s, seat, south30)).toBe('U Block'); // into the base of the U
    expect(shade(s, seat, makeSun(20, 90))).toBe('U Block'); // into the east arm
    expect(shade(s, seat, makeSun(85, 90))).toBeNull(); // clears the roof before reaching the arm
  });

  it('blocks a ray that enters through a vertex, but not one that only grazes', () => {
    const s = site([{ name: 'Kiosk', footprint: DIAMOND, height: 10 }]);
    expect(shade(s, [0, 0], south30)).toBe('Kiosk');
    expect(shade(s, [1, 0], south30)).toBeNull(); // touches the vertex (1, 3) only
  });

  it('does not block a ray that runs exactly along a wall', () => {
    const s = site([box('Shed', 1, 2, 3, 6, 10)]);
    expect(shade(s, [1, 0], south30)).toBeNull();
  });

  it('intersects ellipsoid tree canopies', () => {
    const tree: Tree = { center: [0, 5], radius: 2, cy: 4, ry: 2 };
    const s = site([], [tree]);
    expect(shade(s, [0, 0], makeSun(38, 180))).toBe('Tree canopy');
    expect(shade(s, [0, 0], makeSun(70, 180))).toBeNull(); // passes over the crown
    expect(shade(s, [0, 0], north30)).toBeNull(); // tree is behind the seat
  });

  it('shades seats under and inside a canopy', () => {
    const above = site([], [{ center: [0, 0], radius: 3, cy: 3, ry: 1.5 }]);
    expect(shade(above, [0, 0], makeSun(90, 180))).toBe('Tree canopy');
    const inside = site([], [{ center: [0, 0], radius: 2, cy: 0.65, ry: 2 }]);
    expect(shade(inside, [0, 0], makeSun(10, 90))).toBe('Tree canopy');
  });

  it('reports the nearest occluder along the ray', () => {
    const treeFirst = site(
      [box('Tower', -5, 8, 5, 10, 30)],
      [{ center: [0, 3], radius: 1.5, cy: 3, ry: 2 }],
    );
    expect(shade(treeFirst, [0, 0], south30)).toBe('Tree canopy');
    const wallFirst = site(
      [box('Far', -5, 12, 5, 14, 40), box('Wall', -5, 1, 5, 1.5, 10)],
      [{ center: [0, 8], radius: 3, cy: 5, ry: 3 }],
    );
    expect(shade(wallFirst, [0, 0], south30)).toBe('Wall');
  });
});

describe('windows forecast: Delhi winter solstice', () => {
  const runs = (s: Site, p: Point, date: string): Window[] => {
    const out: Window[] = [];
    let start = -1;
    for (let m = 0; m <= 1440; m++) {
      const sunny = m < 1440 && shade(s, p, sunAt(s, date, m)) === null;
      if (sunny && start < 0) start = m;
      else if (!sunny && start >= 0) {
        out.push({ start, end: m });
        start = -1;
      }
    }
    return out;
  };

  it('gives an open seat sun for the whole of daylight', () => {
    const s = site();
    expect(windows(s, [0, 0], WINTER)).toEqual([daylight(s, WINTER)]);
  });

  it('gives no sun behind a tall wall to the south', () => {
    const s = site([box('South Wall', -500, 3, 500, 4, 100)]);
    expect(windows(s, [0, 0], WINTER)).toEqual([]);
  });

  it('ignores a wall to the north in winter', () => {
    const s = site([box('North Wall', -500, -4, 500, -3, 100)]);
    expect(windows(s, [0, 0], WINTER)).toEqual([daylight(s, WINTER)]);
  });

  it('blocks morning sun with a tower to the east', () => {
    const s = site([box('East Tower', 3, -200, 40, 200, 30)]);
    const w = windows(s, [0, 0], WINTER);
    expect(w).toHaveLength(1);
    expect(w[0]!.start).toBeGreaterThanOrEqual(hm(11, 40));
    expect(w[0]!.start).toBeLessThanOrEqual(hm(12, 25));
    expect(w[0]!.end).toBe(daylight(s, WINTER).end);
  });

  it('splits the day around a tree that shades the seat at midday', () => {
    const s = site([], [{ center: [0, 6], radius: 2, cy: 5, ry: 2 }]);
    const day = daylight(s, WINTER);
    const w = windows(s, [0, 0], WINTER);
    expect(w).toHaveLength(2);
    expect(w[0]!.start).toBe(day.start);
    expect(w[1]!.end).toBe(day.end);
    expect(w.some((x) => x.start <= hm(12, 19) && hm(12, 19) < x.end)).toBe(false);
    expect(shade(s, [0, 0], sunAt(s, WINTER, hm(12, 19)))).toBe('Tree canopy');
  });

  it('matches a brute-force per-minute scan on a cluttered site', () => {
    const s = site(
      [{ name: 'U Block', footprint: U_SHAPE, height: 12 }, { name: 'Kiosk', footprint: DIAMOND, height: 4 }],
      [
        { center: [-3, -8], radius: 2.5, cy: 5, ry: 2 },
        { center: [5, -6], radius: 1.5, cy: 3, ry: 1.5 },
      ],
    );
    const day = daylight(s, WINTER);
    for (const p of [[0, -1], [0, -6], [8, 0], [-3, -8.5]] as Point[]) {
      const w = windows(s, p, WINTER);
      expect(w).toEqual(runs(s, p, WINTER));
      for (const [i, x] of w.entries()) {
        expect(x.start).toBeLessThan(x.end);
        expect(x.start).toBeGreaterThanOrEqual(day.start);
        expect(x.end).toBeLessThanOrEqual(day.end);
        if (i > 0) expect(x.start).toBeGreaterThan(w[i - 1]!.end);
      }
    }
  });
});
