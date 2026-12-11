import { memo, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ENTRANCE, FLOOR, TEST_LAYOUT, ZONES, qualityLevel, tagColor, zoneAt } from '../config'
import type { Anchor, HeatBin, LivePosition, Sample } from '../types'
import { isContinuous } from '../lib/trajectory'
import { heatColor, heatAlpha, maxHeatCount } from '../lib/heatmap'
import { ReplayPath } from './ReplayPath'

const SCALE = 64 // px por metro
const MARGIN = 0.7 // metros de margen alrededor de los anchors
const HEAT_BLUR_CELLS = 0.4
const HEAT_BLOB_RADIUS_CELLS = 0.6

interface Props {
  anchors: Anchor[]
  live: Record<string, LivePosition>
  freshTags?: string[]
  now?: number
  trails: Record<string, Sample[]>
  tagIds: string[]
  tagNames?: Record<string, string>
  scrubbing?: boolean
  distances?: boolean
  selectedTag: string | null
  onSelect: (tag: string) => void
  mode: 'live' | 'replay'
  replayPath?: Sample[]
  replayMarker?: { x: number; y: number } | null
  replayTime?: number
  heat?: { cell: number; bins: HeatBin[] } | null
}

const QUALITY_COLOR = { ok: 'var(--color-ok)', warn: 'var(--color-warn)', bad: 'var(--color-danger)' } as const

function fmtAge(seconds: number) {
  if (seconds < 60) return `${seconds} s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`
  return `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`
}

const LABEL_ROW = 26
const LABEL_REACH = 150

export function stackLabels(points: { tag: string; x: number; y: number }[], scale: number, height: number) {
  const row = LABEL_ROW * scale
  const placed: { x: number; y: number }[] = []
  const shift: Record<string, number> = {}
  for (const point of [...points].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const free = (y: number) => y >= row / 2 && y <= height - row / 2
      && !placed.some(other => Math.abs(other.x - point.x) < LABEL_REACH * scale && Math.abs(other.y - y) < row)
    const offsets = [0, 1, -1, 2, -2, 3, -3].map(step => step * row)
    const offset = offsets.find(candidate => free(point.y + candidate)) ?? 0
    placed.push({ x: point.x, y: point.y + offset })
    shift[point.tag] = offset
  }
  return shift
}

const TagLabel = memo(function TagLabel({ label, muted, markerX, mapWidth, scale, shift }: {
  label: string; muted: boolean; markerX: number; mapWidth: number; scale: number; shift: number
}) {
  const text = useRef<SVGTextElement>(null)
  const chip = useRef<SVGRectElement>(null)
  useLayoutEffect(() => {
    const node = text.current
    if (!node || !chip.current) return
    const pad = 8 * scale
    const width = node.getComputedTextLength() + 2 * pad
    const left = markerX + 18 * scale + width <= mapWidth - 8 * scale
      ? markerX + 18 * scale : Math.max(8 * scale, markerX - 18 * scale - width)
    chip.current.setAttribute('x', String(left - markerX))
    chip.current.setAttribute('width', String(width))
    node.setAttribute('x', String(left - markerX + pad))
  }, [label, markerX, mapWidth, scale])
  return <g className="map-label" data-muted={muted || undefined} transform={shift ? `translate(0 ${shift})` : undefined}>
    <rect ref={chip} x={18 * scale} y={-12 * scale} height={24 * scale} width={0} rx={6 * scale} />
    <text ref={text} x={26 * scale} y={4.5 * scale} fontSize={13 * scale} fontWeight={600}>{label}</text>
  </g>
})

