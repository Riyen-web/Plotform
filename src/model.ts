import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
const assets = new Map<string, T.BufferGeometry>()
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
export const environment = new HDRLoader()
  .loadAsync('/sky.hdr')
  .then((map) => {
    map.mapping = T.EquirectangularReflectionMapping
    return map
  })
  .catch(() => null)
const premium = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.51, side: T.DoubleSide })
const glazing = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.34,
  roughness: 0.18,
  emissive: 0x1b2b35,
  envMapIntensity: 2.8,
})
const pool = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.09,
  metalness: 0.32,
  envMapIntensity: 1.6,
})
export const assetsReady = Promise.all([
  new GLTFLoader().loadAsync('/pavilion.glb').then((file) =>
    file.scene.traverse((node) => {
      if (node instanceof T.Mesh) assets.set(node.name, node.geometry)
    }),
  ),
  new GLTFLoader().loadAsync('/architecture.glb').then((file) =>
    file.scene.traverse((node) => {
      if (node instanceof T.Mesh) assets.set(node.name, node.geometry)
    }),
  ),
  new GLTFLoader().loadAsync('/district.glb').then((file) =>
    file.scene.traverse((node) => {
      if (node instanceof T.Mesh) assets.set(node.name, node.geometry)
    }),
  ),
  ...['grass_ground', 'aerial_asphalt_01', 'excavated_soil_wall'].map(async (name, i) => {
    const map = await new T.TextureLoader().loadAsync('/' + name + '.jpg')
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 8
    const mat = [turfMat, roadMat, soilMat][i]
    mat.map = map
    mat.needsUpdate = true
  }),
]).catch((e) => console.warn('Using procedural fallback', e))
import {
  bounds,
  corners,
  dist,
  inside,
  turn,
  fittedBox,
  entrance,
  type Item,
  type Plan,
  type P,
} from './plan'

const cube = new T.BoxGeometry().toNonIndexed(),
  ball = new T.DodecahedronGeometry(0.5, 0),
  blob = new T.IcosahedronGeometry(0.5, 1)
const cyl = new T.CylinderGeometry(0.5, 0.5, 1, 12).toNonIndexed()
const leaf = ['#569535', '#73af3d', '#94c83a', '#42934b', '#8fb931', '#318445']

const pick = <A>(arr: A[], rng: () => number) => arr[Math.floor(rng() * arr.length)]
const white = '#fffcf1',
  glass = '#375570',
  edge = '#e7e8e1'
