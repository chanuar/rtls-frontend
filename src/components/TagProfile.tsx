import { useEffect, useState, type CSSProperties } from 'react'
import { isFresh, tagColor } from '../config'
import { useStore } from '../store'
import { DayLanes } from './DayLanes'
import { FloorPlan } from './FloorPlan'
import { HistoryControls } from './HistoryControls'
import { ReplayStats } from './Stats'
import { HistoryOverview, SelectedLiveInfo, useNow } from './TrackingView'
import { Card, TagPicker, initials, tagName } from './ui'
import { isValidPeriod, type Period } from './PeriodPicker'
import type { Mode, TagInfo } from '../types'
import type { useHistory } from './useHistory'

const RING = 2 * Math.PI * 34

function CoverageRing({ share }: { share: number }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(Math.max(0, Math.min(1, share))))
    return () => cancelAnimationFrame(frame)
  }, [share])
  return <svg className="coverage-ring" width="88" height="88" viewBox="0 0 88 88" aria-hidden="true">
    <circle cx="44" cy="44" r="34" fill="none" stroke="var(--color-panel-2)" strokeWidth="8" />
    <circle cx="44" cy="44" r="34" fill="none" stroke="var(--color-accent)" strokeWidth="8" strokeLinecap="round"
      strokeDasharray={RING} strokeDashoffset={RING * (1 - shown)} transform="rotate(-90 44 44)" />
  </svg>
}

function LiveStatus({ tag }: { tag: TagInfo }) {
  const pos = useStore(s => s.live[tag.id])
  const status = useStore(s => s.status)
  const now = useNow()
  const fresh = !!pos && status !== 'connecting' && isFresh(pos, now)
  return <span className="eyebrow mb-0!">
    <span className="status-dot" data-state={fresh ? 'on' : pos ? 'warn' : 'off'} aria-hidden="true" />
    {fresh ? 'En vivo' : pos ? 'Sin actualizar' : 'Sin datos todavía'}
  </span>
}

function MiniMap({ tag }: { tag: TagInfo }) {
  const anchors = useStore(s => s.anchors)
  const tags = useStore(s => s.tags)
  const pos = useStore(s => s.live[tag.id])
  const trail = useStore(s => s.trails[tag.id])
  const status = useStore(s => s.status)
  const select = useStore(s => s.select)
  const now = useNow()
  const fresh = !!pos && status !== 'connecting' && isFresh(pos, now)
  return <div className="map-stage min-h-0! p-4!" data-view="fit">
    <FloorPlan anchors={anchors} live={pos ? { [tag.id]: pos } : {}} freshTags={fresh ? [tag.id] : []} now={now}
      trails={fresh && trail ? { [tag.id]: trail } : {}} tagIds={tags.map(t => t.id)} tagNames={{ [tag.id]: tagName(tag) }}
      selectedTag={tag.id} onSelect={select} mode="live" />
  </div>
}

