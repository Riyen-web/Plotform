import { access, limits, network } from './metrics.ts'
import { baseline } from './analysis.ts'
import {
  bounds,
  contained,
  corners,
  dist,
  footprint,
  frontage,
  inside,
  overlaps,
  stats,
  pack,
  turn,
  uid,
  type Item,
  type Plan,
  type P,
} from './plan.ts'

export type Request = {
  start?: boolean
  source: Plan
  w: number
  d: number
  fixedIds: string[]
}
export type Options = {
  gardens: number
  spaces: number
  frontage: boolean
  roads: 'keep' | 'shift' | 'auto'
  width: number
  compact: boolean
  cw: number
  cd: number
}
export function defaultsFor({ source, w, d }: Request): Options {
  const existing = source.items.find((t) => t.k === 'road')
  return {
    gardens: 0,
    spaces: 0,
    frontage: true,
    roads: existing ? 'shift' : 'auto',
    width: existing?.d ?? 20,
    compact: true,
    cw: Math.max(1, +(w * 0.8).toFixed(2)),
    cd: Math.max(1, +(d * 0.75).toFixed(2)),
  }
}
export type Proposal = {
  plan: Plan
  small: string[]
  extra?: Item
  changedRoads: boolean
  value: number
  standard: number
  retained: number
  free: number
  infra: number
}
type Span = [number, number]
const half = Math.PI / 2,
  eps = 1e-6
function project(p: P[], a: number) {
  return p.map((q) => turn(q, -a))
}
// Project boundary edges passing through an open band onto its long axis.
// Splitting at those intervals also handles a concave boundary with several
// disjoint usable spans. Test their interiors against the parcel and obstacles.
function gaps(land: P[], blocks: P[][], low: number, high: number, left: number, right: number) {
  const cuts: Span[] = []
  for (const poly of [land, ...blocks]) {
    for (let i = 0; i < poly.length; i++) {
      const [x, y] = poly[i],
        [u, v] = poly[(i + 1) % poly.length]
      if (Math.min(y, v) >= high - eps || Math.max(y, v) <= low + eps) continue
      const at = (z: number) => x + (u - x) * Math.min(1, Math.max(0, (z - y) / (v - y)))
      const l = Math.abs(y - v) < 1e-10 ? x : at(low),
        r = Math.abs(y - v) < 1e-10 ? u : at(high)
      if (Math.max(l, r) > left && Math.min(l, r) < right) cuts.push([Math.min(l, r), Math.max(l, r)])
    }
  }
  const result: Span[] = []
  let start = left
  for (const [end, next] of [...cuts.sort((a, b) => a[0] - b[0]), [right, right]]) {
    if (end - start >= 1 - eps) {
      const mid: P = [(start + end) / 2, (low + high) / 2]
      if (inside(mid, land) && !blocks.some((p) => inside(mid, p))) result.push([start, end])
    }
    start = Math.max(start, next)
    if (start >= right - eps) break
  }
  return result
}

function axes(plan: Plan, roads: Item[]) {
  const edges = plan.land
    .map(([x, y], i) => {
      const q = plan.land[(i + 1) % plan.land.length]
      return { a: Math.atan2(q[1] - y, q[0] - x), w: dist([x, y], q) }
    })
    .sort((a, b) => b.w - a.w)
  const list: number[] = []
  for (const t of [...roads.slice(0, 2), ...edges.slice(0, 8), { a: 0 }]) {
    for (const v of [t.a, t.a + half]) {
      const a = ((v % Math.PI) + Math.PI) % Math.PI
      if (list.every((u) => Math.abs(Math.sin(u - a)) > 0.0001)) list.push(a)
    }
    if (list.length >= 8) break
  }
  return list
}

