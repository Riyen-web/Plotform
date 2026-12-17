import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { study } from '../src/analysis.ts'
import { access } from '../src/metrics.ts'
import { optimize, defaultsFor } from '../src/optimize.ts'
import type { Plan } from '../src/plan.ts'

test('West Avenue reproduces all four public comparisons and the ₹18 lakh difference', () => {
  const example: Plan = JSON.parse(
    readFileSync(new URL('../examples/West-Avenue.json', import.meta.url), 'utf8'),
  )
  const request = { source: { ...example, items: [] }, start: true, w: 30, d: 40, fixedIds: [] }
  const result = optimize(request, { ...defaultsFor(request), gardens: 2, spaces: 10 })
  assert.equal(result.tested, 154)
  const rows = result.proposals.map(({ plan, kind }) => {
    assert.ok([...access(plan).values()].every((t) => t.ok))
    const s = study(plan)
    return [kind, s.vacant, s.empty, s.free, s.balance, s.parking]
  })
  assert.deepEqual(rows, [
    ['more', 16, 16800, 1560, 12728182, 10],
    ['park', 14, 16800, 360, 12638302, 10],
    ['parking', 14, 16800, 360, 12490642, 13],
    ['value', 15, 18000, 360, 14528182, 10],
  ])
  const saved = study(example)
  assert.equal(saved.balance, study(result.proposals[3].plan).balance)
  assert.equal(saved.balance - study(result.proposals[0].plan).balance, 1800000)
  assert.equal(saved.cost, 12471818)
  assert.equal(saved.sales, 27000000)
})
