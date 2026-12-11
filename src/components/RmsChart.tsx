import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ticksFor, ticksForWidth } from './DayLanes'
import type { Sample } from '../types'

const HEIGHT = 300
const WIDE_MARGIN = { top: 16, right: 132, bottom: 28, left: 44 }
const COMPACT_WIDTH = 520
const MAX_BUCKETS = 400
const MINUTE = 60000
const GOOD_RMS = 0.25
const BAD_RMS = 0.5

interface Bucket { start: number; mean: number; count: number }

function buckets(samples: Sample[], start: number, end: number) {
  const size = Math.max(MINUTE, Math.ceil((end - start) / MAX_BUCKETS / MINUTE) * MINUTE)
  const sums = new Map<number, { sum: number; count: number }>()
  for (const s of samples) {
    if (s.quality === null) continue
    const key = Math.floor((Date.parse(s.ts) - start) / size)
    const entry = sums.get(key) ?? { sum: 0, count: 0 }
    entry.sum += s.quality
    entry.count++
    sums.set(key, entry)
  }
  const list: Bucket[] = [...sums.entries()].sort((a, b) => a[0] - b[0])
    .map(([key, v]) => ({ start: start + key * size, mean: v.sum / v.count, count: v.count }))
  return { size, list }
}

const number = (value: number) => value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const hourFormat = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })

