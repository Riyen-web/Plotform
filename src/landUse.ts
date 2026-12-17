import { corners, landUse, type LandUse, type P, type Plan } from './plan'

export const categories = {
  plots: { name: 'Residential', color: '#367dfa' },
  infra: { name: 'Roads & parking', color: '#acbad4' },
  green: { name: 'Green space', color: '#24c887' },
  free: { name: 'Unused land', color: '#ffb855' },
} satisfies Record<LandUse, { name: string; color: string }>

export function highlightLand(
  ctx: CanvasRenderingContext2D,
  plan: Plan,
  site: P[],
  group: LandUse,
  project: (p: P, elevation: number) => P,
) {
  const free = group === 'free'
  const contour = new Path2D(),
    mask = new Path2D()
  function ring(path: Path2D, points: P[]) {
    path.moveTo(...points[0])
    for (let i = 1; i < points.length; i++) path.lineTo(...points[i])
    path.closePath()
  }
  ring(contour, site)
  for (const item of plan.items) {
    if (!free && landUse[item.k] !== group) continue
    const pts = corners(item)
    // One nonzero fill covers crossed roads once, even with reverse-traced sites.
    const winding = pts.reduce((sum, [x, y], i) => {
      const [u, v] = pts[(i + 1) % pts.length]
      return sum + x * v - y * u
    }, 0)
    if (winding < 0) pts.reverse()
    ring(
      mask,
      pts.map((p) => project(p, 0.25)),
    )
  }
  const color = categories[group].color
  const tint = color + (group === 'infra' ? 'bb' : '94')
  const shade = '#091b3559'
  ctx.save()
  ctx.clip(contour)
  ctx.fillStyle = free ? tint : shade
  ctx.fill(contour)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = free ? '#ffc366' : '#ffffffeb'
  // Keep only the outside edge on intersections and unused strips. Shared
  // boundaries inside the occupied area must not look like empty slivers.
  const outerOnly = free || group === 'infra'
  if (outerOnly) {
    ctx.lineWidth = 3
    ctx.stroke(mask)
    if (free) ctx.stroke(contour)
  }
  // The annotation canvas is still empty beneath this overlay. Cut the occupied
  // footprints out before painting them, preserving holes and thin leftover strips.
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = '#000'
  ctx.fill(mask)
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = free ? shade : tint
  ctx.fill(mask)
  if (!outerOnly) {
    ctx.lineWidth = 1.6
    ctx.stroke(mask)
  }
  ctx.restore()
}
