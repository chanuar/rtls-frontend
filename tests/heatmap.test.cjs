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

test('heatmap colour scale keeps counts exact and fades the lowest cells', () => {
  const { heatAlpha, heatColor } = require('./load.cjs').load('src/lib/heatmap.ts')
  assert.equal(heatAlpha(0, 0), 0)
  assert.ok(heatAlpha(9, 1021) < 0.05)
  assert.ok(heatAlpha(200, 1021) > 0.5)
  assert.ok(heatAlpha(12, 25) > heatAlpha(3, 25))
  assert.equal(heatAlpha(100, 100), 1)
  assert.match(heatColor(0), /transparent/)
  assert.ok(heatColor(1).includes('var(--heat-high) 100%'))
})
