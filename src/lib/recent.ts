import { zoneAt } from '../config'
import { compareTimestamps } from './time'
import { MAX_GAP_S, isContinuous, positionAt, sampleIndexAt } from './trajectory'
import type { LivePosition, Sample } from '../types'

export const RECENT_WINDOW_MS = 30 * 60 * 1000
export const RECENT_TRAIL_MS = 45 * 1000

export interface LaneSegment {
  from: number
  to: number
  zone: string | null
}

export function zoneLane(samples: Sample[], start: number, end: number): LaneSegment[] {
  const segments: LaneSegment[] = []
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]
    const b = samples[i]
    if (!isContinuous(a, b)) continue
    const from = Math.max(start, Date.parse(a.ts))
    const to = Math.min(end, Date.parse(b.ts))
    if (to <= from) continue
    const zone = zoneAt(b.x, b.y)?.id ?? null
    const last = segments[segments.length - 1]
    if (last && last.zone === zone && last.to === from) last.to = to
    else segments.push({ from, to, zone })
  }
  return segments
}

export function positionsAt(recent: Record<string, Sample[]>, time: number) {
  const positions: Record<string, LivePosition> = {}
  const fresh: string[] = []
  for (const [tag, samples] of Object.entries(recent)) {
    const index = sampleIndexAt(samples, time)
    if (index < 0) continue
    const sample = samples[index]
    const point = time - Date.parse(sample.ts) <= MAX_GAP_S * 1000 ? positionAt(samples, time) : null
    const base = { tag, quality: sample.quality ?? 0, n_anchors: sample.n_anchors ?? 0 }
    if (point) {
      positions[tag] = { ...base, ts: new Date(time).toISOString(), x: point.x, y: point.y }
      fresh.push(tag)
    } else {
      positions[tag] = { ...base, ts: sample.ts, x: sample.x, y: sample.y }
    }
  }
  return { positions, fresh }
}

export function trailUntil(samples: Sample[], time: number, lengthMs = RECENT_TRAIL_MS): Sample[] {
  return samples.filter(s => {
    const t = Date.parse(s.ts)
    return t <= time && t >= time - lengthMs
  })
}

export function appendRecent(samples: Sample[], incoming: Sample, windowStart: number): Sample[] {
  const last = samples[samples.length - 1]
  if (last && compareTimestamps(incoming.ts, last.ts) <= 0) return samples
  const firstKept = samples.findIndex(s => Date.parse(s.ts) >= windowStart)
  const kept = firstKept === -1 ? [] : firstKept === 0 ? samples : samples.slice(firstKept)
  return [...kept, incoming]
}
