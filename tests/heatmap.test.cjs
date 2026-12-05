const { test } = require('node:test')
const assert = require('node:assert/strict')
const { maxHeatCount } = require('./load.cjs').load('src/lib/heatmap.ts')

test('heatmap scale handles absent, empty and large sets of cells without changing counts', () => {
  assert.equal(maxHeatCount(null), 0)
  assert.equal(maxHeatCount({ cell: 0.5, bins: [] }), 0)
  const bins = Array.from({ length: 150000 }, (_, i) => ({ cx: i, cy: 0, count: i + 1 }))
  assert.equal(maxHeatCount({ cell: 0.5, bins }), 150000)
  assert.equal(bins[0].count, 1)
  assert.equal(maxHeatCount({ cell: 0.5, bins: [bins[0]] }), 1)
})

test('heatmap colour scale and outline keep counts and occupied cells exact', () => {
  const { sqrtHeatFraction, heatOutlineSegments } = require('./load.cjs').load('src/lib/heatmap.ts')
  assert.equal(sqrtHeatFraction(0, 0), 0)
  assert.equal(sqrtHeatFraction(25, 100), 0.5)
  assert.equal(sqrtHeatFraction(100, 100), 1)
  assert.equal(heatOutlineSegments([{ cx: 0, cy: 0, count: 1 }]).length, 4)
  assert.equal(heatOutlineSegments([{ cx: 0, cy: 0, count: 1 }, { cx: 1, cy: 0, count: 9 }]).length, 6)
})
