import { useMemo, type CSSProperties } from 'react'
import { tagColor } from '../config'
import { useStore } from '../store'
import { analyzeSignal } from '../lib/signal'
import { fmtDuration, MAX_GAP_S } from '../lib/trajectory'
import { HistoryControls } from './HistoryControls'
import { RmsChart, goodShare } from './RmsChart'
import { HistoryOverview, SelectedLiveInfo } from './TrackingView'
import { Card, MeterRow, PageHead, percentFormat, periodLabel, tagName } from './ui'
import type { Sample, TagInfo } from '../types'
import type { Period } from './PeriodPicker'
import type { useHistory } from './useHistory'

const EMPTY_SAMPLES: Sample[] = []
const TABLE_LIMIT = 20
const metric = (value: number | null, unit: string) => value === null
  ? 'Sin datos' : `${value.toLocaleString('es-ES', { maximumFractionDigits: 2 })} ${unit}`

function RecentSignal() {
  const samples = useStore(s => s.selectedTag ? s.trails[s.selectedTag] ?? EMPTY_SAMPLES : EMPTY_SAMPLES)
  const signal = useMemo(() => analyzeSignal(samples), [samples])
  const latest = useMemo(() => samples.slice(-6).reverse(), [samples])
  return <Card title="Última posición recibida" label="Señal actual" style={{ '--i': 3 } as CSSProperties}>
    <div className="card-body flex flex-col gap-5">
      <SelectedLiveInfo />
      <dl className="metric-row">
        <div><dt>Frecuencia reciente</dt><dd>{metric(signal.cadenceHz, 'Hz')}</dd></div>
        <div><dt>Muestras recientes</dt><dd>{samples.length}</dd></div>
      </dl>
      <p className="note">Frecuencia media entre la primera y la última muestra reciente; incluye las interrupciones entre ellas.</p>
    </div>
    {latest.length > 0 && <div className="data-table-wrap" role="region" aria-label="Últimas muestras en vivo" tabIndex={0}>
      <table className="data-table live-rows">
        <thead><tr><th scope="col">Hora</th><th scope="col" className="r">Posición</th><th scope="col" className="r">RMS</th></tr></thead>
        <tbody>{latest.map(s => <tr key={s.ts}>
          <td><time dateTime={s.ts}>{new Date(s.ts).toLocaleTimeString('es-ES')}</time></td>
          <td className="r">{s.x.toFixed(2)}, {s.y.toFixed(2)}</td>
          <td className="r">{metric(s.quality, 'm')}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </Card>
}

function AnchorUse({ samples }: { samples: Sample[] }) {
  const counts = useMemo(() => {
    const map = new Map<number, number>()
    for (const s of samples) if (s.n_anchors !== null) map.set(s.n_anchors, (map.get(s.n_anchors) ?? 0) + 1)
    return [...map.entries()].sort((a, b) => b[0] - a[0])
  }, [samples])
  const total = counts.reduce((sum, [, c]) => sum + c, 0)
  return <Card title="Anchors usados por posición" style={{ '--i': 6 } as CSSProperties}>
    <div className="card-body rows">
      {counts.length ? counts.map(([n, c]) => <MeterRow key={n} label={`${n} anchors`} value={percentFormat.format(c / total)} share={c / total}
        color={n >= 4 ? 'var(--color-fg)' : 'var(--color-warn)'} />) : <p className="note">Sin datos de anchors en el periodo.</p>}
      <p className="note">Porcentaje de muestras del periodo. Indica cuántas referencias se usaron, no el estado de cada anchor.</p>
    </div>
  </Card>
}

export function SignalDiagnostics({ tag, period, setPeriod, history }: {
  tag: TagInfo | undefined; period: Period; setPeriod: (period: Period) => void; history: ReturnType<typeof useHistory>
}) {
  const tagIds = useStore(s => s.tags).map(t => t.id)
  const signal = useMemo(() => analyzeSignal(history.trajectory), [history.trajectory])
  const recent = useMemo(() => history.trajectory.slice(-TABLE_LIMIT).reverse(), [history.trajectory])
  const gaps = useMemo(() => signal.gaps.slice(-TABLE_LIMIT).reverse(), [signal])
  const loaded = history.historyLoaded && history.trajectory.length > 0
  const good = loaded ? goodShare(history.trajectory) : null
  const name = tag?.employee?.trim() || tag?.id || 'tu tag seleccionado'
  const color = tag ? tagColor(tag.id, tagIds) : 'var(--color-accent)'
  return <section className="flex flex-col gap-6" aria-label="Diagnóstico de señal">
    <PageHead eyebrow={`Diagnóstico de señal · ${periodLabel(period.start, period.end)}`}
      title={good === null ? 'Diagnóstico de señal' : `${tagName(tag)}: ajuste bueno en el ${percentFormat.format(good)} de las muestras`}
      description={`Estado y calidad de las posiciones de ${name}.`} />
    <HistoryControls period={period} setPeriod={setPeriod} history={history} />
    <div className="grid-main">
      <Card title="Residuo RMS a lo largo del periodo" sub="Menor es mejor ajuste, no menor error real" style={{ '--i': 2 } as CSSProperties}>
        <div className="card-body">
          {loaded ? <RmsChart samples={history.trajectory} start={period.start.getTime()} end={period.end.getTime()} color={color} />
            : <p role="status" className="empty-note">{history.historyMessage}</p>}
        </div>
      </Card>
      <RecentSignal />
    </div>
    <section className="detail-card rise" style={{ '--i': 4 } as CSSProperties} aria-label="Señal del periodo">
      <h3 className="section-title">Señal del periodo</h3>
      <div className="flex flex-col gap-6">
        <HistoryOverview tag={tag} period={period} sampleCount={history.historyLoaded ? history.trajectory.length : null}
          durationS={history.historyLoaded ? history.stats?.durationS ?? 0 : null} />
        {loaded && <div role="group" aria-label="Calidad del histórico"><dl className="metric-row">
          <div><dt>RMS medio</dt><dd>{metric(signal.meanRms, 'm')}</dd><dd className="metric-hint">{signal.qualitySamples} muestras con RMS</dd></div>
          <div><dt>RMS máximo</dt><dd>{metric(signal.maxRms, 'm')}</dd><dd className="metric-hint">Entre las posiciones aceptadas</dd></div>
          <div><dt>Anchors utilizados</dt><dd>{signal.minAnchors === null ? 'Sin datos' : `${signal.minAnchors}–${signal.maxAnchors}`}</dd><dd className="metric-hint">{signal.anchorSamples} muestras con este dato</dd></div>
          <div><dt>Frecuencia media</dt><dd>{metric(signal.cadenceHz, 'Hz')}</dd><dd className="metric-hint">Entre primera y última muestra, incluidos huecos</dd></div>
        </dl></div>}
      </div>
    </section>
    {loaded && <div className="detail-grid">
      <Card style={{ '--i': 5 } as CSSProperties}>
        <details>
          <summary className="card-bar cursor-pointer list-none text-[16px] font-medium">Interrupciones entre muestras · {signal.gaps.length}</summary>
          <p className="note px-5 pt-4">Intervalos mayores de {MAX_GAP_S} s. No se incluyen los extremos del periodo sin muestras.</p>
          {gaps.length === 0 ? <p className="note p-5">No hay interrupciones mayores de {MAX_GAP_S} s entre las muestras recibidas.</p> :
            <div className="data-table-wrap pt-2" role="region" aria-label="Interrupciones del periodo" tabIndex={0}>
              <table className="data-table">
                <caption>Últimas {gaps.length} de {signal.gaps.length} interrupciones · hora local</caption>
                <thead><tr><th scope="col">Desde</th><th scope="col">Hasta</th><th scope="col" className="r">Duración</th></tr></thead>
                <tbody>{gaps.map(gap => <tr key={gap.start}>
                  <td><time dateTime={gap.start}>{new Date(gap.start).toLocaleString('es-ES')}</time></td>
                  <td><time dateTime={gap.end}>{new Date(gap.end).toLocaleString('es-ES')}</time></td>
                  <td className="r">{fmtDuration(gap.seconds)}</td>
                </tr>)}</tbody>
              </table>
            </div>}
        </details>
      </Card>
      <Card title="Muestras del periodo" sub={`Últimas ${recent.length} de ${history.trajectory.length}`} style={{ '--i': 5 } as CSSProperties}>
        <div className="data-table-wrap" role="region" aria-label="Muestras del periodo" tabIndex={0}>
          <table className="data-table">
            <caption>Últimas {recent.length} de {history.trajectory.length} muestras del periodo · hora local</caption>
            <thead><tr><th scope="col">Fecha y hora</th><th scope="col" className="r">RMS</th><th scope="col" className="r">Anchors</th></tr></thead>
            <tbody>{recent.map(sample => <tr key={sample.ts}>
              <th scope="row" className="font-mono font-normal!"><time dateTime={sample.ts}>{new Date(sample.ts).toLocaleString('es-ES')}</time></th>
              <td className="r">{metric(sample.quality, 'm')}</td><td className="r">{sample.n_anchors ?? 'Sin datos'}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </Card>
    </div>}
    <div className="detail-grid">
      {loaded && <AnchorUse samples={history.trajectory} />}
      <section className="detail-card rise" style={{ '--i': 6 } as CSSProperties} aria-label="Cómo interpretar la señal">
        <h3 className="section-title">Cómo leer las medidas</h3>
        <div className="flex flex-col gap-3 text-[14px] text-muted">
          <p>El RMS indica el residuo del ajuste de distancias, en metros. Un valor menor significa un mejor ajuste; no mide el error respecto a la posición real.</p>
          <p>«Anchors» cuenta las referencias utilizadas en esa posición. No confirma el estado individual de cada anchor.</p>
          <p className="note">Se muestran posiciones aceptadas. Un hueco indica ausencia de muestras; por sí solo no identifica su causa.</p>
        </div>
      </section>
    </div>
  </section>
}
