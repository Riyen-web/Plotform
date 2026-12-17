import clipping from 'polygon-clipping'
export type P = [number, number]
export type Kind = 'plot' | 'road' | 'park' | 'house' | 'flats' | 'parking'
export type LandUse = 'plots' | 'infra' | 'green' | 'free'
export const landUse: Record<Kind, Exclude<LandUse, 'free'>> = {
  plot: 'plots',
  house: 'plots',
  flats: 'plots',
  road: 'infra',
  parking: 'infra',
  park: 'green',
}
export type Item = {
  id: string
  k: Kind
  x: number
  z: number
  w: number
  d: number
  a: number
  floors: number
  // Ordered corners in local coordinates, relative to the oriented bounding box.
  shape?: P[]
  villa?: boolean
  reverse?: boolean
  wall?: boolean
}
export type Plan = {
  rules?: import('./metrics').Rules
  assumptions?: import('./analysis').Assumptions
  name: string
  land: P[]
  geo?: P[]
  items: Item[]
}
export const labels = {
  plot: 'Plot',
  road: 'Road',
  house: 'Row house',
  flats: 'Apartment',
  park: 'Garden',
  parking: 'Parking',
}
export const defaults: Record<Kind, P> = {
  plot: [30, 40],
  road: [60, 20],
  house: [30, 48],
  flats: [60, 60],
  park: [40, 40],
  parking: [36, 36],
}
export const ft = (n: number) => Number(n.toFixed(1)).toLocaleString('en-US')
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
export const uid = () =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
export const rad = Math.PI / 180
export const dist = ([x, z]: P, [u, v]: P) => Math.hypot(x - u, z - v)
export const turn = ([x, z]: P, a: number): P => [
  x * Math.cos(a) - z * Math.sin(a),
  z * Math.cos(a) + x * Math.sin(a),
]
export function bounds(p: P[]) {
  const x = p.map((v) => v[0]),
    z = p.map((v) => v[1]),
    l = Math.min(...x),
    r = Math.max(...x),
    t = Math.min(...z),
    b = Math.max(...z)
  return { l, r, t, b, w: r - l, d: b - t, x: (l + r) / 2, z: (t + b) / 2 }
}
export function area(p: P[]) {
  return (
    Math.abs(
      p.reduce((sum, [x, z], i) => {
        const [u, v] = p[(i + 1) % p.length]
        return sum + x * v - z * u
      }, 0),
    ) / 2
  )
}
export function corners({ x, z, w, d, a, shape }: Item): P[] {
  if (shape)
    return shape.map(([u, v]) => {
      const [dx, dz] = turn([u * w, v * d], a)
      return [x + dx, z + dz]
    })
  return (
    [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
    ] as P[]
  ).map((p) => {
    const [u, v] = turn(p, a)
    return [x + u / 2, z + v / 2]
  })
}
export function footprint(t: Item) {
  return t.shape ? area(t.shape) * t.w * t.d : t.w * t.d
}
export function fourCorners(t: Item, points: P[], a = t.a): Item {
  const local = points.map((p) => turn(p, -a)),
    b = bounds(local)
  const [x, z] = turn([b.x, b.z], a)
  const shape: P[] = local.map(([u, v]) => [(u - b.x) / (b.w || 1), (v - b.z) / (b.d || 1)])
  return { ...t, x, z, w: b.w, d: b.d, a, shape }
}
export function edgeLengths(t: Item) {
  const p = corners(t)
  return p.map((q, i) => dist(q, p[(i + 1) % 4]))
}
export function pivot(t: Item, pin = -1): P {
  return pin < 0 ? [t.x, t.z] : corners(t)[pin]
}
export function rotateBy(t: Item, delta: number, pin = -1) {
  const a = (t.a + delta) % (2 * Math.PI)
  return resizeAt(t, { ...t, a }, pin)
}
// The specified linear nudge is the chord travelled by the furthest corner.
export function nudgeAngle(t: Item, feet: number, pin = -1) {
  const fixed = pivot(t, pin)
  const radius = Math.max(...corners(t).map((p) => dist(p, fixed)))
  return 2 * Math.asin(Math.min(1, Math.max(-1, feet / (2 * radius))))
}
const eps = 1e-6
function cross([x, y]: P, [u, v]: P, [s, t]: P) {
  return (u - x) * (t - y) - (v - y) * (s - x)
}
function touches(p: P, a: P, b: P) {
  return (
    Math.abs(cross(a, b, p)) < eps &&
    (p[0] - a[0]) * (p[0] - b[0]) <= eps &&
    (p[1] - a[1]) * (p[1] - b[1]) <= eps
  )
}
export function simple(p: P[]) {
  if (
    p.length < 3 ||
    area(p) < 1 ||
    p.length > 300 ||
    !p.every((t) => Array.isArray(t) && t.length === 2 && t.every(Number.isFinite))
  )
    return false
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length]
    if (dist(a, b) < 0.01) return false
    for (let j = 0; j < p.length; j++) {
      if (j === i || j === (i + 1) % p.length) continue
      const c = p[j],
        d = p[(j + 1) % p.length]
      if (
        touches(c, a, b) ||
        (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0)
      )
        return false
    }
  }
  return true
}
export function inside([x, y]: P, p: P[]) {
  let yes = false
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length]
    if (touches([x, y], a, b)) return true
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) yes = !yes
  }
  return yes
}
// A land edge entering the open rectangle also catches narrow concave cutouts.
function cuts([x, z]: P, [u, v]: P, w: number, d: number) {
  let lo = 0,
    hi = 1
  for (const [start, end, size] of [
    [x, u, w],
    [z, v, d],
  ]) {
    const half = size / 2 - eps
    if (Math.abs(end - start) < eps) {
      if (Math.abs(start) >= half) return false
      continue
    }
    const a = (-half - start) / (end - start),
      b = (half - start) / (end - start)
    lo = Math.max(lo, Math.min(a, b))
    hi = Math.min(hi, Math.max(a, b))
  }
  return hi > lo
}
export function contained(t: Item, land: P[]) {
  if (t.shape) {
    if (
      !Array.isArray(t.shape) ||
      t.shape.length !== 4 ||
      t.k === 'road' ||
      !t.shape.every(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.500001),
      )
    )
      return false
    const pts = corners(t)
    if (
      !simple(pts) ||
      !pts.every(
        (p, i) => inside(p, land) && Math.abs(cross(p, pts[(i + 1) % 4], pts[(i + 2) % 4])) > eps,
      )
    )
      return false
    try {
      return clipping.difference([pts], [land]).every((poly) => area(poly[0]) < eps)
    } catch {
      return false
    }
  }
  if (!corners(t).every((p) => inside(p, land))) return false
  const local = land.map(([x, z]) => turn([x - t.x, z - t.z], -t.a))
  return !local.some((p, i) => cuts(p, local[(i + 1) % local.length], t.w, t.d))
}
function separates(a: Item, b: Item) {
  const [x, z] = turn([b.x - a.x, b.z - a.z], -a.a),
    c = Math.abs(Math.cos(a.a - b.a)),
    s = Math.abs(Math.sin(a.a - b.a))
  return (
    2 * Math.abs(x) >= a.w + b.w * c + b.d * s - eps || 2 * Math.abs(z) >= a.d + b.w * s + b.d * c - eps
  )
}
export function overlaps(a: Item, b: Item) {
  if (separates(a, b) || separates(b, a)) return false
  if (!a.shape && !b.shape) return true
  try {
    return clipping.intersection([corners(a)], [corners(b)]).some((poly) => area(poly[0]) > eps)
  } catch {
    return true
  }
}

