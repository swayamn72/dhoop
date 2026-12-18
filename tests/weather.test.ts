// tests/weather.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GetCommand, PutCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb'
import { weatherFor, type Weather, type WeatherHour } from '../src/weather'
import { WEATHER_PK, WEATHER_URL, loadWeather, parseWeather } from '../server/weather'

const NOW = Date.parse('2026-12-18T04:00:00Z')
const MIN = 60_000
const hour = (o: Partial<WeatherHour> = {}): WeatherHour => ({
  cloud: 10,
  code: 0,
  visibility: 20000,
  sunSeconds: 3600,
  ...o,
})
const weather = (hours: Weather['hours'], fetchedAt = NOW): Weather => ({ fetchedAt, hours })
const payload = (hourly: Record<string, unknown> = {}) => ({
  utc_offset_seconds: 19800,
  timezone: 'Asia/Kolkata',
  hourly: {
    time: ['2026-12-18T10:00', '2026-12-18T11:00', '2026-12-18T12:00'],
    cloud_cover: [10, null, 30],
    weather_code: [0, 3, 45],
    visibility: [24000, 20000, 600],
    sunshine_duration: [3600, 3000, 0],
    ...hourly,
  },
})

describe('weatherFor', () => {
  const base = weather({
    '2026-12-18T10:00': hour({ cloud: 20 }),
    '2026-12-18T11:00': hour({ cloud: 60, sunSeconds: 3600 }),
    '2026-12-18T12:00': hour({ sunSeconds: 1800 }),
  })

  it('splits an interval across clock hours using the following sunshine entry', () => {
    // 10:30-11:00 → 30 * 3600/3600 = 30; 11:00-11:30 → 30 * 1800/3600 = 15
    expect(weatherFor(base, '2026-12-18', 630, 60, NOW)).toEqual({
      condition: 'mixed',
      cloud: 40,
      visibility: 20000,
      sunMinutes: 45,
    })
  })

  it('crosses midnight into the next date key', () => {
    const w = weather({
      '2026-12-18T23:00': hour(),
      '2026-12-19T00:00': hour(),
      '2026-12-19T01:00': hour(),
    })
    expect(weatherFor(w, '2026-12-18', 1410, 60, NOW)).toEqual({
      condition: 'clear',
      cloud: 10,
      visibility: 20000,
      sunMinutes: 60,
    })
  })

  it('skips hours lacking data and never fills gaps', () => {
    const hours = { ...base.hours }
    delete hours['2026-12-18T12:00']
    expect(weatherFor(weather(hours), '2026-12-18', 630, 60, NOW)).toBeNull()
    expect(weatherFor(weather({ '2026-12-18T10:00': hour() }), '2026-12-18', 600, 60, NOW)).toBeNull()
  })

  it('rejects missing, stale and out-of-bounds input', () => {
    expect(weatherFor(undefined, '2026-12-18', 630, 60, NOW)).toBeNull()
    expect(weatherFor(base, '2026-12-18', 630, 60, NOW + 60 * MIN)).not.toBeNull()
    expect(weatherFor(base, '2026-12-18', 630, 60, NOW + 61 * MIN)).toBeNull()
    expect(weatherFor(base, '2026-12-18', 630, 60, NOW - 10 * MIN)).toBeNull()
    const bad = [
      ['2026-02-30', 630, 60],
      ['18-12-2026', 630, 60],
      ['2026-12-18', -1, 60],
      ['2026-12-18', 1440, 60],
      ['2026-12-18', 630.5, 60],
      ['2026-12-18', Number.NaN, 60],
      ['2026-12-18', 630, 0],
      ['2026-12-18', 630, 1441],
    ] as const
    for (const [date, minute, duration] of bad)
      expect(weatherFor(base, date, minute, duration, NOW)).toBeNull()
  })

  it('classifies fog, cloud, clear and mixed', () => {
    const at = (h: WeatherHour, next = hour()) =>
      weatherFor(
        weather({ '2026-12-18T10:00': h, '2026-12-18T11:00': next }),
        '2026-12-18',
        600,
        60,
        NOW,
      )?.condition
    expect(at(hour({ code: 45 }))).toBe('fog')
    expect(at(hour({ code: 48 }))).toBe('fog')
    expect(at(hour({ visibility: 800 }))).toBe('fog')
    expect(at(hour({ cloud: 85 }))).toBe('cloud')
    expect(at(hour(), hour({ sunSeconds: 120 }))).toBe('cloud')
    expect(at(hour({ cloud: 50 }), hour({ sunSeconds: 1800 }))).toBe('mixed')
    expect(at(hour())).toBe('clear')
  })
})

