import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { FLOOR, TEST_LAYOUT, isFresh } from '../config'
import { useStore } from '../store'
import { FloorPlan } from './FloorPlan'
import { LiveInfo } from './Stats'
import { ReplayBar, useReplayState } from './Replay'
import { RecentTimeline } from './RecentTimeline'
import type { RecentActivity } from './useRecentActivity'
import { RECENT_WINDOW_MS, positionsAt, trailUntil } from '../lib/recent'
import { fmtDuration } from '../lib/trajectory'
import { heatColor, heatAlpha, maxHeatCount } from '../lib/heatmap'
import { clockFormat, periodLabel, tagName } from './ui'
import type { Period } from './PeriodPicker'
import type { Heatmap, Mode, Sample, TagInfo } from '../types'

export function useNow() {
  const [, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return Date.now()
}

export function useLivePositions() {
  const status = useStore(s => s.status)
  const live = useStore(s => s.live)
  const now = useNow()
  const freshLive = Object.fromEntries(Object.entries(live).filter(([, p]) =>
    (status === 'online' || status === 'demo') && isFresh(p, now)))
  return { status, live, freshLive, now }
}

export function ConnectionBadge() {
  const { status, freshLive } = useLivePositions()
  const hasFresh = Object.keys(freshLive).length > 0
  const state = status === 'connecting' ? { label: 'Conectando…', dot: 'off' }
    : hasFresh ? { label: 'En vivo', dot: 'on' } : { label: 'Conectado · sin posiciones recientes', dot: 'warn' }
  return <div className="connection-badge" role="status">
    {status === 'demo' && <span className="demo-badge">Datos de demostración</span>}
    <span className="status-dot" data-state={state.dot} aria-hidden="true" />
    <span>{state.label}</span>
  </div>
}

export function HeaderClock() {
  const now = useNow()
  return <time className="header-clock" dateTime={new Date(now).toISOString()}>{clockFormat.format(now)}</time>
}

export function ConnectionError() {
  const error = useStore(s => [s.connectionError, s.anchorError, s.tagError, s.positionError].filter(Boolean).join(' '))
  return error && <p role="alert" className="connection-error">{error}</p>
}

export function SelectedLiveInfo() {
  const pos = useStore(s => s.selectedTag ? s.live[s.selectedTag] ?? null : null)
  const status = useStore(s => s.status)
  const now = useNow()
  return <LiveInfo pos={pos} stale={!!pos && (status === 'connecting' || !isFresh(pos, now))} now={now} />
}

export function HistoryOverview({ tag, period, sampleCount, durationS }: {
  tag: TagInfo | undefined; period: Period; sampleCount: number | null; durationS: number | null
}) {
  return <div role="group" aria-label="Resumen del histórico"><dl className="metric-row">
    <div><dt>Empleado / tag</dt><dd className="font-sans! text-[18px]!">{tagName(tag)}{tag?.employee?.trim() && <small> {tag.id}</small>}</dd></div>
    <div><dt>Periodo solicitado</dt><dd className="text-[13px]! font-normal! leading-relaxed!">
      <span className="period-summary">{[period.start, period.end].map((date, i) => <span key={i} className="block">
        {i === 0 ? 'Desde ' : 'Hasta '}{Number.isFinite(date.getTime())
          ? <time dateTime={date.toISOString()}>{date.toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}</time>
          : 'pendiente'}
      </span>)}</span>
    </dd></div>
    <div><dt>Tiempo observado</dt><dd>{durationS === null ? 'Sin dato' : fmtDuration(durationS)}</dd>
      <dd className="metric-hint">{sampleCount === null ? 'Sin histórico cargado' : `${sampleCount} ${sampleCount === 1 ? 'muestra' : 'muestras'}`} · Excluye huecos y saltos descartados.</dd>
    </div>
  </dl></div>
}

export interface MapLayers {
  trail: boolean
  distances: boolean
}

function MapCard({ mode, loading, heat, children, emptyState, player, modeLabel, layers, distances }: {
  mode: Mode; loading: boolean; heat: Heatmap | null; children: ReactNode; emptyState?: ReactNode; player?: ReactNode
  modeLabel?: string; layers?: ReactNode; distances?: boolean
}) {
  const [detail, setDetail] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const hint = useId()
  const maxHeat = useMemo(() => maxHeatCount(heat), [heat])
  const canCenter = useStore(s => mode === 'live' && !!(s.selectedTag && s.live[s.selectedTag]))
  function centerSelection() {
    stage.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  useLayoutEffect(() => { if (detail) centerSelection() }, [detail])
  return <div className="map-card rise" style={{ '--i': 1 } as CSSProperties} aria-busy={loading}>
    <div className="map-heading">
      <div><h3>{TEST_LAYOUT ? 'Plano de prueba' : 'Planta principal'}</h3>
        {!TEST_LAYOUT && <span className="map-mode font-mono">{FLOOR.depth.toLocaleString('es-ES')} × {FLOOR.width.toLocaleString('es-ES')} m</span>}
        <span className="map-mode">{modeLabel ?? (mode === 'live' ? 'Seguimiento en vivo' : 'Reproducción')}{heat ? ' · mapa de calor' : ''}</span>
      </div>
      <div className="map-actions">
        {layers}
        <div className="map-toolbar" role="group" aria-label="Vista del plano">
          <button type="button" aria-pressed={!detail} onClick={() => setDetail(false)}>Ajustar plano</button>
          <button type="button" aria-pressed={detail} onClick={() => setDetail(true)}>Ver detalle</button>
          {mode === 'live' && <button type="button" disabled={!canCenter} onClick={centerSelection}>Centrar tag</button>}
        </div>
      </div>
    </div>
    <p id={hint} className="sr-only">{detail ? 'Detalle · desplázate por el plano con las barras o las flechas del teclado.' : 'Abre «Ver detalle» para leer las zonas.'}</p>
    <div ref={stage} className="map-stage" data-view={detail ? 'detail' : 'fit'} role="region" aria-label="Plano desplazable" aria-describedby={hint} tabIndex={0}>
      {children}
      {!TEST_LAYOUT && <p className="map-dimensions">Entrada a la izquierda · {FLOOR.depth.toLocaleString('es-ES')} m de fondo × {FLOOR.width.toLocaleString('es-ES')} m de ancho</p>}
    </div>
    {emptyState}
    <div className="map-legend"><span><i className="legend-anchor" /> Anchor fijo</span><span><i className="legend-tag" /> Tag móvil</span><span><i className="legend-stale" /> Sin actualizar</span>
      {distances && <span><i className="legend-distance" /> Distancia desde la posición calculada, no la medida UWB</span>}
      <span className="legend-scale">Cuadrícula · 1 m</span>
      {mode === 'replay' && <><span><i className="legend-played" /> Reproducido</span>{!heat?.bins.length && <span><i className="legend-pending" /> Pendiente</span>}</>}
      {heat && <span className="heat-legend" role="group" aria-label="Escala del mapa de calor">
        {maxHeat > 0 ? <><span className="heat-zero"><i aria-hidden="true" />0</span>
          {maxHeat > 1 && '1'}<i className="heat-scale" aria-hidden="true" style={{ background: `linear-gradient(90deg in oklab, ${heatColor(heatAlpha(1, maxHeat))}, ${heatColor(1)})` }} />
          {maxHeat.toLocaleString('es-ES')} {maxHeat === 1 ? 'muestra' : 'muestras'}/celda · máximo del periodo</>
          : 'Sin muestras en el mapa de calor'}
      </span>}
    </div>
    {player}
  </div>
}

const RECENT_PLAYBACK_SPEED = 24
const PLAYBACK_TICK_MS = 66

export function useRecentPlayback() {
  const [cursor, setCursor] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const timer = window.setInterval(() => {
      const tick = performance.now()
      const elapsed = (tick - last) * RECENT_PLAYBACK_SPEED
      last = tick
      setCursor(current => {
        const next = (current ?? Date.now() - RECENT_WINDOW_MS) + elapsed
        return next >= Date.now() ? null : next
      })
    }, PLAYBACK_TICK_MS)
    return () => window.clearInterval(timer)
  }, [playing])
  useEffect(() => { if (playing && cursor === null) setPlaying(false) }, [playing, cursor])
  return {
    cursor, playing,
    onCursor: (time: number | null) => { setCursor(time); if (time === null) setPlaying(false) },
    onTogglePlay: () => {
      if (!playing && cursor === null) setCursor(Date.now() - RECENT_WINDOW_MS)
      setPlaying(!playing)
    },
  }
}

