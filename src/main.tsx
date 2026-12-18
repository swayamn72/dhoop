import { useState, useCallback, useEffect, useMemo, useRef, memo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Share2,
  Sun,
  Cloud,
  ChevronRight,
  ChevronDown,
  Clock3,
  MapPin,
  CalendarDays,
  Info,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  X,
  HelpCircle,
  MoveRight,
  Navigation,
  Database,
  SunMedium,
  CloudSun,
  CalendarPlus,
  LoaderCircle,
  Footprints,
} from 'lucide-react'
import { defaultPair, readPair, useWalk, walkLink, WalkPanel, type Choice } from './WalkPanel'
import { useSky, SkyChip, Conditions, caution } from './Conditions'
import { Observations, Evidence } from './Observations'
import { spots, site, coordinates, pinSpot, type Spot } from './site'
import {
  forecast,
  availability,
  validDate,
  validPlan,
  firstDay,
  lastDay,
  dateLabel,
  durations,
  time,
  span,
  indiaTime,
  type Day,
  type Plan,
} from './forecast'
import { daylight, windows, shade, sunAt, type Window as LightWindow, type Point } from './sun'
import { nearby } from './nearby'
import { Scenery } from './Scenery'
import { MapView } from './MapView'
import { Timeline } from './Timeline'
import './style.css'
import './panels.css'
import './extras.css'

const Picture = memo(Scenery)
const query = new URLSearchParams(location.search)
const initial = indiaTime()
const initialDate = validDate(query.get('date')) ? query.get('date')! : initial.date
function clampTime(date: string, m: number) {
  const { start, end } = daylight(site, date)
  return Math.min(end - 1, Math.max(start, m))
}
const chosenTime = query.get('at')
const initialMinute = clampTime(
  initialDate,
  chosenTime && /^\d{1,4}$/.test(chosenTime)
    ? Number(chosenTime)
    : initial.minute >= 510 && initial.minute < 960
      ? Math.floor(initial.minute / 15) * 15
      : 750,
)
const directions = (s: Spot) => 'https://www.google.com/maps/search/?api=1&query=' + coordinates(s.point)
const windowsAt = (slots: LightWindow[], m: number, len: number) => availability(slots, m, len)
type Source = 'cache' | 'computed' | 'device' | 'loading'

