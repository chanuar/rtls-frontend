import { useMemo, useState, type CSSProperties, type Ref } from 'react'
import { TEST_LAYOUT, ZONES, qualityLevel, tagColor, zoneAt, zoneColor } from '../config'
import { useStore } from '../store'
import { analyzeTrajectory, fmtDuration } from '../lib/trajectory'
import { RECENT_WINDOW_MS, zoneLane } from '../lib/recent'
import { HistoryOverview, LiveMap, ReplayMap, useLivePositions, useRecentPlayback, type MapLayers } from './TrackingView'
import { useRecentActivity, type RecentActivity } from './useRecentActivity'
import type { Period } from './PeriodPicker'
import { HistoryControls } from './HistoryControls'
import { ReplayStats } from './Stats'
import { Card, MeterRow, PageHead, clockFormat, initials, percentFormat, tagName } from './ui'
import type { useHistory } from './useHistory'
import type { LivePosition, Mode, Sample, TagInfo } from '../types'

const QUALITY_TEXT = { ok: 'Ajuste bueno', warn: 'Ajuste regular', bad: 'Ajuste malo' } as const
const QUALITY_COLOR = { ok: 'var(--color-ok)', warn: 'var(--color-warn)', bad: 'var(--color-danger)' } as const
const MOVING_M_S = 0.3

function ago(ms: number) {
  return fmtDuration(Math.max(0, ms / 1000))
}

function isMoving(trail: Sample[] | undefined) {
  if (!trail || trail.length < 2) return false
  const a = trail[trail.length - 2], b = trail[trail.length - 1]
  const dt = (Date.parse(b.ts) - Date.parse(a.ts)) / 1000
  return dt > 0 && Math.hypot(b.x - a.x, b.y - a.y) / dt >= MOVING_M_S
}

