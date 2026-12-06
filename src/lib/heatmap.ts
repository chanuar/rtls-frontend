import type { Heatmap } from '../types'

const LOG_VISIBLE_FROM = 0.4

export function maxHeatCount(heat: Heatmap | null | undefined): number {
  return heat?.bins.reduce((max, bin) => Math.max(max, bin.count), 0) ?? 0
}

export function heatAlpha(count: number, maxCount: number): number {
  if (maxCount <= 0) return 0
  const clamped = Math.min(count, maxCount)
  const sqrtShare = Math.sqrt(clamped / maxCount) ** 1.6
  const logShare = Math.max(0, (Math.log1p(clamped) / Math.log1p(maxCount) - LOG_VISIBLE_FROM) / (1 - LOG_VISIBLE_FROM)) ** 1.3
  return Math.max(sqrtShare, logShare)
}

export function heatColor(alpha: number): string {
  return `color-mix(in oklab, var(--heat-high) ${alpha * 100}%, transparent)`
}
