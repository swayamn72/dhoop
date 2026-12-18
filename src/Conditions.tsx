import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronDown, Cloud, CloudFog, CloudSun, Sun } from 'lucide-react'
import { isWeather, weatherFor, type Weather, type WeatherSummary } from './weather'
import { dateLabel, time } from './forecast'

export function useSky(date: string, minute: number, duration: number) {
  const [data, save] = useState<Weather>()
  const [ready, finish] = useState(false)
  const [clock, tick] = useState(Date.now)
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      try {
        const r = await fetch('/api/weather', { signal: controller.signal })
        if (!r.ok) throw new Error()
        const forecast: unknown = await r.json()
        if (isWeather(forecast)) save(forecast)
      } catch {
        /* Retain a recent forecast until the one-hour freshness limit. */
      } finally {
        finish(true)
        tick(Date.now())
      }
    }
    void refresh()
    const timer = setInterval(refresh, 15 * 60 * 1000)
    const expiry = setInterval(() => tick(Date.now()), 60000)
    return () => {
      controller.abort()
      clearInterval(timer)
      clearInterval(expiry)
    }
  }, [])
  return {
    summary: weatherFor(data, date, minute, duration, clock),
    data,
    ready,
    date,
    minute,
    duration,
  }
}
type Sky = ReturnType<typeof useSky>
const names = { fog: 'Fog risk', cloud: 'Limited sun', mixed: 'Variable sun', clear: 'Mostly clear' }
const icons = { fog: CloudFog, cloud: Cloud, mixed: CloudSun, clear: Sun }
export function SkyChip({ sky, show }: { sky: Sky; show: () => void }) {
  const { summary, ready } = sky
  const Icon = summary ? icons[summary.condition] : CloudSun
  return (
    <button
      onClick={show}
      aria-label="Weather forecast"
      className={'sky overlay ' + (summary?.condition || 'empty')}
    >
      <Icon />
      {summary ? names[summary.condition] : ready ? 'Model only' : 'Weather…'}
      {summary && <span> · {summary.cloud}% cloud</span>}
      <ChevronDown />
    </button>
  )
}
export function Conditions({ sky }: { sky: Sky }) {
  const { summary: s, data, date, minute, duration } = sky
  return (
    <>
      <h2 id="modalTitle">Campus weather</h2>
      <p>
        IIT Delhi · {dateLabel(date)}
        <br />
        {time(minute)} – {time(minute + duration)} IST
      </p>
      {s && data ? (
        <>
          <div className="reading gold">
            <strong>{names[s.condition]}</strong>
            <p>
              About {s.sunMinutes} of {duration} min of sunshine forecast in the open.
            </p>
          </div>
          <div className="wx-stats">
            <div>
              <strong>{s.cloud}%</strong>Mean cloud cover
            </div>
            <div>
              <strong>{(s.visibility / 1000).toFixed(1)} km</strong>Lowest visibility
            </div>
          </div>
          <p>
            {s.condition === 'fog'
              ? 'Fog or poor visibility may obscure the sun even in open spaces. '
              : ''}
            The map shows where buildings and trees could block direct sun. Hourly sunshine is averaged
            across the selected interval. It can’t tell us the exact minute a cloud will pass.
          </p>
          <small>
            Retrieved{' '}
            {new Date(data.fetchedAt).toLocaleTimeString('en-IN', {
              hour: 'numeric',
              minute: '2-digit',
              timeZone: 'Asia/Kolkata',
            })}{' '}
            IST · Campus area forecast
          </small>
        </>
      ) : (
        <p>
          No complete weather forecast is available for this interval. The map still shows clear-sky
          shadows. Try a time within the next six days.
        </p>
      )}
      <a className="external" target="_blank" rel="noreferrer" href="https://open-meteo.com/">
        Weather data by Open-Meteo <ArrowUpRight />
      </a>
    </>
  )
}

export function caution(s: WeatherSummary | null) {
  if (!s) return 'Clear-sky model · No weather data'
  if (s.condition === 'fog') return 'Fog risk · Actual sunshine may be limited'
  if (s.condition === 'cloud') return 'Limited sun forecast · Map shows clear skies'
  return 'Clear-sky shadows · Weather by Open-Meteo'
}
