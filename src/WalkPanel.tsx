import { ArrowDownUp, ChevronDown, Footprints, Lightbulb, Sun } from 'lucide-react'
import { useState, useEffect, useMemo } from 'react'
import type { WeatherSummary } from './weather'
import { stops, compareWalks, type Walk } from './walk'
import { time } from './forecast'
import type { Point } from './sun'
import type { camera } from './atlas'

export type Pair = { from: string; to: string }
export type Choice = 'sunny' | 'shortest'
export type Comparison = ReturnType<typeof compareWalks>
export const defaultPair: Pair = { from: 'library', to: 'avenue' }
const stopName = (id: string) => stops.find((s) => s.id === id)!.name
export function readPair(query: URLSearchParams): Pair | null {
  const from = query.get('from'),
    to = query.get('to')
  return from && to && from !== to && stops.some((s) => s.id === from) && stops.some((s) => s.id === to)
    ? { from, to }
    : null
}
export function walkLink(pair: Pair, date: string, minute: number, choice: Choice) {
  const url = new URL('/', location.href)
  url.search = new URLSearchParams({ ...pair, date, at: String(minute), choice }).toString()
  return url.href
}
export function useWalk(pair: Pair | null, date: string, m: number, playing: boolean) {
  const [current, set] = useState<{ key: string; result: Comparison; source: string }>()
  const key = pair ? [pair.from, pair.to, date, m].join('/') : ''
  const playback = useMemo(
    () =>
      pair && playing
        ? { key, result: compareWalks(pair.from, pair.to, date, m), source: 'device' }
        : null,
    [key, pair, playing, date, m],
  )
  useEffect(() => {
    if (!pair || playing) return
    const controller = new AbortController()
    let cancelled = false
    const fallback = () => compareWalks(pair.from, pair.to, date, m)
    const fetchResult = async () => {
      try {
        const r = await fetch('/api/walk/' + key, { signal: controller.signal })
        if (!r.ok) throw new Error()
        const { forecast, source } = await r.json()
        if (!forecast?.sunny?.segments || !forecast?.shortest?.segments) throw new Error()
        if (!cancelled) set({ key, result: forecast, source })
      } catch {
        if (!cancelled) set({ key, result: fallback(), source: 'device' })
      }
    }
    const timeout = setTimeout(() => controller.abort(), 5500)
    const delay = setTimeout(fetchResult, 120)
    return () => {
      cancelled = true
      controller.abort()
      clearTimeout(delay)
      clearTimeout(timeout)
    }
  }, [key, playing, pair, date, m])
  return playback ?? (current?.key === key ? current : undefined)
}
function length(seconds: number) {
  const s = Math.round(seconds)
  return s >= 60 ? Math.floor(s / 60) + 'm ' + (s % 60) + 's' : s + 's'
}
const fraction = (w: Walk) => Math.round((w.sunSeconds / w.seconds) * 100)

