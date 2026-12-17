import { pack, type Plan, type Orientation } from './plan.ts'
import { compareRow, network, limits } from './metrics.ts'
export type Task = {
  base: Plan
  w: number
  d: number
  mode: Orientation
  roadOnly: boolean
  connected: boolean
}
export type Candidate = ReturnType<typeof solve>
export function solve({ base, w, d, mode, roadOnly, connected }: Task) {
  const eligible = connected ? network(base).connected : undefined
  if (connected && !eligible?.length)
    throw Error('Connect a road to a boundary edge to use the route filter.')
  const plots = pack(base, w, d, mode, roadOnly || connected, eligible, (base.rules ?? limits).front)
  return { ...compareRow(base, plots), w, d }
}
export function shapes({ w, d }: Task) {
  const area = w * d
  const values = [w, ...[0.4, 0.5, 0.6, 0.75, 0.85, 1].map((r) => Math.sqrt(area * r)), d]
  return values.filter(
    (x, i) => x >= 1 && area / x >= 1 && values.slice(0, i).every((v) => Math.abs(v - x) > 0.001),
  )
}