type Side = { a: number; y: number; sign: number; l: number; r: number; land: P[] }
function sides(plan: Plan, roads: Item[]) {
  return roads.flatMap((t) => {
    const a = t.a,
      [x, z] = turn([t.x, t.z], -a),
      land = project(plan.land, a)
    return [-1, 1].map((sign) => ({
      a,
      y: z + (sign * t.d) / 2,
      sign,
      l: x - t.w / 2,
      r: x + t.w / 2,
      land,
    }))
  })
}
function strip(side: Side, items: Item[], depth: number) {
  const { a, land, y, sign, l, r } = side
  const blocks: P[][] = []
  for (const t of items) {
    const [x, z] = turn([t.x, t.z], -a),
      radius = (t.w + t.d) / 2
    if (
      x + radius <= l ||
      x - radius >= r ||
      (z - y) * sign + radius <= 0 ||
      (z - y) * sign - radius >= depth
    )
      continue
    blocks.push(project(corners(t), a))
  }
  return gaps(land, blocks, Math.min(y, y + depth * sign), Math.max(y, y + depth * sign), l, r)
}
function placement(
  side: Side,
  x: number,
  depth: number,
  w: number,
  d: number,
  k: Item['k'],
  rotation = 0,
): Item {
  const [cx, cz] = turn([x, side.y + (side.sign * depth) / 2], side.a)
  return { id: '', k, x: cx, z: cz, w, d, a: side.a + rotation, floors: 2, reverse: side.sign > 0 }
}
function lotLine(side: Side, l: number, r: number, w: number, d: number, rotate: boolean) {
  const front = rotate ? d : w,
    depth = rotate ? w : d
  const n = Math.floor((r - l + eps) / front)
  return Array.from({ length: n }, (_, i) =>
    placement(side, l + (i + 0.5) * front, depth, w, d, 'plot', rotate ? half : 0),
  )
}

// Reserve the brief before filling residential frontages. Start with the
// largest shared parking block possible and split it only when necessary.
function reserve(items: Item[], sides: Side[], opt: Options, w: number, d: number) {
  let spaces = opt.spaces
  const gardens = opt.gardens
  if (!spaces && !gardens) return true
  const used = new Map<Side, number>()
  while (spaces > 0) {
    let best: Item | undefined,
      count = 0
    for (const side of sides) {
      for (const [l, r] of strip(side, items, 36)) {
        const n = Math.min(spaces, Math.floor((r - l + eps) / 9))
        if (n > count) {
          best = placement(side, l + 4.5 * n, 36, 36, n * 9, 'parking', half)
          count = n
        }
      }
      if (count === spaces) break
    }
    if (!best) return false
    best.id = uid()
    items.push(best)
    spaces -= count
  }
  for (let i = 0; i < gardens; i++) {
    let chosen: Side | undefined, garden: Item | undefined
    const depth = Math.max(20, Math.min(40, d)),
      front = Math.max(20, Math.min(30, w))
    for (const side of sides) {
      if (chosen && (used.get(chosen) ?? 0) <= (used.get(side) ?? 0)) continue
      const span = strip(side, items, depth).find(([l, r]) => r - l + eps >= front)
      if (!span) continue
      chosen = side
      garden = placement(side, span[1] - front / 2, depth, front, depth, 'park')
      if (!used.has(side)) break
    }
    if (!chosen || !garden) return false
    used.set(chosen, (used.get(chosen) ?? 0) + 1)
    garden.id = uid()
    items.push(garden)
  }
  return true
}