describe('parseWeather', () => {
  it('keeps valid hours and drops nulls instead of coercing them', () => {
    const w = parseWeather(payload(), NOW)
    expect(w.fetchedAt).toBe(NOW)
    expect(Object.keys(w.hours)).toEqual(['2026-12-18T10:00', '2026-12-18T12:00'])
    expect(w.hours['2026-12-18T12:00']).toEqual({ cloud: 30, code: 45, visibility: 600, sunSeconds: 0 })
  })

  it('drops out-of-range values', () => {
    const w = parseWeather(
      payload({ cloud_cover: [120, 20, -1], sunshine_duration: [3601, 3000, 0] }),
      NOW,
    )
    expect(Object.keys(w.hours)).toEqual(['2026-12-18T11:00'])
  })

  it('throws on malformed payloads', () => {
    expect(() => parseWeather(null, NOW)).toThrow()
    expect(() => parseWeather({ ...payload(), utc_offset_seconds: 0 }, NOW)).toThrow(/IST/)
    expect(() => parseWeather(payload({ visibility: [1, 2] }), NOW)).toThrow(/visibility/)
    expect(() =>
      parseWeather(payload({ time: ['2026-12-18 10:00', '2026-12-18T11:00', '2026-12-18T12:00'] }), NOW),
    ).toThrow()
    expect(() =>
      parseWeather(payload({ time: ['2026-12-18T10:00', '2026-12-18T10:00', '2026-12-18T12:00'] }), NOW),
    ).toThrow()
    expect(() => parseWeather(payload({ cloud_cover: [null, null, null] }), NOW)).toThrow(/usable/)
  })
})

describe('loadWeather', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })
  afterEach(() => vi.useRealTimers())

  const cachedItem = (ageMin: number) => ({
    Item: {
      pk: WEATHER_PK,
      data: JSON.stringify(weather({ '2026-12-18T10:00': hour() }, NOW - ageMin * MIN)),
    },
  })
  const mockDoc = (get: () => Promise<unknown>, put: () => Promise<unknown> = async () => ({})) => {
    const send = vi.fn(async (cmd: unknown) => {
      if (cmd instanceof GetCommand) return get()
      if (cmd instanceof PutCommand) return put()
      throw new Error('unexpected command')
    })
    return { send, doc: { send } as unknown as DynamoDBDocumentClient }
  }
  const okFetch = () => vi.fn(async () => new Response(JSON.stringify(payload()), { status: 200 }))
  const asFetch = (f: unknown) => f as typeof fetch

  it('serves a cache entry younger than 15 minutes without calling the provider', async () => {
    const { doc } = mockDoc(async () => cachedItem(5))
    const fetcher = okFetch()
    const w = await loadWeather(doc, 't', asFetch(fetcher))
    expect(w.fetchedAt).toBe(NOW - 5 * MIN)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('refreshes an older cache from the exact endpoint and saves it', async () => {
    const { doc, send } = mockDoc(async () => cachedItem(20))
    const fetcher = okFetch()
    const w = await loadWeather(doc, 't', asFetch(fetcher))
    expect(w.fetchedAt).toBe(NOW)
    expect(fetcher).toHaveBeenCalledWith(
      WEATHER_URL,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    const put = send.mock.calls.map(([c]) => c).find((c): c is PutCommand => c instanceof PutCommand)
    expect(put?.input).toEqual({
      TableName: 't',
      Item: { pk: WEATHER_PK, data: JSON.stringify(w), expiresAt: NOW / 1000 + 3600 },
    })
  })

  it('falls back to the provider when the cache is unavailable or corrupt', async () => {
    for (const get of [
      async () => Promise.reject(new Error('ddb down')),
      async () => ({ Item: { pk: WEATHER_PK, data: '{oops' } }),
    ]) {
      const { doc } = mockDoc(get)
      expect((await loadWeather(doc, 't', asFetch(okFetch()))).fetchedAt).toBe(NOW)
    }
  })

  it('still returns fresh data when saving fails', async () => {
    const { doc } = mockDoc(
      async () => ({}),
      async () => Promise.reject(new Error('throttled')),
    )
    expect((await loadWeather(doc, 't', asFetch(okFetch()))).fetchedAt).toBe(NOW)
  })

  it('uses cache up to one hour old when the provider fails', async () => {
    const { doc } = mockDoc(async () => cachedItem(40))
    const fetcher = vi.fn(async () => Promise.reject(new Error('timeout')))
    expect((await loadWeather(doc, 't', asFetch(fetcher))).fetchedAt).toBe(NOW - 40 * MIN)
  })

  it('throws when the provider fails and the cache is too old or absent', async () => {
    const stale = mockDoc(async () => cachedItem(70))
    await expect(
      loadWeather(stale.doc, 't', asFetch(vi.fn(async () => new Response('', { status: 503 })))),
    ).rejects.toThrow(/unavailable/)
    const empty = mockDoc(async () => ({}))
    const nulls = vi.fn(
      async () => new Response(JSON.stringify(payload({ cloud_cover: [null, null, null] }))),
    )
    await expect(loadWeather(empty.doc, 't', asFetch(nulls))).rejects.toThrow(/unavailable/)
  })
})
