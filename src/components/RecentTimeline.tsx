import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ZONES, tagColor, zoneColor, zoneName } from '../config'
import { RECENT_WINDOW_MS, zoneLane } from '../lib/recent'
import type { RecentActivity } from './useRecentActivity'
import type { TagInfo } from '../types'

const AXIS_STEP_MS = 5 * 60 * 1000
const timeFormat = new Intl.DateTimeFormat('es-ES', { timeStyle: 'medium' })
const shortTime = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })

export interface TimelineControl {
  cursor: number | null
  playing: boolean
  onCursor: (time: number | null) => void
  onTogglePlay: () => void
}

function percent(time: number, start: number) {
  return `${((time - start) / RECENT_WINDOW_MS) * 100}%`
}

function Lane({ tag, color, activity, start, end }: {
  tag: TagInfo; color: string; activity: RecentActivity; start: number; end: number
}) {
  const samples = activity.samples[tag.id]
  const segments = useMemo(() => zoneLane(samples ?? [], start, end), [samples, start, end])
  const failed = activity.failedTags.includes(tag.id)
  const name = tag.employee?.trim() || tag.id
  return <div className="timeline-row">
    <span className="timeline-name"><i style={{ background: color }} aria-hidden="true" />{name}</span>
    <div className="timeline-lane" role="img" aria-label={failed
      ? `${name}: no se ha podido cargar la actividad reciente`
      : `${name}: ${segments.length ? segments.map(s => `${s.zone ? zoneName(s.zone) : 'con señal'} de ${shortTime.format(s.from)} a ${shortTime.format(s.to)}`).join(', ') : 'sin muestras en los últimos 30 minutos'}`}>
      {segments.map(s => <span key={s.from} className="timeline-segment"
        style={{ left: percent(s.from, start), width: `${((s.to - s.from) / RECENT_WINDOW_MS) * 100}%`, background: zoneColor(s.zone) }}
        title={`${s.zone ? zoneName(s.zone) : 'Con señal'} · ${shortTime.format(s.from)} a ${shortTime.format(s.to)}`} />)}
      {failed && <span className="timeline-error">No se ha podido cargar</span>}
    </div>
  </div>
}

const AXIS_LABEL_PX = 56

export function axisTicks(start: number, end: number, widthPx: number) {
  const pxPerMs = widthPx ? widthPx / (end - start) : 0
  const step = pxPerMs && AXIS_STEP_MS * pxPerMs < AXIS_LABEL_PX ? AXIS_STEP_MS * 2 : AXIS_STEP_MS
  const first = Math.ceil(start / step) * step
  return Array.from({ length: Math.floor((end - first) / step) + 1 }, (_, i) => first + i * step)
    .filter(t => pxPerMs ? (end - t) * pxPerMs >= AXIS_LABEL_PX : end - t > AXIS_STEP_MS / 3)
}

export function RecentTimeline({ tags, tagIds, activity, now, control }: {
  tags: TagInfo[]; tagIds: string[]; activity: RecentActivity; now: number; control: TimelineControl
}) {
  const end = Math.floor(now / 1000) * 1000
  const start = end - RECENT_WINDOW_MS
  const cursor = control.cursor === null ? end : Math.max(start, Math.min(end, control.cursor))
  const live = control.cursor === null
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
  const ticks = useMemo(() => axisTicks(start, end, axisWidth), [start, end, axisWidth])

  return <section className="recent-timeline" aria-label="Últimos 30 minutos">
    <div className="timeline-head">
      <button type="button" className="timeline-play" onClick={control.onTogglePlay}
        aria-label={control.playing ? 'Pausar repaso' : 'Repasar los últimos 30 minutos'}>
        <span aria-hidden="true">{control.playing ? '❚❚' : '▶'}</span>
      </button>
      <div className="timeline-title">
        <strong>Últimos 30 minutos</strong>
        <span className="font-mono tabular-nums" aria-live="off">{live ? 'En vivo · ' : 'Repaso · '}{timeFormat.format(cursor)}</span>
      </div>
      <div className="timeline-legend" aria-label="Zonas">
        {ZONES.length ? ZONES.map(z => <span key={z.id}><i style={{ background: zoneColor(z.id) }} aria-hidden="true" />{z.name}</span>)
          : <span><i style={{ background: zoneColor(null) }} aria-hidden="true" />Con señal</span>}
        <span><i className="timeline-gap-swatch" aria-hidden="true" />Sin muestras</span>
      </div>
      <button type="button" className="timeline-live" disabled={live} onClick={() => control.onCursor(null)}>Volver a en vivo</button>
    </div>
    {activity.loading && <p className="timeline-note" role="status">Cargando la actividad reciente…</p>}
    {!tags.length && <p className="timeline-note">Todavía no hay tags en el catálogo.</p>}
    <div className="timeline-lanes">
      {tags.map(tag => <Lane key={tag.id} tag={tag} color={tagColor(tag.id, tagIds)} activity={activity} start={start} end={end} />)}
      {tags.length > 0 && <span className="timeline-cursor" aria-hidden="true" style={{ '--at': (cursor - start) / RECENT_WINDOW_MS } as CSSProperties} />}
    </div>
    <div className="timeline-scrub">
      <input type="range" min={start} max={end} step={1000} value={cursor}
        aria-label="Momento del repaso"
        aria-valuetext={live ? `En vivo, ${timeFormat.format(cursor)}` : timeFormat.format(cursor)}
        onChange={event => {
          const value = Number(event.target.value)
          control.onCursor(value >= end ? null : value)
        }} />
      <div className="timeline-axis" ref={axis} aria-hidden="true">
        {ticks.map(t => <span key={t} style={{ left: percent(t, start) }}>{shortTime.format(t)}</span>)}
        <span style={{ left: '100%' }}>ahora</span>
      </div>
    </div>
  </section>
}
