import { useMemo, type CSSProperties } from 'react'
import { ZONES, zoneColor, zoneName } from '../config'
import { zoneLane } from '../lib/recent'
import { fmtDuration } from '../lib/trajectory'
import type { Sample } from '../types'

const HOUR = 3600 * 1000
const STEPS = [HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, 24 * HOUR]
const MAX_TICKS = 14

export interface LaneRow {
  id: string
  name: string
  color: string
  samples: Sample[]
}

export function ticksFor(start: number, end: number) {
  const step = STEPS.find(s => (end - start) / s <= MAX_TICKS) ?? STEPS[STEPS.length - 1]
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
  return <div className="timeline-row">
    <span className="timeline-name"><i style={{ background: row.color }} aria-hidden="true" />{row.name}</span>
    <div className="timeline-lane" role="img" aria-label={segments.length
      ? `${row.name}: ${segments.length} ${segments.length === 1 ? 'tramo' : 'tramos'} con señal, ${fmtDuration(segments.reduce((s, x) => s + x.to - x.from, 0) / 1000)} en total`
      : `${row.name}: sin muestras en el periodo`}>
      {segments.map(s => <span key={s.from} className="timeline-segment"
        style={{ left: `${((s.from - start) / span) * 100}%`, width: `${((s.to - s.from) / span) * 100}%`, background: zoneColor(s.zone) }}>
        <title>{`${s.zone ? zoneName(s.zone) : 'Con señal'} · ${hourFormat.format(s.from)} a ${hourFormat.format(s.to)} · ${fmtDuration((s.to - s.from) / 1000)}`}</title>
      </span>)}
    </div>
  </div>
}

export function DayLanes({ rows, start, end, label }: { rows: LaneRow[]; start: number; end: number; label: string }) {
  const { ticks, multiDay } = useMemo(() => ticksFor(start, end), [start, end])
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
      <div className="timeline-axis">
        {ticks.map(t => <span key={t} style={{ left: `${((t - start) / (end - start)) * 100}%` }}>
          {multiDay && new Date(t).getHours() === 0 ? dayFormat.format(t) : hourFormat.format(t)}
        </span>)}
      </div>
    </div>
  </div>
}