export function WalkPanel({
  pair,
  change,
  data,
  minute,
  choice,
  pick,
  sky,
  source,
}: {
  pair: Pair
  change: (p: Pair) => void
  data?: Comparison
  minute: number
  choice: Choice
  pick: (s: Choice) => void
  sky: WeatherSummary | null
  source?: string
}) {
  const swap = () => change({ from: pair.to, to: pair.from })
  const delta = data ? Math.round(data.sunny.seconds - data.shortest.seconds) : 0
  const gain = data ? Math.round(data.sunny.sunSeconds - data.shortest.sunSeconds) : 0
  const same =
    data &&
    data.sunny.metres === data.shortest.metres &&
    data.sunny.sunSeconds === data.shortest.sunSeconds
  const warning =
    sky?.condition === 'fog'
      ? 'Fog may block the sun on both paths.'
      : sky?.condition === 'cloud'
        ? 'Little sun forecast. Consider the shorter walk.'
        : ''
  return (
    <div className="walk-body">
      <div className="walk-inputs">
        {(['from', 'to'] as const).map((key, i) => (
          <label key={key}>
            <b>{i ? 'B' : 'A'}</b>
            <span>{stopName(pair[key])}</span>
            <ChevronDown />
            <select
              aria-label={i ? 'Walk to' : 'Walk from'}
              value={pair[key]}
              onChange={(e) => {
                const next = e.currentTarget.value
                if (next === pair[i ? 'from' : 'to']) swap()
                else change({ ...pair, [key]: next })
              }}
            >
              {stops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button className="swap" aria-label="Swap start and destination" onClick={swap}>
          <ArrowDownUp />
        </button>
      </div>
      {!data ? (
        <p className="busy">Comparing paths…</p>
      ) : (
        <>
          <div className="walk-blurb">
            <strong>
              <Sun />
              {same
                ? 'Shortest is also sunniest'
                : gain > 0
                  ? length(gain) + ' more sun if clear'
                  : 'More of your walk in sun'}
            </strong>
            <p>
              {warning ||
                (same
                  ? 'No sunnier option within a 35% detour.'
                  : delta
                    ? 'Adds ' + length(delta) + ' to the shortest walk.'
                    : 'No extra walking time.')}
            </p>
          </div>
          <div className="list-heading">
            <span>
              {data.count} {data.count === 1 ? 'path' : 'paths'} compared
            </span>
            <span>Leave at {time(minute)}</span>
          </div>
          {(['sunny', 'shortest'] as const).map((k) => {
            const w = data[k]
            return (
              <button key={k} className="walk-card" aria-pressed={choice === k} onClick={() => pick(k)}>
                <strong>
                  {k === 'sunny' ? <Sun /> : <Footprints />}
                  {k === 'sunny' ? 'Sunniest' : 'Shortest'}
                </strong>
                <b>{fraction(w)}% sun</b>
                <small>
                  {Math.round(w.metres)} m · {length(w.seconds)}
                </small>
                <small>{length(w.sunSeconds)} in sun</small>
                <div className="exposure">
                  {w.segments.map(({ a, b, lit }, i) => (
                    <i
                      key={i}
                      className={lit ? 'warm' : ''}
                      style={{ flexGrow: Math.hypot(b[0] - a[0], b[1] - a[1]) }}
                    />
                  ))}
                </div>
              </button>
            )
          })}
          <p className="walk-note">
            <Lightbulb />
            We check the sun as you move at 1.25 m/s. This is a clear-sky comparison on mapped paths and
            service roads. Check access on site.
          </p>
          <small className="origin">
            {source === 'cache'
              ? 'Loaded from DynamoDB'
              : source === 'computed'
                ? 'Computed and saved in DynamoDB'
                : 'Calculated on this device'}
          </small>
        </>
      )}
    </div>
  )
}

export function RouteLayer({
  data,
  choice,
  cam,
}: {
  data: Comparison
  choice: Choice
  cam: ReturnType<typeof camera>
}) {
  const chosen = data[choice],
    alternative = data[choice === 'sunny' ? 'shortest' : 'sunny']
  const xy = (p: Point) => cam.screen(p).join(',')
  const route = chosen.path.map(xy).join(' ')
  return (
    <svg className="route-layer" width="100%" height="100%" aria-hidden="true">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <polyline points={alternative.path.map(xy).join(' ')} stroke="#fff" strokeWidth={7} />
        <polyline
          points={alternative.path.map(xy).join(' ')}
          stroke="#526151"
          strokeDasharray="4 7"
          strokeWidth={4}
        />
        <polyline points={route} stroke="#614b3466" strokeWidth={13} />
        <polyline points={route} stroke="white" strokeWidth={11} />
        {chosen.segments.map(({ a, b, lit }, i) => (
          <line
            x1={cam.screen(a)[0]}
            x2={cam.screen(b)[0]}
            y1={cam.screen(a)[1]}
            y2={cam.screen(b)[1]}
            key={i}
            stroke={lit ? '#ff9500' : '#525e87'}
            strokeWidth={6.5}
          />
        ))}
      </g>
      {[chosen.path[0], chosen.path.at(-1)!].map((p, i) => {
        const [x, y] = cam.screen(p)
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <circle r="16" fill={i ? '#28291f' : '#fff9e9'} stroke="#28291f" strokeWidth="2" />
            <text
              textAnchor="middle"
              y="5"
              fontSize="15"
              fontWeight="800"
              fill={i ? 'white' : '#28291f'}
            >
              {i ? 'B' : 'A'}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
