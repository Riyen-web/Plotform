import test from 'node:test'
import assert from 'node:assert/strict'
import {
  area,
  create,
  corners,
  dist,
  project,
  resizeCorner,
  rotateBy,
  nudgeAngle,
  fittedBox,
  footprint,
  contained,
  overlaps,
  fourCorners,
  stats,
  turn,
  valid,
  type Plan,
  type P,
} from '../src/plan.ts'
import { defaults, units, solveDepth } from '../src/units.ts'
import { access, limits, parcels, calculate } from '../src/metrics.ts'
import { exportGeo, parseSurvey } from '../src/geo.ts'
import { fitEnds, magnetPoint, segment, suggestions, targets, roadSides } from '../src/roads.ts'
import { solve } from '../src/solve.ts'
const close = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-5, x + ' differs from ' + y)
const site = (): Plan => ({
  name: 'Plot',
  land: [
    [0, 0],
    [200, 0],
    [200, 120],
    [0, 120],
  ],
  items: [],
})
const road = () => create('road', 0, 0, 60, 20)
test('Four clicks and four independent corner moves retain all three untouched points', () => {
  const points: P[] = [
    [3, 6],
    [89, 17],
    [108, 100],
    [16, 91],
  ]
  let t = fourCorners(create('house', 0, 0), points, 0.32)
  for (let i = 0; i < 4; i++) {
    const p = corners(t)
    const q: P = [p[i][0] + 3, p[i][1] - 2]
    t = resizeCorner(t, i, q)
    corners(t).forEach((v, j) => close(dist(v, i === j ? q : p[j]), 0))
    assert.ok(valid(t, site()))
    assert.ok(contained(fittedBox(t), corners(t)))
  }
  const p = site()
  p.items.push(t)
  close(stats(p).plots, area(corners(t)))
  close(stats(p).free, 24000 - footprint(t))
})
test('An inch nudge is measured at the furthest corner and preserves the pinned corner and area', () => {
  const t = fourCorners(create('house', 0, 0), [
    [0, 0],
    [66, 9],
    [82, 76],
    [12, 88],
  ])
  for (const n of [-2, -1, 1, 2])
    for (const pin of [-1, 0, 1, 2, 3]) {
      const other = rotateBy(t, nudgeAngle(t, n / 12, pin), pin)
      const deltas = corners(t).map((v, i) => dist(v, corners(other)[i]))
      close(footprint(t), footprint(other))
      close(Math.max(...deltas) * 12, Math.abs(n))
      if (pin >= 0) close(deltas[pin], 0)
    }
})
test('Custom sites use polygon area and collision checks even on concave or shared boundaries', () => {
  const p = site()
  const t = fourCorners(create('plot', 0, 0), [
    [0, 0],
    [100, 0],
    [30, 35],
    [0, 100],
  ])
  assert.ok(valid(t, p))
  close(footprint(t), 3250)
  assert.ok(!overlaps(t, create('house', 72, 70, 22, 22)))
  assert.ok(overlaps(t, create('house', 16, 18, 12, 12)))
  assert.ok(
    !valid(
      fourCorners(t, [
        [0, 0],
        [90, 90],
        [0, 100],
        [100, 10],
      ]),
      p,
    ),
  )
  const right = fourCorners(t, [
    [100, 0],
    [200, 0],
    [200, 100],
    [100, 100],
  ])
  assert.ok(!overlaps(t, right))
  p.items.push(t, right)
  const m = calculate(p)
  close(m.s.empty, 13250)
  close(m.median, 6625)
})
test('150 vaar with 30 ft frontage gives 45 ft depth. Custom conversions preserve geometry', () => {
  const u = units({ ...defaults, area: 'vaar' })
  close(solveDepth(150, 30, u.A), 45)
  assert.equal(u.space(1350), '150 vaar')
  assert.equal(units({ ...defaults, local: true, custom: 'Local', factor: 450 }).area(1350), '3')
  close(units({ ...defaults, length: 'm' }).L * 0.3048, 1)
})
test('An empty parcel has one unused region. A placed road creates two exact regions', () => {
  const p = site()
  close(parcels(p)![0].area, 24000)
  const g = suggestions(p, road())
  assert.equal(p.items.length, 0)
  assert.equal(g.length, 2)
  close(g[0].road.w, 120)
  for (const v of g[0].sides) close(v, 10800)
  close(g[1].road.w, 200)
  p.items.push(g[0].road)
  const pieces = parcels(p)!
  assert.equal(pieces.length, 2)
  pieces.forEach((r) => close(r.area, 10800))
  assert.equal(suggestions(p, road()).length, 1)
})
test('Split actual irregular land, rotated land and reversed winding. Exclude the proposed strip once', () => {
  for (const land of [
    [
      [0, 0],
      [448, -74],
      [522, 653],
      [66, 710],
    ],
    [
      [0, 0],
      [200, 0],
      [90, 150],
      [0, 150],
    ],
    [
      [0, 0],
      [150, 0],
      [150, 60],
      [110, 60],
      [110, 110],
      [0, 110],
    ],
  ] as P[][]) {
    for (const poly of [land, land.map((p) => turn(p, 0.64)).reverse()]) {
      const p = { ...site(), land: poly }
      const guides = suggestions(p, road())
      assert.ok(guides.length)
      for (const g of guides) {
        assert.ok(valid(g.road, p))
        close(g.sides[0], g.sides[1])
        close(g.sides[0] + g.sides[1] + g.road.w * g.road.d, area(poly))
      }
    }
  }
})
test('No blocked or oversize equal split is offered', () => {
  const p = site()
  assert.equal(suggestions(p, { ...road(), d: 250 }).length, 0)
  p.items.push(create('house', 100, 60, 20, 20))
  assert.equal(suggestions(p, road()).length, 0)
})
test('Corner to corner stays inside and offset road shows unequal sides', () => {
  const p = site()
  const edge = fitEnds(segment(road(), [0, 0], [200, 0]), p.land)
  assert.ok(valid(edge, p))
  close(edge.z, 10)
  const diagonal = fitEnds(segment(road(), [0, 0], [200, 120]), p.land)
  assert.ok(valid(diagonal, p))
  const sides = roadSides(p.land, segment(road(), [0, 30], [200, 30]))
  close(sides[0], 4000)
  close(sides[1], 16000)
})
test('Screen-distance road magnets attract corners, midpoints, centres, split lines and axes', () => {
  const p = site(),
    g = suggestions(p, road())[0]
  const pick = (v: P, anchor?: P) => magnetPoint(v, targets(p), g, anchor, (x) => x, 10)
  assert.equal(pick([2, 3])?.label, 'Corner')
  assert.equal(pick([198, 59])?.label, 'Midpoint')
  assert.equal(pick([99, 60])?.label, 'Site centre')
  assert.equal(pick([102, 19])?.label, '50 / 50 axis')
  assert.equal(pick([102, 4])?.label, 'Equal split')
  assert.equal(pick([23, 42], [60, 40])?.label, 'Horizontal')
  assert.equal(pick([30, 34]), undefined)
})
test('Road route requires a shared edge, not touching corners', () => {
  const p = site(),
    lot = create('plot', 80, 30, 20, 40)
  p.items.push(lot, create('road', 90, 60, 60, 20), create('road', 30, 40, 60, 20))
  assert.equal(access(p).get(lot.id)?.reason, 'Isolated road')
  p.items[2].z = 60
  assert.equal(access(p).get(lot.id)?.ok, true)
  assert.equal(access(p, { ...limits, front: 21 }).get(lot.id)?.reason, 'Short frontage')
  close(calculate(p).linkedArea, 800)
})
test('Rotated resize preserves opposite corner and survey GeoJSON reopens correctly', () => {
  const o = create('plot', 54, 42, 33, 20, 0.77),
    q = resizeCorner(o, 1, [94, 36])
  close(dist(corners(o)[3], corners(q)[3]), 0)
  const geo = parseSurvey('latitude,longitude\n23,72\n23,72.001\n22.999,72.001\n22.999,72')
  const land = project(geo)
  const output = exportGeo({ ...site(), geo, land, items: [o] })
  close(area(project(parseSurvey(JSON.stringify(output)))), area(land))
  assert.throws(() => parseSurvey('{"type":"Polygon","coordinates":[[],[]]}'))
})
test('Layout with no manually placed roads has zero access and never inserts roads', () => {
  const job = {
    base: site(),
    w: 20,
    d: 30,
    mode: 'Best fit' as const,
    connected: false,
    roadOnly: false,
  }
  const result = solve(job)
  assert.equal(result.count, 40)
  assert.equal(result.served, 0)
  assert.ok(result.items.every((t) => t.k === 'plot'))
  assert.throws(() => solve({ ...job, connected: true }))
})
