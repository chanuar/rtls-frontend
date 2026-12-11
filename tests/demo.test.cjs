const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load.cjs')
const { demoTrajectory, demoHeatmap } = load('src/lib/demo.ts')
const { analyzeTrajectory, isContinuous, MAX_GAP_S } = load('src/lib/trajectory.ts')

const hour = (tag, h) => demoTrajectory(tag, new Date(2026, 10, 19, h), new Date(2026, 10, 19, h + 1))

test('demo history is deterministic, continuous at walking speed and keeps one signal gap', () => {
  const samples = hour('T1', 12)
  assert.deepEqual(samples, hour('T1', 12))
  const breaks = samples.slice(1).filter((s, i) => !isContinuous(samples[i], s))
  assert.equal(breaks.length, 1)
  for (let i = 1; i < samples.length; i++) {
    const dt = (Date.parse(samples[i].ts) - Date.parse(samples[i - 1].ts)) / 1000
    if (dt > MAX_GAP_S) continue
    assert.ok(Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y) / dt < 2, `speed at ${samples[i].ts}`)
  }
  const gap = hour('T3', 12)
  assert.ok(gap.slice(1).some((s, i) => Date.parse(s.ts) - Date.parse(gap[i].ts) >= 20 * 60 * 1000))
})

test('demo walks cross interior walls only through doors and visit several rooms', () => {
  const walls = [{ x: 14.1, y: 3.2 }, { x: 19.2, y: 1.5 }, { x: 22.2, y: 1.5 }]
  for (const tag of ['T1', 'T2', 'T3']) {
    const samples = hour(tag, 12)
    for (let i = 1; i < samples.length; i++) {
      const [a, b] = [samples[i - 1], samples[i]]
      if (!isContinuous(a, b)) continue
      for (const wall of walls) {
        if ((a.x - wall.x) * (b.x - wall.x) >= 0) continue
        const y = a.y + (b.y - a.y) * (wall.x - a.x) / (b.x - a.x)
        assert.ok(Math.abs(y - wall.y) < 1, `${tag} crosses x=${wall.x} at y=${y.toFixed(2)}`)
      }
    }
    assert.ok(analyzeTrajectory(samples).perZoneS.length >= 3, `${tag} visits several rooms`)
  }
})

test('demo heatmap concentrates samples where people stop', () => {
  const counts = demoHeatmap(hour('T1', 12), 0.5).map(b => b.count).sort((a, b) => a - b)
  assert.ok(counts[counts.length - 1] >= 10 * counts[counts.length >> 1])
})

test('live demo emits each tag once per new sample and never from the future', () => {
  let tick
  const emitted = []
  const now = new Date(2026, 10, 19, 12, 30).getTime()
  const RealDate = Date
  const FixedDate = class extends RealDate { constructor(...args) { super(...(args.length ? args : [now])) } static now() { return now } }
  const live = load('src/lib/demo.ts', {}, { window: { setInterval: fn => { tick = fn; return 1 }, clearInterval() {} }, Date: FixedDate }, new Map())
  const stop = live.startDemoLive(p => emitted.push(p))
  tick()
  tick()
  stop()
  assert.deepEqual(emitted.map(p => p.tag), ['T1', 'T2', 'T3'])
  assert.ok(emitted.every(p => Date.parse(p.ts) <= now && now - Date.parse(p.ts) <= 10000))
})

test('demo signal gaps depend on the time of day, not on the requested window', () => {
  const day = (h, m) => new Date(2026, 10, 19, h, m).getTime()
  const window = (from, to) => demoTrajectory('T3', new Date(from), new Date(to)).map(s => s.ts)
  const inside = s => Date.parse(s) >= day(12, 20) && Date.parse(s) <= day(12, 50)
  assert.deepEqual(window(day(12, 20), day(12, 50)), window(day(9, 0), day(16, 0)).filter(inside))
  assert.ok(window(day(12, 40), day(12, 50)).length > 0)
})
