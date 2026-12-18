import { useState } from 'react'
import { ArrowUpRight, Cloud, Sun } from 'lucide-react'
import { shade, sunAt } from './sun'
import { site, coordinates, type Spot } from './site'
import { indiaTime, time } from './forecast'

type RecordRow = { point: string; date: string; minute: number; model: boolean; observed: boolean }
const store = 'dhoop-field-v1'
function read(): RecordRow[] {
  try {
    const old = JSON.parse(localStorage.getItem(store) || '[]')
    return Array.isArray(old)
      ? old.filter((o) => typeof o?.model === 'boolean' && typeof o.observed === 'boolean')
      : []
  } catch {
    return []
  }
}
export function Observations({ spot }: { spot: Spot }) {
  const [rows, set] = useState(read)
  const [error, msg] = useState('')
  const current = indiaTime(),
    point = coordinates(spot.point)
  const here = rows.find((r) => r.point === point && r.date === current.date)
  function save(observed?: boolean) {
    const { date, minute } = indiaTime()
    const sun = sunAt(site, date, minute)
    if (observed !== undefined && sun.y <= 0) {
      msg('Check again during daylight.')
      return
    }
    const rest = rows.filter((r) => r.point !== point || r.date !== date)
    const next =
      observed === undefined
        ? rest
        : [{ point, date, minute, observed, model: !shade(site, spot.point, sun) }, ...rest].slice(
            0,
            100,
          )
    try {
      localStorage.setItem(store, JSON.stringify(next))
      set(next)
      msg('')
    } catch {
      msg('This browser could not save the observation.')
    }
  }
  return (
    <details className="observations">
      <summary>Check a shadow on campus</summary>
      <p>
        At this exact pin right now, is a building or tree shading you? Only log a check if the sky is
        clear. Uses the current time in Delhi, independent of the slider.
      </p>
      {here ? (
        <p>
          {time(here.minute)} IST · You saw {here.observed ? 'sun' : 'shade'}. Model predicted{' '}
          {here.model ? 'sun' : 'shade'}. <button onClick={() => save()}>Remove</button>
        </p>
      ) : (
        <div>
          <button onClick={() => save(true)}>
            <Sun /> In sun
          </button>
          <button onClick={() => save(false)}>
            <Cloud /> In shade
          </button>
        </div>
      )}
      {error && <p role="status">{error}</p>}
      <small>
        {rows.length
          ? rows.filter((r) => r.observed === r.model).length + ' of ' + rows.length + ' checks agree. '
          : ''}
        One per point per day. Stored on this device only.
      </small>
    </details>
  )
}
export function Evidence() {
  return (
    <div className="evidence">
      <h2 id="modalTitle">Checking the shadows</h2>
      <p>
        Two campus photos give us a way to check the model against the scene. The exact camera positions
        and tree heights are unknown.
      </p>
      <h3>Bio-Tech Lawns · 13 Jan 2026</h3>
      <p>
        At 8:05 AM, the model puts the sun 9° above the horizon in the southeast. It predicts shade at
        the lawn pin. The photo shows a lit upper façade and muted grass below. Haze could explain some
        of the difference.
      </p>
      <a
        href="https://commons.wikimedia.org/wiki/File:Iitd_main_building_view.jpg"
        target="_blank"
        rel="noreferrer"
      >
        Photo by Anshultanwar1 <ArrowUpRight />
      </a>
      <h3>Central Library · 10 Feb 2026</h3>
      <p>
        At 2:21 PM, the model predicts shade near the east wall and sun farther out. The photo shows
        mixed light and a raised walkway. The walkway is missing from our model, so the shadow boundary
        here is uncertain.
      </p>
      <a
        href="https://commons.wikimedia.org/wiki/File:Central_library_of_IIT_Delhi.jpg"
        target="_blank"
        rel="noreferrer"
      >
        Photo by Mahi zahidi <ArrowUpRight />
      </a>
      <p>For a point-by-point comparison, open any spot and choose “Check a shadow on campus”.</p>
    </div>
  )
}