export function TagProfile({ tag, period, setPeriod, history, onOpenMap, onOpenSignal }: {
  tag: TagInfo | undefined; period: Period; setPeriod: (period: Period) => void; history: ReturnType<typeof useHistory>
  onOpenMap: (mode: Mode) => void; onOpenSignal: () => void
}) {
  const tags = useStore(s => s.tags)
  const select = useStore(s => s.select)
  const ids = tags.map(t => t.id)
  const first = history.trajectory[0], last = history.trajectory[history.trajectory.length - 1]
  const coverage = history.historyLoaded && isValidPeriod(period)
    ? (history.stats?.durationS ?? 0) / ((period.end.getTime() - period.start.getTime()) / 1000) : null
  const coverageText = coverage === null ? 'Sin histórico cargado'
    : coverage > 0 && coverage < 0.0001 ? 'Menos del 0,01 %'
      : coverage.toLocaleString('es-ES', { style: 'percent', maximumFractionDigits: 2 })
  const color = tag ? tagColor(tag.id, ids) : 'var(--color-accent)'

  return <section className="flex flex-col gap-6" aria-label="Ficha del tag">
    {!tag ? <>
      <div className="page-head rise"><div><p className="eyebrow">Seguimiento · Tag</p><h2 tabIndex={-1}>Ficha del tag</h2></div>
        <button type="button" className="primary-button" disabled>Ver en el plano</button></div>
      <p className="empty-note" role="status">Todavía no hay un tag seleccionado. Elige uno de la lista cuando esté disponible.</p>
    </> : <>
      <section className="card hero rise" aria-label="Identidad del tag">
        <div className="big-avatar" style={{ color }} aria-hidden="true">
          {initials(tagName(tag))}
          <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="none" stroke={color} strokeWidth="2" /></svg>
        </div>
        <div className="min-w-0">
          <p className="eyebrow mb-1!">Ficha del tag · <LiveStatus tag={tag} /></p>
          <h2 tabIndex={-1}>{tagName(tag)}</h2>
          <p className="hero-meta"><span className="font-mono">{tag.id}</span> · {tag.active ? 'Activo' : 'Inactivo'} en el catálogo
            {!tag.employee?.trim() && ' · Sin nombre asignado'}</p>
        </div>
        <div className="hero-actions">
          <button type="button" className="primary-button" onClick={() => onOpenMap('live')}>Ver en el plano</button>
          <button type="button" className="secondary-button" onClick={onOpenSignal}>Ver diagnóstico de señal</button>
        </div>
      </section>
      <div className="rise" style={{ '--i': 1 } as CSSProperties}><TagPicker tags={tags} selected={tag.id} onSelect={select} /></div>
      <div className="grid-main">
        <Card title="Posición en directo" style={{ '--i': 2 } as CSSProperties}><MiniMap tag={tag} /></Card>
        <Card title="Última posición" label="Última posición del tag" style={{ '--i': 3 } as CSSProperties}>
          <div className="card-body"><SelectedLiveInfo /></div>
        </Card>
      </div>

      <div className="page-head mt-2"><div><p className="eyebrow">Periodo</p><h3 className="section-title text-[20px]!">Resumen del periodo</h3></div>
        <button type="button" className="secondary-button" disabled={history.loading || !first} onClick={() => onOpenMap('replay')}>Ver recorrido en el plano</button>
      </div>
      <HistoryControls period={period} setPeriod={setPeriod} history={history} showTags={false} />
      <section className="detail-card rise" style={{ '--i': 2 } as CSSProperties}>
        <HistoryOverview tag={tag} period={period} sampleCount={history.historyLoaded ? history.trajectory.length : null}
          durationS={history.historyLoaded ? history.stats?.durationS ?? 0 : null} />
      </section>
      {history.historyMessage && <p className="empty-note" role="status">{history.historyMessage}</p>}
      {history.historyLoaded && <>
        <div className="detail-grid">
          <section className="detail-card rise" style={{ '--i': 3 } as CSSProperties} aria-label="Cobertura del periodo">
            <h3 className="section-title">Cobertura observada</h3>
            <div className="coverage mb-5">
              <CoverageRing share={coverage ?? 0} />
              <div><p className="coverage-value">{coverageText}</p>
                <p className="note">Proporción del periodo con intervalos válidos. Excluye huecos y saltos descartados.</p></div>
            </div>
            <dl className="facts">
              <div><dt>Primera muestra</dt><dd>{first ? <time dateTime={first.ts}>{new Date(first.ts).toLocaleString('es-ES')}</time> : 'Sin muestras'}</dd></div>
              <div><dt>Última muestra</dt><dd>{last ? <time dateTime={last.ts}>{new Date(last.ts).toLocaleString('es-ES')}</time> : 'Sin muestras'}</dd></div>
            </dl>
          </section>
          {history.stats && <section className="detail-card rise" style={{ '--i': 4 } as CSSProperties} aria-label="Actividad del periodo">
            <h3 className="section-title">Actividad registrada</h3>
            <ReplayStats stats={history.stats} emptyMessage={history.historyMessage} />
          </section>}
        </div>
        {history.trajectory.length > 1 && <Card title="Recorrido del periodo por zona" style={{ '--i': 5 } as CSSProperties}>
          <div className="card-body">
            <DayLanes label={`Recorrido de ${tagName(tag)} por zona`} start={period.start.getTime()} end={period.end.getTime()}
              rows={[{ id: tag.id, name: tagName(tag), color, samples: history.trajectory }]} />
          </div>
        </Card>}
      </>}
    </>}
  </section>
}
