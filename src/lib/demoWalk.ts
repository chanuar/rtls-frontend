import { FLOOR } from '../config'
import type { LivePosition } from '../types'

interface Point { x: number; y: number }
interface Spot extends Point { id: string; area: number; dwellS: [number, number] }
export interface DayWalk { times: number[]; samples: Omit<LivePosition, 'tag'>[] }

const Area = { salesFloor: 0, behindCounter: 1, rebotica: 2, oficina: 3, almacen: 4 } as const

const COUNTER_END = { x: 10.0, y: 5.3 }
const REBOTICA_DOOR = { x: 14.1, y: 3.2 }
const OFICINA_DOOR = { x: 19.2, y: 1.5 }
const ALMACEN_DOOR = { x: 22.2, y: 1.5 }
const PASSAGES_FROM_ENTRANCE: Point[] = [COUNTER_END, REBOTICA_DOOR, OFICINA_DOOR, ALMACEN_DOOR]
const PASSAGE_APPROACH_M = 0.45
const PASSAGE_SPREAD_M = 0.2
const SPOT_SPREAD_M = 0.2
const BEND_SPREAD_M = 0.35
const BEND_MIN_LEG_M = 2

const SPOTS: Spot[] = [
  { id: 'entrada', area: Area.salesFloor, x: 1.6, y: 2.8, dwellS: [10, 30] },
  { id: 'lineal-izq', area: Area.salesFloor, x: 4.8, y: 0.8, dwellS: [15, 60] },
  { id: 'lineal-dcha', area: Area.salesFloor, x: 7.0, y: 5.0, dwellS: [15, 60] },
  { id: 'mostrador-1', area: Area.behindCounter, x: 10.9, y: 1.6, dwellS: [45, 240] },
  { id: 'mostrador-2', area: Area.behindCounter, x: 10.9, y: 3.7, dwellS: [45, 240] },
  { id: 'cajonera', area: Area.behindCounter, x: 13.3, y: 0.8, dwellS: [10, 40] },
  { id: 'estanteria-rebotica', area: Area.rebotica, x: 16.3, y: 5.0, dwellS: [20, 90] },
  { id: 'mesa-rebotica', area: Area.rebotica, x: 17.9, y: 1.1, dwellS: [60, 300] },
  { id: 'escritorio', area: Area.oficina, x: 20.8, y: 4.6, dwellS: [120, 600] },
  { id: 'recepcion', area: Area.almacen, x: 23.6, y: 1.0, dwellS: [60, 240] },
  { id: 'estanteria-fondo', area: Area.almacen, x: 26.8, y: 3.4, dwellS: [30, 150] },
  { id: 'estanteria-almacen', area: Area.almacen, x: 25.0, y: 5.0, dwellS: [30, 120] },
]

const VISIT_WEIGHTS_BY_TAG: Record<string, Record<string, number>> = {
  T1: { 'entrada': 3, 'lineal-izq': 6, 'lineal-dcha': 6, 'mostrador-1': 26, 'mostrador-2': 26, 'cajonera': 10,
    'estanteria-rebotica': 8, 'mesa-rebotica': 3, 'escritorio': 2, 'recepcion': 4, 'estanteria-fondo': 3, 'estanteria-almacen': 3 },
  T2: { 'entrada': 1, 'lineal-izq': 2, 'lineal-dcha': 2, 'mostrador-1': 4, 'mostrador-2': 4, 'cajonera': 4,
    'estanteria-rebotica': 10, 'mesa-rebotica': 5, 'escritorio': 6, 'recepcion': 25, 'estanteria-fondo': 20, 'estanteria-almacen': 20 },
  T3: { 'entrada': 1, 'lineal-izq': 2, 'lineal-dcha': 2, 'mostrador-1': 6, 'mostrador-2': 6, 'cajonera': 8,
    'estanteria-rebotica': 22, 'mesa-rebotica': 28, 'escritorio': 12, 'recepcion': 5, 'estanteria-fondo': 3, 'estanteria-almacen': 3 },
}

const MOVING_SAMPLE_INTERVAL_S = 1
const STILL_SAMPLE_INTERVAL_S = 8
const WALK_SPEED_M_S: [number, number] = [0.95, 1.35]
const MOVING_UWB_NOISE_M = 0.05
const STILL_UWB_NOISE_M = 0.03
const DWELL_WANDER_M = 0.02
const DWELL_RADIUS_M = 0.08
const WALL_MARGIN_M = 0.2
const CACHE_DAYS = 24
const SHIFT_MIN: Record<string, [number, number]> = {
  T1: [7 * 60 + 55, 20 * 60 + 40],
  T2: [8 * 60 + 10, 21 * 60],
  T3: [8 * 60 + 25, 20 * 60 + 50],
}
const DEFAULT_SHIFT_MIN: [number, number] = [8 * 60, 21 * 60]