async function request(path: string, plan?: Plan) {
  const controller = new AbortController(),
    id = setTimeout(() => controller.abort(), 6000)
  try {
    const r = await fetch('/api/' + path, {
      signal: controller.signal,
      ...(plan
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plan) }
        : {}),
    })
    if (!r.ok) throw new Error(String(r.status))
    return await r.json()
  } finally {
    clearTimeout(id)
  }
}
function App() {
  const [date, setDate] = useState(initialDate),
    [minute, setMinute] = useState(initialMinute),
    [duration, durationSet] = useState(30)
  const [day, saveDay] = useState<Day>(),
    [source, setSource] = useState<Source>('loading')
  const [chosen, select] = useState<Spot>(),
    [playing, play] = useState(false)
  const [modal, open] = useState<'share' | 'about' | 'sky' | 'evidence' | 'route' | null>(null)
  const [pair, setPair] = useState(() => (query.has('plan') ? null : readPair(query)))
  const [choice, pick] = useState<Choice>(query.get('choice') === 'shortest' ? 'shortest' : 'sunny')
  const walks = useWalk(pair, date, minute, playing)
  const sky = useSky(
    date,
    minute,
    pair ? Math.ceil((walks?.result[choice].seconds ?? 300) / 60) : duration,
  )
  const [message, say] = useState('')
  const [pinNote, note] = useState('')
  const [pinOrigin, origin] = useState<Spot>()
  const timer = useRef<number | undefined>(undefined)
  const notify = useCallback((s: string) => {
    clearTimeout(timer.current)
    say(s)
    timer.current = window.setTimeout(() => say(''), 3500)
  }, [])
  const range = useMemo(() => daylight(site, date), [date])
  const sun = useMemo(() => sunAt(site, date, minute), [date, minute])
  useEffect(() => {
    let stale = false
    setSource('loading')
    request('day/' + date)
      .then((r) => {
        if (stale) return
        if (r.forecast?.date !== date || !spots.every((s) => Array.isArray(r.forecast.spots?.[s.id])))
          throw new Error()
        saveDay(r.forecast)
        setSource(r.source)
      })
      .catch(() => {
        if (!stale) {
          saveDay(forecast(date))
          setSource('device')
        }
      })
    return () => {
      stale = true
    }
  }, [date])
  useEffect(() => {
    const id = query.get('plan')
    if (!id) return
    if (!/^[\w-]{12}$/.test(id)) {
      notify('Invalid share link.')
      return
    }
    request('plans/' + id)
      .then(({ plan }) => {
        if (!validPlan(plan)) throw new Error()
        setDate(plan.date)
        setMinute(plan.minute)
        durationSet(plan.duration)
        select(plan.point ? pinSpot(plan.point) : spots.find((s) => s.id === plan.spot))
        notify('Shared break opened')
      })
      .catch(() => notify('This plan expired or the server is unavailable.'))
  }, [notify])
  useEffect(() => {
    if (!playing) return
    if (minute >= range.end - 1) {
      play(false)
      return
    }
    const id = window.setTimeout(() => setMinute((m) => Math.min(m + 5, range.end - 1)), 130)
    return () => clearTimeout(id)
  }, [playing, minute, range])
  function jump(m: number, newDate = date) {
    play(false)
    setDate(newDate)
    setMinute(clampTime(newDate, m))
  }
  function now() {
    const current = indiaTime()
    if (clampTime(current.date, current.minute) !== current.minute) {
      notify('It’s dark at IIT Delhi. Showing the next morning.')
      const next =
        current.minute < daylight(site, current.date).start
          ? current.date
          : new Date(Date.parse(current.date) + 86400000).toISOString().slice(0, 10)
      jump(540, next)
    } else jump(current.minute, current.date)
  }
  function choose(s?: Spot) {
    if (s && s === chosen) return
    play(false)
    select(s)
    note('')
    origin(undefined)
    if (innerWidth <= 800) window.scrollTo({ top: 0, behavior: 'instant' })
  }
  function show(which: NonNullable<typeof modal>) {
    play(false)
    open(which)
  }
  function switchMode(walk: boolean) {
    choose()
    setPair(walk ? defaultPair : null)
    pick('sunny')
  }
  const pinWindows = useMemo(
    () => (chosen?.id === 'pin' ? windows(site, chosen.point, date) : []),
    [chosen, date],
  )
  const ready = day?.date === date
  const rows = spots.map((s) => ({ s, ...windowsAt(ready ? day.spots[s.id] : [], minute, duration) }))
  rows.sort((a, b) => b.remaining - a.remaining || (a.next?.start ?? 1440) - (b.next?.start ?? 1440))
  const selected = chosen || rows[0].s
  const slots = selected.id === 'pin' ? pinWindows : ready ? day.spots[selected.id] : []
  const sunny = new Set(rows.filter((r) => r.active).map((r) => r.s.id))
  if (chosen?.id === 'pin' && windowsAt(pinWindows, minute, duration).active) sunny.add('pin')
  const plan: Plan = {
    date,
    minute,
    duration,
    spot: selected.id,
    ...(selected.id === 'pin' ? { point: selected.point } : {}),
  }
  const fits = rows.filter((r) => r.fits).length
  function findSun() {
    play(false)
    const found = nearby(selected.point, date, minute, duration)
    if (!found) {
      notify('No clear ' + duration + ' min spot found within 36 m. Try an earlier time.')
      return
    }
    origin(selected)
    select(pinSpot(found.point))
    note(
      'About ' +
        found.metres +
        ' m ' +
        found.direction +
        ' of ' +
        (selected.id === 'pin' ? 'your pin' : selected.name) +
        '. Straight-line distance. Check access on site.',
    )
  }
  return (
    <div className="app">
      <header>
        <button
          className="brand"
          onClick={() => {
            switchMode(false)
            jump(initialMinute, initialDate)
            durationSet(30)
          }}
          aria-label="Dhoop home"
        >
          <img alt="" src="/sun.svg" />
          dhoop
        </button>
        <div className="place">
          <MapPin />
          <b>IIT Delhi</b>
          <span>, New Delhi</span>
        </div>
        <nav className="modes" aria-label="Campus activities">
          <button aria-pressed={!pair} onClick={() => switchMode(false)}>
            <Sun />
            Sunny spots
          </button>
          <button aria-pressed={!!pair} onClick={() => switchMode(true)}>
            <Footprints />
            Sun walks
          </button>
        </nav>
        <div className="actions">
          <button className="help" onClick={() => show('about')} aria-label="How it works">
            <HelpCircle />
            <span>How it works</span>
          </button>
          <button
            className="solid"
            disabled={pair ? !walks : !ready}
            title={pair ? 'Share this walk' : 'Share ' + selected.name}
            onClick={() => show(pair ? 'route' : 'share')}
          >
            <Share2 />
            Share<span>{pair ? ' walk' : ' spot'}</span>
          </button>
        </div>
      </header>
      <main>
        <aside className={'sidebar' + (pair ? ' walking' : '')} aria-label="Plan your break">
          <div className="filters">
            {pair ? (
              <h1>Sun walks</h1>
            ) : chosen ? (
              <button className="back" onClick={() => choose()}>
                <ArrowLeft /> All spots
              </button>
            ) : (
              <h1>Sunny spots</h1>
            )}
            <div className="picks">
              <label className="choice date">
                <CalendarDays />
                {date === indiaTime().date
                  ? 'Today, ' + dateLabel(date).split(' ').slice(-2).join(' ')
                  : dateLabel(date)}
                <ChevronDown />
                <input
                  aria-label="Break date"
                  type="date"
                  value={date}
                  min={firstDay}
                  max={lastDay}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker()
                    } catch {}
                  }}
                  onChange={(e) => {
                    if (validDate(e.target.value)) jump(minute, e.target.value)
                  }}
                />
              </label>
              {pair ? (
                <button
                  className="choice duration"
                  aria-label="Departure time on timeline"
                  onClick={() => document.querySelector<HTMLInputElement>('.timebar input')?.focus()}
                >
                  <Clock3 />
                  {time(minute)} IST
                </button>
              ) : (
                <label className="choice duration">
                  <Clock3 />
                  {duration} min
                  <ChevronDown />
                  <select
                    aria-label="Break length"
                    value={duration}
                    onChange={(e) => {
                      play(false)
                      durationSet(Number(e.target.value))
                    }}
                  >
                    {durations.map((d) => (
                      <option key={d} value={d}>
                        {d} min
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
          {pair ? (
            <WalkPanel
              pair={pair}
              change={(p) => {
                play(false)
                setPair(p)
              }}
              data={walks?.result}
              minute={minute}
              choice={choice}
              pick={pick}
              sky={sky.summary}
              source={walks?.source}
            />
          ) : !ready ? (
            <div className="loading">
              <LoaderCircle />
              Checking shadows…
            </div>
          ) : chosen ? (
            <Detail
              key={selected.id + coordinates(selected.point)}
              {...{ plan, slots, sun, selected, range, pinNote, jump, findSun }}
              skyWarning={
                sky.summary?.condition === 'fog' || sky.summary?.condition === 'cloud'
                  ? caution(sky.summary)
                  : ''
              }
              share={() => show('share')}
              undo={pinOrigin ? () => choose(pinOrigin) : undefined}
            />
          ) : (
            <div className="results">
              <div className="list-heading">
                <span>
                  {fits} of {spots.length} fit in clear skies
                </span>
                <span>At {time(minute)}</span>
              </div>
              <div className="cards">
                {rows.map(({ s, remaining, active, fits, next }, i) => (
                  <button
                    key={s.id}
                    className={'card ' + (i === 0 && fits ? 'best' : '')}
                    onClick={() => choose(s)}
                  >
                    <div className="thumb">
                      <Picture id={s.id} />
                    </div>
                    <div className="summary">
                      <strong>{s.name}</strong>
                      <div className={'state ' + (active ? 'sunny' : 'shade')}>
                        {active ? <Sun /> : <Cloud />}
                        {active ? span(remaining) + ' of sun' : 'In shade'}
                      </div>
                      <small>
                        {active
                          ? (fits ? 'Sunny until ' : 'Shade at ') + time(active.end)
                          : next
                            ? 'Try ' + time(next.start)
                            : 'No full break left'}
                      </small>
                    </div>
                    <ChevronRight className="chev" />
                  </button>
                ))}
              </div>
            </div>
          )}
          <button className="model" onClick={() => show('sky')}>
            <Info />
            {caution(sky.summary)}
          </button>
        </aside>
        <MapView
          {...{ sun, selected, choose, notify, sunny, ready }}
          comparing={!!pair}
          choice={choice}
          walks={walks?.result}
          sky={<SkyChip sky={sky} show={() => show('sky')} />}
          detail={!!chosen}
          drop={(p: Point) => choose(pinSpot(p))}
        >
          <Timeline
            {...{ minute, range, playing, now }}
            set={jump}
            toggle={() => {
              if (minute >= range.end - 1) setMinute(range.start)
              play(!playing)
            }}
          />
        </MapView>
      </main>
      {modal && (
        <Dialog close={() => open(null)}>
          {modal === 'route' && pair ? (
            <WalkShare link={walkLink(pair, date, minute, choice)} />
          ) : modal === 'sky' ? (
            <Conditions sky={sky} />
          ) : modal === 'evidence' ? (
            <Evidence />
          ) : modal === 'about' ? (
            <About source={source} evidence={() => show('evidence')} />
          ) : (
            <Share {...{ plan, selected, slots }} />
          )}
        </Dialog>
      )}
      <div role="status" className={'toast ' + (message ? 'visible' : '')}>
        {message}
      </div>
    </div>
  )
}

function Detail({
  plan,
  slots,
  selected,
  sun,
  range,
  pinNote,
  share,
  jump,
  findSun,
  skyWarning,
  undo,
}: {
  plan: Plan
  slots: LightWindow[]
  selected: Spot
  sun: ReturnType<typeof sunAt>
  range: LightWindow
  pinNote: string
  share: () => void
  jump: (m: number) => void
  findSun: () => void
  skyWarning: string
  undo?: () => void
}) {
  const { minute, duration } = plan
  const { active, remaining, fits, next } = availability(slots, minute, duration)
  const scale = (m: number) => ((m - range.start) / (range.end - range.start)) * 100 + '%'
  const blocker = shade(site, selected.point, sun)
  return (
    <div className="details">
      <h1>{selected.name}</h1>
      <p>{pinNote || selected.description}</p>
      {undo && (
        <button className="undo" onClick={undo}>
          Back to previous spot
        </button>
      )}
      <div className={'reading ' + (active ? 'gold' : 'cool')}>
        <strong>
          {active ? <Sun /> : <Cloud />}
          {active ? span(remaining) + ' of sun left' : 'In shade at ' + time(minute)}
        </strong>
        <p>
          {active
            ? 'Sun until ' +
              time(active.end) +
              '. ' +
              (fits ? 'Your ' + duration + ' min break fits.' : 'Too short for your break.')
            : blocker === 'Tree canopy'
              ? 'A tree canopy blocks the sun.'
              : blocker
                ? 'Blocked by ' + blocker + '.'
                : 'In shade at this time.'}
        </p>
        {skyWarning && <p>{skyWarning}</p>}
      </div>
      {!fits && (
        <button className="solid wide" onClick={findSun}>
          <Navigation />
          Find sun nearby <MoveRight />
        </button>
      )}
      {fits && (
        <button className="solid wide" onClick={share}>
          <Share2 />
          Share this spot
        </button>
      )}
      <h3>Sunlight through the day</h3>
      <div className="bands">
        {slots.map((w) => (
          <span
            key={w.start}
            style={{
              left: scale(w.start),
              width: ((w.end - w.start) / (range.end - range.start)) * 100 + '%',
            }}
          />
        ))}
        <b style={{ left: scale(minute) }} />
      </div>
      <div className="bandText">
        <span>{time(range.start)}</span>
        <span>{time(range.end)}</span>
      </div>
      {next && !fits && (
        <button className="next" onClick={() => jump(next.start)}>
          Next full break at {time(next.start)} <ArrowUpRight />
        </button>
      )}
      {slots.length === 0 ? (
        <p>In shade all day.</p>
      ) : (
        <div className="intervals">
          {slots.map((w) => (
            <button key={w.start} onClick={() => jump(w.start)}>
              <SunMedium />
              {time(w.start)} – {time(w.end)}
              <b>{span(w.end - w.start)}</b>
            </button>
          ))}
        </div>
      )}
      <a className="external" href={directions(selected)} target="_blank" rel="noreferrer">
        Open in Google Maps <ArrowUpRight />
      </a>
      <Observations spot={selected} />
    </div>
  )
}
function Dialog({ close, children }: { close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-labelledby="modalTitle"
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-body">
        <button className="close" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}
function About({ source, evidence }: { source: Source; evidence: () => void }) {
  const [mode, setMode] = useState('Checking DynamoDB…')
  useEffect(() => {
    request('health')
      .then((v) => setMode(v.mode === 'local' ? 'DynamoDB Local' : 'Amazon DynamoDB'))
      .catch(() => setMode('Database unavailable'))
  }, [])
  return (
    <>
      <img className="modalLogo" src="/sun.svg" alt="" />
      <h2 id="modalTitle">How Dhoop works</h2>
      <p>
        Pick your date and break length. Drag the sun along the timeline or press play to watch shadows
        move. Times are in India Standard Time.
      </p>
      <p>
        <b>Find a sunny break.</b> Spots are ranked by uninterrupted sunlight left. Tap a card or use
        Drop a pin to check an outdoor point. If you run out of sun, search nearby.
      </p>
      <p>
        <b>What’s estimated?</b> We trace sunlight every minute at 65 cm above ground. Building outlines
        come from OpenStreetMap. Heights and tree canopies are estimates. The separate weather forecast
        covers the campus area. Access and seating aren’t verified.
      </p>
      <p>
        <b>Sun walks.</b> We compare loop-free paths up to 35% longer than the shortest. We check light
        at the time you reach each segment and rank by the share of the walk in direct sun.
      </p>
      <button className="external check-link" onClick={evidence}>
        Compare with campus photos <ArrowUpRight />
      </button>
      <div className="aws">
        <strong>
          <Database /> {mode}
        </strong>
        <p>
          {source === 'device'
            ? 'Using on-device calculations. Saving a spot requires the database. Walk links still work.'
            : source === 'loading'
              ? 'Loading forecast…'
              : source === 'cache'
                ? 'Daily forecast loaded from cache.'
                : 'Daily forecast computed and stored.'}{' '}
          AWS SDK for JavaScript caches weather and routes and saves shared spots. AWS Lambda Powertools
          logs API errors.
        </p>
      </div>
      <a className="external" href="/LICENSES.txt" target="_blank" rel="noreferrer">
        Data and credits <ArrowUpRight />
      </a>
    </>
  )
}
function WalkShare({ link }: { link: string }) {
  const [feedback, set] = useState('')
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <h2 id="modalTitle">Share this walk</h2>
      <p>
        Reopen the route with the same start, destination and departure time. The weather forecast may
        change.
      </p>
      <div className="linkrow">
        <input
          ref={input}
          value={link}
          readOnly
          aria-label="Walk link"
          onClick={(e) => e.currentTarget.select()}
        />
        <button
          className="solid"
          onClick={async () => {
            input.current?.select()
            try {
              await navigator.clipboard.writeText(link)
              set('Copied')
            } catch {
              set('Link selected. Copy it manually.')
            }
          }}
        >
          <Copy />
          Copy
        </button>
      </div>
      <div className="feedback" role="status">
        {feedback}
      </div>
      {['localhost', '127.0.0.1'].includes(location.hostname) && (
        <small>This local link works on this computer only.</small>
      )}
    </>
  )
}
function calendar(plan: Plan, s: Spot) {
  const stamp = (m: number) =>
    plan.date.replaceAll('-', '') +
    'T' +
    String(Math.floor(m / 60)).padStart(2, '0') +
    String(m % 60).padStart(2, '0') +
    '00Z'
  const data = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dhoop//Campus//EN',
    'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID() + '@dhoop',
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
    'DTSTART:' + stamp(plan.minute - 330),
    'DTEND:' + stamp(plan.minute + plan.duration - 330),
    'SUMMARY:Sun break at ' + s.name,
    'LOCATION:' + s.name + '\\, IIT Delhi',
    'URL:' + directions(s),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
  const link = document.createElement('a')
  link.download = 'dhoop.ics'
  link.href = URL.createObjectURL(new Blob([data], { type: 'text/calendar' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function Share({ plan, selected, slots }: { plan: Plan; selected: Spot; slots: LightWindow[] }) {
  const [link, save] = useState(''),
    [status, setStatus] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const { fits, active } = availability(slots, plan.minute, plan.duration)
  async function makeLink() {
    setStatus('Saving…')
    try {
      const { id } = await request('plans', plan)
      if (!id) throw new Error()
      const url = new URL('/', location.href)
      url.searchParams.set('plan', id)
      save(url.href)
      setStatus('')
    } catch {
      setStatus('Couldn’t save. Check the database and retry.')
    }
  }
  async function copy() {
    input.current?.select()
    try {
      await navigator.clipboard.writeText(link)
      setStatus('Copied')
    } catch {
      setStatus('Link selected. Copy it manually.')
    }
  }
  return (
    <>
      <div className="thumb">
        <Picture id={selected.id} />
      </div>
      <h2 id="modalTitle">Meet at {selected.name}</h2>
      <p>
        {dateLabel(plan.date)} · {time(plan.minute)} IST · {plan.duration} min
        <br />
        IIT Delhi, New Delhi
      </p>
      <p className="planStatus">
        <CloudSun />
        {fits
          ? 'Full break fits in clear skies'
          : active
            ? 'Shade from ' + time(active.end)
            : 'In shade at this time'}
      </p>
      {link ? (
        <div className="linkrow">
          <input
            ref={input}
            value={link}
            readOnly
            aria-label="Share link"
            onClick={(e) => e.currentTarget.select()}
          />
          <button className="solid" onClick={copy}>
            {status === 'Copied' ? <Check /> : <Copy />}Copy
          </button>
        </div>
      ) : (
        <button className="solid wide" disabled={status === 'Saving…'} onClick={makeLink}>
          <Share2 />
          Create share link
        </button>
      )}
      <div className="feedback" role="status">
        {status}
      </div>
      <small>
        Anyone with the link can view this plan for seven days.{' '}
        {['localhost', '127.0.0.1'].includes(location.hostname)
          ? 'This local link works on this computer only.'
          : ''}
      </small>
      <button className="external" onClick={() => calendar(plan, selected)}>
        <CalendarPlus />
        Download calendar event
      </button>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