export function optimize(req: Request, opt: Options) {
  const { source, w, d } = req,
    { width, cw, cd, compact } = opt
  const minFront = Math.max(0.011, (source.rules ?? limits).front)
  const size = bounds(source.land)
  if (![opt.gardens, opt.spaces].every((n) => Number.isSafeInteger(n) && n >= 0))
    throw Error('Use whole numbers for gardens and parking spaces.')
  if (opt.gardens > 5000 || opt.gardens * 400 + opt.spaces * 324 + w * d > size.w * size.d + eps)
    throw Error('The minimum gardens, parking and one standard plot exceed the site envelope.')
  if (
    ![w, d, width, ...(compact ? [cw, cd] : [])].every(
      (n) => Number.isFinite(n) && n >= 1 && n <= 100000,
    )
  )
    throw Error('Choose valid dimensions of at least 1 ft.')
  if (compact && cw * cd >= w * d - eps)
    throw Error('Choose a compact plot smaller than the standard plot or turn off the compact row.')
  if ((size.w * size.d) / (w * d) > 3000 || source.items.length > 5000)
    throw Error('Use larger standard plots or a smaller site for this search (3,000 grid cells).')
  const old = source.items.filter((t) => t.k === 'road')
  const keep = new Set(req.fixedIds)
  const fixed = source.items.filter(
    (t) => t.k !== 'road' && (t.k !== 'plot' || keep.has(t.id) || !!t.shape),
  )
  const initial = source.items.filter((t) => t.k === 'plot' && !fixed.includes(t))
  const rates = source.assumptions ?? baseline
  const priced = rates.plotRate > 0
  const total = stats(source).total
  const limit =
    opt.roads === 'keep'
      ? old.length
      : opt.roads === 'shift'
        ? old.length + 1
        : Math.min(24, Math.ceil(Math.max(size.w, size.d) / (Math.min(w, d) + width)) + 1)
  let tested = 0
  const best = new Map<string, Proposal>()
  let briefSeed: Item[] | undefined
  const seen = new Set<string>()
  const count = (p: Proposal) => p.standard + p.retained + p.small.length
  const utility = (p: Proposal, key: string) =>
    key === 'more' ? count(p) : key === 'standard' ? p.standard : key === 'unused' ? -p.free : p.value
  function offer(name: string, proposal: Proposal) {
    const last = best.get(name)
    if (!last) return best.set(name, proposal)
    const priority = (p: Proposal) => [
      utility(p, name),
      p.value,
      p.standard,
      -p.infra,
      -p.free,
      +!p.changedRoads,
    ]
    const earlier = priority(last)
    const difference = priority(proposal)
      .map((n, i) => n - earlier[i])
      .find((n) => Math.abs(n) > eps)
    if (difference && difference > 0) best.set(name, proposal)
  }
  function assess(roads: Item[], preserve = false) {
    const signature =
      String(preserve) +
      roads
        .map((t) => [t.x, t.z, t.w, t.d, t.a].map((v) => v.toFixed(5)).join(','))
        .sort()
        .join('|')
    if (seen.has(signature) || !roads.length) return
    seen.add(signature)
    const locked = preserve ? [...fixed, ...initial] : fixed
    const base = { ...source, items: [...locked, ...roads] }
    const linked = network(base).connected
    if (!linked.length || roads.some((t) => !old.includes(t) && !linked.includes(t))) return
    if (
      locked.some(
        (t) => ['house', 'flats', 'plot'].includes(t.k) && frontage(t, linked) + eps < minFront,
      )
    )
      return
    let roadArea: number
    try {
      roadArea = stats({ ...base, items: roads }).infra
    } catch {
      // Skip an ambiguous road union without losing the other candidates.
      return
    }
    const sidesList = sides(source, linked)
    if (!reserve(base.items, sidesList, opt, w, d)) return
    if (req.start && !opt.frontage && (!briefSeed || base.items.length < briefSeed.length))
      briefSeed = base.items
    const changedRoads = old.length !== roads.length || roads.some((t) => !old.includes(t))
    for (const rotated of w === d ? [false] : [false, true]) {
      const items = base.items.slice()
      const lines: { side: Side; l: number; length: number; depth: number; lots: Item[] }[] = []
      for (const rotate of w === d ? [false] : [rotated, !rotated]) {
        if ((rotate ? d : w) + eps < minFront) continue
        for (const side of sidesList) {
          for (const [l, r] of strip(side, items, rotate ? w : d)) {
            const lots = lotLine(side, l, r, w, d, rotate)
            if (lots.length)
              lines.push({
                side,
                l,
                length: lots.length * (rotate ? d : w),
                depth: rotate ? w : d,
                lots,
              })
            items.push(...lots)
          }
        }
      }
      tested++
      const added = items.slice(base.items.length)
      const plots = items.filter((t) => t.k === 'plot')
      if (!plots.length || items.length > 5000) continue
      const vacant = plots.reduce((n, t) => n + footprint(t), 0)
      const used = items.reduce((n, t) => n + (t.k === 'road' ? 0 : footprint(t)), roadArea)
      const standard = plots.filter(
        (t) => !t.shape && Math.abs(t.w - w) < eps && Math.abs(t.d - d) < eps,
      ).length
      const common = { changedRoads, standard, retained: plots.length - standard }
      const publish = (sm: Item[], extra?: Item, remove: Item[] = []) => {
        const tail = extra ? [...sm, extra] : sm
        if (items.length + tail.length - remove.length > 5000) return
        const sale = vacant + sm.length * cw * cd - remove.length * w * d
        const green =
          (extra?.k === 'park' ? footprint(extra) : 0) +
          opt.gardens * Math.max(20, Math.min(30, w)) * Math.max(20, Math.min(40, d))
        const infra = roadArea + opt.spaces * 324 + (extra?.k === 'parking' ? footprint(extra) : 0)
        const free = Math.max(
          0,
          total - used - sm.length * cw * cd - (extra ? footprint(extra) : 0) + remove.length * w * d,
        )
        const value = priced
          ? sale * rates.plotRate -
            (infra * rates.civil + green * rates.garden) * (1 + rates.contingency / 100)
          : sale
        const p = {
          ...common,
          standard: common.standard - remove.length,
          plan: {
            ...source,
            items: [...(remove.length ? items.filter((t) => !remove.includes(t)) : items), ...tail],
          },
          small: sm.map((t) => t.id),
          extra,
          value,
          infra,
          free,
        }
        offer(extra?.k ?? (sm.length ? 'mixed' : 'standard'), p)
        if (!extra) {
          offer('more', p)
          offer('value', p)
          offer('unused', p)
        }
      }
      for (const t of added) t.id = uid()
      publish([])
      // Offer a single compact frontage only if it adds plots. Keep the
      // original standard-size alternative available for the cost comparison.
      if (compact) {
        const tried = new Set<string>()
        for (const { side, l, length, depth, lots } of lines) {
          if (lots.length >= plots.length) continue
          for (const rot of [false, true]) {
            const across = rot ? cd : cw
            const count = Math.floor((length + eps) / across)
            const key = [lots.length, count].join('/')
            if (
              (rot ? cw : cd) > depth + eps ||
              count <= lots.length ||
              count > 5000 ||
              across + eps < minFront ||
              tried.has(key)
            )
              continue
            tried.add(key)
            const line = lotLine(side, l, l + length, cw, cd, rot)
            for (const t of line) t.id = uid()
            publish(line, undefined, lots)
          }
        }
      }
      // A community facility may instead take one new lot. Never exchange a
      // locked plot or a built site. The comparison exposes the lost sale.
      const end = added.at(-1)
      if (end && plots.length > 1 && Math.min(w, d) >= 20) {
        publish([], { ...end, k: 'park', id: uid() }, [end])
        if (Math.max(w, d) >= 34 && Math.min(w, d) >= 27)
          publish(
            [],
            {
              ...end,
              id: uid(),
              k: 'parking',
              w: Math.max(w, d),
              d: Math.min(w, d),
              a: end.a + (d > w ? half : 0),
            },
            [end],
          )
      }
      const depthLeft = total - used
      if (depthLeft < Math.min(compact ? cw * cd : Infinity, 400) - eps) continue
      let small: Item[] = []
      if (compact && plots.length > 0 && depthLeft >= cw * cd - eps) {
        for (const side of sidesList) {
          for (const rotate of [false, true]) {
            const front = rotate ? cd : cw,
              depth = rotate ? cw : cd
            if (front + eps < minFront) continue
            for (const [l, r] of strip(side, items, depth)) {
              const n = Math.floor((r - l + eps) / front)
              if (n > small.length && items.length + n <= 5000)
                small = lotLine(side, l, r, cw, cd, rotate)
            }
          }
        }
        if (small.length) {
          for (const t of small) t.id = uid()
          publish(small)
        }
      }
      for (const row of small.length ? [small, []] : [[]]) {
        const filled = [...items, ...row]
        if (depthLeft - row.length * cw * cd < 400 - eps) continue
        let garden: Item | undefined, parking: Item | undefined
        for (const side of sidesList) {
          for (const depth of [20, 30, 36, 40, 50, 60]) {
            for (const [l, r] of strip(side, filled, depth)) {
              const wide = Math.min(r - l, Math.max(40, depth * 2))
              if (wide >= 20 - eps && wide * depth > (garden ? footprint(garden) : 0) + eps)
                garden = placement(side, l + wide / 2, depth, wide, depth, 'park')
              if (depth === 36) {
                const along = Math.floor((r - l + eps) / 9) * 9
                if (along >= 27 && along > (parking?.d ?? 0))
                  parking = placement(side, l + along / 2, depth, depth, along, 'parking', half)
              }
            }
          }
        }
        for (const extra of [garden, parking])
          if (extra) {
            extra.id = uid()
            publish(row, extra)
          }
      }
    }
  }

  // Existing roads and a no-move infill pass are always candidates.
  if (initial.length) assess(old, true)
  assess(old)
  if (opt.roads !== 'keep') {
    const candidates: Item[] = []
    const keys = new Set<string>()
    const pitch = Math.min(w, d)
    for (const a of axes(source, old)) {
      const land = project(source.land, a),
        b = bounds(land)
      const blocks = fixed.map((t) => project(corners(t), a))
      const parallel: Item[] = []
      const positions = new Set<number>()
      const add = (z: number) => {
        if (z >= b.t - eps && z + width <= b.b + eps) positions.add(z)
      }
      add(b.z - width / 2)
      for (const t of old)
        if (Math.abs(Math.sin(t.a - a)) < 0.0001) {
          const y = turn([t.x, t.z], -a)[1]
          add(y - width / 2)
          for (const step of [w, d])
            for (const s of [1, -1]) add(y - width / 2 + s * (2 * step + (width + t.d) / 2))
        }
      for (const block of blocks.slice(0, 8)) {
        const q = bounds(block)
        add(q.t - width)
        add(q.b)
      }
      for (const step of new Set([w, d])) {
        const spacing = step * 2 + width
        for (const start of new Set([step, 0, ...(compact ? [cd, cw] : [])])) {
          for (let i = 0; i < Math.min(limit, 24); i++) {
            const margin = start + i * spacing
            add(b.t + margin)
            add(b.b - width - margin)
          }
        }
      }
      for (const y of positions) {
        for (const [l, r] of gaps(land, blocks, y, y + width, b.l, b.r)) {
          if (r - l < Math.max(width, Math.min(pitch, minFront)) - eps || r - l > 100000) continue
          const [x, z] = turn([(l + r) / 2, y + width / 2], a)
          const t: Item = { id: uid(), k: 'road', x, z, w: r - l, d: width, a, floors: 2 }
          const k = [x, z, t.w, a].map((v) => v.toFixed(5)).join(',')
          if (keys.has(k) || !contained(t, source.land) || fixed.some((o) => overlaps(t, o))) continue
          keys.add(k)
          candidates.push(t)
          parallel.push(t)
        }
      }
      // Seed complete double-loaded streets as well as incremental branches.
      // A one-street score can underrate rows that tile the entire parcel.
      for (const depth of new Set([w, d])) {
        for (const sign of [-1, 1]) {
          const sequence: Item[] = []
          for (let i = 0; i < Math.min(limit, 24); i++) {
            const offset = depth + width / 2 + i * (depth * 2 + width)
            const y = sign === 1 ? b.t + offset : b.b - offset
            const t = parallel.find((r) => Math.abs(turn([r.x, r.z], -a)[1] - y) < eps)
            if (!t) break
            sequence.push(t)
          }
          if (sequence.length > 1) {
            assess(sequence.slice())
            if (sequence.length > 2) assess(sequence.slice(0, -1))
          }
        }
      }
    }
    // Beam search over road sets. Estimate each branch by the uninterrupted
    // rows it unlocks, then evaluate the most promising branches geometrically.
    const extent = (t: Item) => t.w * t.d
    const reachable = new Set(
      candidates.filter((t) => network({ ...source, items: [t] }).connected.length > 0),
    )
    const rank = new Map<Item, number>()
    for (const t of candidates) {
      const value = sides(source, [t]).reduce(
        (n, s) =>
          n +
          Math.max(
            ...[false, true].map((rot) => {
              const front = rot ? d : w
              if (front + eps < minFront) return 0
              return strip(s, fixed, rot ? w : d).reduce(
                (a, [l, r]) => a + Math.floor((r - l + eps) / front),
                0,
              )
            }),
          ),
        0,
      )
      rank.set(t, value * w * d - extent(t) * 0.08)
    }
    const score = (t: Item) => rank.get(t) ?? 0
    const sorted = candidates.sort((a, b) => score(b) - score(a))
    // Keep a mix of bearings, including perpendicular connectors.
    const pool = sorted
      .filter(
        (t, i) =>
          i < 48 || sorted.slice(0, i).filter((o) => Math.abs(Math.sin(o.a - t.a)) < 0.001).length < 6,
      )
      .slice(0, 96)
    const meets = (t: Item, o: Item) => overlaps(t, o) || frontage(t, [o]) > 0.01
    const next = (roads: Item[], t: Item) => {
      if (!reachable.has(t) && !roads.some((o) => meets(t, o))) return
      let benefit = score(t)
      for (const o of roads) {
        if (Math.abs(Math.sin(t.a - o.a)) < 0.001) {
          const [x, z] = turn([t.x - o.x, t.z - o.z], -o.a)
          if (Math.abs(x) * 2 >= o.w + t.w - eps) continue
          const clear = Math.abs(z) - (t.d + o.d) / 2
          if (clear < pitch - eps) return
          const loss = clear < 2 * pitch - eps ? 1 : clear < 2 * Math.max(w, d) - eps ? 0.25 : 0
          benefit -= loss * Math.min(t.w, o.w) * pitch
        } else if (overlaps(t, o)) {
          if (Math.abs(Math.sin(t.a - o.a)) < 0.7) return
          benefit -= (2 * pitch + width) * pitch
        }
      }
      return benefit
    }
    let beam = [{ roads: [] as Item[], score: 0 }]
    const nCells = (size.w * size.d) / (w * d)
    const breadth = nCells > 800 ? 4 : 9
    if (old.length) {
      for (const t of pool) {
        if (next(old, t) !== undefined) assess([...old, t])
      }
    }
    for (let level = 1; level <= Math.min(24, limit); level++) {
      const branches = new Map<string, { roads: Item[]; score: number }>()
      for (const state of beam)
        for (const t of pool) {
          const gain = next(state.roads, t)
          if (gain === undefined) continue
          const roads = [...state.roads, t],
            key = roads
              .map((o) => o.id)
              .sort()
              .join()
          if (!branches.has(key)) branches.set(key, { roads, score: state.score + gain })
        }
      if (!branches.size) break
      const sorted = [...branches.values()].sort((a, b) => b.score - a.score)
      beam = sorted.slice(0, breadth)
      for (const state of sorted.slice(0, level === 1 ? 36 : breadth)) assess(state.roads)
    }
  }
  // Only a deliberate opt-out can include lots without an internal street.
  // The relaxed alternative is always labelled separately in the preview.
  if (req.start && !opt.frontage) {
    const seed = opt.gardens || opt.spaces ? briefSeed : []
    if (seed) {
      const base = { ...source, items: seed }
      const lots = pack(base, w, d, 'Best fit')
      const plan = { ...source, items: [...seed, ...lots] }
      if (lots.length && [...access(plan).values()].some((t) => !t.ok)) {
        const s = stats(plan)
        best.set('relaxed', {
          plan,
          standard: lots.length,
          retained: 0,
          small: [],
          changedRoads: !!seed.length,
          free: s.free,
          infra: s.infra,
          value: 0,
        })
        tested++
      }
    }
  }
  const unique = new Set<Proposal>()
  const proposals = (
    ['more', 'park', 'parking', 'relaxed', 'value', 'standard', 'mixed', 'unused'] as const
  )
    .flatMap((kind) => {
      const p = best.get(kind)
      if (!p || unique.has(p)) return []
      unique.add(p)
      return [{ ...p, kind }]
    })
    .filter((p) => {
      const { items } = p.plan
      // Independently verify the finalists with the same checks as Analysis.
      if (p.kind !== 'relaxed' && [...access(p.plan).values()].some((t) => !t.ok)) return false
      if (p.extra && frontage(p.extra, network(p.plan).connected) <= 0.01) return false
      return items.every(
        (t, i) =>
          contained(t, source.land) &&
          !items.slice(0, i).some((o) => !(t.k === 'road' && o.k === 'road') && overlaps(o, t)),
      )
    })
    .slice(0, 5)
  return { tested, proposals, priced }
}
export type SearchResult = ReturnType<typeof optimize>