function atMinute(dayStart: Date, minute: number): number {
  const time = new Date(dayStart)
  time.setHours(0, minute, 0, 0)
  return time.getTime()
}

function visitWeights(tagId: string): number[] {
  const weights = VISIT_WEIGHTS_BY_TAG[tagId]
  return SPOTS.map(spot => weights?.[spot.id] ?? 1)
}

function seededRandom(key: string): () => number {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  let state = h >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gaussian(rand: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())
}

function pickSpot(rand: () => number, weights: number[], current: number): number {
  const total = weights.reduce((sum, w, i) => sum + (i === current ? 0 : w), 0)
  let r = rand() * total
  for (let i = 0; i < weights.length; i++) {
    if (i === current) continue
    r -= weights[i]
    if (r <= 0) return i
  }
  return current === 0 ? 1 : 0
}

function routeThroughPassages(from: Point, fromArea: number, to: Point, toArea: number, rand: () => number): Point[] {
  const points = [from]
  const step = Math.sign(toArea - fromArea)
  for (let area = fromArea; area !== toArea; area += step) {
    const door = PASSAGES_FROM_ENTRANCE[step > 0 ? area : area - 1]
    const y = door.y + Math.max(-2 * PASSAGE_SPREAD_M, Math.min(2 * PASSAGE_SPREAD_M, gaussian(rand) * PASSAGE_SPREAD_M))
    points.push({ x: door.x - PASSAGE_APPROACH_M * step, y }, { x: door.x + PASSAGE_APPROACH_M * step, y })
  }
  points.push(to)
  return chaikinSmooth(chaikinSmooth(bendLongLegs(points, rand)))
}

function bendLongLegs(points: Point[], rand: () => number): Point[] {
  const out = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length >= BEND_MIN_LEG_M) {
      const bend = gaussian(rand) * BEND_SPREAD_M
      const x = (a.x + b.x) / 2 - ((b.y - a.y) / length) * bend
      const [left, right] = roomBounds(a)
      const sameRoom = roomBounds(b)[0] === left
      out.push({ x: sameRoom ? Math.min(right - WALL_MARGIN_M, Math.max(left + WALL_MARGIN_M, x)) : x, y: (a.y + b.y) / 2 + ((b.x - a.x) / length) * bend })
    }
    out.push(b)
  }
  return out
}

const INTERIOR_WALLS_X = [REBOTICA_DOOR.x, OFICINA_DOOR.x, ALMACEN_DOOR.x]

function roomBounds(p: Point): [number, number] {
  const right = INTERIOR_WALLS_X.findIndex(x => p.x < x)
  return right === -1 ? [INTERIOR_WALLS_X[INTERIOR_WALLS_X.length - 1], FLOOR.depth] : [right ? INTERIOR_WALLS_X[right - 1] : 0, INTERIOR_WALLS_X[right]]
}

function chaikinSmooth(points: Point[]): Point[] {
  if (points.length < 3) return points
  const out = [points[0]]
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    if (i > 0) out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 })
    if (i < points.length - 2) out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 })
  }
  out.push(points[points.length - 1])
  return out
}

function pointAlong(points: Point[], cumulative: number[], distance: number): Point {
  let i = 1
  while (i < cumulative.length - 1 && cumulative[i] < distance) i++
  const span = cumulative[i] - cumulative[i - 1]
  const f = span > 0 ? (distance - cumulative[i - 1]) / span : 0
  return { x: points[i - 1].x + (points[i].x - points[i - 1].x) * f, y: points[i - 1].y + (points[i].y - points[i - 1].y) * f }
}

class WalkRecorder {
  readonly walk: DayWalk = { times: [], samples: [] }
  constructor(private readonly rand: () => number) {}

