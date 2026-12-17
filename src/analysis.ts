import { frontage, stats, corners, footprint, fittedBox, type Plan, type P, dist, ft } from './plan.ts'
export const baseline = {
  currency: 'USD',
  client: '',
  preparedBy: '',
  units: 4,
  landCost: 0,
  civil: 0,
  garden: 0,
  houseCost: 0,
  flatCost: 0,
  other: 0,
  plotRate: 0,
  houseRate: 0,
  flatRate: 0,
  contingency: 0,
}
export type Assumptions = typeof baseline
export function isAssumptions(value: Assumptions) {
  return (
    ['USD', 'INR', 'EUR', 'GBP', 'AED', 'CAD', 'AUD'].includes(value.currency) &&
    Object.entries(baseline).every(([k, v]) => {
      const t = value[k as keyof Assumptions]
      return typeof v === 'string'
        ? typeof t === 'string' && t.length <= 120
        : typeof t === 'number' && Number.isFinite(t) && t >= 0 && t < 1e14
    }) &&
    value.units >= 1 &&
    Number.isInteger(value.units) &&
    value.contingency <= 100
  )
}
export { frontage } from './plan.ts'
export function study(plan: Plan, a = plan.assumptions ?? baseline) {
  const s = stats(plan),
    items = plan.items
  const plots = items.filter((t) => t.k === 'plot'),
    roads = items.filter((t) => t.k === 'road')
  const empty = plots.reduce((sum, t) => sum + footprint(t), 0)
  const houses = items.filter((t) => t.k === 'house').length
  const flats = items.reduce((sum, t) => sum + (t.k === 'flats' ? t.floors * a.units : 0), 0)
  const costBase =
    s.infra * a.civil + s.green * a.garden + houses * a.houseCost + flats * a.flatCost + a.other
  const cost = a.landCost + costBase * (1 + a.contingency / 100)
  const sales = empty * a.plotRate + houses * a.houseRate + flats * a.flatRate
  const missed = items.filter(
    (t) => ['plot', 'house', 'flats'].includes(t.k) && frontage(t, roads) < 0.01,
  )
  const parking = items
    .filter((t) => t.k === 'parking')
    .map(fittedBox)
    .reduce((n, t) => n + (t.w >= 34 ? Math.floor(t.d / 9) : 0), 0)
  return {
    ...s,
    empty,
    vacant: plots.length,
    houses,
    flats,
    parking,
    cost,
    sales,
    balance: sales - cost,
    missed,
    perimeter: plan.land.reduce((s, p, i) => s + dist(p, plan.land[(i + 1) % plan.land.length]), 0),
  }
}
export function dxf(plan: Plan) {
  const lines: (string | number)[] = [
    0,
    'SECTION',
    2,
    'HEADER',
    9,
    '$ACADVER',
    1,
    'AC1009',
    9,
    '$INSUNITS',
    70,
    2,
    0,
    'ENDSEC',
    0,
    'SECTION',
    2,
    'ENTITIES',
  ]
  function polygon(p: P[], name: string, color: number) {
    p.forEach(([x, y], i) => {
      const [u, v] = p[(i + 1) % p.length]
      lines.push(0, 'LINE', 8, name, 62, color, 10, x, 20, -y, 30, 0, 11, u, 21, -v, 31, 0)
    })
  }
  polygon(plan.land, 'SITE_FT', 7)
  let plotNumber = 0
  plan.items.forEach((o, i) => {
    polygon(
      corners(o),
      o.k.toUpperCase(),
      { plot: 5, road: 8, parking: 9, park: 3, house: 1, flats: 6 }[o.k],
    )
    lines.push(
      0,
      'TEXT',
      8,
      'LABELS',
      10,
      o.x,
      20,
      -o.z,
      30,
      0,
      40,
      Math.min(o.d, o.w) * 0.05,
      1,
      (o.k === 'plot' ? 'P' + String(++plotNumber).padStart(2, '0') : i + 1) +
        ' ' +
        o.k +
        ' ' +
        (o.shape ? ft(footprint(o)) + ' sq ft' : ft(o.w) + ' x ' + ft(o.d) + ' ft'),
      50,
      (-o.a * 180) / Math.PI,
      72,
      1,
      11,
      o.x,
      21,
      -o.z,
      31,
      0,
    )
  })
  lines.push(0, 'ENDSEC', 0, 'EOF', '')
  return lines.join('\r\n')
}
