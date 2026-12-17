import {
  area,
  bounds,
  contained,
  corners,
  dist,
  inside,
  overlaps,
  turn,
  valid,
  type Item,
  type P,
  type Plan,
} from './plan.ts'

// Signed shoelace contributions from the half-plane z <= cut. Even if the
// clipped region is disconnected, coincident artificial edges cancel out.
function below(p: P[], cut: number) {
  const result: P[] = []
  p.forEach(([x, z], i) => {
    const [u, v] = p[(i + 1) % p.length]
    if (z <= cut) result.push([x, z])
    if (z <= cut !== v <= cut) result.push([x + ((u - x) * (cut - z)) / (v - z), cut])
  })
  return area(result)
}
export function roadSides(land: P[], t: Item) {
  const local = land.map(([x, z]) => turn([x - t.x, z - t.z], -t.a))
  const gross = area(land),
    left = below(local, 0),
    half = (t.w * t.d) / 2
  return [Math.max(0, left - half), Math.max(0, gross - left - half)]
}
export function endpoints(t: Item): [P, P] {
  const [dx, dz] = turn([t.w / 2, 0], t.a)
  return [
    [t.x - dx, t.z - dz],
    [t.x + dx, t.z + dz],
  ]
}
export function segment(t: Item, p: P, q: P): Item {
  return {
    ...t,
    x: (p[0] + q[0]) / 2,
    z: (p[1] + q[1]) / 2,
    w: dist(p, q),
    a: Math.atan2(q[1] - p[1], q[0] - p[0]),
  }
}
// Find the continuous span whose entire width fits. A square end at
// an oblique boundary must stop before the centreline hits the edge.
function corridor(poly: P[], z: number, width: number, lo: number, hi: number) {
  const crossings: number[] = []
  const limits: [number, number][] = []
  const half = width / 2
  poly.forEach(([x, y], i) => {
    const [u, v] = poly[(i + 1) % poly.length]
    if (y <= z !== v <= z) crossings.push(x + ((u - x) * (z - y)) / (v - y))
    if (Math.min(y, v) >= z + half - 1e-7 || Math.max(y, v) <= z - half + 1e-7) return
    const t = (h: number) => (v === y ? 0 : Math.min(1, Math.max(0, (h - y) / (v - y))))
    const a = x + (u - x) * t(z - half),
      b = v === y ? u : x + (u - x) * t(z + half)
    limits.push([Math.min(a, b), Math.max(a, b)])
  })
  crossings.sort((a, b) => a - b)
  const spans = []
  for (let i = 1; i < crossings.length; i += 2) {
    const l = crossings[i - 1],
      r = crossings[i]
    if (r - l < 1e-6) continue
    if (r > lo + 0.00001 && l < hi - 0.00001) spans.push([l, r])
  }
  if (spans.length !== 1) return
  const [l, r] = spans[0]
  let start = Math.max(lo, l),
    end = Math.min(hi, r)
  for (const [a, b] of limits) {
    if (a <= l + 1e-6) start = Math.max(start, b)
    if (b >= r - 1e-6) end = Math.min(end, a)
  }
  if (end - start < 1) return
  return { start, end, gaps: [start - l, r - end] }
}
export function fitEnds(t: Item, land: P[]) {
  if (contained(t, land)) return t
  const local = land.map(([x, z]) => turn([x - t.x, z - t.z], -t.a))
  const span = corridor(local, 0, t.d, -t.w / 2, t.w / 2)
  if (span) {
    const [dx, dz] = turn([(span.start + span.end) / 2, 0], t.a)
    const cut = { ...t, x: t.x + dx, z: t.z + dz, w: span.end - span.start }
    if (contained(cut, land)) return cut
  }
  // Picking both corners along a property line aligns the outer kerb.
  for (const side of [-1, 1]) {
    const [dx, dz] = turn([0, (side * t.d) / 2], t.a)
    const shifted = { ...t, x: t.x + dx, z: t.z + dz }
    if (contained(shifted, land)) return shifted
  }
  return t
}

