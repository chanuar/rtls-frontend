import { memo, useMemo } from 'react'
import { isContinuous, sampleIndexAt } from '../lib/trajectory'
import type { Sample } from '../types'

const CHUNK_SAMPLES = 256
interface Chunk { start: number; path: string; offsets: number[] }

const ReplayChunk = memo(function ReplayChunk({ chunk, index, overHeat }: { chunk: Chunk; index: number; overHeat: boolean }) {
  return <path d={chunk.path.slice(0, chunk.offsets[index - chunk.start] ?? 0)} fill="none"
    stroke="var(--map-played)" strokeWidth={overHeat ? 1.5 : 3} strokeOpacity={overHeat ? 0.6 : undefined}
    vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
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
  return <>
    {!overHeat && geometry.chunks.map(chunk => <path key={chunk.start} d={chunk.path} fill="none"
      stroke="var(--map-background)" strokeWidth={7} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
    {geometry.chunks.map(chunk => <path key={chunk.start} d={chunk.path} fill="none"
      stroke="var(--map-path)" strokeWidth={2} strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />)}
    {geometry.chunks.map(chunk => <ReplayChunk key={chunk.start} chunk={chunk} overHeat={overHeat}
      index={Math.max(chunk.start - 1, Math.min(index, chunk.start + chunk.offsets.length - 1))} />)}
  </>
}
