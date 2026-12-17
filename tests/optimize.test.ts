import test from 'node:test'
import assert from 'node:assert/strict'
import { create, stats, valid, turn, frontage, fourCorners, type Plan } from '../src/plan.ts'
import { access, network, limits } from '../src/metrics.ts'
import { study, baseline } from '../src/analysis.ts'
import { defaultsFor, optimize, type Request, type Options } from '../src/optimize.ts'

function site(): Plan {
  return {
    name: 'Pine',
    land: [
      [0, 0],
      [180, 0],
      [180, 190],
      [0, 190],
    ],
    items: [create('road', 90, 95, 180, 20)],
    assumptions: {
      ...baseline,
      currency: 'INR',
      plotRate: 1500,
      civil: 250,
      garden: 110,
      landCost: 12000000,
      other: 1200000,
      contingency: 10,
    },
  }
}
function solve(source: Plan, opts: Partial<Options> = {}, fixedIds: string[] = []) {
  const req: Request = { source, w: 30, d: 40, fixedIds }
  const old = structuredClone(source)
  const result = optimize(req, { ...defaultsFor(req), ...opts })
  assert.deepEqual(source, old)
  for (const { plan, small, extra, free } of result.proposals) {
    assert.ok([...access(plan).values()].every((c) => c.ok))
    assert.equal(plan.items.length, new Set(plan.items.map((t) => t.id)).size)
    assert.ok(plan.items.every((t) => valid(t, plan)))
    assert.ok(Math.abs(stats(plan).free - free) < 0.001)
    const roads = network(plan).connected
    if (extra) assert.ok(frontage(extra, roads) > 0.01)
    const row = plan.items.filter((t) => small.includes(t.id))
    if (row.length) {
      assert.ok(roads.some((t) => row.every((lot) => frontage(lot, [t]) >= 10)))
      assert.ok(row.every((t) => t.w === 24 && t.d === 30))
      assert.ok(row.length < plan.items.filter((t) => t.k === 'plot').length)
      const points = row.map((t) => turn([t.x, t.z], -row[0].a))
      assert.ok([0, 1].some((i) => points.every((p) => Math.abs(p[i] - points[0][i]) < 1e-5)))
    }
  }
  return result.proposals
}
test('Search compares one added road, a single compact row, shared amenities and the best profit', () => {
  const p = site()
  const proposals = solve(p)
  assert.ok(proposals.length >= 4 && proposals.length <= 5)
  const [more, garden, parking] = proposals
  assert.equal(more.standard, 18)
  assert.equal(more.small.length, 6)
  assert.ok(proposals.every((p) => network(p.plan).roads.length <= 2))
  assert.equal(network(more.plan).roads.length, 2)
  assert.equal(garden.extra?.k, 'park')
  assert.equal(garden.free, 0)
  assert.equal(parking.extra?.k, 'parking')
  assert.ok(study(parking.plan).parking >= 3)
  const profit = proposals.find((p) => p.kind === 'value')!
  assert.ok(study(profit.plan).balance > study(more.plan).balance)
  assert.equal(study(profit.plan).balance, 24300000)
})
test('No implicit resizing, moving protected plots or editing kept roads', () => {
  const p = site()
  const lot = create('plot', 15, 65, 30, 40)
  const corner = fourCorners(create('plot', 0, 0), [
    [33, 85],
    [65, 85],
    [62, 45],
    [30, 45],
  ])
  const home = create('house', 90, 125, 30, 40)
  p.items.push(lot, corner, home)
  const proposals = solve(p, { roads: 'keep', compact: false }, [lot.id])
  assert.ok(proposals.length)
  for (const proposal of proposals) {
    assert.equal(proposal.small.length, 0)
    for (const original of p.items)
      assert.deepEqual(
        proposal.plan.items.find((t) => t.id === original.id),
        original,
      )
    assert.ok(
      proposal.plan.items
        .filter((t) => t.k === 'plot' && !t.shape)
        .every((t) => t.w === 30 && t.d === 40),
    )
  }
})
test('Reject isolated roads, unserved fixed residences and frontage violations', () => {
  const p = site()
  p.items[0].w = 100
  assert.equal(solve(p, { roads: 'keep' }).length, 0)
  p.items.push(create('flats', 25, 25, 40, 40))
  assert.equal(solve(p, { roads: 'keep' }).length, 0)
  p.items = []
  p.rules = { ...limits, front: 42 }
  assert.equal(solve(p).length, 0)
  assert.throws(() => solve(p, { cw: 40, cd: 30 }), /compact/)
})
test('Road corridors respect oblique boundaries and concave cuts', () => {
  const p = site()
  p.items = []
  p.land = [
    [0, 0],
    [180, 0],
    [184, 100],
    [125, 100],
    [125, 190],
    [0, 190],
  ]
  p.land = p.land.map((q) => turn(q, 0.23))
  assert.ok(solve(p).length >= 2)
})

test('New site reserves the requested amenities, relaxing access only when explicitly chosen', () => {
  const source = site()
  source.items = []
  const req = { source, w: 30, d: 40, fixedIds: [], start: true }
  const opt = { ...defaultsFor(req), gardens: 2, spaces: 8 }
  for (const frontage of [true, false]) {
    const { proposals } = optimize(req, { ...opt, frontage })
    assert.ok(proposals.length >= 4)
    assert.equal(
      proposals.some((p) => p.kind === 'relaxed'),
      !frontage,
    )
    for (const { plan, kind } of proposals) {
      assert.ok(plan.items.filter((t) => t.k === 'park').length >= 2)
      assert.ok(study(plan).parking >= 8)
      assert.equal(
        [...access(plan).values()].every((t) => t.ok),
        kind !== 'relaxed',
      )
      assert.ok(plan.items.every((t) => valid(t, plan)))
    }
  }
  assert.throws(() => optimize(req, { ...opt, spaces: 400 }), /exceed/)
})