// Keep the architecture rectangular and inside its custom parcel. Search
// inscribed boxes in the local frame, including the centroids of interior triangles.
const pads = new WeakMap<Item, Item>()
export function fittedBox(t: Item) {
  if (!t.shape) return t
  const cached = pads.get(t)
  if (cached) return cached
  const poly = corners(t),
    { shape, ...base } = t
  let best: Item = { ...base, w: 0, d: 0 }
  const centers: P[] = [[t.x, t.z]]
  for (let i = 0; i < 4; i++) {
    const group = poly.filter((_, j) => i !== j)
    centers.push([group.reduce((s, p) => s + p[0], 0) / 3, group.reduce((s, p) => s + p[1], 0) / 3])
  }
  for (const u of [-0.32, -0.16, 0, 0.16, 0.32])
    for (const v of [-0.32, -0.16, 0, 0.16, 0.32]) {
      const [dx, dz] = turn([u * t.w, v * t.d], t.a)
      if (u || v) centers.push([t.x + dx, t.z + dz])
    }
  for (const [x, z] of centers) {
    if (!inside([x, z], poly)) continue
    const test = { ...base, x, z }
    let lo = 0,
      hi = 1
    for (let n = 0; n < 15; n++) {
      const f = n === 0 ? 1 : (lo + hi) / 2
      test.w = t.w * f
      test.d = t.d * f
      if (contained(test, poly)) lo = f
      else hi = f
      if (lo === 1) break
    }
    if (t.w * lo > best.w) best = { ...test, w: t.w * lo, d: t.d * lo }
    if (lo === 1) break
  }
  pads.set(t, best)
  return best
}

