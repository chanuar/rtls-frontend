import { zoneAt } from '../config'
import type { Anchor, HeatBin, LivePosition, Sample, TagInfo } from '../types'
import { demoDayWalk, firstIndexAtOrAfter, nextDay, startOfLocalDay } from './demoWalk'

export const DEMO_ANCHORS: Anchor[] = [
  { id: 'A1', x: 0.5, y: 0.5, z: 3, description: 'Fachada, izq.' },
  { id: 'A2', x: 0.5, y: 5.1, z: 3, description: 'Fachada, dcha.' },
  { id: 'A3', x: 14, y: 0.5, z: 3, description: 'Centro, izq.' },
  { id: 'A4', x: 14, y: 5.1, z: 3, description: 'Centro, dcha.' },
  { id: 'A5', x: 27.5, y: 0.5, z: 3, description: 'Fondo, izq.' },
  { id: 'A6', x: 27.5, y: 5.1, z: 3, description: 'Fondo, dcha.' },
]

export const DEMO_TAGS: TagInfo[] = [
  { id: 'T1', employee: 'Lucía M.', active: true },
  { id: 'T2', employee: 'Carlos R.', active: true },
  { id: 'T3', employee: 'Ana P.', active: true },
]

const LIVE_TICK_MS = 1000
const LONG_GAP_TAG = 'T3'
const LONG_GAP_MS = 20 * 60 * 1000
const FALLBACK_GAP_MS = 3 * 60 * 1000
const GAP_SEARCH_FROM = 0.4

export function startDemoLive(onPosition: (p: LivePosition) => void): () => void {
  const lastEmitted = new Map<string, number>()
  const id = window.setInterval(() => {
    const now = Date.now()
    for (const { id: tag } of DEMO_TAGS) {
      const walk = demoDayWalk(tag, startOfLocalDay(new Date(now)))
      const index = firstIndexAtOrAfter(walk.times, now + 1) - 1
      if (index < 0 || walk.times[index] <= (lastEmitted.get(tag) ?? -Infinity)) continue
      lastEmitted.set(tag, walk.times[index])
      onPosition({ tag, ...walk.samples[index] })
    }
  }, LIVE_TICK_MS)
  return () => window.clearInterval(id)
}

export function demoTrajectory(tagId: string, start: Date, end: Date): Sample[] {
  const t0 = start.getTime()
  const t1 = end.getTime()
  const samples: Sample[] = []
  const times: number[] = []
  for (let day = startOfLocalDay(start); day.getTime() <= t1; day = nextDay(day)) {
    const walk = demoDayWalk(tagId, day)
    const from = firstIndexAtOrAfter(walk.times, t0)
    const to = firstIndexAtOrAfter(walk.times, t1 + 1)
    samples.push(...walk.samples.slice(from, to))
    times.push(...walk.times.slice(from, to))
  }
  const [gapStart, gapEnd] = signalGap(tagId, samples, times, t0, t1)
  return samples.filter((_, i) => times[i] < gapStart || times[i] > gapEnd)
}

function signalGap(tagId: string, samples: Sample[], times: number[], t0: number, t1: number): [number, number] {
  const fixedStart = t0 + (t1 - t0) * 0.45
  if (tagId === LONG_GAP_TAG) return [fixedStart, fixedStart + LONG_GAP_MS]
  const inAlmacen = (s: Sample) => zoneAt(s.x, s.y)?.id === 'almacen'
  const first = samples.findIndex((s, i) => times[i] >= t0 + (t1 - t0) * GAP_SEARCH_FROM && inAlmacen(s))
  if (first === -1) return [fixedStart, fixedStart + Math.min(FALLBACK_GAP_MS, (t1 - t0) * 0.1)]
  let last = first
  while (last + 1 < samples.length && inAlmacen(samples[last + 1])) last++
  return [times[first], times[last]]
}

export function demoHeatmap(samples: Sample[], cell: number): HeatBin[] {
  const bins = new Map<string, HeatBin>()
  for (const s of samples) {
    const cx = Math.floor(s.x / cell)
    const cy = Math.floor(s.y / cell)
    const key = `${cx},${cy}`
    const bin = bins.get(key)
    if (bin) bin.count += 1
    else bins.set(key, { cx, cy, count: 1 })
  }
  return [...bins.values()]
}
