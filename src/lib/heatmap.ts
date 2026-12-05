import type { HeatBin, Heatmap } from '../types'

export function maxHeatCount(heat: Heatmap | null | undefined): number {
  return heat?.bins.reduce((max, bin) => Math.max(max, bin.count), 0) ?? 0
}

export function sqrtHeatFraction(count: number, maxCount: number): number {
  return maxCount > 0 ? Math.sqrt(Math.min(count, maxCount) / maxCount) : 0
}

export function heatColor(fraction: number): string {
  return `color-mix(in oklab, var(--heat-low), var(--heat-high) ${fraction * 100}%)`
}

export function heatOutlineSegments(bins: HeatBin[]): [number, number, number, number][] {
  const occupied = new Set(bins.map(b => `${b.cx},${b.cy}`))
  const edges: [number, number, number, number][] = []
  for (const { cx, cy } of bins) {
    if (!occupied.has(`${cx - 1},${cy}`)) edges.push([cx, cy, cx, cy + 1])
    if (!occupied.has(`${cx + 1},${cy}`)) edges.push([cx + 1, cy, cx + 1, cy + 1])
    if (!occupied.has(`${cx},${cy - 1}`)) edges.push([cx, cy, cx + 1, cy])
    if (!occupied.has(`${cx},${cy + 1}`)) edges.push([cx, cy + 1, cx + 1, cy + 1])
  }
  return edges
}