function texture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!,
    data = ctx.createImageData(256, 256)
  for (let i = 0; i < data.data.length; i += 4) {
    let n = 223 + Math.random() * 32
    data.data.set([n, n, n, 255], i)
  }
  ctx.putImageData(data, 0, 0)
  const tx = new T.CanvasTexture(canvas)
  tx.wrapS = tx.wrapT = T.RepeatWrapping
  return tx
}
const grassTexture = texture()
const surfaceMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
const turfMat = new T.MeshLambertMaterial({ vertexColors: true, map: grassTexture, side: T.DoubleSide })
const roadMat = new T.MeshLambertMaterial({ color: '#676f76', side: T.DoubleSide })
const soilMat = new T.MeshLambertMaterial({ color: '#c8b69d', side: T.DoubleSide })
class Batch {
  instances: Record<string, { matrix: T.Matrix4; color: string }[]> = {}
  instance(
    name: string,
    x: number,
    z: number,
    angle: number,
    scale: number,
    color = '#ffffff',
    height = 0,
  ) {
    if (!assets.has(name)) return false
    const matrix = this.matrix
      .clone()
      .multiply(new T.Matrix4().makeTranslation(x, height, z))
      .multiply(new T.Matrix4().makeRotationY(angle))
      .scale(new T.Vector3(scale, scale, scale))
    ;(this.instances[name] ??= []).push({ matrix, color })
    return true
  }
  pos: number[] = []
  col: number[] = []
  uv: number[] = []
  matrix = new T.Matrix4()
  scope(x: number, z: number, a: number, fn: () => void, sx = 1, sy = 1, sz = 1) {
    const saved = this.matrix
    this.matrix = saved
      .clone()
      .multiply(new T.Matrix4().makeTranslation(x, 0, z))
      .multiply(new T.Matrix4().makeRotationY(-a))
      .scale(new T.Vector3(sx, sy, sz))
    fn()
    this.matrix = saved
  }
  shape(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    rot = 0,
    tilt = 0,
  ) {
    const m = this.matrix
      .clone()
      .multiply(new T.Matrix4().makeTranslation(x, y, z))
      .multiply(new T.Matrix4().makeRotationY(rot))
      .multiply(new T.Matrix4().makeRotationX(tilt))
      .scale(new T.Vector3(w, h, d))
    const p = g.getAttribute('position'),
      v = new T.Vector3(),
      c = new T.Color(color)
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m)
      this.pos.push(v.x, v.y, v.z)
      this.col.push(c.r, c.g, c.b)
    }
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: string, rot = 0, tilt = 0) {
    this.shape(cube, x, y, z, w, h, d, c, rot, tilt)
  }
  floor(x: number, z: number, w: number, d: number, y: number, color: string) {
    this.poly(
      [
        [x - w / 2, z - d / 2],
        [x + w / 2, z - d / 2],
        [x + w / 2, z + d / 2],
        [x - w / 2, z + d / 2],
      ],
      y,
      color,
    )
  }
  poly(p: P[], y: number, color: string) {
    const triangles = T.ShapeUtils.triangulateShape(
      p.map(([u, v]) => new T.Vector2(u, v)),
      [],
    )
    const c = new T.Color(color)
    for (const tri of triangles)
      for (const i of tri.reverse()) {
        const v = new T.Vector3(p[i][0], y, p[i][1]).applyMatrix4(this.matrix)
        this.pos.push(v.x, v.y, v.z)
        this.col.push(c.r, c.g, c.b)
        this.uv.push(v.x / 70, v.z / 70)
      }
  }
  wall(p: P[], y: number, h: number, color: string) {
    p.forEach(([x, z], i) => {
      const [u, v] = p[(i + 1) % p.length]
      this.box(
        (u + x) / 2,
        y - h / 2,
        (v + z) / 2,
        dist([x, z], [u, v]),
        h,
        0.04,
        color,
        -Math.atan2(v - z, u - x),
      )
    })
  }
  mesh(turf = false) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3))
    if (turf) g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.computeVertexNormals()
    const obj = new T.Mesh(g, turf ? turfMat : surfaceMat)
    obj.castShadow = !turf
    obj.receiveShadow = true
    const group = new T.Group()
    for (const [key, items] of Object.entries(this.instances)) {
      const mat = key === 'PavilionGlazing' ? glazing : key === 'PoolWater' ? pool : premium
      const mesh = new T.InstancedMesh(assets.get(key)!, mat, items.length)
      mesh.name = key
      mesh.castShadow = true
      mesh.receiveShadow = true
      items.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new T.Color(color))
      })
      group.add(mesh)
    }
    if (this.pos.length) group.add(obj)
    else g.dispose()
    return group
  }
}
function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
function tree(b: Batch, x: number, z: number, h: number, r: () => number) {
  const c = pick(leaf, r),
    w = h * (0.44 + r() * 0.26)
  if (
    b.instance(
      r() > 0.4 ? 'Ash' : 'Elm',
      x,
      z,
      r() * 6.28,
      h / 16,
      pick(['#eef6d7', '#c7eaaa', '#ecf4ff', '#ffe7ac'], r),
    )
  )
    return
  b.shape(cyl, x, h * 0.23, z, h * 0.071, h * 0.45, h * 0.071, '#805c3f')
  b.shape(blob, x, h * 0.65, z, w, h * 0.72, w, c, r() * 3)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + r()
    b.shape(
      ball,
      x + w * 0.29 * Math.cos(a),
      h * (0.48 + 0.22 * r()),
      z + w * 0.3 * Math.sin(a),
      w * 0.66,
      h * 0.44,
      w * 0.66,
      c,
      r() * 3,
    )
  }
}
function car(b: Batch, x: number, z: number, a: number, c: string) {
  if (b.instance('Touring', x, z, -a, 0.97, c)) return
  b.scope(x, z, a, () => {
    b.box(0, 1.8, 0, 5.6, 2.4, 12.6, c)
    b.box(0, 3.2, -0.5, 5.1, 1.8, 7.6, '#34475b')
    b.box(0, 4.15, -0.8, 5, 0.35, 5.85, c)
    for (const s of [-1, 1]) {
      b.box(2 * s, 2, 6.34, 1.36, 0.74, 0.11, '#fffce8')
      b.box(2 * s, 2, -6.34, 1.36, 0.74, 0.11, '#fb4934')
      b.box(2.55 * s, 3.2, -0.5, 0.11, 1.8, 0.42, c)
      for (const t of [-1, 1])
        b.shape(cyl, 2.67 * s, 1, 4 * t, 2, 1, 2, '#253345', Math.PI / 2, Math.PI / 2)
    }
  })
}
function home(b: Batch, r: () => number, floors: number, villa = false) {
  b.floor(0, 0, 30, 60, 0.08, '#91c768')
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 7; j++)
      b.floor(
        1.25 + 2.5 * i,
        11.65 + j * 2.82,
        2.43,
        2.76,
        0.18,
        pick(['#c3bcb1', '#d5cec2', '#cbc7be'], r),
      )
  for (let j = 0; j < 6; j++) b.floor(-5, 14 + j * 3, 4, 2.4, 0.18, '#f7f2e7')
  const pavilion = floors === 2 && villa && b.instance('Pavilion', 0, 0, 0, 1)
  if (pavilion) {
    b.instance('PavilionGlazing', 0, 0, 0, 1)
    b.instance('PoolWater', 0, 0, 0, 1)
  }
  b.box(-14.65, 0.9, -4, 0.45, 1.6, 49, '#c4b49d')
  b.box(0, 0.87, -29.25, 30, 1.58, 0.5, '#c4b49d')
  for (let j = 0; j < 9; j++) b.instance('Wild', -13.25, 14 + j * 1.78, r() * 6.28, 0.48 + r() * 0.19)
  for (let j = 0; j < 6; j++) b.instance('Wild', 12.25, 16 + j * 2.2, r() * 6.28, 0.6 + r() * 0.29)
  for (const x of [-8, 11]) {
    b.box(x, 1.42, 28, 0.55, 2.7, 0.55, '#414347')
    b.box(x, 2.54, 28, 0.58, 0.55, 0.58, '#ffe7be')
    b.box(x, 2.88, 28, 0.63, 0.15, 0.63, '#343639')
  }
  if (!pavilion && floors === 2 && r() > 0.37) b.instance('Pergola', 0, 4.6, 0, 0.58, '#ffffff', 21.51)
  if (!pavilion && (floors !== 2 || !b.instance('Courtyard', 0, -2, 0, 1))) {
    b.box(0, 0.55, -3, 25, 1, 29, '#d2d1c4')
    const H = 9 * floors
    for (let i = 0; i < floors; i++) {
      const y = i * 9 + 1
      b.box(0, y + 4.5, -3, 23, 9, 26, i === 0 ? '#f7efdc' : white)
      b.box(-6, y + 4.5, 9.7, 9, 9, 4, '#cd9764')
      for (const s of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          b.box(s * 11.56, y + 4.9, -11 + j * 8, 0.16, 4.8, 4.5, glass)
          b.box(s * 11.65, y + 4.9, -11 + j * 8, 0.22, 5, 0.28, white)
          b.box(s * 11.75, y + 2.35, -11 + j * 8, 0.5, 0.45, 5.3, white)
        }
      }
      b.box(-6, y + 4.3, 11.8, 5.6, 6, 0.23, glass)
      b.box(-6, y + 4.3, 12, 0.25, 6, 0.26, edge)
      b.box(5, y + 4.3, 10.2, 10, 6, 0.52, i ? glass : '#807766')
      for (let j = 1; j < 4; j++) b.box(j * 2.5, y + 4.3, 10.55, 0.23, 6, 0.21, white)
      b.box(0, y + 8.85, 10, 24, 0.7, 5, white)
      if (i > 0) {
        b.box(5, y, 12, 12, 0.65, 5, white)
        b.box(5, y + 2, 14.4, 12, 2.5, 0.21, '#7096ae')
        b.box(5, y + 3.3, 14.4, 12, 0.25, 0.34, white)
      }
    }
    const roof = pick(['#506578', '#405675', '#48566a'], r)
    for (const s of [-1, 1]) {
      b.box(0, H + 4.7, -2 + s * 7.65, 26, 1.15, 17.3, roof, 0, s * 0.395)
      for (let j = -12; j <= 12; j += 3)
        b.box(j, H + 5.22, -2 + s * 7.65, 0.16, 0.22, 17.3, '#647387', 0, s * 0.395)
    }
    for (let i = 0; i < 8; i++) b.box(0, H + 1.3 + i * 0.78, -2, 23, 0.85, 29 - i * 3.5, edge)
    b.box(0, H + 8, -2, 26, 1, 1, roof)
    b.box(8, H + 6, -8, 3, 6, 3, '#c5b29a')
  }
  if (!pavilion) tree(b, -10, -20, 16 + r() * 6, r)
  tree(b, -10.5, 21, 12 + r() * 5, r)
  b.instance('Wild', -12, 16, Math.PI / 2, 0.93)
  if (r() > 0.24) b.instance('Palm', 12, 11, 1, 0.88)
  if (r() > 0.21) car(b, 5, 21, 0, pick(['#f9faf5', '#507199', '#9da6b3'], r))
}
function apartment(b: Batch, r: () => number, floors: number) {
  b.floor(0, 0, 60, 60, 0.08, '#a2ca6a')
  b.box(0, 0.35, 0, 53, 0.7, 42, '#ece6d9')
  b.floor(0, 24, 14, 12, 0.14, edge)
  for (let i = 0; i < floors; i++) {
    const y = i * 8.6 + 1
    if (b.instance('Terrace', 0, 0, 0, 1, '#ffffff', y - 0.32)) continue
    b.box(0, y + 4, 0, 44, 8.6, 31, white)
    for (const s of [-1, 1]) {
      for (let j = -2; j <= 2; j++) {
        b.box(j * 8, y + 4, s * 15.7, 6, 6.5, 0.4, glass)
        b.box(j * 8, y + 4, s * 16, 0.33, 6.5, 0.45, edge)
      }
      for (let j = -1; j <= 1; j++) b.box(s * 22.2, y + 4, j * 9, 0.5, 5, 5, glass)
      b.box(0, y, s * 16, 47, 0.95, 7, white)
      b.box(0, y + 1.8, s * 19.5, 46, 2.4, 0.28, '#809fac')
      b.box(0, y + 3, s * 19.5, 46, 0.3, 0.35, white)
      b.box(s * 15, y + 4, 18, 1.4, 9, 4, white)
    }
    b.box(0, y + 4, 18.6, 6, 8.8, 3, '#cb9566')
    b.box(0, y + 4, 20.2, 3, 6, 0.2, glass)
  }
  const h = floors * 8.6 + 1
  b.box(0, h, 0, 47, 1.4, 40, white)
  b.box(0, h + 0.77, 0, 44, 0.24, 37, '#bac5c9')
  b.instance('Pergola', -9, 7, 0, 0.65, '#ffffff', h + 0.86)
  b.box(-7, h + 3, -4, 14, 5, 15, white)
  b.box(-7, h + 5.55, -4, 14.7, 0.46, 15.7, edge)
  for (const s of [-1, 1]) {
    b.box(22.95 * s, h + 1.2, 0, 0.65, 1.7, 40, white)
    b.box(0, h + 1.2, 19.64 * s, 46, 1.7, 0.65, white)
  }
  for (let i = 0; i < 4; i++) {
    b.box(-17 + i * 5, h + 2.1, 12, 4.2, 2.6, 4.2, '#e7e4da')
    b.shape(cyl, -17 + i * 5, h + 3.5, 12, 2.95, 0.23, 2.95, '#6d736f')
  }
  for (let i = 0; i < 14; i++) b.box(11, h + 2.15, -9.1 + 1.4 * i, 9.8, 0.08, 0.06, white)
  for (let j = -1; j <= 1; j++) b.box(11, h + 1.6, j * 7, 10, 1, 6, '#426080')
  for (const s of [-1, 1]) for (const a of [-23, 23]) tree(b, a, s * 24, 11 + r() * 6, r)
}
function garden(b: Batch, r: () => number) {
  b.floor(0, 0, 60, 80, 0.07, '#78a157')
  b.floor(0, 0, 5, 80, 0.14, '#e6d5b8')
  b.floor(0, 0, 60, 5, 0.15, '#ffe5b3')
  b.shape(cyl, 0, 0.17, 0, 41, 0.14, 41, '#ffe5b3')
  b.shape(cyl, 0, 0.32, 0, 31, 0.22, 31, '#86a967')
  b.shape(cyl, 0, 0.65, 0, 23, 0.6, 23, '#f4efd5')
  b.shape(cyl, 0, 1, 0, 21, 0.4, 21, '#48a0aa')
  b.shape(cyl, 0, 1.5, 0, 3, 2, 3, white)
  b.shape(cyl, 0, 3, 0, 8, 1, 8, edge)
  b.shape(cyl, 0, 3.6, 0, 7, 0.35, 7, '#3bc3e7')
  b.shape(cyl, 0, 4.4, 0, 1.5, 2, 1.5, edge)
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      tree(b, s * 22, t * 30, 16 + 7 * r(), r)
      tree(b, s * 10, t * 32, 10 + r() * 6, r)
      tree(b, s * 24, t * 13, 12 + r() * 5, r)
      b.instance('Seat', s * 10, t * 21, t === 1 ? 0 : Math.PI, 1.45)
      b.instance('Palm', s * 14, t * 15, r() * 6, 1.1)
      b.instance('Wild', s * 19, t * 23, t * Math.PI, 0.86)
    }
}
function parking(b: Batch, r: () => number, w: number, d: number) {
  b.floor(0, 0, w, d, 0.08, '#85919c')
  const bays = w >= 34 ? Math.floor(d / 9) : 0
  if (!bays) return
  const spacing = d / bays
  for (let i = 0; i <= bays; i++) {
    const z = -d / 2 + i * spacing
    b.floor(9 - w / 2, Math.min(d / 2 - 0.17, Math.max(0.17 - d / 2, z)), 17, 0.32, 0.14, white)
    if (i < bays && i % 4 !== 3 && i % Math.ceil(bays / 30) === 0)
      car(
        b,
        9 - w / 2,
        z + spacing / 2,
        Math.PI / 2,
        pick([white, '#4466a1', '#f9f9f4', '#c63e2a', '#2f455d'], r),
      )
  }
  b.floor(w / 2 - 2, 0, 4, d, 0.13, '#88ba4c')
  const trees = Math.min(20, Math.floor(d / 18))
  for (let i = 0; i < trees; i++) tree(b, w / 2 - 3, d * ((i + 0.5) / trees - 0.5), 12, r)
}
function street(b: Batch, o: Item, items: Item[]) {
  const vertical = o.d > o.w,
    L = Math.max(o.w, o.d),
    W = Math.min(o.w, o.d),
    a = vertical ? Math.PI / 2 : 0
  const others = items.filter((t) => t.k === 'road' && t.id !== o.id)
  b.scope(0, 0, a, () => {
    const free = (x: number, z: number) => {
      const [u, v] = turn([x, z], o.a + a)
      return !others.some((t) => inside([o.x + u, o.z + v], corners(t)))
    }
    for (let j = -L / 2 + 4; j < L / 2 - 2; j += 10)
      if (free(j, 0)) b.floor(j, 0, 5, 0.55, 0.29, '#fffde9')
    const n = Math.ceil(L / 2),
      step = L / n
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++) {
        const x = -L / 2 + step * (i + 0.5),
          z = s * (W / 2 - Math.min(W * 0.07, 1.5))
        if (!free(x, z)) continue
        b.box(x, 0.45, z, step - 0.034, 0.42, Math.min(W * 0.14, 3), i % 3 === 0 ? '#c9c3b7' : '#dcd7c9')
        if (W > 10) b.floor(x, z - s * 2.2, step, 0.34, 0.265, '#faf6d4')
      }
    if (W > 16 && L < 600) {
      for (const other of others) {
        const [dx, dz] = turn([other.x - o.x, other.z - o.z], -o.a - a)
        if (
          Math.abs(Math.sin(2 * (other.a - o.a))) > 0.05 ||
          Math.abs(dz) > Math.max(other.w, other.d) * 0.5
        )
          continue
        for (const side of [-1, 1]) {
          const x = dx + side * (Math.min(other.w, other.d) / 2 + 4)
          if (Math.abs(x) + 2.5 >= L / 2 || !free(x, 0)) continue
          for (let z = -W * 0.29; z < W * 0.3; z += 2.6) b.floor(x, z, 4.6, 1.3, 0.31, '#e9e5da')
        }
      }
    }
    if (L >= 105 && W >= 16) {
      for (let j = -L / 2 + 13; j <= L / 2 - 12; j += 52) {
        const side = j > 0 ? 1 : -1,
          edge = side * (W / 2 - 1)
        if (!free(j, edge)) continue
        if (b.instance('Lantern', j, edge, (side * Math.PI) / 2, 1)) continue
        b.shape(cyl, j, 7.1, edge, 0.28, 13.9, 0.28, '#435365')
        b.box(j, 14, edge - side * 1.35, 0.34, 0.29, 3.1, '#425268')
        b.box(j, 13.85, edge - side * 3, 0.92, 0.37, 2.2, '#9eabb7')
      }
    }
    if (L >= 140 && W >= 18) {
      for (const s of [-1, 1])
        if (free(s * L * 0.31, s * W * 0.2))
          car(b, s * L * 0.31, s * W * 0.2, (s * Math.PI) / 2, s === 1 ? '#fbfcfd' : '#3e75aa')
    }
  })
}
export function ground(plan: Plan) {
  const b = new Batch(),
    t = new Batch(),
    group = new T.Group(),
    { land } = plan,
    dim = bounds(land),
    scale = Math.min(dim.w, dim.d, 200) / 180
  const wall = (low: number, high: number, c: string) =>
    b.wall(land, high * scale, (high - low) * scale, c)
  t.poly(land, 0, '#b7d692')
  wall(-1, 0, '#729456')
  wall(-1.6, -1, '#55693b')
  land.forEach(([x, z], i) => {
    const [u, v] = land[(i + 1) % land.length],
      length = dist([x, z], [u, v])
    const g = new T.PlaneGeometry(length, 10.4 * scale)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * length) / 24)
    const side = new T.Mesh(g, soilMat)
    side.position.set((x + u) / 2, -6.8 * scale, (z + v) / 2)
    side.rotation.y = -Math.atan2(v - z, u - x)
    group.add(side)
  })
  b.poly(land, -12 * scale, '#87654a')
  group.add(t.mesh(true), b.mesh())
  return group
}
function frontYard(b: Batch, o: Item) {
  const gate = entrance(o)
  const { edge, along, opening, local, scale } = gate
  if (edge < 0) return
  if (o.shape) {
    const [x, z] = local[edge],
      [u, v] = local[(edge + 1) % 4]
    const edgeZ = (dx: number) => z + ((v - z) * (dx - x)) / (u - x)
    const a = 30 * scale
    const drive: P[] = [
      [0, a],
      [10 * scale, a],
      [10 * scale, edgeZ(10 * scale)],
      [0, edgeZ(0)],
    ]
    if (drive.every((p) => inside(p, local)) && drive[2][1] >= a && drive[3][1] >= a) {
      b.poly(drive, 0.149, '#c8c3b5')
    } else if (a < fittedBox(o).d / 2)
      b.floor(
        5 * scale,
        (a + fittedBox(o).d / 2) / 2,
        10 * scale,
        fittedBox(o).d / 2 - a,
        0.16,
        '#c6bfb3',
      )
  }
  if (!o.wall) return
  local.forEach(([x, y], i) => {
    const [u, v] = local[(i + 1) % 4],
      length = dist([x, y], [u, v])
    const nx = (y - v) / length,
      nz = (u - x) / length
    const side = inside([(x + u) / 2 + nx * 0.05, (y + v) / 2 + nz * 0.05], local) ? 1 : -1
    b.scope(x, y, Math.atan2(v - y, u - x), () => {
      const wall = (a: number, c: number) => {
        const len = c - a,
          mid = (a + c) / 2
        if (len < 0.25) return
        const h = i === edge ? 1.7 : 3.4
        b.box(mid, h / 2, side * 0.32, len, h, 0.43, '#c9bda9')
        b.box(mid, h + 0.08, side * 0.32, len, 0.16, 0.55, '#eee7da')
        if (i === edge) {
          for (let j = 0; j < 5; j++)
            b.box(mid, h + 0.48 + j * 0.43, side * 0.32, len, 0.32, 0.14, '#785743')
        }
        const count = Math.min(70, Math.ceil(len / 11))
        for (let k = 0; k <= count; k++) {
          const px = a + 0.25 + ((len - 0.5) * k) / count,
            ph = i === edge ? 4.6 : 3.75
          b.box(px, ph / 2, side * 0.4, 0.72, ph, 0.72, '#e5dbcc')
          b.box(px, ph + 0.06, side * 0.4, 0.8, 0.13, 0.8, '#5a5653')
          if (i === edge) b.box(px, ph - 0.52, side * 0.4, 0.74, 0.32, 0.74, '#fbe6ad')
        }
      }
      if (i === edge) {
        wall(0, along - opening / 2)
        wall(along + opening / 2, length)
      } else wall(0, length)
    })
  })
}
export function buildings(items: Item[], selected: string | null) {
  const roads = new Batch()
  const b = new Batch(),
    t = new Batch(),
    group = new T.Group()
  let n = 0
  for (const o of items) {
    const { k, x, z, a, w, d } = o.k === 'plot' ? o : fittedBox(o)
    const r = random(++n * 892)
    if (o.shape) {
      const pts = corners(o)
      t.poly(pts, 0.105, selected === o.id ? '#88c8ff' : k === 'plot' ? '#b4fbc7' : '#b4da99')
      pts.forEach(([x, y], i) => {
        const [u, v] = pts[(i + 1) % 4]
        b.scope((x + u) / 2, (y + v) / 2, Math.atan2(v - y, u - x), () =>
          b.floor(0, 0, dist([x, y], [u, v]), Math.min(0.42, o.w / 10, o.d / 10), 0.165, white),
        )
      })
      if (k === 'plot' || !w || !d) continue
    }
    if (k === 'plot') {
      t.scope(x, z, a, () => {
        t.floor(0, 0, w, d, 0.105, selected === o.id ? '#88c8ff' : n % 2 ? '#b4fbc7' : '#c6f6c0')
      })
      b.scope(x, z, a, () => {
        const line = Math.min(0.46, w / 8, d / 8)
        for (const s of [-1, 1]) {
          b.floor((s * (w - line)) / 2, 0, line, d, 0.165, white)
          b.floor(0, (s * (d - line)) / 2, w, line, 0.165, white)
        }
      })
    } else if (k === 'road') {
      roads.scope(x, z, a, () => roads.floor(0, 0, w, d, 0.215, '#ffffff'))
      b.scope(x, z, a, () => street(b, o, items))
    } else {
      const [W, D] = { house: [30, 60], flats: [60, 60], park: [60, 80], parking: [36, 60] }[k]
      if (k !== 'parking' && !o.shape)
        t.scope(x, z, a, () => t.floor(0, 0, w, d, 0.095, k === 'park' ? '#acd083' : '#b4da99'))
      const fitHouse = k === 'house' && !!o.shape
      const ratio = Math.min(1.25, w / W, d / D)
      const orientation = a + (o.reverse ? Math.PI : 0)
      if (k === 'house' && (o.wall || fitHouse)) b.scope(x, z, orientation, () => frontYard(b, o))
      if (fitHouse) {
        b.scope(x, z, orientation, () => {
          for (const side of [-1, 1])
            if (w > 44 * ratio) {
              for (let i = 0; i < 3; i++)
                tree(
                  b,
                  (side * (w / 2 + 15 * ratio)) / 2,
                  (i - 1) * d * 0.32,
                  Math.min(20, (w / 2 - 15 * ratio) * 0.94),
                  r,
                )
            }
        })
      }
      b.scope(
        x,
        z,
        orientation,
        () => {
          if (k === 'house') home(b, r, o.floors, o.villa)
          if (k === 'flats') apartment(b, r, o.floors)
          if (k === 'park') garden(b, r)
          if (k === 'parking') parking(b, r, w, d)
        },
        k === 'parking' ? 1 : fitHouse ? ratio : w / W,
        k === 'parking' ? 1 : ratio,
        k === 'parking' ? 1 : fitHouse ? ratio : d / D,
      )
    }
  }
  const rg = roads.mesh(true)
  rg.traverse((child) => {
    if (child instanceof T.Mesh) child.material = roadMat
  })
  group.add(t.mesh(true), b.mesh(), rg)
  return group
}
// Background only. Never add structures or roads outside the selected polygon.
export function lawn(plan: Plan) {
  const { w, d, x, z } = bounds(plan.land)
  const turf = new Batch()
  const span = Math.max(w, d, 200) * 60
  turf.floor(x, z, span, span, -0.18, '#537648')
  return turf.mesh(true)
}
const contactTexture = (() => {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!,
    gr = g.createRadialGradient(64, 64, 1, 64, 64, 64)
  gr.addColorStop(0, 'rgba(10,14,14,0.78)')
  gr.addColorStop(0.48, 'rgba(12,15,15,.34)')
  gr.addColorStop(1, 'rgba(12,15,15,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
})()
const contactMat = new T.MeshBasicMaterial({
  map: contactTexture,
  transparent: true,
  depthWrite: false,
  opacity: 0.84,
})
// Soft ground contact under structures, walls, wheels and the tree canopy.
export function contacts(...groups: T.Group[]) {
  const pos: number[] = [],
    uv: number[] = []
  const m = new T.Matrix4(),
    v = new T.Vector3()
  const sizes: Record<string, number[]> = {
    Ash: [16, 16],
    Elm: [13, 13],
    Palm: [11, 11],
    Wild: [31, 5],
    Touring: [10, 21],
    Terrace: [68, 58],
    Courtyard: [37, 45],
    Pavilion: [36, 48],
    Seat: [6, 5],
    Lantern: [3, 3],
  }
  for (const group of groups)
    group.traverse((obj) => {
      if (!(obj instanceof T.InstancedMesh)) return
      const name = [...assets].find(([, g]) => g === obj.geometry)?.[0]
      if (!name || !sizes[name]) return
      const [w, d] = sizes[name]
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, m)
        if (m.elements[13] > 2) continue
        for (const [x, z] of [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]) {
          v.set((x * w) / 2, 0, (z * d) / 2).applyMatrix4(m)
          pos.push(v.x, name === 'Touring' ? 0.37 : 0.245, v.z)
          uv.push((x + 1) / 2, (z + 1) / 2)
        }
      }
    })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  return new T.Mesh(g, contactMat)
}
export function release(group: T.Object3D) {
  group.traverse((child) => {
    if (child instanceof T.InstancedMesh) child.dispose()
    else if (child instanceof T.Mesh) child.geometry.dispose()
  })
  group.removeFromParent()
}
