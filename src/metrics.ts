import {
  area,
  corners,
  dist,
  frontage,
  overlaps,
  stats,
  footprint,
  fittedBox,
  type Item,
  type P,
  type Plan,
} from './plan.ts'
import { study, baseline } from './analysis.ts'
import polygon from 'polygon-clipping'
export const limits = { setback: 3, front: 10, far: 2, green: 10, parking: 1 }
export type Rules = typeof limits
export function goodRules(r: Rules) {
  return (
    Object.keys(limits).every(
      (k) =>
        Number.isFinite(r[k as keyof Rules]) &&
        r[k as keyof Rules] >= 0 &&
        r[k as keyof Rules] <= 100000,
    ) && r.green <= 100
  )
}
function cross([x, y]: P, [u, v]: P) {
  return x * v - y * u
}
function minus(a: P, b: P): P {
  return [a[0] - b[0], a[1] - b[1]]
}
function shared(poly: P[], path: P[]) {
  let best = 0
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length],
      l = dist(p, q),
      v = minus(q, p)
    for (let j = 0; j < path.length; j++) {
      const a = minus(path[j], p),
        b = minus(path[(j + 1) % path.length], p)
      if (Math.max(Math.abs(cross(a, v)), Math.abs(cross(b, v))) > l * 0.01) continue
      const t = (a[0] * v[0] + a[1] * v[1]) / l,
        s = (b[0] * v[0] + b[1] * v[1]) / l
      best = Math.max(best, Math.min(l, Math.max(t, s)) - Math.max(0, Math.min(t, s)))
    }
  }
  return best
}
// A road needs an edge on the parcel boundary or a path to such a road.
export function network(plan: Plan) {
  const roads = plan.items.filter((t) => t.k === 'road')
  const connected = roads.filter((t) => shared(corners(t), plan.land) > 0.01)
  const reached = new Set(connected)
  for (const r of connected)
    for (const other of roads) {
      if (!reached.has(other) && (overlaps(r, other) || shared(corners(r), corners(other)) > 0.01)) {
        reached.add(other)
        connected.push(other)
      }
    }
  return { roads, connected }
}
export function access(plan: Plan, r = plan.rules ?? limits) {
  const { roads, connected } = network(plan)
  const items = plan.items.filter((t) => ['house', 'plot', 'flats'].includes(t.k))
  const result = new Map<string, { ok: boolean; reason: string; front: number }>()
  for (const t of items) {
    const front = frontage(t, connected)
    const reason =
      front <= 0.01
        ? frontage(t, roads) > 0.01
          ? 'Isolated road'
          : 'No road'
        : front + 1e-6 < r.front
          ? 'Short frontage'
          : 'Connected'
    result.set(t.id, { front, reason, ok: reason === 'Connected' })
  }
  return result
}
export function envelope(t: Item, margin: number) {
  t = fittedBox(t)
  return Math.max(0, t.w - 2 * margin) * Math.max(0, t.d - 2 * margin)
}
export function parcels(plan: Plan) {
  // Stabilise coincident edges after rotations, without changing stored coordinates.
  const ring = (p: P[]) => p.map(([x, y]) => [+x.toFixed(6), +y.toFixed(6)] as P)
  if (plan.items.length > 1200) return null
  try {
    const free = polygon.difference([ring(plan.land)], ...plan.items.map((t) => [ring(corners(t))]))
    return free
      .map((p) => ({ polygon: p, area: area(p[0]) - p.slice(1).reduce((s, h) => s + area(h), 0) }))
      .filter((p) => p.area > 0.01)
      .sort((a, b) => b.area - a.area)
  } catch {
    return null
  }
}
export function calculate(plan: Plan, r = plan.rules ?? limits, a = plan.assumptions ?? baseline) {
  const s = study(plan, a),
    check = access(plan, r)
  const { connected, roads } = network(plan)
  const current = plan.items.filter((t) => ['house', 'flats'].includes(t.k))
  const lots = plan.items.filter((t) => t.k === 'plot')
  const footprints = current.reduce((sum, t) => sum + envelope(t, r.setback), 0)
  const gfa = current.reduce((sum, t) => sum + envelope(t, r.setback) * t.floors, 0)
  const demand = Math.ceil(r.parking * (s.houses + s.flats))
  const good = [...check.values()].filter((t) => t.ok).length
  const roadArea =
    s.infra - plan.items.filter((t) => t.k === 'parking').reduce((n, t) => n + footprint(t), 0)
  const largest = lots.reduce((n, t) => Math.max(n, footprint(t)), 0)
  const remaining = r.far * s.total - gfa
  const sizes = lots.map(footprint).sort((a, b) => a - b)
  const middle = Math.floor(sizes.length / 2)
  const median = sizes.length ? (sizes[middle] + sizes[Math.floor((sizes.length - 1) / 2)]) / 2 : 0
  const mean = lots.length ? s.empty / lots.length : 0
  return {
    s,
    check,
    good,
    footprints,
    gfa,
    remaining,
    demand,
    roadArea,
    largest,
    mean,
    median,
    min: sizes[0] ?? 0,
    spread: lots.length
      ? Math.sqrt(sizes.reduce((sum, n) => sum + (n - mean) ** 2, 0) / lots.length)
      : 0,
    greenDelta: s.green - (r.green / 100) * s.total,
    ratio: gfa / s.total,
    housesPerAcre: ((s.houses + s.flats) * 43560) / s.total,
    roadLength: roads.reduce((s, t) => s + Math.max(t.d, t.w), 0),
    isolated: roads.length - connected.length,
    tooSmall: plan.items.filter((t) => check.has(t.id) && !envelope(t, r.setback)).length,
    linkedArea: lots.filter((t) => check.get(t.id)?.ok).reduce((s, t) => s + footprint(t), 0),
    disconnectedValue:
      lots.filter((t) => !check.get(t.id)?.ok).reduce((s, t) => s + footprint(t), 0) * a.plotRate,
    returnOnCost: s.cost ? s.balance / s.cost : null,
    margin: s.sales ? s.balance / s.sales : null,
    maxLand: s.balance + a.landCost,
    breakEven: s.empty
      ? Math.max(0, s.cost - (a.houseRate * s.houses + a.flatRate * s.flats)) / s.empty
      : null,
  }
}
export function compareRow(plan: Plan, items: Item[]) {
  const next = { ...plan, items: [...plan.items, ...items] }
  const check = access(next)
  const s = stats(next)
  const served = items.filter((t) => check.get(t.id)?.ok).length
  return { items, served, free: s.free, count: items.length }
}
