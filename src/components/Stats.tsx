import { useEffect, useRef, type ReactNode } from 'react'
import { qualityLevel, zoneAt, zoneColor } from '../config'
import { fmtDuration, type TrajectoryStats } from '../lib/trajectory'
import { MeterRow } from './ui'
import type { LivePosition } from '../types'

const Q_LABEL = { ok: 'Buena', warn: 'Regular', bad: 'Mala' } as const
const Q_CLASS = { ok: 'text-ok', warn: 'text-warn', bad: 'text-danger' } as const

function Fact({ k, v }: { k: string; v: ReactNode }) {
  const node = useRef<HTMLElement>(null)
  const text = typeof v === 'string' ? v : null
  useEffect(() => {
    const el = node.current
    if (!el || text === null) return
    el.classList.remove('flash')
    void el.offsetWidth
    el.classList.add('flash')
  }, [text])
  return <div><dt>{k}</dt><dd ref={node}>{v}</dd></div>
}

export function LiveInfo({ pos, stale = false, now = Date.now() }: { pos: LivePosition | null; stale?: boolean; now?: number }) {
  if (!pos) {
    return <p className="note">Esperando la primera posición válida.</p>
  }
  const q = qualityLevel(pos.quality)
  const zone = zoneAt(pos.x, pos.y)
  return (
    <div>
      {stale && <p className="live-warning">Última posición conocida · hace {Math.max(0, Math.floor((now - Date.parse(pos.ts)) / 1000))} s. Ubicación actual sin confirmar.</p>}
      <dl className="facts">
        <Fact k="Posición" v={`(${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}) m`} />
        <Fact k={stale ? 'Última zona' : 'Zona'} v={zone?.name ?? 'Fuera de zona'} />
        <Fact k={stale ? 'Último ajuste RMS' : 'Ajuste RMS'} v={<span className={Q_CLASS[q]}>{Q_LABEL[q]} · {pos.quality.toFixed(2)} m</span>} />
        <Fact k="Anchors" v={String(pos.n_anchors)} />
        <Fact k="Última" v={new Date(pos.ts).toLocaleTimeString('es-ES')} />
      </dl>
    </div>
  )
}

export function ReplayStats({ stats, emptyMessage }: { stats: TrajectoryStats | null; emptyMessage: string | null }) {
  if (!stats) return <p className="note">{emptyMessage}</p>
  const maxZone = Math.max(1, ...stats.perZoneS.map((z) => z.seconds))
  return (
    <div className="flex flex-col gap-5">
      <dl className="metric-row">
        <div><dt>Distancia</dt><dd>{stats.distanceM < 1000 ? <>{stats.distanceM.toFixed(0)}<small> m</small></>
          : <>{(stats.distanceM / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })}<small> km</small></>}</dd></div>
        <div><dt>Paradas</dt><dd>{stats.stops}</dd></div>
        <div><dt>Tiempo</dt><dd>{fmtDuration(stats.durationS)}</dd></div>
      </dl>
      <div>
        <p className="mb-3 text-[13px] text-muted">Tiempo por zona</p>
        <div className="rows">
          {stats.perZoneS.map((z) => (
            <MeterRow key={z.zone} label={z.name} value={fmtDuration(z.seconds)} share={z.seconds / maxZone} color={zoneColor(z.zone)} />
          ))}
          {stats.perZoneS.length === 0 && (
            <p className="note">Ninguna posición cae dentro de las zonas definidas.</p>
          )}
        </div>
      </div>
    </div>
  )
}
