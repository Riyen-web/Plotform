import test from 'node:test'
import assert from 'node:assert/strict'
import {
  area,
  contained,
  corners,
  create,
  dist,
  frontage,
  pack,
  project,
  sample,
  simple,
  snap,
  stats,
  turn,
  valid,
  type Plan,
  type P,
} from '../src/plan.ts'
import { baseline, study, dxf } from '../src/analysis.ts'
const blank = (w = 120, d = 100): Plan => ({
  land: [
    [0, 0],
    [w, 0],
    [w, d],
    [0, d],
  ],
  name: 'Example',
  items: [],
})
const approx = (n: number, t: number) => assert.ok(Math.abs(n - t) < 1e-5, n + ' differs from ' + t)
test('Reject self-crossing, duplicate and collapsed edges', () => {
  assert.equal(
    simple([
      [0, 0],
      [100, 100],
      [0, 60],
      [110, 0],
    ]),
    false,
  )
  assert.equal(
    simple([
      [1, 1],
      [2, 1],
      [3, 1],
    ]),
    false,
  )
  assert.equal(
    simple([
      [0, 0],
      [1, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]),
    false,
  )
  assert.equal(simple(sample().land), true)
})
test('A narrow notch excludes a plot even with all four corners on land', () => {
  const land: P[] = [
    [0, 0],
    [100, 0],
    [100, 100],
    [52, 100],
    [52, 45],
    [50, 45],
    [50, 100],
    [0, 100],
  ]
  assert.ok(simple(land))
  assert.equal(contained(create('plot', 50, 50, 90, 60), land), false)
  assert.ok(contained(create('plot', 25, 50, 50, 100), land))
})
test('An exact-fit non-square rectangle accepts a full grid', () => {
  const task = blank(120, 80)
  assert.equal(pack(task, 30, 40, 'Width first').length, 8)
  assert.equal(pack(task, 30, 40, 'Depth first').length, 6)
  assert.equal(pack(task, 30, 40, 'Best fit').length, 8)
  assert.throws(() => pack(task, 0, 5, 'Best fit'))
})
test('Road frontage only accepts edges and preserves both sides', () => {
  const p = blank(),
    r = create('road', 60, 50, 120, 20)
  p.items.push(r)
  const plots = pack(p, 30, 40, 'Best fit', true)
  assert.equal(plots.length, 8)
  for (const o of plots) approx(frontage(o, [r]), 30)
  assert.equal(frontage(create('plot', 135, 20, 30, 40), [r]), 0)
  approx(stats({ ...p, items: [r, ...plots] }).free, 0)
})
test('Road intersections count once, gardens and parking count separately', () => {
  const p = sample(),
    s = stats(p)
  assert.equal(s.total, 45360)
  approx(s.infra, 252 * 24 + 180 * 24 - 24 ** 2 + 36 * 60)
  approx(s.green, 4800)
  approx(s.free, 5808)
  assert.ok(p.items.every((o) => valid(o, p)))
})
test('Rotated parcels and road crossings respect the boundary and area', () => {
  for (const a of [0.2, -0.45, 1.25]) {
    const plan = blank(120, 80)
    plan.land = plan.land.map((p) => turn(p, a))
    const plots = pack(plan, 30, 40, 'Best fit')
    assert.equal(plots.length, 8)
    assert.ok(plots.every((o) => valid(o, { ...plan, items: plots })))
  }
})
test('A near corner snaps while a distant plot stays put', () => {
  const p = blank(),
    t = create('plot', 16, 21, 30, 40)
  assert.deepEqual(corners(snap(t, p, 2))[0], [0, 0])
  assert.deepEqual(snap(t, p, 0.4), t)
})
test('Projection uses feet, east and south positive', () => {
  const p = project([
    [0, 0],
    [0, 0.001],
    [-0.001, 0.001],
  ])
  assert.ok(dist(p[0], p[1]) > 364 && dist(p[0], p[1]) < 365)
  assert.ok(p[2][1] > 0 && p[1][0] > 0)
})
test('Mixed dimensions stay separate and never occupy a fixed object', () => {
  const p = blank(238, 170)
  p.items = [
    create('plot', 20, 15, 40, 30),
    create('park', 130, 130, 50, 35, 0.28),
    create('road', 119, 65, 238, 24),
  ]
  for (const w of [15, 28, 30, 42]) {
    const items = [...p.items, ...pack(p, w, 37, 'Best fit')]
    assert.ok(items.every((t) => valid(t, { ...p, items })))
  }
})
test('Estimate uses vacant area, actual floors and separate unit rates', () => {
  const p = sample()
  const s = study(p, {
    ...baseline,
    units: 3,
    houseRate: 200,
    flatRate: 100,
    plotRate: 10,
    houseCost: 10,
    flatCost: 20,
    other: 60,
    contingency: 10,
    landCost: 1000,
  })
  assert.equal(s.flats, 15)
  assert.equal(s.houses, 4)
  assert.equal(s.vacant, 10)
  approx(s.sales, 122300)
  approx(s.cost, 1440)
  assert.equal(s.parking, 6)
  assert.ok(dxf(p).endsWith('0\r\nEOF\r\n'))
})
test('Generation on irregular parcels has no overlap or area deficit', () => {
  const p: Plan = {
    name: 'Example',
    land: [
      [0, 0],
      [170, 5],
      [185, 123],
      [72, 147],
      [71, 86],
      [10, 70],
    ],
    items: [],
  }
  p.items = pack(p, 23, 17, 'Best fit')
  assert.ok(p.items.length > 20)
  assert.ok(p.items.every((o) => valid(o, p)))
  approx(p.items.length * 23 * 17 + stats(p).free, area(p.land))
})
