import { Play, Pause, Sunrise, Sunset, LocateFixed, Sun } from 'lucide-react'
import { time } from './forecast'
import type { Window } from './sun'
import type { CSSProperties } from 'react'

type Props = {
  range: Window
  minute: number
  playing: boolean
  set: (n: number) => void
  toggle: () => void
  now: () => void
}
export function Timeline({ range, minute, playing, set, toggle, now }: Props) {
  const { start, end } = range,
    length = end - 1 - start
  const progress = (minute - start) / length
  const ticks = Array.from({ length: 7 }, (_, i) => (i + 3) * 120).filter(
    (t) => t > start + length * 0.15 && t < end - length * 0.15,
  )
  return (
    <div className="timeline overlay">
      <div className="time-header">
        <button
          className="play"
          title={playing ? 'Pause' : 'Play through the day'}
          aria-label={playing ? 'Pause' : 'Play through the day'}
          onClick={toggle}
        >
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <div className="clock">
          <span>{time(minute).split(' ')[0]}</span> {time(minute).slice(-2)} <small>IST</small>
        </div>
        <button className="now" onClick={now}>
          <LocateFixed />
          Now
        </button>
      </div>
      <div className="timebar" style={{ '--progress': progress * 100 + '%' } as CSSProperties}>
        <div className="rail">
          <div />
          <i>
            <Sun size={18} />
          </i>
        </div>
        {ticks.map((t) => (
          <button key={t} style={{ left: ((t - start) / length) * 100 + '%' }} onClick={() => set(t)}>
            {time(t).replace(':00', '')}
          </button>
        ))}
        <span className="rise">
          <Sunrise />
          {time(start).split(' ')[0]}
        </span>
        <span className="set">
          <Sunset />
          {time(end - 1).split(' ')[0]}
        </span>
        <input
          type="range"
          aria-label="Time of day in India"
          aria-valuetext={time(minute) + ' IST'}
          min={start}
          max={end - 1}
          value={minute}
          onChange={(e) => set(e.currentTarget.valueAsNumber)}
          onKeyDown={(e) => {
            if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
              e.preventDefault()
              set(minute + (e.key === 'ArrowLeft' ? -15 : 15))
            }
          }}
        />
      </div>
    </div>
  )
}
