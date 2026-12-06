import { memo, useMemo } from 'react'
import { isContinuous, sampleIndexAt } from '../lib/trajectory'
import type { Sample } from '../types'

const CHUNK_SAMPLES = 256
const RECENT_TRAIL_MS = 150_000
const FADING_TRAIL_MS = 450_000
const TRAIL_OPACITY = { old: 0.3, fading: 0.6, recent: 1 } as const
const TRAIL_OPACITY_OVER_HEAT = { old: 0, fading: 0.12, recent: 1 } as const
interface Chunk { start: number; path: string; offsets: number[] }

function chunkSegment(chunk: Chunk, from: number, to: number): string {
  const first = Math.max(from, chunk.start)
  const last = Math.min(to, chunk.start + chunk.offsets.length - 1)
  if (last <= first) return ''
  const begin = first === chunk.start ? 0 : chunk.offsets[first - chunk.start - 1]
  const segment = chunk.path.slice(begin, chunk.offsets[last - chunk.start])
  return segment.startsWith('L') ? `M${segment.slice(1)}` : segment
}

const PlayedSegment = memo(function PlayedSegment({ chunk, from, to, overHeat, halo }: {
  chunk: Chunk; from: number; to: number; overHeat: boolean; halo: boolean
}) {
  const d = chunkSegment(chunk, from, to)
  if (!d) return null
  const width = overHeat ? 2 : 3
  return <path d={d} fill="none" stroke={halo ? 'var(--map-background)' : 'var(--map-played)'}
    strokeWidth={halo ? width + 2 : width}
    vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
})

export function ReplayPath({ samples, time, minX, maxY, scale, overHeat = false }: {
  samples: Sample[]; time: number; minX: number; maxY: number; scale: number; overHeat?: boolean
}) {
  const geometry = useMemo(() => {
    const chunks: Chunk[] = []
    const timestamps = samples.map(s => Date.parse(s.ts))
    for (let i = 0; i < samples.length; i += CHUNK_SAMPLES) {
      const start = Math.max(0, i - 1)
      const chunk: Chunk = { start, path: '', offsets: [] }
      for (let j = start; j < Math.min(i + CHUNK_SAMPLES, samples.length); j++) {
        const s = samples[j]
        chunk.path += `${j > start && isContinuous(samples[j - 1], s) ? 'L' : 'M'} ${(s.x - minX) * scale} ${(maxY - s.y) * scale} `
        chunk.offsets.push(chunk.path.length)
      }
      chunks.push(chunk)
    }
    return { chunks, timestamps }
  }, [samples, minX, maxY, scale])
  const index = sampleIndexAt(samples, time, geometry.timestamps)
  const fadingFrom = Math.max(0, sampleIndexAt(samples, time - FADING_TRAIL_MS, geometry.timestamps))
  const recentFrom = Math.max(0, sampleIndexAt(samples, time - RECENT_TRAIL_MS, geometry.timestamps))
  const opacity = overHeat ? TRAIL_OPACITY_OVER_HEAT : TRAIL_OPACITY
  const bands = [
    { key: 'old', from: 0, to: fadingFrom, opacity: opacity.old },
    { key: 'fading', from: fadingFrom, to: recentFrom, opacity: opacity.fading },
    { key: 'recent', from: recentFrom, to: index, opacity: opacity.recent },
  ].filter(band => band.opacity > 0)
  return <>
    {!overHeat && geometry.chunks.map(chunk => <path key={`halo-${chunk.start}`} d={chunk.path} fill="none"
      stroke="var(--map-background)" strokeWidth={7} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
    {!overHeat && geometry.chunks.map(chunk => <path key={`pending-${chunk.start}`} d={chunk.path} fill="none"
      stroke="var(--map-path)" strokeWidth={2} strokeDasharray="5 5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
    {[true, false].map(halo => bands.map(band => <g key={`${halo ? 'halo' : 'line'}-${band.key}`}
      opacity={halo && !overHeat ? 1 : band.opacity}>{geometry.chunks.map(chunk => <PlayedSegment
        key={chunk.start} chunk={chunk} halo={halo}
        from={Math.max(chunk.start, Math.min(band.from, chunk.start + chunk.offsets.length - 1))}
        to={Math.max(chunk.start, Math.min(band.to, chunk.start + chunk.offsets.length - 1))}
        overHeat={overHeat} />)}</g>))}
  </>
}