  record(timeMs: number, p: Point, area: number, noiseM: number): void {
    const rms = 0.05 + Math.abs(gaussian(this.rand)) * 0.05 + (area === Area.almacen ? 0.1 : 0)
    const anchors = area === Area.almacen && this.rand() < 0.3 ? 4 : area === Area.rebotica && this.rand() < 0.1 ? 5 : 6
    const x = Math.min(FLOOR.depth - WALL_MARGIN_M, Math.max(WALL_MARGIN_M, p.x + gaussian(this.rand) * noiseM))
    const y = Math.min(FLOOR.width - WALL_MARGIN_M, Math.max(WALL_MARGIN_M, p.y + gaussian(this.rand) * noiseM))
    this.walk.times.push(timeMs)
    this.walk.samples.push({ ts: new Date(timeMs).toISOString(), x: +x.toFixed(3), y: +y.toFixed(3), quality: +rms.toFixed(3), n_anchors: anchors })
  }
}

function generateDay(tagId: string, dayStart: Date): DayWalk {
  const rand = seededRandom(`${tagId}:${dayStart.toDateString()}`)
  const weights = visitWeights(tagId)
  const recorder = new WalkRecorder(rand)
  const [shiftStart, shiftEnd] = SHIFT_MIN[tagId] ?? DEFAULT_SHIFT_MIN
  const end = atMinute(dayStart, shiftEnd)
  let spot = 0
  let standing: Point = SPOTS[spot]
  let t = atMinute(dayStart, shiftStart)
  while (t < end) {
    const here = SPOTS[spot]
    const [minS, maxS] = here.dwellS
    const dwellSteps = Math.max(1, Math.round((minS + rand() * (maxS - minS)) / STILL_SAMPLE_INTERVAL_S))
    let offset: Point = { x: 0, y: 0 }
    for (let i = 0; i < dwellSteps && t < end; i++) {
      recorder.record(t, { x: standing.x + offset.x, y: standing.y + offset.y }, here.area, STILL_UWB_NOISE_M)
      offset = wander(offset, rand)
      t += STILL_SAMPLE_INTERVAL_S * 1000
    }
    const next = pickSpot(rand, weights, spot)
    const target = { x: SPOTS[next].x + gaussian(rand) * SPOT_SPREAD_M, y: SPOTS[next].y + gaussian(rand) * SPOT_SPREAD_M }
    const points = routeThroughPassages({ x: standing.x + offset.x, y: standing.y + offset.y }, here.area, target, SPOTS[next].area, rand)
    t = walkAlong(points, t, end, rand, recorder)
    spot = next
    standing = target
  }
  return recorder.walk
}

function walkAlong(points: Point[], startMs: number, endMs: number, rand: () => number, recorder: WalkRecorder): number {
  const cumulative = [0]
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y))
  const length = cumulative[cumulative.length - 1]
  const speed = WALK_SPEED_M_S[0] + rand() * (WALK_SPEED_M_S[1] - WALK_SPEED_M_S[0])
  const steps = Math.max(1, Math.ceil(length / speed / MOVING_SAMPLE_INTERVAL_S))
  let t = startMs
  for (let i = 1; i <= steps && t < endMs; i++) {
    const p = pointAlong(points, cumulative, (length * i) / steps)
    recorder.record(t, p, areaAt(p), MOVING_UWB_NOISE_M)
    t += MOVING_SAMPLE_INTERVAL_S * 1000
  }
  return t
}

function wander(offset: Point, rand: () => number): Point {
  const x = offset.x * 0.8 + gaussian(rand) * DWELL_WANDER_M
  const y = offset.y * 0.8 + gaussian(rand) * DWELL_WANDER_M
  const r = Math.hypot(x, y)
  return r > DWELL_RADIUS_M ? { x: (x / r) * DWELL_RADIUS_M, y: (y / r) * DWELL_RADIUS_M } : { x, y }
}

function areaAt(p: Point): number {
  const index = PASSAGES_FROM_ENTRANCE.findIndex(passage => p.x < passage.x)
  return index === -1 ? PASSAGES_FROM_ENTRANCE.length : index
}

export function startOfLocalDay(date: Date): Date {
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  return start
}

export function nextDay(dayStart: Date): Date {
  const next = new Date(dayStart)
  next.setDate(next.getDate() + 1)
  return next
}

const cache = new Map<string, DayWalk>()

export function demoDayWalk(tagId: string, dayStart: Date): DayWalk {
  const key = `${tagId}:${dayStart.getTime()}`
  const cached = cache.get(key)
  if (cached) return cached
  const walk = generateDay(tagId, dayStart)
  cache.set(key, walk)
  if (cache.size > CACHE_DAYS) cache.delete(cache.keys().next().value!)
  return walk
}

export function firstIndexAtOrAfter(times: number[], timeMs: number): number {
  let lo = 0
  let hi = times.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (times[mid] < timeMs) lo = mid + 1
    else hi = mid
  }
  return lo
}
