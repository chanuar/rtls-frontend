import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ZONES, zoneColor, zoneName } from '../config'
import { zoneLane } from '../lib/recent'
import { fmtDuration } from '../lib/trajectory'
import type { Sample } from '../types'

const HOUR = 3600 * 1000
const STEPS = [HOUR, 2 * HOUR, 3 * HOUR, 4 * HOUR, 6 * HOUR, 12 * HOUR, 24 * HOUR]
const MAX_TICKS = 14
const TICK_SPACING_PX = 56

export interface LaneRow {
  id: string
  name: string
  color: string
  samples: Sample[]
}

export function ticksForWidth(widthPx: number) {
  return Math.max(2, Math.min(MAX_TICKS, Math.floor(widthPx / TICK_SPACING_PX)))
}

export function ticksFor(start: number, end: number, maxTicks = MAX_TICKS) {
  const step = STEPS.find(s => (end - start) / s <= maxTicks) ?? STEPS[STEPS.length - 1]
  const offset = new Date(start).getTimezoneOffset() * 60000
  const first = Math.ceil((start - offset) / step) * step + offset
  const ticks: number[] = []
  for (let t = first; t <= end; t += step) ticks.push(t)
  return { ticks, multiDay: end - start > 24 * HOUR }
}

const hourFormat = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })

function Row({ row, start, end }: { row: LaneRow; start: number; end: number }) {
  const segments = useMemo(() => zoneLane(row.samples, start, end), [row.samples, start, end])
  const span = end - start
  const first = segments[0]?.from, last = segments[segments.length - 1]?.to
  return <div className="timeline-row">
    <span className="timeline-name"><i style={{ background: row.color }} aria-hidden="true" />{row.name}</span>
    <div className="timeline-lane" role="img" aria-label={segments.length
      ? `${row.name}: ${segments.length} ${segments.length === 1 ? 'tramo' : 'tramos'} con señal, ${fmtDuration(segments.reduce((s, x) => s + x.to - x.from, 0) / 1000)} en total`
      : `${row.name}: sin muestras en el periodo`}>
      {first !== undefined && <span className="timeline-coverage" aria-hidden="true"
        style={{ left: `${((first - start) / span) * 100}%`, width: `${((last - first) / span) * 100}%` }} />}
      {segments.map(s => <span key={s.from} className="timeline-segment"
        style={{ left: `${((s.from - start) / span) * 100}%`, width: `${((s.to - s.from) / span) * 100}%`, background: zoneColor(s.zone) }}>
        <title>{`${s.zone ? zoneName(s.zone) : 'Con señal'} · ${hourFormat.format(s.from)} a ${hourFormat.format(s.to)} · ${fmtDuration((s.to - s.from) / 1000)}`}</title>
      </span>)}
    </div>
  </div>
}

export function laneStart(rows: LaneRow[], start: number, end: number): number {
  const firstSample = Math.min(...rows.map(r => r.samples.length ? Date.parse(r.samples[0].ts) : Infinity))
  if (!Number.isFinite(firstSample) || firstSample - start < HOUR || end - start > 24 * HOUR) return start
  const hour = new Date(firstSample)
  hour.setMinutes(0, 0, 0)
  return Math.max(start, hour.getTime())
}

export function DayLanes({ rows, start: requestedStart, end, label }: { rows: LaneRow[]; start: number; end: number; label: string }) {
  const start = useMemo(() => laneStart(rows, requestedStart, end), [rows, requestedStart, end])
  const axis = useRef<HTMLDivElement>(null)
  const [axisWidth, setAxisWidth] = useState(0)
  useLayoutEffect(() => {
    const node = axis.current
    if (!node) return
    const measure = () => setAxisWidth(node.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const maxTicks = axisWidth ? ticksForWidth(axisWidth) : MAX_TICKS
  const { ticks, multiDay } = useMemo(() => ticksFor(start, end, maxTicks), [start, end, maxTicks])
  const now = Date.now()
  return <div className="day-lanes" role="group" aria-label={label}>
    <div className="timeline-legend" aria-label="Zonas">
      {ZONES.length ? ZONES.map(z => <span key={z.id}><i style={{ background: zoneColor(z.id) }} aria-hidden="true" />{z.name}</span>)
        : <span><i style={{ background: zoneColor(null) }} aria-hidden="true" />Con señal</span>}
      <span><i className="timeline-gap-swatch" aria-hidden="true" />Sin muestras</span>
    </div>
    <div className="timeline-lanes">
      {rows.map(row => <Row key={row.id} row={row} start={start} end={end} />)}
      {ticks.map(t => <span key={t} className="timeline-hour" aria-hidden="true"
        style={{ left: `calc(var(--timeline-name) + 12px + (100% - var(--timeline-name) - 12px) * ${(t - start) / (end - start)})` }} />)}
      {now > start && now < end && <span className="timeline-cursor" aria-hidden="true" style={{ '--at': (now - start) / (end - start) } as CSSProperties} />}
    </div>
    <div className="timeline-scrub" aria-hidden="true">
      <div ref={axis} className="timeline-axis">
        {ticks.map(t => <span key={t} style={{ left: `${((t - start) / (end - start)) * 100}%` }}>
          {multiDay && new Date(t).getHours() === 0 ? dayFormat.format(t) : hourFormat.format(t)}
        </span>)}
      </div>
    </div>
  </div>
}
