import {
  fitEnds,
  magnetPoint,
  targets,
  segment,
  roadSides,
  endpoints,
  type Target,
  type RoadGuide,
} from './roads'
import { access, limits, parcels } from './metrics'
import { highlightLand } from './landUse'
import { useEffect, useRef, type MutableRefObject } from 'react'
import { useUnits } from './Measurement'
import * as T from 'three'
import { ground, buildings, release, assetsReady, environment, lawn, contacts } from './model'
import {
  resizeCorner,
  drawFootprint,
  fourCorners,
  footprint,
  fittedBox,
  edgeLengths,
  pivot,
  rotateBy,
  bounds,
  corners,
  create,
  dist,
  inside,
  rad,
  snap,
  turn,
  valid,
  type Plan,
  type P,
  type Item,
  type Kind,
  type LandUse,
} from './plan'
export type Tool = Kind | 'select' | 'pan' | 'measure'
export type Controls = {
  model: (presentation?: boolean) => Promise<ArrayBuffer>
  zoom: (f: number) => void
  fit: () => void
  north: () => void
  picture: () => string
  reset: () => void
}
export type Layers = {
  access: boolean
  setbacks: boolean
  free: boolean
  dimensions: boolean
  numbers: boolean
  boundary: boolean
  grid: boolean
}
type Props = {
  highlight: LandUse | null
  lightMode: string
  present: boolean
  focusId: string
  drawing: P[] | null
  trace: (points: P[]) => void
  editSize: (axis: number) => void
  draft?: Item
  pin: number
  guide?: RoadGuide
  context: boolean
  street: boolean
  sun: number
  playing: boolean
  pause: () => void
  plan: Plan
  tool: Tool
  selected: string | null
  magnet: boolean
  layers: Layers
  flat: boolean
  template: Item
  api: MutableRefObject<Controls | null>
  commit: (p: Plan, id?: string) => void
  select: (s: string | null) => void
  notify: (message: string) => void
  toolChange: (t: Tool) => void
}
const TAU = Math.PI * 2
export function Scene(props: Props) {
  const u = useUnits(),
    unit = useRef(u)
  unit.current = u
  const host = useRef<HTMLDivElement>(null),
    latest = useRef(props),
    update = useRef(() => {})
  latest.current = props
  useEffect(() => {
    const root = host.current!,
      compass = document.querySelector<HTMLElement>('.needle')!
    const scene = new T.Scene(),
      ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100000),
      lens = new T.PerspectiveCamera(31, 1, 1, 100000)
    let cam: T.PerspectiveCamera | T.OrthographicCamera = ortho
    let backdrop: T.Group, shade: T.Mesh
    let sky: T.Texture | null = null,
      prevContext = false,
      walking = false,
      walkYaw = 0,
      pitch = 0.04
    let eye: P = [0, 0]
    const keyset = new Set<string>()
    const haze = new T.FogExp2(0xcddde3, 0.00082)
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    renderer.shadowMap.enabled = true
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.89
    scene.environmentIntensity = 0.29
    renderer.shadowMap.type = T.PCFShadowMap
    const under = document.createElement('canvas'),
      over = document.createElement('canvas')
    root.append(under, renderer.domElement, over)
    const handles = ['A', 'B', 'C', 'D', 'Rotate'].map((name, i) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.hidden = true
      el.dataset.handle = String(i)
      el.className = i === 4 ? 'rotation-handle' : 'corner-handle'
      el.title = i === 4 ? 'Drag to rotate' : 'Drag corner ' + name
      el.setAttribute('aria-label', el.title)
      el.textContent = i === 4 ? '↻' : name
      root.append(el)
      return el
    })
    const dimensions = [0, 1, 2, 3].map((i) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'edit-dimension'
      button.hidden = true
      button.addEventListener('pointerdown', (e) => e.stopPropagation())
      button.addEventListener('click', () => latest.current.editSize(i))
      root.append(button)
      return button
    })
    const bg = under.getContext('2d')!,
      ctx = over.getContext('2d')!
    const light = new T.DirectionalLight(0xffe0b7, 3.3)
    light.castShadow = true
    light.shadow.mapSize.set(2048, 2048)
    light.shadow.bias = -0.00022
    light.shadow.normalBias = 0.15
    light.shadow.radius = 2.3
    const ambient = new T.HemisphereLight(0xdce8ff, 0xd9ccbc, 0.79)
    scene.add(light, light.target, ambient)
    const boundary = new T.LineLoop(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0x156bfa }))
    scene.add(boundary)
    let checks: ReturnType<typeof access> | undefined, unused: ReturnType<typeof parcels> | undefined
    let prev: Plan | undefined,
      sel: string | null = null,
      site: T.Group,
      models: T.Group
    let moving: T.Group | undefined,
      stamp = '',
      baselineHidden = false
    function clearPreview() {
      if (moving) {
        release(moving)
        moving = undefined
        stamp = ''
      }
      if (baselineHidden) {
        release(models)
        models = buildings(latest.current.plan.items, latest.current.selected)
        scene.add(models)
        baselineHidden = false
      }
      renderer.shadowMap.needsUpdate = true
    }
    function showPreview(o: Item) {
      if (o.k === 'road' && down?.mode !== 'move') {
        overlay()
        return
      }
      const key = [o.k, o.w, o.d, o.floors, o.a, o.shape, o.villa, o.reverse, o.wall].join(',')
      if (!moving || stamp !== key) {
        if (moving) release(moving)
        moving = buildings([{ ...o, x: 0, z: 0 }], null)
        scene.add(moving)
        stamp = key
        if (down?.mode === 'move' && !baselineHidden) {
          release(models)
          models = buildings(
            latest.current.plan.items.filter((t) => t.id !== o.id),
            null,
          )
          scene.add(models)
          baselineHidden = true
        }
      }
      moving.position.set(o.x, 0.14, o.z)
      draw()
    }
    renderer.shadowMap.autoUpdate = false
    let exporting = false
    let W = 1,
      H = 1,
      dpr = 1,
      scale = 1,
      base = 1,
      yaw = 0.43,
      tilt = 0.68,
      targetTilt = tilt,
      zoom = 1,
      goal = 1,
      pan: P = [0, 0],
      center: P = [0, 0],
      frame = 0
    let anchor: P | undefined,
      mouse: P | undefined,
      ghost: Item | undefined,
      ok = false,
      measure: P[] = []
    let anchoredToTarget = false,
      activeTarget: Target | undefined,
      snapTargets: Target[] = [],
      prevGuide: RoadGuide | undefined
    let prevTool: Tool = 'select',
      lastFlat = false
    let prevDrawing: P[] | null = null
    let down:
      | {
          screen: P
          yaw: number
          tilt: number
          pan: P[]
          point: P
          corner?: number
          rotating?: boolean
          hit?: Item
          mode: string
          moved: boolean
        }
      | undefined
    const pointers = new Map<number, P>()
    let pinch = 0
    function at([x, z]: P, y = 0): P {
      const v = new T.Vector3(x, y, z).project(cam)
      return [((v.x + 1) * W) / 2, ((1 - v.y) * H) / 2]
    }
    function world([x, y]: P): P {
      const v = new T.Vector3((x / W) * 2 - 1, 1 - (y / H) * 2, 0).unproject(cam),
        dir =
          cam === lens ? v.clone().sub(cam.position).normalize() : cam.getWorldDirection(new T.Vector3())
      if (dir.y > -0.0005) return [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER]
      v.addScaledVector(dir, -v.y / dir.y)
      return [v.x, v.z]
    }
    let shiftX = 0,
      shiftY = 0
    // Refit the actual polygon after an orbit. Compute extrema in the camera
    // plane and allow room for labels and controls on every side.
    let focused: Item | undefined
    function frameLand() {
      const { land, items } = focused
        ? { land: corners(focused), items: [focused] }
        : latest.current.plan
      const b = bounds(land),
        c = Math.cos(yaw),
        s = Math.sin(yaw),
        st = Math.sin(tilt),
        ct = Math.cos(tilt)
      const targetWidth = Math.max(W * 0.62, W - 132),
        targetHeight = Math.max(H * 0.42, H - (window.innerWidth <= 600 ? 284 : 210))
      const vertices: number[][] = []
      const point = ([x, z]: P, y: number) => {
        const a = (x - b.x) * c - (z - b.z) * s,
          q = (x - b.x) * s + (z - b.z) * c
        vertices.push([a, q * st - y * ct, q * ct + y * st])
      }
      land.forEach((p) => point(p, 0))
      for (const item of items)
        if (item.k === 'flats' || item.k === 'house') {
          const h =
            (item.floors * (item.k === 'flats' ? 8.6 : 10.5) + 7) *
            Math.min(1.25, item.w / (item.k === 'flats' ? 60 : 30), item.d / 60)
          corners(item).forEach((p) => point(p, h))
        }
      const f = H / (2 * Math.tan(15.5 * rad))
      let R = Math.max(1, b.w, b.d) * 2
      let left = 0,
        right = 0,
        top = 0,
        bottom = 0
      for (let k = 0; k < 9; k++) {
        left = top = Infinity
        right = bottom = -Infinity
        for (const [x, y, z] of vertices) {
          const scale = f / Math.max(0.001, R - z)
          left = Math.min(left, x * scale)
          right = Math.max(right, x * scale)
          top = Math.min(top, y * scale)
          bottom = Math.max(bottom, y * scale)
        }
        const ratio = Math.max((right - left) / targetWidth, (bottom - top) / targetHeight)
        if (Math.abs(1 - ratio) < 0.0001 || k === 8) break
        R *= 0.29 + 0.71 * ratio
      }
      base = f / R
      shiftX = (left + right) / 2
      shiftY = (top + bottom) / 2 + (window.innerWidth <= 600 ? 36 : 5)
    }
    function camera() {
      const { land } = latest.current.plan,
        b = bounds(land),
        s = Math.max(100, b.w, b.d)
      const target = focused ? bounds(corners(focused)) : b
      center = [target.x + pan[0], target.z + pan[1]]
      const context = latest.current.context && !lastFlat
      if (context && !walking && W > 10 && H > 10) frameLand()
      scale = base * zoom
      if (backdrop) backdrop.visible = context
      if (shade) shade.visible = context
      cam = context ? lens : ortho
      scene.background = context ? sky : null
      scene.fog = context ? haze : null
      const range = H / (2 * scale * Math.tan(15.5 * rad))
      haze.density = walking ? 0.0021 : 0.00047 * Math.min(1, 440 / range)
      if (walking) {
        lens.fov = 66
        cam.position.set(eye[0], 5.7, eye[1])
        cam.up.set(0, 1, 0)
        cam.lookAt(eye[0] - Math.sin(walkYaw), 5.7 + Math.tan(pitch), eye[1] - Math.cos(walkYaw))
      } else {
        lens.fov = 31
        const R = context ? range : s * 3
        cam.position.set(
          center[0] + R * Math.cos(tilt) * Math.sin(yaw),
          R * Math.sin(tilt),
          center[1] + R * Math.cos(tilt) * Math.cos(yaw),
        )
        cam.up.set(-Math.sin(yaw), 0.01, -Math.cos(yaw))
        cam.lookAt(center[0], 0, center[1])
      }
      lens.aspect = W / H
      lens.near = walking ? 0.15 : Math.max(0.3, range / 120)
      lens.far = Math.max(5000, range + s * 14)
      ortho.far = s * 9
      ortho.left = -W / scale / 2
      ortho.right = -ortho.left
      ortho.top = (H / scale) * 0.485
      ortho.bottom = ortho.top - H / scale
      if (cam === lens) lens.setViewOffset(W, H, walking ? 0 : shiftX, walking ? 0 : shiftY, W, H)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
    }
    function fit() {
      const b = bounds(latest.current.plan.land),
        cs = Math.abs(Math.cos(yaw)),
        sn = Math.abs(Math.sin(yaw))
      base = Math.min(
        (W - Math.min(W * 0.14, 106)) / (b.w * cs + b.d * sn),
        (H - Math.min(H * 0.25, 169)) /
          ((b.w * sn + b.d * cs) * Math.sin(targetTilt) + Math.min(42, b.d * 0.23)),
      )

      goal = zoom = 1
      pan = [0, 0]
      draw()
    }
    function resize() {
      W = Math.max(1, root.clientWidth)
      H = Math.max(1, root.clientHeight)
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      renderer.setPixelRatio(dpr)
      renderer.setSize(W, H)
      for (const c of [under, over]) {
        c.width = Math.round(W * dpr)
        c.height = Math.round(H * dpr)
        c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
      fit()
    }
    function path(c: CanvasRenderingContext2D, p: P[], close = true) {
      c.beginPath()
      p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
      if (close) c.closePath()
    }
    function label([x, y]: P, text: string, paint = '#243852', fill = '#fff', font = 12) {
      if (x < -100 || x > W + 100 || y < -30 || y > H + 30) return
      ctx.save()
      ctx.font = 'bold ' + font + 'px Inter Variable, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const w = ctx.measureText(text).width + 18,
        h = font + 12
      if (fill) {
        ctx.shadowColor = '#15375b27'
        ctx.shadowBlur = 9
        ctx.shadowOffsetY = 2
        ctx.fillStyle = fill
        ctx.beginPath()
        ctx.roundRect(x - w / 2, y - h / 2, w, h, 7)
        ctx.fill()
        ctx.shadowColor = 'transparent'
      }
      ctx.fillStyle = paint
      ctx.fillText(text, x, y + 0.8)
      ctx.restore()
    }
    function dot([x, y]: P, r = 4) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, TAU)
      ctx.fillStyle = '#fff'
      ctx.fill()
      ctx.strokeStyle = '#226bf1'
      ctx.lineWidth = 2
      ctx.stroke()
    }
    function outlineItem(o: Item, good = true) {
      const poly = corners(o).map((p) => at(p, 0.4))
      path(ctx, poly)
      ctx.fillStyle = good ? '#2176ff33' : '#ff473955'
      ctx.strokeStyle = good ? '#106eff' : '#f04333'
      ctx.lineWidth = 2.6
      ctx.fill()
      ctx.stroke()
      if (!ghost || good) poly.forEach((p) => dot(p, 3.6))
      if (ghost)
        label(
          at([o.x, o.z]),
          down?.rotating
            ? +(o.a / rad).toFixed(3) + '°'
            : o.shape
              ? unit.current.space(footprint(o))
              : unit.current.size(o.w, o.d),
          good ? '#1965f6' : '#d23b2c',
        )
    }
    function overlay() {
      for (const button of dimensions) button.hidden = true
      for (const button of handles) button.hidden = true
      ctx.clearRect(0, 0, W, H)
      const { plan, layers, selected } = latest.current,
        poly = plan.land.map((p) => at(p, 0.25)),
        b = bounds(poly)
      if (walking || latest.current.present) return
      const highlight = !exporting && latest.current.highlight
      if (highlight) highlightLand(ctx, plan, poly, highlight, at)
      if (layers.boundary) {
        if (!plan.items.length) {
          path(ctx, poly)
          ctx.lineWidth = 2.25
          ctx.strokeStyle = '#2369ef'
          ctx.stroke()
        }
        // Render the outline in world space so buildings occlude the rear edges.
        poly.forEach((p) => dot(p, 5))
      }
      const annotations: P[] = []
      if (layers.dimensions)
        poly.forEach(([x, y], i) => {
          const j = (i + 1) % poly.length,
            [u, v] = poly[j],
            L = dist([x, y], [u, v])
          if (L < 72) return
          let nx = (y - v) / L,
            ny = (u - x) / L
          if (nx * ((x + u) / 2 - b.x) + ny * ((y + v) / 2 - b.z) < 0) {
            nx = -nx
            ny = -ny
          }
          const offset = latest.current.tool === 'road' && !exporting ? 28 + Math.abs(nx) * 28 : 24
          const location: P = [(x + u) / 2 + nx * offset, (y + v) / 2 + ny * offset]
          annotations.push(location)
          label(location, unit.current.measure(dist(plan.land[i], plan.land[j])))
        })
      if (!highlight && layers.free) {
        if (unused === undefined) unused = parcels(plan)
        for (const piece of unused ?? []) {
          ctx.beginPath()
          for (const ring of piece.polygon) {
            ring.forEach((p, i) => {
              const [x, y] = at(p, 0.24)
              if (i) ctx.lineTo(x, y)
              else ctx.moveTo(x, y)
            })
            ctx.closePath()
          }
          ctx.fillStyle = '#ff952caa'
          ctx.fill('evenodd')
        }
      }
      if (!highlight && (layers.access || layers.setbacks)) {
        if (layers.access && !checks) checks = access(plan)
        for (const item of plan.items)
          if (['house', 'flats', 'plot'].includes(item.k)) {
            if (layers.access) {
              const ok = checks?.get(item.id)?.ok
              path(
                ctx,
                corners(item).map((p) => at(p, 0.35)),
              )
              ctx.fillStyle = ok ? '#0aaa8888' : '#ec4640a6'
              ctx.fill()
              ctx.lineWidth = 1.5
              ctx.strokeStyle = ok ? '#007b66' : '#c42720'
              ctx.stroke()
            }
            if (layers.setbacks) {
              const fit = fittedBox(item)
              const margin = (plan.rules ?? limits).setback
              if (Math.min(fit.w, fit.d) > margin * 2) {
                path(
                  ctx,
                  corners({ ...fit, w: fit.w - 2 * margin, d: fit.d - 2 * margin }).map((p) =>
                    at(p, 0.37),
                  ),
                )
                ctx.setLineDash([5, 4])
                ctx.strokeStyle = '#1d47b5'
                ctx.lineWidth = 1.6
                ctx.stroke()
                ctx.setLineDash([])
              }
            }
          }
      }
      if (layers.numbers && (!highlight || highlight === 'plots')) {
        let i = 0
        for (const o of plan.items)
          if (o.k === 'plot') {
            i++
            const size = Math.min(o.w, o.d) * scale
            if (size > 23)
              label(
                at([o.x, o.z], 0.3),
                'P' + String(i).padStart(2, '0'),
                highlight ? '#fff' : '#173626',
                size > 48 ? (highlight ? '#134ba8' : '#ffffffbd') : '',
                Math.min(14, Math.max(9, size * 0.16)),
              )
          }
      }
      const current = plan.items.find((o) => o.id === selected)
      if (exporting) return
      const { guide, tool, magnet } = latest.current
      const trace = latest.current.drawing
      if (trace) {
        const verts =
          mouse && (!trace.length || dist(trace[trace.length - 1], mouse) > 0.001)
            ? [...trace, mouse]
            : trace
        const pts = verts.map((q) => at(q, 0.3))
        const done = verts.length === 4
        const candidate = done ? fourCorners(latest.current.template, verts) : undefined
        const good = (!mouse || inside(mouse, plan.land)) && (!candidate || valid(candidate, plan))
        const color = good ? '#105cf2' : '#d5273e'
        if (pts.length > 1) {
          ctx.save()
          path(ctx, pts, done)
          ctx.strokeStyle = color
          ctx.lineWidth = 2.5
          ctx.stroke()
          if (done && candidate) {
            ctx.fillStyle = good ? '#125bff36' : '#e11b3633'
            ctx.fill()
            label(
              at([candidate.x, candidate.z]),
              unit.current.space(footprint(candidate)),
              '#fff',
              color,
            )
          } else if (pts.length === 3) {
            path(ctx, [pts[2], pts[0]], false)
            ctx.setLineDash([4, 5])
            ctx.stroke()
          }
          ctx.restore()
          pts.forEach(([x, y], i) => {
            const j = (i + 1) % pts.length
            if (!done && j === 0) return
            const [u, v] = pts[j]
            if (dist(pts[i], pts[j]) > 55)
              label(
                [(x + u) / 2, (y + v) / 2],
                unit.current.measure(dist(verts[i], verts[j])),
                color,
                'white',
                11,
              )
          })
        }
        pts.forEach(([x, y], i) => {
          dot([x, y], 5)
          label([x + 16, y - 16], 'ABCD'[i], '#fff', i === trace.length ? color : '#193654', 10)
        })
      }
      if ((tool === 'road' || tool === 'measure') && magnet) {
        ctx.save()
        for (const target of snapTargets.slice(0, 2 * plan.land.length + 1)) {
          if (target.label !== 'Midpoint' && target.label !== 'Site centre') continue
          const [x, y] = at(target.point)
          if (guide && guide.ends.some((q) => dist(at(q), [x, y]) < 16)) continue
          ctx.beginPath()
          ctx.moveTo(x, y - 5)
          ctx.lineTo(x + 5, y)
          ctx.lineTo(x, y + 5)
          ctx.lineTo(x - 5, y)
          ctx.closePath()
          ctx.fillStyle = '#fff'
          ctx.fill()
          ctx.strokeStyle = '#185cc9'
          ctx.lineWidth = 1.6
          ctx.stroke()
        }
        ctx.restore()
      }
      if (tool === 'road' && guide) {
        const [p, q] = guide.ends.map((v) => at(v))
        ctx.save()
        path(
          ctx,
          corners(guide.road).map((v) => at(v)),
        )
        ctx.fillStyle = anchor ? '#07656021' : '#00686250'
        ctx.fill()
        ctx.strokeStyle = '#065e58'
        ctx.lineWidth = 1.2
        ctx.stroke()
        const axis = guide.ends.map((v, i) => {
          const [dx, dz] = turn([guide.gaps[i] * (i ? 1 : -1), 0], guide.road.a)
          return at([v[0] + dx, v[1] + dz])
        })
        path(ctx, axis, false)
        ctx.lineWidth = 2.8
        ctx.strokeStyle = '#064e50'
        ctx.stroke()
        ctx.setLineDash([7, 5])
        ctx.strokeStyle = '#e2fff9'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.restore()
        for (const [x, y] of [p, q]) {
          ctx.beginPath()
          ctx.arc(x, y, 6, 0, TAU)
          ctx.fillStyle = '#087b71'
          ctx.fill()
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = 2
          ctx.stroke()
        }
        if (!anchor && !activeTarget)
          label([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], '50 / 50 · Guide', '#fff', '#065e58', 12)
      }
      if (current && !ghost) {
        const { draft, pin } = latest.current
        const item = draft ?? current,
          good = !draft || valid(item, plan)
        if (draft) {
          ctx.save()
          path(
            ctx,
            corners(current).map((p) => at(p, 0.4)),
          )
          ctx.setLineDash([4, 4])
          ctx.strokeStyle = '#ffffff'
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.restore()
        }
        outlineItem(item, good)
        const pts = corners(item).map((p) => at(p, 0.4))
        const mid = at([item.x, item.z], 0.4)
        const box = bounds(pts)
        if (box.r >= 0 && box.l < W && box.b >= 0 && box.t < H) {
          const handle = (i: number, x: number, y: number) => {
            const el = handles[i]
            el.hidden = false
            el.style.left = x + 'px'
            el.style.top = y + 'px'
            el.classList.toggle('fixed', pin === i)
          }
          pts.forEach(([x, y], i) => handle(i, x, y))
          const top = box.t > 139
          const hy = top ? box.t - 70 : Math.min(H - 30, box.b + 70)
          let hx = Math.max(20, Math.min(W - 20, box.x))
          if (annotations.some(([x, y]) => Math.abs(x - hx) < 62 && Math.abs(y - hy) < 34))
            hx += hx > W - 102 ? -78 : 78
          ctx.save()
          path(ctx, [[hx, hy], at(pivot(item, pin), 0.4)], false)
          ctx.strokeStyle = '#0d428e'
          ctx.setLineDash([3, 4])
          ctx.lineWidth = 1.5
          ctx.stroke()
          ctx.restore()
          handle(4, hx, hy)
          const placed: P[] = [[hx, hy]]
          const lengths = edgeLengths(item)
          dimensions.forEach((button, i) => {
            if (!item.shape && i > 1) return
            const axis = item.shape
              ? ['AB', 'BC', 'CD', 'DA'][i]
              : item.k === 'road'
                ? ['length', 'road width'][i]
                : ['width', 'depth'][i]
            const value = unit.current.measure(lengths[i])
            button.setAttribute('aria-label', 'Edit ' + axis)
            button.title = 'Edit ' + axis + ' · ' + value
            button.textContent = value
            button.classList.toggle('invalid', !good)
            const j = item.shape ? i : i ? 3 : 0
            const [x, y] = pts[j],
              [u, v] = pts[(j + 1) % 4]
            const len = Math.max(1, dist([x, y], [u, v]))
            let nx = (v - y) / len,
              ny = (x - u) / len
            if ((x - mid[0]) * nx + (y - mid[1]) * ny < 0) {
              nx = -nx
              ny = -ny
            }
            const offset = 29 + Math.abs(nx) * 30
            let sx = (x + u) / 2 + nx * offset,
              sy = (y + v) / 2 + ny * offset
            if (Math.min(box.w, box.d) < 53) {
              sx = mid[0] + (i % 2 ? 49 : -49)
              sy = i < 2 ? box.t - 31 : box.b + 31
            }
            for (
              let k = 0;
              k < 6 && pts.some(([a, b]) => Math.abs(a - sx) < 54 && Math.abs(b - sy) < 26);
              k++
            ) {
              sx += nx * 7
              sy += ny * 7
            }
            sx = Math.max(50, Math.min(W - 50, sx))
            sy = Math.max(18, Math.min(H - 18, sy))
            for (
              let k = 0;
              k < 4 && placed.some(([a, b]) => Math.abs(a - sx) < 91 && Math.abs(b - sy) < 30);
              k++
            ) {
              sx = Math.max(49, Math.min(W - 49, sx + (sx >= mid[0] ? 55 : -55)))
              if (k > 0) sy += sy > H - 55 ? -34 : 34
            }
            placed.push([sx, sy])
            button.style.left = sx + 'px'
            button.style.top = sy + 'px'
            button.hidden = false
          })
        }
      }
      if (ghost) {
        if (tool === 'road') {
          const poly = corners(ghost).map((q) => at(q, 0.4))
          path(ctx, poly)
          ctx.fillStyle = ok ? '#135dfa4d' : '#f4433650'
          ctx.fill()
          ctx.strokeStyle = ok ? '#105eee' : '#e33636'
          ctx.lineWidth = 2
          ctx.stroke()
          const [a, b] = roadSides(plan.land, ghost)
          const part = (100 * a) / (a + b || 1)
          label(
            at([ghost.x, ghost.z]),
            ok
              ? unit.current.measure(ghost.w) +
                  ' · ' +
                  (a + b > 1e-6
                    ? part.toFixed(1) + '% / ' + (100 - part).toFixed(1) + '%'
                    : 'Entire site')
              : 'Blocked',
            '#fff',
            ok ? '#184fba' : '#b32e25',
          )
        } else {
          outlineItem(ghost, ok)
          if (ghost.shape) {
            const pts = corners(ghost).map((p) => at(p, 0.4))
            const lengths = edgeLengths(ghost)
            pts.forEach(([x, y], i) => {
              const [a, b] = pts[(i + 1) % 4]
              if (dist([x, y], [a, b]) > 65)
                label(
                  [(x + a) / 2, (y + b) / 2],
                  unit.current.measure(lengths[i]),
                  '#fff',
                  ok ? '#1158d5' : '#be2939',
                  11,
                )
            })
          }
        }
      }
      const line = anchor && mouse ? [anchor, mouse] : measure
      if (anchor && tool === 'road' && !ghost) dot(at(anchor), 5)
      if (line.length === 2 && !(ghost && tool === 'road') && dist(line[0], line[1]) > 0.001) {
        const p = at(line[0]),
          q = at(line[1])
        path(ctx, [p, q], false)
        ctx.lineWidth = 2
        ctx.strokeStyle = '#1765f5'
        ctx.stroke()
        dot(p)
        dot(q)
        if (!ghost)
          label(
            [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 17],
            unit.current.measure(dist(...(line as [P, P]))),
          )
      }
      if (ghost && tool === 'road') for (const q of endpoints(ghost)) dot(at(q), 4)
      if (activeTarget && magnet) {
        const [x, y] = at(activeTarget.point)
        ctx.beginPath()
        ctx.arc(x, y, 9, 0, TAU)
        ctx.lineWidth = 2
        ctx.strokeStyle = '#ffdc74'
        ctx.stroke()
        dot([x, y], 4)
        const positions: P[] = [
          [x, y - 32],
          [x, y + 32],
          [x - 66, y],
          [x + 66, y],
        ]
        const position = positions.find(
          ([sx, sy]) =>
            sx > 54 &&
            sx < W - 54 &&
            sy > 15 &&
            sy < H - 15 &&
            annotations.every(([u, v]) => Math.abs(u - sx) > 95 || Math.abs(v - sy) > 28),
        )
        label(
          position ?? [Math.min(W - 58, Math.max(58, x)), y < 50 ? y + 32 : y - 30],
          activeTarget.label,
          '#132343',
          '#ffdf87',
          11,
        )
      }
    }
    function draw() {
      camera()
      const siteBounds = bounds(latest.current.plan.land),
        length = Math.max(80, siteBounds.w, siteBounds.d)
      const warm = latest.current.lightMode === 'Golden hour',
        cloud = latest.current.lightMode === 'Overcast'
      const angle = latest.current.sun * rad - (warm ? 1.37 : 0.96)
      light.color.set(warm ? 0xffba78 : cloud ? 0xe6f2ff : 0xffe0b7)
      light.intensity = warm ? 4.1 : cloud ? 0.83 : 3.3
      ambient.intensity = warm ? 0.64 : cloud ? 1.48 : 0.79
      scene.environmentIntensity = warm ? 0.25 : cloud ? 0.49 : 0.29
      haze.color.set(warm ? 0xf9d7aa : 0xcddde3)
      renderer.toneMappingExposure = warm ? 0.95 : cloud ? 0.92 : 0.89
      light.position.set(
        siteBounds.x + Math.sin(angle) * length * 0.89,
        length * (warm ? 0.375 : cloud ? 1.38 : 0.86),
        siteBounds.z + Math.cos(angle) * length * 0.89,
      )
      const { plan, layers } = latest.current
      bg.clearRect(0, 0, W, H)
      if (layers.grid && cam === ortho) {
        const reach = Math.hypot(W, H) / scale / Math.sin(tilt),
          gap = 2 ** Math.round(Math.log2(49 / scale))
        bg.strokeStyle = '#ffffff54'
        bg.lineWidth = 1
        for (let i = 0; i < 2; i++) {
          for (let k = Math.floor((center[i] - reach) / gap); k * gap < center[i] + reach; k++) {
            const f = (v: number): P => (i ? [v, k * gap] : [k * gap, v])
            path(bg, [at(f(center[1 - i] - reach)), at(f(center[1 - i] + reach))], false)
            bg.stroke()
          }
        }
      }
      if (cam === ortho) {
        bg.save()
        const { w, d } = bounds(plan.land)
        bg.filter = 'blur(' + Math.min(W * 0.04, 29) * dpr + 'px)'
        path(
          bg,
          plan.land.map((p) => at(p, -Math.min(w, d, 200) * 0.12)),
        )
        bg.fillStyle = '#226b9f55'
        bg.fill()
        bg.restore()
      }
      const real = cam === lens
      const left = real && !exporting ? Math.round(root.getBoundingClientRect().left) : 0
      const view = real && !exporting ? root.parentElement!.clientWidth : W
      if (
        renderer.domElement.width !== Math.floor(view * dpr) ||
        renderer.domElement.height !== Math.floor(H * dpr)
      )
        renderer.setSize(view, H)
      renderer.domElement.style.left = -left + 'px'
      renderer.domElement.style.width = view + 'px'
      if (real) {
        lens.setViewOffset(W, H, (walking ? 0 : shiftX) - left, walking ? 0 : shiftY, view, H)
        lens.aspect = W / H
        lens.updateProjectionMatrix()
      }
      renderer.render(scene, cam)
      if (real) lens.setViewOffset(W, H, walking ? 0 : shiftX, walking ? 0 : shiftY, W, H)
      if (compass) compass.style.transform = 'rotate(' + -(walking ? walkYaw : yaw) + 'rad)'
      overlay()
    }
    function animate() {
      if (frame) return
      let last = performance.now()
      const tick = () => {
        const now = performance.now()
        if (walking && keyset.size) {
          const speed = Math.min(70, now - last) * 0.012
          const step = turn(
            [
              (Number(keyset.has('d')) - Number(keyset.has('a'))) * speed,
              (Number(keyset.has('s')) - Number(keyset.has('w'))) * speed,
            ],
            -walkYaw,
          )
          eye = [eye[0] + step[0], eye[1] + step[1]]
        }
        if (latest.current.playing) yaw = (yaw + Math.min(80, now - last) * 0.00021) % TAU
        last = now
        frame = 0
        tilt += (targetTilt - tilt) * 0.24
        zoom += (goal - zoom) * 0.28
        if (
          !(walking && keyset.size) &&
          !latest.current.playing &&
          Math.abs(goal - zoom) < 0.001 &&
          Math.abs(targetTilt - tilt) < 0.001
        ) {
          zoom = goal
          tilt = targetTilt
        } else frame = requestAnimationFrame(tick)
        draw()
      }
      frame = requestAnimationFrame(tick)
    }
    let lastDraft: Item | undefined
    function updateScene() {
      const { plan, selected, tool, flat } = latest.current
      const prior = focused
      focused = latest.current.focusId
        ? plan.items.find((t) => t.id === latest.current.focusId)
        : undefined
      if (prior !== focused) {
        yaw = focused ? -focused.a + (focused.reverse ? Math.PI : 0) + 0.36 : 0.43
        tilt = targetTilt = focused?.k === 'house' ? 0.46 : 0.68
        goal = zoom = 1
        pan = [0, 0]
      }
      if (latest.current.playing) animate()
      const newLand = prev?.land !== plan.land
      if (latest.current.street && !walking) {
        const road = plan.items.find((t) => t.k === 'road')
        const b = bounds(plan.land)
        eye = road ? [road.x, road.z] : [b.x, b.b + 6]
        walkYaw = road ? Math.PI / 2 - road.a - 0.36 : 0
        pitch = 0.055
      }
      walking = latest.current.street
      if (!walking) keyset.clear()
      boundary.visible = latest.current.layers.boundary && !walking && !latest.current.present
      if (newLand) {
        boundary.geometry.dispose()
        boundary.geometry = new T.BufferGeometry().setFromPoints(
          plan.land.map(([x, z]) => new T.Vector3(x, 0.45, z)),
        )
      }
      renderer.shadowMap.needsUpdate = true
      if (prev !== plan || prevTool !== tool)
        snapTargets = tool !== 'select' && tool !== 'pan' ? targets(plan) : []
      if (!latest.current.magnet) activeTarget = undefined
      if (
        prevTool !== tool ||
        prev !== plan ||
        sel !== selected ||
        latest.current.guide !== prevGuide ||
        prevDrawing !== latest.current.drawing
      ) {
        prevDrawing = latest.current.drawing
        prevGuide = latest.current.guide
        activeTarget = undefined
        clearPreview()
        ghost = undefined
        anchor = undefined
        measure = []
        mouse = undefined
        down = undefined
      }
      if (prev !== plan) {
        checks = undefined
        unused = undefined
        if (backdrop && newLand) release(backdrop)
        if (newLand) {
          backdrop = lawn(plan)
          scene.add(backdrop)
        }
        if (site) release(site)
        site = ground(plan)
        scene.add(site)
        const { x, z, w, d } = bounds(plan.land),
          s = Math.max(w, d, 80)
        light.position.set(x - s * 0.55, s * 1.35, z + s * 0.5)
        light.target.position.set(x, 0, z)
        Object.assign(light.shadow.camera, {
          left: -s * 0.88,
          right: s * 0.88,
          top: s * 0.88,
          bottom: -s * 0.88,
          near: 0.1,
          far: s * 4,
        })
        light.shadow.camera.updateProjectionMatrix()
      }
      const draft = latest.current.draft
      if (prev !== plan || sel !== selected || lastDraft !== draft) {
        lastDraft = draft
        if (models) release(models)
        const items =
          draft && valid(draft, plan)
            ? plan.items.map((t) => (t.id === draft.id ? draft : t))
            : plan.items
        models = buildings(items, selected)
        if (shade) release(shade)
        shade = contacts(site, models)
        scene.add(shade)
        scene.add(models)
      }
      prev = plan
      sel = selected
      prevTool = tool
      if (lastFlat !== flat) {
        lastFlat = flat
        targetTilt = flat ? Math.PI / 2 : 0.68
        yaw = flat ? 0 : 0.43
        fit()
        animate()
      } else if (newLand || prevContext !== latest.current.context) fit()
      else draw()
      prevContext = latest.current.context
    }
    update.current = updateScene
    const screen = (e: PointerEvent | WheelEvent): P => {
      const r = root.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    const changeZoom = (n: number) => {
      goal = Math.min(25, Math.max(0.18, goal * n))
      animate()
    }
    latest.current.api.current = {
      async model(full = false) {
        await assetsReady
        const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
        const exportScene = new T.Scene(),
          group = new T.Group()
        group.scale.setScalar(0.3048)
        const plan = latest.current.plan
        const parcel = ground(plan),
          site = buildings(plan.items, null)
        parcel.name = 'Parcel'
        site.name = 'Site'
        group.add(parcel, site)
        if (full) {
          const camera = cam.clone()
          camera.name = 'Presentation'
          if (camera instanceof T.PerspectiveCamera) {
            camera.clearViewOffset()
            camera.aspect = W / H
            camera.updateProjectionMatrix()
          }
          camera.position.multiplyScalar(0.3048)
          exportScene.add(camera)
        }
        const materials = new Map<T.MeshLambertMaterial, T.MeshStandardMaterial>()
        group.traverse((obj) => {
          if (obj instanceof T.Mesh && obj.material instanceof T.MeshLambertMaterial) {
            const m = obj.material
            if (!materials.has(m))
              materials.set(
                m,
                new T.MeshStandardMaterial({
                  color: m.color,
                  map: m.map,
                  vertexColors: m.vertexColors,
                  roughness: 0.86,
                  side: m.side,
                }),
              )
            obj.material = materials.get(m)!
          }
        })
        exportScene.add(group)
        try {
          return (await new GLTFExporter().parseAsync(exportScene, {
            binary: true,
            trs: true,
          })) as ArrayBuffer
        } finally {
          release(group)
          materials.forEach((m) => m.dispose())
        }
      },
      fit,
      zoom: changeZoom,
      north() {
        yaw = 0
        fit()
      },
      reset() {
        yaw = lastFlat ? 0 : 0.43
        tilt = targetTilt = lastFlat ? Math.PI / 2 : 0.68
        fit()
      },
      picture() {
        exporting = true
        const old = dpr
        dpr = Math.min(3, 3000 / Math.max(W, H))
        renderer.setPixelRatio(dpr)
        for (const layer of [under, over]) {
          layer.width = Math.round(W * dpr)
          layer.height = Math.round(H * dpr)
          layer.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
        }
        draw()
        const c = document.createElement('canvas')
        c.width = under.width
        c.height = under.height
        const cx = c.getContext('2d')!
        cx.fillStyle = '#d5ecff'
        cx.fillRect(0, 0, c.width, c.height)
        for (const layer of [under, renderer.domElement, over]) cx.drawImage(layer, 0, 0)
        exporting = false
        dpr = old
        renderer.setPixelRatio(old)
        for (const layer of [under, over]) {
          layer.width = Math.round(W * dpr)
          layer.height = Math.round(H * dpr)
          layer.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
        }
        draw()
        return c.toDataURL('image/png')
      },
    }
    function wheel(e: WheelEvent) {
      e.preventDefault()
      if (walking) {
        const by = Math.sign(e.deltaY) * 3
        eye = [eye[0] + Math.sin(walkYaw) * by, eye[1] + Math.cos(walkYaw) * by]
        draw()
        return
      }
      const s = screen(e),
        old = world(s)
      goal = zoom = Math.min(25, Math.max(0.18, zoom * Math.exp(-e.deltaY * 0.0013)))
      camera()
      const p = world(s)
      pan = [pan[0] + old[0] - p[0], pan[1] + old[1] - p[1]]
      draw()
    }
    function start(e: PointerEvent) {
      latest.current.pause()
      const s = screen(e),
        point = world(s),
        { plan, selected, tool } = latest.current
      root.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, s)
      if (pointers.size > 1) {
        down = undefined
        pinch = dist(...(Array.from(pointers.values()).slice(0, 2) as [P, P]))
        ghost = undefined
        return
      }
      // Project each building volume to make roof and facade clicks selectable.
      if (walking) {
        down = { screen: s, yaw: walkYaw, tilt: pitch, pan: [pan], point, mode: 'walk', moved: false }
        return
      }
      if (latest.current.present) {
        down = {
          screen: s,
          yaw,
          tilt,
          pan: [pan],
          point,
          mode: e.button !== 0 || e.shiftKey ? 'pan' : 'rotate',
          moved: false,
        }
        return
      }
      const roofHit = plan.items
        .filter((o) => o.k === 'house' || o.k === 'flats')
        .find((o) => {
          o = fittedBox(o)
          const isHome = o.k === 'house',
            height =
              o.floors * (isHome ? 10.5 : 8.6) * Math.min(1.25, o.w / (isHome ? 30 : 60), o.d / 60)
          const foot = corners({ ...o, w: o.w * 0.8, d: o.d * 0.56 })
          const hi = foot.map((q) => at(q, height)),
            lo = foot.map((q) => at(q))
          return (
            inside(s, hi) || hi.some((v, i) => inside(s, [v, hi[(i + 1) % 4], lo[(i + 1) % 4], lo[i]]))
          )
        })
      const selectedItem = latest.current.draft ?? plan.items.find((o) => o.id === selected)
      const handle = (e.target as HTMLElement).dataset.handle
      const corner =
        handle !== undefined
          ? Number(handle)
          : selectedItem
            ? corners(selectedItem).findIndex(
                (p) => dist(s, at(p, 0.4)) < (e.pointerType === 'touch' ? 16 : 9),
              )
            : -1
      const hit =
        corner >= 0 ? selectedItem : (roofHit ?? plan.items.find((o) => inside(point, corners(o))))
      const mode =
        e.button !== 0 || tool === 'pan' || e.shiftKey
          ? 'pan'
          : tool !== 'select'
            ? 'place'
            : hit && hit.id === selected
              ? 'move'
              : lastFlat
                ? 'pan'
                : 'rotate'
      const drawing = mode === 'place' && tool !== 'measure' && tool !== 'road'
      const from =
        drawing && latest.current.magnet && !e.altKey
          ? magnetPoint(point, snapTargets, undefined, undefined, (q) => at(q), 10)
          : undefined
      down = {
        screen: s,
        yaw,
        tilt,
        pan: [pan],
        point: from?.point ?? point,
        hit,
        mode,
        corner: corner === 4 ? -1 : corner,
        rotating: corner === 4,
        moved: false,
      }
    }
    function preview(e: PointerEvent, p: P) {
      const { plan, template, magnet, tool } = latest.current
      const use = magnet && !e.altKey,
        r = Math.min(6, 11 / scale)
      mouse = p
      activeTarget = undefined
      if (use && (tool === 'measure' || tool === 'road' || latest.current.drawing)) {
        activeTarget = magnetPoint(
          p,
          snapTargets,
          latest.current.guide,
          tool === 'road' ? anchor : undefined,
          (q) => at(q),
          e.pointerType === 'touch' ? 18 : 12,
          plan,
        )
        if (activeTarget) mouse = activeTarget.point
      }
      if (tool === 'measure' || latest.current.drawing) {
        overlay()
        return
      }
      let t: Item
      if (down?.rotating && down.hit) {
        const pin = latest.current.pin
        const [cx, cz] = pivot(down.hit, pin)
        const angle = ([x, z]: P) => Math.atan2(z - cz, x - cx)
        ghost = rotateBy(down.hit, angle(p) - angle(down.point), pin)
        ok = valid(ghost, plan)
        showPreview(ghost)
        return
      }
      if (down?.mode === 'place' && down.moved && tool !== 'road') {
        const target = use
          ? magnetPoint(p, snapTargets, undefined, undefined, (q) => at(q), 10)
          : undefined
        const box = drawFootprint(template, down.point, target?.point ?? p)
        if (Math.min(box.w, box.d) < 1 || Math.max(box.w, box.d) > 100000) {
          ghost = undefined
          clearPreview()
          draw()
          return
        }
        ghost = box
        ok = valid(box, plan)
        showPreview(box)
        return
      }
      if (down?.mode === 'move' && down.hit && down.corner !== undefined && down.corner >= 0) {
        let end = p
        if (use) {
          let min = r
          for (const q of [
            ...plan.land,
            ...plan.items.filter((t) => t.id !== down!.hit!.id).flatMap(corners),
          ])
            if (dist(p, q) < min) {
              min = dist(p, q)
              end = q
            }
        }
        ghost = resizeCorner(down.hit, down.corner, end)
        ok = ghost.w >= 1 && ghost.d >= 1 && valid(ghost, plan)
        if (!ok && ghost.shape) {
          clearPreview()
          draw()
          return
        }
        showPreview(ghost)
        return
      }
      if (down?.mode === 'move' && down.hit)
        t = { ...down.hit, x: down.hit.x + p[0] - down.point[0], z: down.hit.z + p[1] - down.point[1] }
      else if (tool === 'road') {
        if (!anchor || dist(anchor, mouse) < 1) {
          ghost = undefined
          overlay()
          return
        }
        const candidate = segment(template, anchor, mouse)
        ghost = use && (activeTarget || anchoredToTarget) ? fitEnds(candidate, plan.land) : candidate
        ok = ghost.w >= 1 && ghost.w <= 100000 && valid(ghost, plan)
        showPreview(ghost)
        return
      } else if (tool === 'select' || tool === 'pan') return
      else t = { ...template, x: p[0], z: p[1] }
      ghost = use ? snap(t, plan, Math.min(r, t.w * 0.32, t.d * 0.32)) : t
      ok = valid(ghost, plan)
      showPreview(ghost)
    }
    function move(e: PointerEvent) {
      const s = screen(e),
        p = world(s)
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, s)
      if (pointers.size === 2) {
        const now = dist(...(Array.from(pointers.values()) as [P, P]))
        if (pinch > 0) changeZoom(now / pinch)
        pinch = now
        return
      }
      if (down) {
        const [x, y] = down.screen,
          dx = s[0] - x,
          dy = s[1] - y
        if (!down.moved && Math.hypot(dx, dy) < 4) return
        down.moved = true
        if (down.mode === 'walk') {
          walkYaw = down.yaw - dx * 0.005
          pitch = Math.min(1.23, Math.max(-1.23, down.tilt + dy * 0.005))
          draw()
          return
        }
        if (down.mode === 'pan') {
          const v = turn([dx / scale, dy / scale / Math.sin(tilt)], -yaw)
          pan = [down.pan[0][0] - v[0], down.pan[0][1] - v[1]]
          draw()
          return
        }
        if (down.mode === 'rotate') {
          yaw = down.yaw - dx * 0.007
          tilt = targetTilt = Math.max(0.18, Math.min(Math.PI / 2 - 0.001, down.tilt + dy * 0.006))
          draw()
          return
        }
      }
      if (!walking) preview(e, p)
    }
    function end(e: PointerEvent) {
      pointers.delete(e.pointerId)
      if (!down) return
      if (walking) {
        down = undefined
        return
      }
      const d = down,
        { tool, commit, plan, select, notify, toolChange } = latest.current
      if ((d.mode === 'move' && d.moved) || d.mode === 'place') preview(e, world(screen(e)))
      down = undefined
      if (d.mode === 'place' && latest.current.drawing && mouse) {
        const list = latest.current.drawing
        if (!inside(mouse, plan.land) || list.some((q) => dist(q, mouse!) < 0.01)) {
          notify('Choose a different corner inside the selected land.')
          return
        }
        const pts = [...list, mouse]
        if (pts.length < 4) {
          latest.current.trace(pts)
          return
        }
        const angle = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0])
        const item = fourCorners(latest.current.template, pts, angle)
        if (item.w < 1 || item.d < 1 || !valid(item, plan)) {
          notify('Check the four corners. Avoid crossed sides, overlaps and edges outside the land.')
          return
        }
        commit({ ...plan, items: [...plan.items, item] }, item.id)
        return
      }
      if (d.mode === 'place' && ['road', 'measure'].includes(tool) && mouse) {
        if (!anchor) {
          anchor = mouse
          measure = []
          overlay()
          return
        }
        if (tool === 'measure') {
          measure = [anchor, mouse]
          anchor = undefined
          overlay()
          return
        }
      }
      if ((d.mode === 'move' && d.moved) || d.mode === 'place') {
        if (ghost && ok) {
          const t = { ...ghost, id: d.mode === 'move' ? ghost.id : create('plot', 0, 0).id }
          commit(
            {
              ...plan,
              items:
                d.mode === 'move' ? plan.items.map((o) => (o.id === t.id ? t : o)) : [...plan.items, t],
            },
            t.id,
          )
          toolChange('select')
          anchor = undefined
        } else notify('Keep footprints inside the site and clear of other objects.')
        ghost = undefined
        clearPreview()
        draw()
      } else if (!d.moved && tool === 'select' && e.button === 0 && !latest.current.present)
        select(d.hit?.id ?? null)
    }
    function leave() {
      if (!down) {
        activeTarget = undefined
        mouse = undefined
        ghost = undefined
        if (moving) {
          clearPreview()
          draw()
        } else overlay()
      }
    }
    function cancel(e: PointerEvent) {
      pointers.delete(e.pointerId)
      down = undefined
      leave()
    }
    function menu(e: Event) {
      e.preventDefault()
    }
    function walkKey(e: KeyboardEvent) {
      if (!walking || !(e.key.length === 1 && 'wasd'.includes(e.key.toLowerCase()))) return
      if (e.type === 'keydown') {
        keyset.add(e.key.toLowerCase())
        animate()
      } else keyset.delete(e.key.toLowerCase())
    }
    const stop = () => keyset.clear()
    window.addEventListener('blur', stop)
    window.addEventListener('keydown', walkKey)
    window.addEventListener('keyup', walkKey)
    const watch = new ResizeObserver(resize)
    watch.observe(root)
    root.addEventListener('wheel', wheel, { passive: false })
    root.addEventListener('pointerdown', start)
    root.addEventListener('pointermove', move)
    root.addEventListener('pointerup', end)
    root.addEventListener('pointerleave', leave)
    root.addEventListener('pointercancel', cancel)
    root.addEventListener('contextmenu', menu)
    updateScene()
    resize()
    document.fonts.ready.then(() => {
      if (root.isConnected) overlay()
    })
    let alive = true
    environment.then((map) => {
      if (alive) {
        sky = map
        scene.environment = map
        draw()
      }
    })
    assetsReady.then(() => {
      if (alive) {
        prev = undefined
        updateScene()
      }
    })
    return () => {
      alive = false
      window.removeEventListener('blur', stop)
      window.removeEventListener('keydown', walkKey)
      window.removeEventListener('keyup', walkKey)
      if (backdrop) release(backdrop)
      boundary.geometry.dispose()
      boundary.material.dispose()
      watch.disconnect()
      cancelAnimationFrame(frame)
      root.removeEventListener('wheel', wheel)
      root.removeEventListener('pointerdown', start)
      root.removeEventListener('pointermove', move)
      root.removeEventListener('pointerup', end)
      root.removeEventListener('pointerleave', leave)
      root.removeEventListener('pointercancel', cancel)
      root.removeEventListener('contextmenu', menu)
      if (moving) release(moving)
      release(site)
      if (shade) release(shade)
      release(models)
      light.shadow.dispose()
      renderer.dispose()
      root.replaceChildren()
    }
  }, [])
  useEffect(() => update.current())
  return <div ref={host} className={'scene ' + props.tool} aria-label="Interactive land model" />
}