export type RoadGuide = { road: Item; ends: [P, P]; gaps: number[]; sides: number[]; angle: number }
export function suggestions(plan: Plan, t: Item) {
  if (!(t.d >= 1 && t.d <= 100000)) return []
  const total = area(plan.land)
  const edges = plan.land
    .map((p, i) => {
      const q = plan.land[(i + 1) % plan.land.length]
      return { length: dist(p, q), a: Math.atan2(q[1] - p[1], q[0] - p[0]) }
    })
    .sort((a, b) => b.length - a.length)
  const angles: number[] = []
  for (const edge of [...edges.slice(0, 12), { a: 0 }]) {
    for (const a of [edge.a, edge.a + Math.PI / 2]) {
      const angle = ((a % Math.PI) + Math.PI) % Math.PI
      if (angles.every((x) => Math.abs(Math.sin(angle - x)) > 1e-6)) angles.push(angle)
    }
  }
  const result: RoadGuide[] = []
  for (const a of angles) {
    const poly = plan.land.map((p) => turn(p, -a))
    const b = bounds(poly)
    let lo = b.t,
      hi = b.b
    for (let j = 0; j < 44; j++) {
      const mid = (lo + hi) / 2
      if (below(poly, mid) < total / 2) lo = mid
      else hi = mid
    }
    const z = (lo + hi) / 2,
      span = corridor(poly, z, t.d, b.l, b.r)
    if (!span) continue
    const [x, y] = turn([(span.start + span.end) / 2, z], a)
    const road = { ...t, x, z: y, w: span.end - span.start, a }
    if (road.w < t.d || road.w * t.d >= total - 0.001 || !valid(road, plan)) continue
    if (
      plan.items.some((o) => o.k === 'road' && overlaps(o, road) && Math.abs(Math.sin(a - o.a)) < 0.01)
    )
      continue
    result.push({
      road,
      ends: endpoints(road),
      gaps: span.gaps,
      sides: roadSides(plan.land, road),
      angle: (Math.round((a * 1800) / Math.PI) / 10) % 180,
    })
  }
  const flush = (s: RoadGuide) => s.gaps.filter((n) => n < 1e-5).length
  const sorted = result.sort((p, q) => flush(q) - flush(p) || p.road.w - q.road.w)
  return sorted
    .filter((p, i) => sorted.slice(0, i).every((q) => Math.abs(Math.sin(p.road.a - q.road.a)) > 0.035))
    .slice(0, 6)
}

export type Target = { point: P; label: string }
export function targets(plan: Plan) {
  const points: Target[] = []
  function add(poly: P[]) {
    poly.forEach((point, i) => {
      const next = poly[(i + 1) % poly.length]
      points.push(
        { point, label: 'Corner' },
        { point: [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2], label: 'Midpoint' },
      )
    })
  }
  add(plan.land)
  let x = 0,
    z = 0,
    m = 0
  plan.land.forEach(([a, b], i) => {
    const [c, d] = plan.land[(i + 1) % plan.land.length],
      k = a * d - b * c
    x += (a + c) * k
    z += (b + d) * k
    m += k
  })
  const center: P = [x / (3 * m), z / (3 * m)]
  if (inside(center, plan.land)) points.push({ point: center, label: 'Site centre' })
  for (const t of plan.items) {
    add(corners(t))
    points.push({ point: [t.x, t.z], label: t.k === 'road' ? 'Road centre' : 'Centre' })
  }
  return points
}
export function magnetPoint(
  p: P,
  points: Target[],
  guide: RoadGuide | undefined,
  anchor: P | undefined,
  project: (p: P) => P,
  radius: number,
  plan?: Plan,
): Target | undefined {
  const screen = project(p)
  let match: Target | undefined
  let best = radius
  function check(q: P, label: string, range = radius) {
    const d = dist(screen, project(q))
    if (d < range && d < best) {
      match = { point: q, label }
      best = d
    }
  }
  if (guide) {
    const [a, b] = guide.ends
    check(a, 'Equal split')
    check(b, 'Equal split')
    if (match) return match
  }
  for (const target of points) check(target.point, target.label)
  if (match) return match
  if (guide) {
    const t = guide.road
    const [x] = turn([p[0] - t.x, p[1] - t.z], -t.a)
    const [dx, dz] = turn([Math.max(-t.w / 2, Math.min(t.w / 2, x)), 0], t.a)
    check([t.x + dx, t.z + dz], '50 / 50 axis', radius * 0.66)
  }
  if (plan) {
    function align(a: P, b: P, kind: string) {
      const dx = b[0] - a[0],
        dz = b[1] - a[1],
        len = dx * dx + dz * dz
      const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len
      if (t < 0 || t > 1) return
      if (anchor) {
        const k = ((anchor[0] - a[0]) * dx + (anchor[1] - a[1]) * dz) / len
        if (k >= 0 && k <= 1) check([a[0] + dx * k, a[1] + dz * k], 'Perpendicular', radius * 0.68)
      }
      check([a[0] + dx * t, a[1] + dz * t], kind, radius * 0.55)
    }
    plan.land.forEach((a, i) => align(a, plan.land[(i + 1) % plan.land.length], 'Boundary'))
    for (const t of plan.items) if (t.k === 'road') align(...endpoints(t), 'Road axis')
  }
  if (anchor) {
    check([p[0], anchor[1]], 'Horizontal', radius * 0.65)
    check([anchor[0], p[1]], 'Vertical', radius * 0.65)
  }
  return match
}
