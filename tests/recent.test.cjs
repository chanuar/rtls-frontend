const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load.cjs')
const { zoneLane, positionsAt, trailUntil, appendRecent } = load('src/lib/recent.ts')

const plain = value => JSON.parse(JSON.stringify(value))
const sample = (seconds, x = 1, y = 1) => ({ ts: new Date(seconds * 1000).toISOString(), x, y, quality: 0.1, n_anchors: 4 })

test('lanes merge continuous samples and leave measurement gaps empty', () => {
  const samples = [sample(0), sample(5), sample(10), sample(1200), sample(1205)]
  const lane = zoneLane(samples, 0, 1_300_000)
  assert.deepEqual(plain(lane.map(s => [s.from, s.to])), [[0, 10000], [1200000, 1205000]])
})

test('lanes are clipped to the requested window', () => {
  const lane = zoneLane([sample(0), sample(5), sample(10)], 3000, 8000)
  assert.deepEqual(plain(lane.map(s => [s.from, s.to])), [[3000, 8000]])
})

test('past positions interpolate fresh tags and keep the last known spot after a gap', () => {
  const recent = { T1: [sample(0, 0), sample(4, 4)], T2: [sample(0, 2)], T3: [sample(100)] }
  const { positions, fresh } = positionsAt(recent, 2000)
  assert.equal(positions.T1.x, 2)
  assert.deepEqual(plain(fresh), ['T1', 'T2'])
  assert.equal(positions.T3, undefined)
  const later = positionsAt(recent, 60000)
  assert.deepEqual(plain(later.fresh), [])
  assert.equal(later.positions.T1.ts, sample(4).ts)
  assert.equal(later.positions.T1.x, 4)
})

test('trail keeps only the samples before the cursor within the trail length', () => {
  const samples = [sample(0), sample(30), sample(50), sample(70)]
  assert.deepEqual(plain(trailUntil(samples, 60000, 45000).map(s => s.ts)), [sample(30).ts, sample(50).ts])
})

test('live samples are appended in order and old ones leave the window', () => {
  const samples = [sample(0), sample(10)]
  assert.equal(appendRecent(samples, sample(10), 0), samples)
  assert.equal(appendRecent(samples, sample(5), 0), samples)
  assert.deepEqual(plain(appendRecent(samples, sample(20), 5000).map(s => s.ts)), [sample(10).ts, sample(20).ts])
})

test('lanes start a new segment where the zone changes', () => {
  const samples = [sample(0, 13), sample(5, 13.5), sample(10, 14.5), sample(15, 15), sample(20, 15.5)]
  assert.deepEqual(plain(zoneLane(samples, 0, 60000).map(s => [s.from, s.to, s.zone])), [
    [0, 5000, 'atencion'], [5000, 20000, 'rebotica'],
  ])
})