function PersonRow({ tag, color, samples, pos, fresh, now, selected, onSelect }: {
  tag: TagInfo; color: string; samples: Sample[]; pos: LivePosition | undefined; fresh: boolean; now: number
  selected: boolean; onSelect: () => void
}) {
  const trail = useStore(s => s.trails[tag.id])
  const distance = useMemo(() => analyzeTrajectory(samples).distanceM, [samples])
  const name = tagName(tag)
  const zone = pos ? zoneAt(pos.x, pos.y) : null
  const lane = zoneLane(samples, now - RECENT_WINDOW_MS, now)
  const current = lane[lane.length - 1]
  const since = fresh && current && current.zone === (zone?.id ?? null) ? current.from : pos ? Date.parse(pos.ts) : null
  const lastSeen = pos ? Date.parse(pos.ts) : samples.length ? Date.parse(samples[samples.length - 1].ts) : null
  const where = lastSeen === null ? 'Sin datos todavía'
    : !pos || !fresh ? `Sin señal desde hace ${ago(now - lastSeen)}`
      : `${zone?.name ?? (TEST_LAYOUT ? 'Área de prueba' : 'Fuera de zona')} · desde hace ${ago(now - (since ?? now))} · ${isMoving(trail) ? 'en movimiento' : 'sin moverse'}`
  const quality = pos ? qualityLevel(pos.quality) : null
  return <button type="button" className="person" aria-pressed={selected} onClick={onSelect}>
    <span className="avatar" style={{ color }} aria-hidden="true">{initials(name)}</span>
    <span className="min-w-0">
      <span className="person-name"><b>{name}</b> <span>{tag.id}</span></span>
      <span className="person-where block">{where}</span>
    </span>
    <span className="person-meta">
      <span><b>{Math.round(distance)} m</b><i>en 30 min</i></span>
      <span>{pos && quality ? <><b>{pos.quality.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m</b>
        <i><span className="q-dot" style={{ background: fresh ? QUALITY_COLOR[quality] : 'var(--color-subtle)' }} />{QUALITY_TEXT[quality]}</i></>
        : <><b>Sin dato</b><i>RMS</i></>}</span>
    </span>
  </button>
}

function PeopleCard({ activity, now }: { activity: RecentActivity; now: number }) {
  const tags = useStore(s => s.tags)
  const selected = useStore(s => s.selectedTag)
  const select = useStore(s => s.select)
  const { live, freshLive } = useLivePositions()
  const ids = tags.map(t => t.id)
  return <Card title="Personas" sub="Elige una para seguirla en el plano" style={{ '--i': 2 } as CSSProperties} label="Personas">
    {tags.length === 0 ? <p className="empty-note">Todavía no hay tags disponibles. Se mostrarán al recibir datos del sistema.</p>
      : <div className="person-list">{tags.map(t => <PersonRow key={t.id} tag={t} color={tagColor(t.id, ids)}
        samples={activity.samples[t.id] ?? []} pos={live[t.id]} fresh={!!freshLive[t.id]} now={now}
        selected={t.id === selected} onSelect={() => select(t.id)} />)}</div>}
  </Card>
}

function OccupancyCard({ activity, now }: { activity: RecentActivity; now: number }) {
  const shares = useMemo(() => {
    const byZone = new Map<string, number>()
    let total = 0
    for (const samples of Object.values(activity.samples)) {
      for (const s of zoneLane(samples, now - RECENT_WINDOW_MS, now)) {
        if (!s.zone) continue
        byZone.set(s.zone, (byZone.get(s.zone) ?? 0) + s.to - s.from)
        total += s.to - s.from
      }
    }
    return ZONES.map(z => ({ zone: z, share: total ? (byZone.get(z.id) ?? 0) / total : 0, ms: byZone.get(z.id) ?? 0 }))
  }, [activity.samples, now])
  return <Card title="Ocupación en los últimos 30 min" style={{ '--i': 3 } as CSSProperties} label="Ocupación">
    <div className="card-body">
      {TEST_LAYOUT ? <p className="note">El área de prueba no tiene zonas configuradas.</p>
        : <div className="rows">
          {shares.map(({ zone, share }) => <MeterRow key={zone.id} label={zone.name} value={percentFormat.format(share)} share={share} color={zoneColor(zone.id)} />)}
          <p className="note">Reparto del tiempo con señal de todas las personas por zona.{shares.every(s => !s.ms) ? ' Sin muestras en zonas todavía.' : ''}</p>
        </div>}
    </div>
  </Card>
}

function LayerControls({ layers, onLayers, heat }: { layers?: MapLayers; onLayers?: (layers: MapLayers) => void; heat: { checked: boolean; onChange: (value: boolean) => void } }) {
  return <div className="map-actions" role="group" aria-label="Capas del plano">
    {layers && onLayers && <>
      <button type="button" className="btn" aria-pressed={layers.trail} onClick={() => onLayers({ ...layers, trail: !layers.trail })}>Rastro de 45 s</button>
      <button type="button" className="btn" aria-pressed={layers.distances} onClick={() => onLayers({ ...layers, distances: !layers.distances })}>Distancias estimadas</button>
    </>}
    <label className="layer-toggle"><input type="checkbox" checked={heat.checked} onChange={e => heat.onChange(e.target.checked)} />Mapa de calor del periodo</label>
  </div>
}

function HeatStatus({ show, history }: { show: boolean; history: ReturnType<typeof useHistory> }) {
  if (!show) return null
  if (history.heatError) return <p role="alert" className="field-error">Mapa de calor: {history.heatError}</p>
  if (history.heatLoading) return <p role="status" className="note">Cargando mapa de calor…</p>
  if (!history.heat) return <p role="status" className="note">Cargando el periodo para el mapa de calor…</p>
  return null
}

function LivePlan({ history, showHeat, setShowHeat, titleRef }: PlanProps) {
  const tags = useStore(s => s.tags)
  const anchorCount = useStore(s => s.anchors.length)
  const demo = useStore(s => s.status === 'demo')
  const tagIds = useMemo(() => tags.map(t => t.id), [tags])
  const { freshLive, now } = useLivePositions()
  const activity = useRecentActivity(tagIds, demo)
  const playback = useRecentPlayback()
  const [layers, setLayers] = useState<MapLayers>({ trail: true, distances: false })
  const fresh = Object.values(freshLive)
  const meanRms = fresh.length ? fresh.reduce((sum, p) => sum + p.quality, 0) / fresh.length : null
  const reviewing = playback.cursor !== null
  return <>
    <PageHead ref={titleRef} eyebrow={<><span className="status-dot" data-state={reviewing ? 'off' : fresh.length ? 'on' : 'warn'} aria-hidden="true" />{reviewing ? 'Repaso de los últimos 30 minutos' : 'En vivo'}</>}
      title={reviewing ? `Dónde estaba cada persona a las ${clockFormat.format(playback.cursor!)}` : 'Dónde está cada persona ahora'}>
      <div role="group" aria-label="Resumen del sistema"><dl className="kpis">
        <div><dt>Tags con posición reciente</dt><dd>{fresh.length}<small> / {tags.length}</small></dd></div>
        <div><dt>Anchors configurados</dt><dd>{anchorCount}</dd></div>
        <div><dt>Residuo RMS medio</dt><dd>{meanRms === null ? 'Sin dato' : meanRms.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{meanRms !== null && <small> m</small>}</dd></div>
      </dl></div>
    </PageHead>
    <LiveMap loading={history.loading} heat={showHeat ? history.heat : null} activity={activity} playback={playback} layers={layers}
      layerControls={<LayerControls layers={layers} onLayers={setLayers} heat={{ checked: showHeat, onChange: setShowHeat }} />} />
    <HeatStatus show={showHeat} history={history} />
    <div className="grid-main">
      <PeopleCard activity={activity} now={now} />
      <OccupancyCard activity={activity} now={now} />
    </div>
  </>
}

function ReplayPlan({ period, setPeriod, history, showHeat, setShowHeat, titleRef }: PlanProps) {
  const tags = useStore(s => s.tags)
  const selectedTag = useStore(s => s.selectedTag)
  const tag = tags.find(t => t.id === selectedTag)
  return <>
    <PageHead ref={titleRef} eyebrow="Histórico" title={history.historyLoaded && history.trajectory.length ? `Recorrido de ${tagName(tag)}` : 'Recorrido del periodo'}
      description="Elige un tag y un periodo para reproducir su recorrido en el plano." />
    <HistoryControls period={period} setPeriod={setPeriod} history={history} />
    <section className="detail-card rise" style={{ '--i': 1 } as CSSProperties}>
      <HistoryOverview tag={tag} period={period} sampleCount={history.historyLoaded ? history.trajectory.length : null}
        durationS={history.historyLoaded ? history.stats?.durationS ?? 0 : null} />
    </section>
    <ReplayMap active samples={history.trajectory} loading={history.loading} heat={showHeat ? history.heat : null}
      emptyMessage={history.historyMessage} tag={tag} period={period}
      layerControls={<LayerControls heat={{ checked: showHeat, onChange: setShowHeat }} />} />
    <HeatStatus show={showHeat} history={history} />
    <section className="detail-card rise" style={{ '--i': 2 } as CSSProperties} aria-label="Estadísticas de la jornada">
      <h3 className="section-title">Estadísticas de la jornada</h3>
      <ReplayStats stats={history.stats} emptyMessage={history.historyMessage} />
    </section>
  </>
}

interface PlanProps {
  period: Period
  setPeriod: (period: Period) => void
  history: ReturnType<typeof useHistory>
  showHeat: boolean
  setShowHeat: (value: boolean) => void
  titleRef: Ref<HTMLHeadingElement>
}

export function PlanPage({ mode, setMode, ...props }: PlanProps & { mode: Mode; setMode: (mode: Mode) => void }) {
  return <section className="flex flex-col gap-6" aria-label="Plano">
    <div className="seg self-start" role="group" aria-label="Modo del plano">
      {(['live', 'replay'] as const).map(m => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
        {m === 'live' ? 'En vivo' : 'Reproducción'}
      </button>)}
    </div>
    {mode === 'live' ? <LivePlan {...props} /> : <ReplayPlan {...props} />}
  </section>
}
