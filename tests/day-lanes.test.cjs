const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load.cjs')
const { ticksFor } = load('src/components/DayLanes.tsx')

test('day lane ticks fall on local whole hours and widen the step for long periods', () => {
  const day = ticksFor(new Date(2026, 11, 10, 8, 20).getTime(), new Date(2026, 11, 10, 21, 0).getTime())
  assert.equal(day.multiDay, false)
  assert.deepEqual(Array.from(day.ticks, t => new Date(t).getHours()), [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21])
  assert.ok(day.ticks.every(t => new Date(t).getMinutes() === 0))

  const days = ticksFor(new Date(2026, 11, 7).getTime(), new Date(2026, 11, 10).getTime())
  assert.equal(days.multiDay, true)
  assert.equal(days.ticks.length, 13)
  assert.deepEqual([...new Set(days.ticks.map(t => new Date(t).getHours()))], [0, 6, 12, 18])
})
