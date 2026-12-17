import {
  bounds,
  area,
  corners,
  dist,
  labels,
  project,
  rad,
  simple,
  valid,
  type P,
  type Plan,
} from './plan.ts'
export function parseSurvey(text: string): P[] {
  let points: P[]
  const err = 'Use one WGS84 polygon without holes, or ordered latitude,longitude CSV rows.'
  if (/^[\[{]/.test(text.trim())) {
    const data = JSON.parse(text)
    const features = data.type === 'FeatureCollection' ? data.features : [data]
    const entries = features.filter((f: any) => f.properties?.kind === 'boundary')
    const shapes = entries.length
      ? entries
      : features.filter((f: any) => (f.geometry ?? f).type === 'Polygon')
    if (shapes.length !== 1) throw Error(err)
    const geometry = shapes[0].geometry ?? shapes[0]
    if (geometry.type !== 'Polygon' || geometry.coordinates.length !== 1) throw Error(err)
    points = geometry.coordinates[0].map(([x, y]: number[]) => [y, x])
  } else {
    const rows = text
      .trim()
      .split(/\r?\n/)
      .map((row) => row.trim())
      .filter(Boolean)
    if (/^lat(itude)?\s*,\s*(lon|lng|longitude)$/i.test(rows[0])) rows.shift()
    points = rows.map((row) => {
      const parts = row.split(',')
      if (parts.length !== 2 || parts.some((q) => !q.trim())) throw Error(err)
      return [Number(parts[0]), Number(parts[1])]
    })
  }
  if (
    !points.every(
      ([lat, lon]) =>
        Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) < 86 && Math.abs(lon) <= 180,
    )
  )
    throw Error(err)
  if (points.length > 1 && dist(points[0], points[points.length - 1]) < 1e-10) points.pop()
  const land = project(points)
  if (!simple(land) || Math.max(bounds(land).w, bounds(land).d) >= 50000)
    throw Error('Check boundary order, size and repeated corners. Up to 300 points are supported.')
  return points
}
export function unproject([lat, lng]: P, [x, z]: P): P {
  const scale = (6371008.8 * rad) / 0.3048
  return [lat - z / scale, ((lng + x / (scale * Math.cos(lat * rad)) + 540) % 360) - 180]
}
export function exportGeo(plan: Plan) {
  if (!plan.geo?.length) throw Error('A mapped boundary is required.')
  const origin = plan.geo[0]
  const feature = (p: P[], kind: string, name: string, additional = {}) => {
    const ring = p.map((q) => {
      const [lat, lng] = unproject(origin, q)
      return [lng, lat]
    })
    const winding = ring.reduce((sum, [x, y], i) => {
      const q = ring[(i + 1) % ring.length]
      return sum + x * q[1] - y * q[0]
    }, 0)
    // Keep the survey origin fixed when correcting GeoJSON winding.
    if (winding < 0) ring.splice(1, ring.length - 1, ...ring.slice(1).reverse())
    return {
      type: 'Feature',
      properties: { name, kind, area_ft2: area(p), ...additional },
      geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] },
    }
  }
  let number = 0
  return {
    type: 'FeatureCollection',
    features: [
      feature(plan.land, 'boundary', plan.name),
      ...plan.items.map((t, i) =>
        feature(
          corners(t),
          t.k,
          t.k === 'plot' ? 'P' + String(++number).padStart(2, '0') : labels[t.k] + ' ' + (i + 1),
          {
            id: t.id,
            width_ft: t.w,
            depth_ft: t.d,
            angle_deg: t.a / rad,
            floors: ['house', 'flats'].includes(t.k) ? t.floors : 0,
          },
        ),
      ),
    ],
  }
}
export function adjustBoundary(plan: Plan, geo: P[]): Plan | null {
  if (!plan.geo?.length || geo.length < 3) return null
  const [x, z] = project([geo[0], plan.geo[0]])[1]
  const next = {
    ...plan,
    geo,
    land: project(geo),
    items: plan.items.map((t) => ({ ...t, x: t.x + x, z: t.z + z })),
  }
  return next.items.every((o) => valid(o, next)) ? next : null
}