export type RecentPlayback = ReturnType<typeof useRecentPlayback>

export function LiveMap({ loading, heat, activity, playback, layers, layerControls }: {
  loading: boolean; heat: Heatmap | null; activity: RecentActivity; playback: RecentPlayback; layers: MapLayers; layerControls: ReactNode
}) {
  const anchors = useStore(s => s.anchors)
  const tags = useStore(s => s.tags)
  const trails = useStore(s => s.trails)
  const selectedTag = useStore(s => s.selectedTag)
  const select = useStore(s => s.select)
  const { status, live, freshLive, now } = useLivePositions()
  const tagIds = useMemo(() => tags.map(t => t.id), [tags])
  const tagNames = useMemo(() => Object.fromEntries(tags.map(t => [t.id, tagName(t)])), [tags])
  const reviewing = playback.cursor !== null
  const past = useMemo(() => reviewing ? positionsAt(activity.samples, playback.cursor!) : null, [reviewing, activity.samples, playback.cursor])
  const shown = past ? past.positions : live
  const fresh = past ? past.fresh : Object.keys(freshLive)
  const selectedTrail = !layers.trail || !selectedTag || !fresh.includes(selectedTag) ? null
    : past ? trailUntil(activity.samples[selectedTag] ?? [], playback.cursor!) : trails[selectedTag]
  const minutesAgo = reviewing ? Math.max(0, Math.round((now - playback.cursor!) / 60000)) : 0
  return <MapCard mode="live" loading={loading} heat={heat} layers={layerControls} distances={layers.distances}
    modeLabel={reviewing ? `Repaso · ${clockFormat.format(playback.cursor!)} · hace ${minutesAgo} min` : undefined}
    player={<RecentTimeline tags={tags} tagIds={tagIds} activity={activity} now={now} control={playback} />}
    emptyState={!reviewing && Object.keys(live).length === 0 && (
    <div className="map-message" role="status"><strong>{status === 'connecting' ? 'Conectando con el sistema' : 'Esperando posiciones válidas'}</strong>
      <span>{status === 'connecting' ? 'El plano se actualizará cuando el backend esté disponible.' : 'Los tags aparecerán aquí cuando lleguen nuevas medidas.'}</span></div>
  )}>
    <FloorPlan anchors={anchors} live={shown} freshTags={fresh} now={playback.cursor ?? now}
      trails={selectedTrail && selectedTag ? { [selectedTag]: selectedTrail } : {}} scrubbing={reviewing} distances={layers.distances}
      tagIds={tagIds} tagNames={tagNames} selectedTag={selectedTag} onSelect={select} mode="live" heat={heat} />
  </MapCard>
}

export function ReplayMap({ active, samples, loading, heat, emptyMessage, layerControls, tag, period }: {
  active: boolean; samples: Sample[]; loading: boolean; heat: Heatmap | null; emptyMessage: string | null
  layerControls?: ReactNode; tag?: TagInfo; period?: Period
}) {
  const anchors = useStore(s => s.anchors)
  const replay = useReplayState()
  if (!active) return null
  return <MapCard mode="replay" loading={loading} heat={heat} layers={layerControls}
    modeLabel={tag && period ? `Reproducción · ${tagName(tag)} · ${periodLabel(period.start, period.end)}` : undefined}
    player={samples.length > 1 ? <ReplayBar replay={replay} /> : (
    <div role="status" className="map-message"><span>{emptyMessage}</span></div>
  )}>
    <FloorPlan anchors={anchors} live={{}} trails={{}} tagIds={[]} selectedTag={null} onSelect={() => {}}
      mode="replay" replayPath={samples} replayMarker={replay.marker} replayTime={replay.cursor} heat={heat} />
  </MapCard>
}