export function RmsChart({ samples, start, end, color }: { samples: Sample[]; start: number; end: number; color: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  const hatch = `hatch-${useId().replace(/:/g, '')}`
  useLayoutEffect(() => {
    const node = box.current
    if (!node) return
    const measure = () => setWidth(node.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const compact = width < COMPACT_WIDTH
  const MARGIN = compact ? { ...WIDE_MARGIN, right: 16 } : WIDE_MARGIN
  const plotW = Math.max(0, width - MARGIN.left - MARGIN.right)
  const maxTicks = ticksForWidth(plotW)
  const { size, list } = useMemo(() => buckets(samples, start, end), [samples, start, end])
  const { ticks } = useMemo(() => ticksFor(start, end, maxTicks), [start, end, maxTicks])
  const maxMean = list.reduce((m, b) => Math.max(m, b.mean), 0)
  const yMax = Math.max(0.6, Math.ceil(maxMean * 10) / 10 + 0.1)
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom
  const x = (t: number) => MARGIN.left + ((t - start) / (end - start)) * plotW
  const y = (v: number) => MARGIN.top + (1 - v / yMax) * plotH

  const runs = useMemo(() => {
    const out: Bucket[][] = []
    for (const b of list) {
      const run = out[out.length - 1]
      if (run && b.start - run[run.length - 1].start <= size) run.push(b)
      else out.push([b])
    }
    return out
  }, [list, size])
  const gaps = runs.slice(1).map((run, i) => ({ from: runs[i][runs[i].length - 1].start + size, to: run[0].start }))
    .filter(g => g.to - g.from >= 2 * size)

  const centre = (b: Bucket) => b.start + size / 2
  const line = (run: Bucket[]) => run.map((b, i) => `${i ? 'L' : 'M'}${x(centre(b)).toFixed(1)},${y(b.mean).toFixed(1)}`).join('')
  const area = (run: Bucket[]) => `${line(run)}L${x(centre(run[run.length - 1])).toFixed(1)},${y(0)}L${x(centre(run[0])).toFixed(1)},${y(0)}Z`
  const active = hover === null ? null : list[hover]
  const good = list.length ? list.filter(b => b.mean < GOOD_RMS).reduce((s, b) => s + b.count, 0) / list.reduce((s, b) => s + b.count, 0) : 0

  function onMove(event: React.PointerEvent<SVGSVGElement>) {
    if (!list.length || plotW <= 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    const t = start + ((event.clientX - rect.left - MARGIN.left) / plotW) * (end - start)
    let best = 0
    for (let i = 1; i < list.length; i++) if (Math.abs(centre(list[i]) - t) < Math.abs(centre(list[best]) - t)) best = i
    setHover(Math.abs(centre(list[best]) - t) <= size * 2 ? best : null)
  }

  return <div ref={box} className="rms-figure">
    {width > 0 && <svg role="img" onPointerMove={onMove} onPointerLeave={() => setHover(null)}
      aria-label={list.length ? `Residuo RMS medio por intervalo de ${Math.round(size / MINUTE)} min. Máximo ${number(maxMean)} m. ${Math.round(good * 100)} % de las muestras por debajo de ${number(GOOD_RMS)} m.` : 'Sin muestras con RMS en el periodo'}>
      <defs><pattern id={hatch} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="7" stroke="var(--color-line-2)" strokeWidth="2" /></pattern></defs>
      {[0, GOOD_RMS, BAD_RMS, yMax].filter((v, i, a) => a.indexOf(v) === i).map(v => <g key={v}>
        <line x1={MARGIN.left} x2={MARGIN.left + plotW} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeDasharray={v === GOOD_RMS || v === BAD_RMS ? '4 4' : undefined} />
        <text x={MARGIN.left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--color-subtle)" fontFamily="var(--font-mono)">{number(v)}</text>
      </g>)}
      {compact ? <>
        <text x={MARGIN.left + plotW} y={y(GOOD_RMS) - 6} textAnchor="end" fontSize="12" fill="var(--color-ok)">Ajuste bueno por debajo</text>
        <text x={MARGIN.left + plotW} y={y(BAD_RMS) - 6} textAnchor="end" fontSize="12" fill="var(--color-danger)">Ajuste malo por encima</text>
      </> : <>
        <text x={MARGIN.left + plotW + 12} y={y(GOOD_RMS) + 16} fontSize="12" fill="var(--color-ok)">Ajuste bueno</text>
        <text x={MARGIN.left + plotW + 12} y={y(GOOD_RMS) + 30} fontSize="12" fill="var(--color-subtle)">por debajo</text>
        <text x={MARGIN.left + plotW + 12} y={y(BAD_RMS) - 18} fontSize="12" fill="var(--color-danger)">Ajuste malo</text>
        <text x={MARGIN.left + plotW + 12} y={y(BAD_RMS) - 4} fontSize="12" fill="var(--color-subtle)">por encima</text>
      </>}
      {gaps.map(g => <g key={g.from}>
        <rect x={x(g.from)} y={MARGIN.top} width={Math.max(1, x(g.to) - x(g.from))} height={plotH} fill={`url(#${hatch})`} />
        {x(g.to) - x(g.from) > 72 && <text x={(x(g.from) + x(g.to)) / 2} y={MARGIN.top + 14} textAnchor="middle" fontSize="12" fill="var(--color-subtle)">Sin muestras</text>}
      </g>)}
      {runs.map(run => <path key={`a${run[0].start}`} d={area(run)} fill={color} opacity={0.1} />)}
      {runs.map(run => <path key={`l${run[0].start}`} className="rms-line" d={line(run)} stroke={color} pathLength={1} />)}
      {ticks.map(t => <text key={t} x={x(t)} y={HEIGHT - 8} textAnchor="middle" fontSize="12" fill="var(--color-subtle)" fontFamily="var(--font-mono)">{hourFormat.format(t)}</text>)}
      {active && <g pointerEvents="none">
        <line x1={x(centre(active))} x2={x(centre(active))} y1={MARGIN.top} y2={MARGIN.top + plotH} stroke="var(--color-fg)" strokeOpacity={0.4} />
        <circle cx={x(centre(active))} cy={y(active.mean)} r={4} fill={color} stroke="var(--color-panel)" strokeWidth={2} />
      </g>}
    </svg>}
    {active && <div className="chart-tip" style={{ left: Math.min(x(centre(active)) + 12, width - 200), top: Math.max(0, y(active.mean) - 56) }}>
      <b>{number(active.mean)} m de RMS medio</b>
      <span>{hourFormat.format(active.start)} a {hourFormat.format(active.start + size)} · {active.count} {active.count === 1 ? 'muestra' : 'muestras'}</span>
    </div>}
  </div>
}

export function goodShare(samples: Sample[]) {
  const rated = samples.filter(s => s.quality !== null)
  return rated.length ? rated.filter(s => s.quality! < GOOD_RMS).length / rated.length : null
}