// Intersect the driveway axis with the parcel, using the first forward hit
// for an irregular or re-entrant boundary.
export function entrance(t: Item) {
  const fit = fittedBox(t),
    scale = Math.min(1.25, fit.w / 30, fit.d / 60)
  const a = fit.a + (t.reverse ? Math.PI : 0)
  const local = corners(t).map(([x, y]) => turn([x - fit.x, y - fit.z], -a))
  const offset = t.shape ? 5 * scale : fit.w / 6
  let depth = Infinity,
    edge = -1,
    along = 0,
    opening = 0
  local.forEach(([x, z], i) => {
    const [u, v] = local[(i + 1) % 4]
    if (Math.abs(x - u) < 1e-8) return
    const k = (offset - x) / (u - x),
      d = z + (v - z) * k
    if (k < 0 || k > 1 || d <= 0 || d >= depth) return
    edge = i
    depth = d
    const len = dist([x, z], [u, v])
    opening = Math.min(len * 0.75, (12 * scale * len) / Math.abs(u - x))
    along = Math.min(len - opening / 2, Math.max(opening / 2, len * k))
  })
  const run = edgeLengths(t).reduce((n, l) => n + l, 0)
  return { edge, along, opening, run: run - opening, depth, offset, scale, local }
}
export function valid(t: Item, plan: Plan) {
  return (
    contained(t, plan.land) &&
    !plan.items.some((o) => o.id !== t.id && !(t.k === 'road' && o.k === 'road') && overlaps(t, o))
  )
}
export function snap(t: Item, plan: Plan, r: number) {
  const edges = [plan.land, ...plan.items.filter((o) => o.id !== t.id).map(corners)]
  const opts: { x: number; z: number; score: number }[] = []
  for (const p of corners(t))
    for (const poly of edges)
      poly.forEach(([x, z], i) => {
        const dx = x - p[0],
          dz = z - p[1],
          length = Math.hypot(dx, dz)
        if (length < r) opts.push({ x: dx, z: dz, score: length - r })
        const [u, v] = poly[(i + 1) % poly.length],
          a = u - x,
          b = v - z,
          h = -(dx * a + dz * b) / (a * a + b * b)
        if (h >= 0 && h <= 1 && Math.hypot(dx + h * a, dz + h * b) < r)
          opts.push({ x: dx + h * a, z: dz + h * b, score: Math.hypot(dx + h * a, dz + h * b) })
      })
  for (const v of opts.sort((a, b) => a.score - b.score).slice(0, 16)) {
    const next = { ...t, x: t.x + v.x, z: t.z + v.z }
    if (valid(next, plan)) return next
  }
  return t
}
export function stats(plan: Plan) {
  const total = area(plan.land),
    roads = plan.items.filter((o) => o.k === 'road').map((o) => [corners(o)])
  let road = 0
  if (roads.length) {
    let union: ReturnType<typeof clipping.union>
    try {
      union = clipping.union(roads[0], ...roads.slice(1))
    } catch {
      // Collinear edges can differ by a few ULPs after rotating the site.
      // Stabilise only the clipping inputs, never the stored road geometry.
      const rounded = roads.map(([ring]) => [ring.map(([x, z]): P => [+x.toFixed(6), +z.toFixed(6)])])
      union = clipping.union(rounded[0], ...rounded.slice(1))
    }
    road = union.reduce((s, p) => s + area(p[0]) - p.slice(1).reduce((n, h) => n + area(h), 0), 0)
  }
  // Intersections are included just once in the road union above.
  const sum = (group: LandUse) =>
    plan.items.reduce((s, o) => s + (o.k !== 'road' && landUse[o.k] === group ? footprint(o) : 0), 0)
  const plots = sum('plots'),
    green = sum('green'),
    infra = road + sum('infra'),
    free = Math.max(0, total - plots - green - infra)
  return {
    total,
    plots,
    green,
    infra,
    free,
    count: plan.items.filter((o) => landUse[o.k] === 'plots').length,
  }
}
export function create(
  k: Kind,
  x: number,
  z: number,
  w = defaults[k][0],
  d = defaults[k][1],
  a = 0,
): Item {
  return { id: uid(), k, x, z, w, d, a, floors: k === 'flats' ? 5 : 2 }
}
export function sample(): Plan {
  const items: Item[] = []
  const add = (k: Kind, x: number, z: number, w: number, d: number, a = 0) =>
    items.push(create(k, x + w / 2, z + d / 2, w, d, a))
  add('road', 0, 66, 252, 24)
  items.push(create('road', 138, 90, 180, 24, Math.PI / 2))
  for (let i = 0; i < 4; i++) add('house', 6 + 30 * i, 6, 30, 60)
  items[3].villa = true
  items[5].villa = true
  add('flats', 150, 6, 60, 60)
  add('parking', 210, 6, 36, 60)
  add('park', 6, 90, 60, 80)
  for (let z of [90, 130]) for (let x of [66, 96, 150, 180, 210]) add('plot', x, z, 30, 40)
  return {
    name: 'Greenfield Estate',
    land: [
      [0, 0],
      [252, 0],
      [252, 180],
      [0, 180],
    ],
    items,
  }
}
export function project(geo: P[]): P[] {
  if (!geo.length) return []
  const [lat, lng] = geo[0],
    scale = (6371008.8 * rad) / 0.3048
  return geo.map(([y, x]) => [
    (((x - lng + 540) % 360) - 180) * scale * Math.cos(lat * rad),
    (lat - y) * scale,
  ])
}
export type Orientation = 'Best fit' | 'Width first' | 'Depth first'
function spatialIndex(size: number) {
  const cells = new Map<number, Item[]>(),
    global: Item[] = []
  function range(o: Item) {
    const c = Math.abs(Math.cos(o.a)),
      s = Math.abs(Math.sin(o.a)),
      x = (o.w * c + o.d * s) / 2,
      z = (o.w * s + o.d * c) / 2
    return [
      Math.floor((o.x - x) / size),
      Math.floor((o.z - z) / size),
      Math.floor((o.x + x) / size),
      Math.floor((o.z + z) / size),
    ]
  }
  return {
    insert(o: Item) {
      const [l, t, r, b] = range(o)
      if ((r - l + 1) * (b - t + 1) > 225) {
        global.push(o)
        return
      }
      for (let i = l; i <= r; i++)
        for (let j = t; j <= b; j++) {
          const k = i * 1000000 + j,
            q = cells.get(k)
          if (q) q.push(o)
          else cells.set(k, [o])
        }
    },
    hits(o: Item) {
      if (global.some((t) => overlaps(o, t))) return true
      const [l, t, r, b] = range(o)
      for (let i = l; i <= r; i++)
        for (let j = t; j <= b; j++) {
          if (cells.get(i * 1000000 + j)?.some((t) => overlaps(o, t))) return true
        }
      return false
    },
  }
}
export function pack(
  plan: Plan,
  w: number,
  d: number,
  mode: Orientation,
  roadOnly = false,
  eligible?: Item[],
  minFront = 0,
): Item[] {
  if (!(w >= 1 && d >= 1 && w <= 100000 && d <= 100000))
    throw Error('Use dimensions between 1 and 100,000 ft.')
  const size = bounds(plan.land)
  if ((size.w * size.d) / (w * d) > 3000)
    throw Error('Choose a smaller site or larger plots for this preview (3,000 grid cells).')
  const bearings = plan.land
    .map(([x, z], i) => {
      const b = plan.land[(i + 1) % plan.land.length]
      return { a: Math.atan2(b[1] - z, b[0] - x), len: dist([x, z], b) }
    })
    .sort((a, b) => b.len - a.len)
  const roads = plan.items.filter((o) => o.k === 'road')
  if (roadOnly && !roads.length) throw Error('Draw a road first or turn off the road frontage filter.')
  const angles = [0]
  if (mode === 'Best fit')
    for (const o of roads) {
      const r = o.a - (Math.round(o.a / (Math.PI / 2)) * Math.PI) / 2
      if (angles.length < 4 && angles.every((q) => Math.abs(q - r) > 0.001)) angles.push(r)
    }
  if (mode === 'Best fit')
    for (const { a } of bearings) {
      const rot = a - (Math.round(a / (Math.PI / 2)) * Math.PI) / 2
      if (angles.every((t) => Math.abs(rot - t) > 0.001) && angles.length < 5) angles.push(rot)
    }
  const dirs =
    mode === 'Best fit' && w !== d ? [0, Math.PI / 2] : [mode === 'Depth first' ? Math.PI / 2 : 0]
  let best: Item[] = []
  const limit = Math.floor((stats(plan).free + eps) / (w * d))
  if (limit === 0) return []
  // Try grid origins on the boundary and on existing structures. A second pass
  // searches the unused strips in the other orientation.
  for (const angle of angles)
    for (const v of dirs) {
      const a = angle + v,
        local = plan.land.map((p) => turn(p, -a)),
        b = bounds(local)
      const occupied = plan.items.flatMap(corners).map((p) => turn(p, -a))
      const anchors: P[] = [[b.l, b.t], [b.r, b.b], [b.l, b.b], [b.r, b.t], ...occupied, ...local]
      const origins = (W: number, D: number) => {
        const seen = new Set<string>()
        return anchors.flatMap(([x, z]) => {
          const dx = ((((x - b.l) % W) + W + eps) % W) - eps,
            dz = ((((z - b.t) % D) + D + eps) % D) - eps
          const key = dx.toFixed(3) + ',' + dz.toFixed(3)
          if (seen.has(key) || seen.size >= ((b.w * b.d) / (w * d) < 300 ? 24 : 10)) return []
          seen.add(key)
          return [[dx, dz] as P]
        })
      }
      const first = origins(w, d),
        other = origins(d, w)
      if ((b.w * b.d) / (w * d) > 12000) continue
      for (const [ox, oz] of first) {
        const result: Item[] = [],
          index = spatialIndex(Math.max(w, d))
        plan.items.forEach(index.insert)
        function fill(W: number, D: number, s: number, dx: number, dz: number) {
          const from = result.length
          for (let z = b.t + dz + D / 2; z + D / 2 <= b.b + eps * 3; z += D)
            for (let x = b.l + dx + W / 2; x + W / 2 <= b.r + eps * 3; x += W) {
              const [tx, tz] = turn([x, z], a)
              const o: Item = { id: '', k: 'plot', x: tx, z: tz, w, d, a: a + s, floors: 2 }
              if (
                !index.hits(o) &&
                contained(o, plan.land) &&
                (!roadOnly ||
                  (eligible
                    ? frontage(o, eligible) >= Math.max(0.010001, minFront - 1e-6)
                    : frontage(o, roads) > 0.01))
              )
                result.push(o)
            }
          for (let i = from; i < result.length; i++) index.insert(result[i])
        }
        fill(w, d, 0, ox, oz)
        const small = (b.w * b.d) / (w * d) < 300
        if (result.length < limit && occupied.length && (small || roadOnly)) {
          for (const [x, z] of first) if (ox !== x || oz !== z) fill(w, d, 0, x, z)
        }
        if (dirs.length > 1 && result.length < limit) {
          for (const [x, z] of other.slice(0, small ? 10 : 2)) fill(d, w, Math.PI / 2, x, z)
        }
        if (
          result.length > best.length ||
          (result.length === best.length &&
            roads.length &&
            result.filter((t) => frontage(t, roads) > 0).length >
              best.filter((t) => frontage(t, roads) > 0).length)
        )
          best = result
        if (best.length >= limit) break
      }
      if (best.length >= limit) return best.map((o) => ({ ...o, id: uid() }))
    }
  return best.map((o) => ({ ...o, id: uid() }))
}