function LiveTagMarker({ pos, name, stale, now, selected, ping, tagIds, onSelect, map, labelShift }: {
  pos: LivePosition; name: string; stale: boolean; now: number; selected: boolean; ping: boolean; tagIds: string[]; onSelect: (tag: string) => void
  map: { x: number; y: number; width: number; pixelWidth: number; scale: number }; labelShift: number
}) {
  const age = Math.max(0, Math.floor((now - Date.parse(pos.ts)) / 1000))
  const label = stale ? `${name} · Última posición · hace ${fmtAge(age)}` : name
  const color = stale ? 'var(--color-muted)' : tagColor(pos.tag, tagIds)
  const q = stale ? 'var(--color-warn)' : QUALITY_COLOR[qualityLevel(pos.quality)]
  return (
    <g
      onClick={() => onSelect(pos.tag)}
      role="button"
      tabIndex={0}
      aria-label={`Seleccionar ${pos.tag}${name === pos.tag ? '' : ` · ${name}`}${stale ? ` · Última posición · hace ${fmtAge(age)}` : ''}`}
      aria-pressed={selected}
      onFocus={event => event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(pos.tag)
        }
      }}
      className="tag-marker"
      transform={`translate(${map.x} ${map.y})`}
    >
      <g transform={`scale(${map.scale})`}>
      <circle className="tag-hit-target" r={16} fill="transparent" />
      <circle className="tag-focus-ring" r={17} fill="none" stroke="var(--color-fg)" strokeWidth={2} />
      {selected && !stale && <circle className="tag-halo" r={22} fill={color} />}
      {ping && !stale && <circle key={pos.ts} className="tag-ping" r={8} fill="none" stroke={color} strokeWidth={1.5} />}
      <circle r={selected ? 8 : 6.5} fill={color} stroke="var(--map-background)" strokeWidth={2} />
      <circle r={selected ? 11.5 : 10} fill="none" stroke={q} strokeWidth={1.5} opacity={0.9} strokeDasharray={stale ? "3 3" : undefined} />
      </g>
      <TagLabel label={map.pixelWidth < 600 ? pos.tag : map.scale > 1.5 ? (stale ? `${name} · Sin actualizar` : name) : label}
        muted={stale} markerX={map.x} mapWidth={map.width} scale={map.scale} shift={labelShift} />
      <title>{`${pos.tag} · (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}) m · rms ${pos.quality.toFixed(2)} m · ${pos.n_anchors} anchors`}</title>
    </g>
  )
}

