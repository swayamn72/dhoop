import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Crosshair, Sun, Cloud, MapPinPlus, Box, Layers, MapPin } from 'lucide-react'
import { camera, drawMap, home, type View } from './atlas'
import { canPin, inBounds, spots, type Spot } from './site'
import type { Point, Sun as Solar } from './sun'
import { RouteLayer, type Comparison, type Choice } from './WalkPanel'

type Props = {
  sun: Solar
  selected: Spot
  sunny: Set<string>
  detail: boolean
  choose: (spot: Spot) => void
  drop: (point: Point) => void
  notify: (text: string) => void
  children: ReactNode
  ready: boolean
  comparing: boolean
  walks?: Comparison
  choice: Choice
  sky: ReactNode
}
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
const limit = (p: Point): Point => [clamp(p[0], -180, 170), clamp(p[1], -75, 180)]
const walkCenter: Point = [20, 111]
function overview(v: View, comparing: boolean): View {
  const portrait = v.width < 610
  return { ...v, center: comparing ? (portrait ? walkCenter : [0, 103]) : home, zoom: 1 }
}
export function MapView({
  sun,
  selected,
  sunny,
  detail,
  choose,
  drop,
  notify,
  children,
  ready,
  comparing,
  walks,
  choice,
  sky,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    mask = useRef<HTMLCanvasElement | null>(null)
  const [v, view] = useState<View>({ width: 1, height: 1, center: home, zoom: 1, flat: false })
  const [pinMode, setPinMode] = useState(false)
  const drag = useRef<{ x: number; y: number; center: Point; id: number } | null>(null)
  const [moving, move] = useState(false)
  const viewport = comparing && v.width < 610 ? { ...v, zoom: v.zoom * 0.845 } : v
  const cam = camera(viewport)
  const small = v.width < 610
  useLayoutEffect(() => {
    const el = canvas.current!
    const measure = () => view((o) => ({ ...o, width: el.clientWidth, height: el.clientHeight }))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    setPinMode(false)
    if (!detail) return
    view((o) => ({
      ...o,
      center: selected.point,
      zoom: Math.max(o.zoom, selected.id === 'pin' ? 2 : 1.45),
    }))
  }, [selected, detail])
  useLayoutEffect(() => {
    if (!detail) view((o) => overview(o, comparing))
    setPinMode(false)
  }, [detail, comparing, small])
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => {
      if (!canvas.current) return
      mask.current ??= document.createElement('canvas')
      drawMap(canvas.current, mask.current, viewport, sun, comparing ? undefined : selected)
    })
    return () => cancelAnimationFrame(id)
  }, [v, sun, selected, comparing])
  function zoom(factor: number) {
    view((o) => ({ ...o, zoom: clamp(o.zoom * factor, 1, 4) }))
  }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0 || !e.isPrimary) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, center: v.center, id: e.pointerId }
  }
  function pan(e: PointerEvent<HTMLCanvasElement>) {
    const a = drag.current
    if (!a || a.id !== e.pointerId) return
    const dx = e.clientX - a.x,
      dy = e.clientY - a.y
    if (Math.hypot(dx, dy) < 5) return
    move(true)
    const k = cam.k
    view((o) => ({
      ...o,
      center: limit([
        a.center[0] - (cam.c * dx - (cam.s * dy) / cam.pitch) / k,
        a.center[1] - (cam.s * dx + (cam.c * dy) / cam.pitch) / k,
      ]),
    }))
  }
  function up(e: PointerEvent<HTMLCanvasElement>) {
    const a = drag.current
    if (!a || a.id !== e.pointerId) return
    drag.current = null
    move(false)
    if (moving || Math.hypot(e.clientX - a.x, e.clientY - a.y) > 5 || !pinMode) return
    const { left, top } = e.currentTarget.getBoundingClientRect()
    place(cam.ground(e.clientX - left, e.clientY - top))
  }
  function place(raw: Point) {
    const p = raw.map((n) => Math.round(n * 10) / 10) as Point
    if (!inBounds(p)) {
      notify('Outside the study area. Try closer to the campus centre.')
      return
    }
    if (!canPin(p)) {
      notify('That’s a building. Pick a path or lawn instead.')
      return
    }
    setPinMode(false)
    drop(p)
  }
  const labels = selected.id === 'pin' ? [...spots, selected] : spots
  const focus = cam.screen(selected.point)
  return (
    <section className="map" aria-label="Interactive sunlight map">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="Drag or use arrow keys to move. In pin mode, press Enter to check the crosshair."
        style={{ cursor: moving ? 'grabbing' : pinMode ? 'crosshair' : 'grab' }}
        onPointerDown={down}
        onPointerMove={pan}
        onPointerUp={up}
        onPointerCancel={() => {
          drag.current = null
          move(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setPinMode(false)
            return
          }
          if (e.key === 'Enter' && pinMode) {
            place(v.center)
            return
          }
          const offsets: Record<string, Point> = {
            ArrowRight: [1, 0],
            ArrowLeft: [-1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
          }
          if (!Object.hasOwn(offsets, e.key)) return
          e.preventDefault()
          const [x, y] = offsets[e.key],
            step = e.shiftKey ? 12 : 2
          view((o) => ({ ...o, center: limit([o.center[0] + step * x, o.center[1] + step * y]) }))
        }}
      />
      {pinMode && (
        <Crosshair
          className="target"
          style={{ left: cam.screen(v.center)[0], top: cam.screen(v.center)[1] }}
        />
      )}
      {comparing && walks && <RouteLayer data={walks} choice={choice} cam={cam} />}
      {!comparing && (
        <div className="labels">
          {labels.map((s) => {
            const [x, y] = cam.screen(s.point),
              active = selected.id === s.id
            const lit = sunny.has(s.id)
            if (!active && detail && Math.hypot(x - focus[0], y - focus[1]) < (small ? 85 : 150))
              return null
            return (
              <button
                key={s.id}
                style={{ left: x, top: y }}
                aria-pressed={active && detail}
                aria-label={s.name + (!ready ? ', checking' : lit ? ', sunny' : ', shaded')}
                title={s.name}
                className={
                  'marker ' +
                  (active ? 'current ' : '') +
                  (lit ? 'lit ' : '') +
                  (small && !active ? 'tiny' : '') +
                  (small && x > v.width * 0.67 ? ' east' : small && x < v.width * 0.3 ? ' west' : '')
                }
                onClick={() => {
                  setPinMode(false)
                  choose(s)
                }}
              >
                <i />
                {s.id === 'pin' || !ready ? <MapPin /> : lit ? <Sun /> : <Cloud />}
                <span>{s.name}</span>
              </button>
            )
          })}
        </div>
      )}
      <div className="tools">
        {comparing ? (
          <div className="overlay walk-key">
            <i />
            Sun
            <i />
            Shade
            <i />
            Other route
          </div>
        ) : (
          <button
            className={'overlay drop ' + (pinMode ? 'pressed' : '')}
            aria-pressed={pinMode}
            onClick={() => {
              setPinMode(!pinMode)
              if (!pinMode) {
                canvas.current?.focus({ preventScroll: true })
                notify('Tap outdoors or use arrow keys and Enter.')
              }
            }}
          >
            <MapPinPlus />
            {pinMode ? 'Cancel pin' : 'Drop a pin'}
          </button>
        )}
        {sky}
        <div className="compass" title="North" style={{ transform: 'rotate(' + -cam.yaw + 'rad)' }}>
          <b>N</b>
          <svg viewBox="0 0 24 30">
            <path fill="#39382d" d="M12 0 22 30 12 23 2 30Z" />
            <path fill="#908e7c" d="M12 0V23L2 30Z" />
          </svg>
        </div>
      </div>
      <div className="map-controls">
        <button
          className="overlay"
          onClick={() => view((o) => ({ ...o, flat: !o.flat }))}
          title={'Switch to ' + (v.flat ? '3D' : '2D')}
        >
          {v.flat ? <Box /> : <Layers />}
          {v.flat ? '3D' : '2D'}
        </button>
        <div className="overlay zoom">
          <button disabled={v.zoom >= 4} aria-label="Zoom in" onClick={() => zoom(1.28)}>
            +
          </button>
          <button aria-label="Zoom out" disabled={v.zoom <= 1} onClick={() => zoom(1 / 1.28)}>
            −
          </button>
        </div>
        <button
          className="overlay"
          title="Reset campus view"
          aria-label="Reset campus view"
          onClick={() => view((o) => overview(o, comparing))}
        >
          <Crosshair />
        </button>
      </div>
      {children}
      <a
        className="credit"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        © OpenStreetMap contributors
      </a>
    </section>
  )
}