// Count only shared frontage of positive length. A corner touching the road is insufficient.
export function frontage(t: Item, roads: Item[]) {
  let shared = 0
  const poly = corners(t)
  for (const road of roads) {
    const pts = poly.map(([x, y]) => turn([x - road.x, y - road.z], -road.a))
    for (let i = 0; i < 4; i++) {
      const u = pts[i],
        v = pts[(i + 1) % 4]
      for (const j of [0, 1]) {
        const r = (j ? road.d : road.w) / 2,
          h = (j ? road.w : road.d) / 2
        if (Math.abs(Math.abs(u[j]) - r) < 0.01 && Math.abs(u[j] - v[j]) < 0.01) {
          shared = Math.max(
            shared,
            Math.min(h, Math.max(u[1 - j], v[1 - j])) - Math.max(-h, Math.min(u[1 - j], v[1 - j])),
          )
        }
      }
    }
  }
  return shared
}
export function resizeCorner(t: Item, i: number, point: P) {
  if (t.k !== 'road') {
    const p = corners(t)
    p[i] = point
    return fourCorners(t, p)
  }
  const p = corners(t)[(i + 2) % 4],
    v = turn([point[0] - p[0], point[1] - p[1]], -t.a)
  const sx = i === 0 || i === 3 ? -1 : 1,
    sz = i < 2 ? -1 : 1
  const w = Math.max(1, sx * v[0]),
    d = Math.max(1, sz * v[1])
  const [x, z] = turn([(sx * w) / 2, (sz * d) / 2], t.a)
  return { ...t, w, d, x: p[0] + x, z: p[1] + z }
}

// Negative anchor means the centre. Otherwise preserve the chosen world-space corner.
export function resizeAt(original: Item, draft: Item, index: number): Item {
  if (index < 0) return { ...draft, x: original.x, z: original.z }
  const [x, z] = corners(original)[index]
  const [dx, dz] = corners({ ...draft, x: 0, z: 0 })[index]
  return { ...draft, x: x - dx, z: z - dz }
}

export function drawFootprint(t: Item, start: P, end: P): Item {
  const [w, d] = turn([end[0] - start[0], end[1] - start[1]], -t.a)
  return { ...t, x: (start[0] + end[0]) / 2, z: (start[1] + end[1]) / 2, w: Math.abs(w), d: Math.abs(d) }
}
