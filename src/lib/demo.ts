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
const SIGNAL_GAPS_MIN: Record<string, [number, number][]> = {
  T1: [[12 * 60 + 20, 12 * 60 + 23]],
  T2: [[10 * 60 + 15, 10 * 60 + 21], [16 * 60 + 40, 16 * 60 + 44]],
  T3: [[12 * 60 + 2, 12 * 60 + 27]],
}

function inSignalGap(tagId: string, timeMs: number): boolean {
  const time = new Date(timeMs)
  const minute = time.getHours() * 60 + time.getMinutes() + time.getSeconds() / 60
  return (SIGNAL_GAPS_MIN[tagId] ?? []).some(([from, to]) => minute >= from && minute < to)
}

export function startDemoLive(onPosition: (p: LivePosition) => void): () => void {
  const lastEmitted = new Map<string, number>()
  const id = window.setInterval(() => {
    const now = Date.now()
    for (const { id: tag } of DEMO_TAGS) {
      const walk = demoDayWalk(tag, startOfLocalDay(new Date(now)))
      const index = firstIndexAtOrAfter(walk.times, now + 1) - 1
      if (index < 0 || walk.times[index] <= (lastEmitted.get(tag) ?? -Infinity) || inSignalGap(tag, walk.times[index])) continue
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
  return samples.filter((_, i) => !inSignalGap(tagId, times[i]))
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
