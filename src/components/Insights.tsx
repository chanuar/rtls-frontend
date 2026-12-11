import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ZONES, tagColor, zoneColor, zoneName } from '../config'
import { fetchPositions } from '../lib/api'
import { demoTrajectory } from '../lib/demo'
import { analyzePeriod, MIN_SAMPLES, MIN_PERIOD_S, LOW_ACTIVITY_MIN_HOURS, LOW_ACTIVITY_M_PER_H, type Insight } from '../lib/insights'
import { fmtDuration, MAX_GAP_S, STOP_DURATION_S, STOP_RADIUS_M } from '../lib/trajectory'
import type { ConnectionStatus, Sample, TagInfo } from '../types'
import { DayLanes } from './DayLanes'
import { PeriodPicker, isValidPeriod, type Period } from './PeriodPicker'
import { Card, PageHead, fmtCount, fmtDistance, percentFormat, periodLabel } from './ui'

interface Props {
  status: ConnectionStatus
  tags: TagInfo[]
  tagIds: string[]
  period: Period
  setPeriod: (period: Period) => void
}

type Summary = ReturnType<typeof analyzePeriod>['summaries'][number]

function headline(summaries: Summary[]): string | null {
  const total = summaries.reduce((sum, s) => sum + s.stats.durationS, 0)
  if (!total) return null
  const byZone = new Map<string, number>()
  for (const s of summaries) for (const z of s.stats.perZoneS) byZone.set(z.zone, (byZone.get(z.zone) ?? 0) + z.seconds)
  const top = [...byZone.entries()].sort((a, b) => b[1] - a[1])[0]
  if (!top) return `${fmtDuration(total)} de tiempo observado entre ${summaries.filter(s => s.stats.durationS > 0).length} tags`
  return `${zoneName(top[0])} concentra el ${percentFormat.format(top[1] / total)} del tiempo observado`
}

function ZoneShares({ summaries, name }: { summaries: Summary[]; name: (id: string) => string }) {
  return <div className="rows">
    {summaries.filter(s => s.stats.durationS > 0).map(({ tag, stats }) => <div key={tag}>
      <div className="meter-label mb-2! flex justify-between text-[13px] text-muted"><span>{name(tag)}</span><b className="font-mono font-normal text-fg">{fmtDuration(stats.durationS)}</b></div>
      <div className="stackbar" role="img" aria-label={`${name(tag)}: ${stats.perZoneS.map(z => `${z.name} ${percentFormat.format(z.seconds / stats.durationS)}`).join(', ') || 'sin tiempo en zonas'}`}>
        {stats.perZoneS.map(z => <i key={z.zone} title={`${z.name} · ${fmtDuration(z.seconds)}`}
          style={{ width: `${(z.seconds / stats.durationS) * 100}%`, background: zoneColor(z.zone) }} />)}
      </div>
    </div>)}
  </div>
}

function Finding({ insight, name, tagIds }: { insight: Insight; name: (id: string) => string; tagIds: string[] }) {
  return <article className="finding">
    <span><span className="kind" data-severity={insight.severity}>{insight.severity === 'warn' ? 'Aviso' : 'Patrón'}</span></span>
    <div>
      <h4>{insight.title}</h4>
      <p>{insight.detail}</p>
      <div className="chips">
        {insight.zone && <span className="chip"><i style={{ background: zoneColor(insight.zone), borderRadius: 2 }} />{zoneName(insight.zone)}</span>}
        {insight.tags.map(t => <span key={t} className="chip"><i style={{ background: tagColor(t, tagIds) }} />{name(t)}</span>)}
      </div>
    </div>
  </article>
}

