const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load.cjs')
const { axisTicks } = load('src/components/RecentTimeline.tsx')

const end = new Date(2026, 11, 11, 17, 54, 30).getTime()
const start = end - 30 * 60 * 1000
const minutes = ticks => Array.from(ticks, t => new Date(t).getMinutes())

test('recent axis keeps every label clear of "ahora" at any width', () => {
  for (const width of [180, 260, 400, 1200]) {
    for (const t of axisTicks(start, end, width)) assert.ok((end - t) / (end - start) * width >= 56, `${width}px`)
  }
  assert.deepEqual(minutes(axisTicks(start, end, 1200)), [25, 30, 35, 40, 45, 50])
  assert.deepEqual(minutes(axisTicks(start, end, 260)), [30, 40])
})
