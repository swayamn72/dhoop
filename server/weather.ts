// server/weather.ts
import { GetCommand, PutCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb'
import {
  HOUR_KEY,
  MAX_AGE_MS,
  SKEW_MS,
  isWeather,
  isWeatherHour,
  type Weather,
  type WeatherHour,
} from '../src/weather'

export const WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=28.5456&longitude=77.1926&hourly=cloud_cover,weather_code,visibility,sunshine_duration&timezone=Asia%2FKolkata&forecast_days=7'
export const WEATHER_PK = 'weather#iit-v1'
const FRESH_MS = 15 * 60_000
const TIMEOUT_MS = 3500
const IST_OFFSET_S = 19_800

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

export function parseWeather(data: unknown, now: number): Weather {
  if (!Number.isFinite(now)) throw new Error('Invalid timestamp')
  if (!isRecord(data) || !isRecord(data.hourly)) throw new Error('Malformed weather payload')
  if (data.utc_offset_seconds !== IST_OFFSET_S) throw new Error('Weather payload is not in IST')
  const hourly = data.hourly
  const time = hourly.time
  if (!Array.isArray(time)) throw new Error('Malformed hourly.time')
  const column = (name: string): unknown[] => {
    const v = hourly[name]
    if (!Array.isArray(v) || v.length !== time.length) throw new Error(`Malformed hourly.${name}`)
    return v
  }
  const cloud = column('cloud_cover')
  const code = column('weather_code')
  const visibility = column('visibility')
  const sun = column('sunshine_duration')

  const seen = new Set<string>()
  const hours: Record<string, WeatherHour> = {}
  time.forEach((key: unknown, i: number) => {
    if (typeof key !== 'string' || !HOUR_KEY.test(key) || seen.has(key))
      throw new Error(`Malformed time at ${i}`)
    seen.add(key)
    const hour = { cloud: cloud[i], code: code[i], visibility: visibility[i], sunSeconds: sun[i] }
    if (isWeatherHour(hour)) hours[key] = hour // nulls / out-of-range values are dropped, never coerced
  })
  if (Object.keys(hours).length === 0) throw new Error('No usable weather hours')
  return { fetchedAt: now, hours }
}

function readCache(item: Record<string, unknown> | undefined, now: number): Weather | undefined {
  if (!item || typeof item.data !== 'string') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(item.data)
  } catch {
    return undefined
  }
  if (!isWeather(parsed)) return undefined
  const age = now - parsed.fetchedAt
  return age <= MAX_AGE_MS && age >= -SKEW_MS ? parsed : undefined
}

async function fetchWeather(fetcher: typeof fetch): Promise<Weather> {
  const res = await fetcher(WEATHER_URL, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`)
  return parseWeather(await res.json(), Date.now())
}

export async function loadWeather(
  doc: DynamoDBDocumentClient,
  table: string,
  fetcher: typeof fetch = fetch,
): Promise<Weather> {
  const now = Date.now()
  let cached: Weather | undefined
  try {
    const { Item } = await doc.send(
      new GetCommand({ TableName: table, Key: { pk: WEATHER_PK }, ConsistentRead: true }),
    )
    cached = readCache(Item, now)
  } catch {
    cached = undefined // cache unavailable: fall through to provider
  }
  if (cached && now - cached.fetchedAt <= FRESH_MS) return cached

  let fresh: Weather
  try {
    fresh = await fetchWeather(fetcher)
  } catch (error) {
    if (cached) return cached // readCache guarantees age <= 1 hour
    throw new Error('Weather unavailable', { cause: error })
  }

  await doc
    .send(
      new PutCommand({
        TableName: table,
        Item: {
          pk: WEATHER_PK,
          data: JSON.stringify(fresh),
          expiresAt: Math.ceil(fresh.fetchedAt / 1000) + MAX_AGE_MS / 1000,
        },
      }),
    )
    .catch(() => undefined)
  return fresh
}