export function InsightsPage({ status, tags, tagIds, period, setPeriod }: Props) {
  const [insights, setInsights] = useState<Insight[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summaries, setSummaries] = useState<Summary[]>([])
  const [data, setData] = useState<Record<string, Sample[]>>({})
  const request = useRef<AbortController | null>(null)
  const resetKey = JSON.stringify([period.start.getTime(), period.end.getTime(), status, tagIds])
  useEffect(() => {
    setInsights(null)
    setSummaries([])
    setData({})
    setError(null)
    setLoading(false)
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [resetKey])
  const latestAnalyze = useRef(analyze)
  useEffect(() => { latestAnalyze.current = analyze })
  const canAnalyze = tags.length > 0 && isValidPeriod(period)
  useEffect(() => {
    if (!canAnalyze) return
    const timer = window.setTimeout(() => void latestAnalyze.current(), 250)
    return () => window.clearTimeout(timer)
  }, [resetKey, canAnalyze])
  const name = (id: string) => tags.find(t => t.id === id)?.employee?.trim() || id
  const title = useMemo(() => headline(summaries), [summaries])

  async function analyze() {
    if (!isValidPeriod(period)) {
      setError('El final debe ser posterior al inicio.')
      return
    }
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError(null)
    setInsights(null)
    setSummaries([])
    setData({})
    try {
      const loaded: Record<string, Sample[]> = {}
      if (status === 'demo') {
        await new Promise(resolve => setTimeout(resolve))
        for (const t of tags) loaded[t.id] = demoTrajectory(t.id, period.start, period.end)
      } else {
        const results = await Promise.all(
          tags.map(async (t) => [t.id, await fetchPositions(t.id, period.start, period.end, controller.signal)] as const),
        )
        for (const [id, samples] of results) loaded[id] = samples
      }
      if (controller.signal.aborted) return
      const result = analyzePeriod(loaded, tags)
      setInsights(result.insights)
      setSummaries(result.summaries)
      setData(loaded)
    } catch (err) {
      if (controller.signal.aborted) return
      controller.abort()
      setError(err instanceof Error ? err.message : 'Error al analizar el periodo')
    } finally {
      if (request.current === controller) {
        request.current = null
        setLoading(false)
      }
    }
  }

  const empty = insights?.length === 0 ? (summaries.every(s => s.count === 0)
    ? 'Sin datos: no hay posiciones registradas en este periodo.'
    : summaries.every(s => s.count < MIN_SAMPLES || s.stats.durationS < MIN_PERIOD_S)
      ? 'Datos insuficientes para un análisis completo. El resumen muestra únicamente lo observado; amplía el periodo o registra más posiciones.'
      : 'Sin hallazgos en las comprobaciones disponibles. Esto no confirma un comportamiento normal ni una cobertura completa.') : null

  return (
    <section className="flex flex-col gap-6" aria-label="Análisis del periodo">
      <PageHead eyebrow={`Análisis · ${periodLabel(period.start, period.end)}`} title={title ?? 'Resumen del periodo'}
        description="Patrones detectados en los movimientos del periodo seleccionado." />
      <div className="toolbar rise" style={{ '--i': 1 } as CSSProperties}>
        <PeriodPicker value={period} onChange={setPeriod} />
        <button onClick={() => void analyze()} disabled={loading || tags.length === 0 || !isValidPeriod(period)} className="primary-button">
          {loading ? 'Analizando…' : 'Actualizar'}
        </button>
      </div>

      {error && <p role="alert" className="field-error">{error}</p>}
      <p role="status" className="sr-only">
        {loading ? 'Analizando el periodo…' : insights !== null
          ? `Análisis finalizado. ${summaries.length} tags, ${summaries.reduce((sum, item) => sum + item.count, 0)} muestras y ${insights.length} hallazgos.`
          : ''}
      </p>
      {ZONES.length === 0 && <p className="note">Sin zonas configuradas: permanencias y coincidencias por zona no se analizan. El resumen y la detección de poco movimiento siguen disponibles.</p>}

      {insights === null && <p className="empty-note rise" style={{ '--i': 2 } as CSSProperties}>
        {loading || canAnalyze ? 'Analizando el periodo…' : tags.length === 0 ? 'Sin tags en el catálogo.' : 'Corrige el periodo para analizarlo.'}
      </p>}

      {summaries.length > 0 && <>
        <Card title="Jornada por zona" sub="Pasa el cursor por un tramo para ver la zona y la hora" label="Jornada por zona" style={{ '--i': 2 } as CSSProperties}>
          <div className="card-body">
            <DayLanes label="Jornada por zona de cada tag" start={period.start.getTime()} end={period.end.getTime()}
              rows={tags.filter(t => t.id in data).map(t => ({ id: t.id, name: name(t.id), color: tagColor(t.id, tagIds), samples: data[t.id] }))} />
          </div>
        </Card>
        <div className="grid-main">
          <Card title="Resumen por tag" style={{ '--i': 3 } as CSSProperties}>
            <div className="data-table-wrap" role="region" aria-label="Resumen por tag" tabIndex={0}>
              <table className="data-table">
                <caption>Tiempo observado: suma de intervalos válidos de hasta {MAX_GAP_S} s; excluye huecos y saltos descartados.</caption>
                <thead><tr>
                  {['Tag', 'Muestras', 'Tiempo observado', 'Distancia estimada', 'Paradas'].map((label, i) => <th key={label} scope="col" className={i ? 'r' : ''}>{label}</th>)}
                </tr></thead>
                <tbody>{summaries.map(({ tag, count, stats }) => (
                  <tr key={tag}>
                    <th scope="row">{name(tag)}<span className="row-sub">{count === 0 ? 'Sin datos' : count < MIN_SAMPLES || stats.durationS < MIN_PERIOD_S ? 'Datos limitados' : tag}</span></th>
                    <td className="r">{fmtCount(count)}</td>
                    <td className="r">{fmtDuration(stats.durationS)}</td>
                    <td className="r">{stats.durationS > 0 ? fmtDistance(stats.distanceM) : 'Sin dato'}</td>
                    <td className="r">{stats.durationS > 0 ? stats.stops : 'Sin dato'}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </Card>
          <Card title="Tiempo por zona" style={{ '--i': 4 } as CSSProperties}>
            <div className="card-body">
              {summaries.some(s => s.stats.durationS > 0) ? <ZoneShares summaries={summaries} name={name} />
                : <p className="note">Sin tiempo observado en el periodo.</p>}
            </div>
          </Card>
        </div>
      </>}

      {insights !== null && <Card title="Hallazgos" sub={`${insights.length} ${insights.length === 1 ? 'hallazgo' : 'hallazgos'}`} style={{ '--i': 5 } as CSSProperties}>
        {empty ? <p className="empty-note">{empty}</p>
          : <div>{insights.map(ins => <Finding key={ins.id} insight={ins} name={name} tagIds={tagIds} />)}</div>}
      </Card>}

      <p className="footnote">
        Las reglas requieren más de {MIN_SAMPLES - 1} muestras por tag. Permanencias: al menos {MIN_PERIOD_S / 60} min observados;
        poco movimiento: al menos {LOW_ACTIVITY_MIN_HOURS} h observadas y menos de {LOW_ACTIVITY_M_PER_H} m/h. Una parada requiere {STOP_DURATION_S} s en un
        radio de {STOP_RADIUS_M.toLocaleString('es-ES')} m. Son estimaciones de movimiento, no una evaluación del rendimiento laboral.
      </p>
    </section>
  )
}
