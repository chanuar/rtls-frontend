const { test } = require('node:test')
const assert = require('node:assert/strict')
const { load } = require('./load.cjs')
const { stackLabels } = load('src/components/FloorPlan.tsx')

test('labels of tags at the same spot are stacked inside the map', () => {
  const shift = stackLabels([{ tag: 'A', x: 100, y: 20 }, { tag: 'B', x: 100, y: 20 }, { tag: 'C', x: 600, y: 20 }], 1, 200)
  assert.equal(shift.C, 0)
  assert.equal(Math.abs(shift.A - shift.B), 26)
  for (const value of Object.values(shift)) assert.ok(20 + value >= 13 && 20 + value <= 187)
})