export function FloorPlan(p: Props) {
  const [hoverZone, setHoverZone] = useState<string | null>(null)

  const bounds = useMemo(() => {
    const xs = p.anchors.map((a) => a.x)
    const ys = p.anchors.map((a) => a.y)
    const areaMinX = TEST_LAYOUT && xs.length ? Math.min(...xs) : 0
    const areaMinY = TEST_LAYOUT && ys.length ? Math.min(...ys) : 0
    const areaMaxX = TEST_LAYOUT && xs.length ? Math.max(...xs) : FLOOR.depth
    const areaMaxY = TEST_LAYOUT && ys.length ? Math.max(...ys) : FLOOR.width
    const minX = areaMinX - MARGIN
    const minY = areaMinY - MARGIN
    const maxX = areaMaxX + MARGIN
    const maxY = areaMaxY + MARGIN
    return { minX, minY, w: maxX - minX, h: maxY - minY, areaMinX, areaMinY, areaMaxX, areaMaxY }
  }, [p.anchors])

  const X = (x: number) => (x - bounds.minX) * SCALE
  const Y = (y: number) => (bounds.minY + bounds.h - y) * SCALE
  const W = bounds.w * SCALE
  const H = bounds.h * SCALE
  const svg = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(W)
  useLayoutEffect(() => {
    const node = svg.current
    if (!node) return
    const measure = () => {
      const scale = node.getScreenCTM()?.a ?? 0
      if (scale > 0) setWidth(W * scale)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [W])
  const uiScale = Math.max(1, W / width)
  const labelShifts = p.mode === 'live'
    ? stackLabels(Object.values(p.live).map(pos => ({ tag: pos.tag, x: X(pos.x), y: Y(pos.y) })), uiScale, H)
    : {}

  const gridLines = useMemo(() => {
    const v: number[] = []
    const h: number[] = []
    for (let x = Math.ceil(bounds.areaMinX); x <= bounds.areaMaxX; x++) v.push(x)
    for (let y = Math.ceil(bounds.areaMinY); y <= bounds.areaMaxY; y++) h.push(y)
    return { v, h }
  }, [bounds])

  const maxHeat = useMemo(
    () => maxHeatCount(p.heat),
    [p.heat],
  )

  const heatId = `heat-${useId().replace(/:/g, '')}`

  const trailsToDraw = p.mode === 'live' ? p.trails : {}
  const selectedLive = p.mode === 'live' && p.distances && p.selectedTag && (!p.freshTags || p.freshTags.includes(p.selectedTag))
    ? p.live[p.selectedTag] : undefined
  const distanceRays = useMemo(() => {
    if (!selectedLive) return []
    return p.anchors.map(a => ({ anchor: a, d: Math.hypot(a.x - selectedLive.x, a.y - selectedLive.y) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, Math.max(3, Math.min(selectedLive.n_anchors, p.anchors.length)))
  }, [selectedLive, p.anchors])
  const occupancy = useMemo(() => {
    const counts = new Map<string, number>()
    if (p.mode !== 'live') return counts
    for (const pos of Object.values(p.live)) {
      if (p.freshTags && !p.freshTags.includes(pos.tag)) continue
      const zone = zoneAt(pos.x, pos.y)
      if (zone) counts.set(zone.id, (counts.get(zone.id) ?? 0) + 1)
    }
    return counts
  }, [p.mode, p.live, p.freshTags])

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${W} ${H}`}
      className="floor-plan"
      data-scrubbing={p.scrubbing || undefined}
      role="group"
      aria-label={TEST_LAYOUT ? 'Área de prueba con posiciones UWB' : 'Plano de la farmacia con posiciones de empleados'}
      style={{ '--plan-width': `${W}px` } as CSSProperties}
    >
      {TEST_LAYOUT ? (
        <rect
          x={X(bounds.areaMinX)}
          y={Y(bounds.areaMaxY)}
          width={(bounds.areaMaxX - bounds.areaMinX) * SCALE}
          height={(bounds.areaMaxY - bounds.areaMinY) * SCALE}
          fill="var(--map-zone)"
          stroke="var(--color-accent)"
          strokeWidth={2}
          strokeDasharray="7 5"
        />
      ) : (
        <>
          <path
            d={`M ${X(0)} ${Y(ENTRANCE.y0)} L ${X(0)} ${Y(0)} L ${X(FLOOR.depth)} ${Y(0)} L ${X(FLOOR.depth)} ${Y(FLOOR.width)} L ${X(0)} ${Y(FLOOR.width)} L ${X(0)} ${Y(ENTRANCE.y1)}`}
            fill="none"
            stroke="var(--map-wall)"
            strokeWidth={3}
            strokeLinejoin="miter"
          />
          {width >= 600 && <text
            x={X(-0.35)}
            y={Y((ENTRANCE.y0 + ENTRANCE.y1) / 2)}
            fill="var(--color-muted)"
            fontSize={12 * uiScale}
            textAnchor="middle"
            transform={`rotate(-90 ${X(-0.35)} ${Y((ENTRANCE.y0 + ENTRANCE.y1) / 2)})`}
          >
            Entrada
          </text>}
        </>
      )}

      {ZONES.map((z) => (
        <g
          key={z.id}
          onMouseEnter={() => setHoverZone(z.id)}
          onMouseLeave={() => setHoverZone(null)}
        >
          <rect
            x={X(z.x)}
            y={Y(z.y + z.h)}
            width={z.w * SCALE}
            height={z.h * SCALE}
            fill={hoverZone === z.id ? 'var(--map-zone-hover)' : 'var(--map-zone)'}
            stroke={hoverZone === z.id ? 'var(--color-accent)' : 'var(--map-zone-line)'}
          />
          <title>{`${z.name} · ${(z.w * z.h).toFixed(1)} m²`}</title>
        </g>
      ))}

      <g pointerEvents="none" aria-hidden="true">
        {gridLines.v.map((x) => (
          <line key={`v${x}`} x1={X(x)} y1={Y(bounds.areaMaxY)} x2={X(x)} y2={Y(bounds.areaMinY)} stroke="var(--map-grid)" />
        ))}
        {gridLines.h.map((y) => (
          <line key={`h${y}`} x1={X(bounds.areaMinX)} y1={Y(y)} x2={X(bounds.areaMaxX)} y2={Y(y)} stroke="var(--map-grid)" />
        ))}
      </g>

      {TEST_LAYOUT && uiScale <= 1.5 && <g fill="var(--color-muted)" fontSize={12 * uiScale} fontFamily="var(--font-mono)" role="group" aria-label="Cotas del plano">
        <path d={`M ${X(bounds.areaMinX)} ${Y(bounds.areaMinY - 0.2)} v 12 m 0 -6 H ${X(bounds.areaMaxX)} m 0 -6 v 12`}
          fill="none" stroke="var(--map-wall)" />
        <text x={X((bounds.areaMinX + bounds.areaMaxX) / 2)} y={Y(bounds.areaMinY - 0.6)} textAnchor="middle">
          {(bounds.areaMaxX - bounds.areaMinX).toLocaleString('es-ES')} m
        </text>
        <path d={`M ${X(bounds.areaMaxX + 0.2)} ${Y(bounds.areaMinY)} h 12 m -6 0 V ${Y(bounds.areaMaxY)} m -6 0 h 12`}
          fill="none" stroke="var(--map-wall)" />
        <text textAnchor="middle" transform={`translate(${X(bounds.areaMaxX + 0.6)} ${Y((bounds.areaMinY + bounds.areaMaxY) / 2)}) rotate(-90)`}>
          {(bounds.areaMaxY - bounds.areaMinY).toLocaleString('es-ES')} m
        </text>
      </g>}

      {p.heat && <defs>
        <filter id={`${heatId}-blur`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation={p.heat.cell * SCALE * HEAT_BLUR_CELLS} />
        </filter>
        <clipPath id={`${heatId}-floor`}>
          <rect x={X(bounds.areaMinX)} y={Y(bounds.areaMaxY)} width={(bounds.areaMaxX - bounds.areaMinX) * SCALE} height={(bounds.areaMaxY - bounds.areaMinY) * SCALE} />
        </clipPath>
      </defs>}
      {p.heat && <g clipPath={`url(#${heatId}-floor)`}><g filter={`url(#${heatId}-blur)`}>{p.heat.bins.map((b) => {
        const t = heatAlpha(b.count, maxHeat)
        return (
          <circle
            key={`${b.cx},${b.cy}`}
            cx={X((b.cx + 0.5) * p.heat!.cell)}
            cy={Y((b.cy + 0.5) * p.heat!.cell)}
            r={p.heat!.cell * SCALE * HEAT_BLOB_RADIUS_CELLS}
            fill={heatColor(t)}
          ><title>{`${b.count.toLocaleString('es-ES')} ${b.count === 1 ? 'muestra' : 'muestras'} en esta celda`}</title></circle>
        )
      })}</g></g>}

      {p.mode === 'replay' && p.replayPath && p.replayPath.length > 1 && (
        <ReplayPath samples={p.replayPath} time={p.replayTime ?? 0}
          minX={bounds.minX} maxY={bounds.minY + bounds.h} scale={SCALE} overHeat={!!p.heat?.bins.length} />
      )}

      {p.anchors.map((a) => (
        <g key={a.id}>
          <rect
            x={X(a.x) - 5}
            y={Y(a.y) - 5}
            width={10}
            height={10}
            transform={`rotate(45 ${X(a.x)} ${Y(a.y)})`}
            fill="var(--map-background)"
            stroke="var(--color-accent)"
            strokeWidth={1.2}
          />
          <text className="map-label" x={X(a.x) + (a.x > (bounds.areaMaxX + bounds.areaMinX) / 2 ? -10 : 10) * uiScale}
            textAnchor={a.x > (bounds.areaMaxX + bounds.areaMinX) / 2 ? 'end' : 'start'}
            y={Y(a.y) + (a.y > (bounds.areaMaxY + bounds.areaMinY) / 2 ? 24 : 4) * uiScale}
            fill="var(--color-muted)" fontSize={12 * uiScale} fontFamily="var(--font-mono)">
            {a.id}
          </text>
          <title>{`${a.id} · (${a.x}, ${a.y}, ${a.z} m)${a.description ? ' · ' + a.description : ''}`}</title>
        </g>
      ))}

      {Object.entries(trailsToDraw).map(([tag, trail]) => {
        const color = tagColor(tag, p.tagIds)
        return trail.slice(1).map((s, i) => isContinuous(trail[i], s) && (
          <line
            key={`${tag}-${i}`}
            x1={X(trail[i].x)}
            y1={Y(trail[i].y)}
            x2={X(s.x)}
            y2={Y(s.y)}
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            opacity={((i + 1) / trail.length) * 0.45}
          />
        ))
      })}

      {selectedLive && <g pointerEvents="none" aria-hidden="true">
        {distanceRays.map(({ anchor, d }) => {
          const mx = (X(anchor.x) + X(selectedLive.x)) / 2, my = (Y(anchor.y) + Y(selectedLive.y)) / 2
          const text = `${d.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`
          return <g key={anchor.id}>
            <line x1={X(anchor.x)} y1={Y(anchor.y)} x2={X(selectedLive.x)} y2={Y(selectedLive.y)}
              stroke={tagColor(selectedLive.tag, p.tagIds)} strokeOpacity={0.7} strokeWidth={1.2 * uiScale} strokeDasharray={`${3 * uiScale} ${4 * uiScale}`} />
            <rect x={mx - 30 * uiScale} y={my - 11 * uiScale} width={60 * uiScale} height={22 * uiScale} rx={6 * uiScale}
              fill="var(--color-panel)" stroke="var(--color-line-2)" />
            <text className="distance-label" x={mx} y={my + 4 * uiScale} textAnchor="middle" fill="var(--color-fg)" fontSize={12 * uiScale}>{text}</text>
          </g>
        })}
      </g>}

      {ZONES.map((z) => {
        const count = occupancy.get(z.id) ?? 0
        const detail = p.mode === 'live' ? (count ? ` · ${count} ${count === 1 ? 'persona' : 'personas'}` : ' · vacía') : ''
        const fits = (text: string) => z.w * SCALE / uiScale >= text.length * 8 + 16
        if (!fits(z.name)) return null
        return <text
          key={z.id}
          className="map-label"
          pointerEvents="none"
          x={X(z.x) + 8 * uiScale}
          y={Y(z.y + z.h) + 18 * uiScale}
          fill={hoverZone === z.id ? 'var(--color-accent)' : 'var(--color-muted)'}
          fontSize={13 * uiScale}
        >
          <tspan fontWeight={count ? 600 : undefined} fill={count ? 'var(--color-fg)' : undefined}>{z.name}</tspan>
          {detail && fits(z.name + detail) && <tspan>{detail}</tspan>}
        </text>
      })}

      {p.mode === 'live' && Object.values(p.live).map(pos => (
        <LiveTagMarker key={pos.tag} pos={pos} name={p.tagNames?.[pos.tag] || pos.tag}
          stale={p.freshTags !== undefined && !p.freshTags.includes(pos.tag)} ping={!p.scrubbing}
          now={p.now ?? Date.now()} selected={pos.tag === p.selectedTag} tagIds={p.tagIds} onSelect={p.onSelect}
          map={{ x: X(pos.x), y: Y(pos.y), width: W, pixelWidth: width, scale: uiScale }} labelShift={labelShifts[pos.tag] ?? 0} />
      ))}

      {p.mode === 'replay' && p.replayMarker && (
        <g transform={`translate(${X(p.replayMarker.x)} ${Y(p.replayMarker.y)})`}>
          <g transform={`scale(${uiScale})`}>
          <circle className="tag-pulse" r={9} fill="none" stroke="var(--map-played)" strokeWidth={1.5} />
          <circle r={8} fill="var(--map-played)" stroke="var(--map-background)" strokeWidth={2} />
          </g>
        </g>
      )}
    </svg>
  )
}
