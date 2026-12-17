import { suggestions, roadSides } from './roads'
import { categories } from './landUse'
import { exportGeo } from './geo'
import { FitLab } from './FitLab'
import { Optimizer } from './Optimizer'
import type { Request as Optimization } from './optimize'
import type { Task } from './solve'
import { goodRules } from './metrics'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MeasurementProvider, Field, useUnits, UnitMenu, Sizing } from './Measurement'
import { area } from './plan'

import Review from './Review'
import { dxf, isAssumptions } from './analysis'
import {
  Footprints,
  Mountain,
  ChartColumn,
  Sun,
  Play,
  Pause,
  FileText,
  DraftingCompass,
  Box,
  Map as MapIcon,
  ChevronDown,
  ChevronUp,
  Check,
  CloudCheck,
  Undo2,
  Redo2,
  Download,
  Pencil,
  List,
  MousePointer2,
  Hand,
  SquareDashed,
  Road,
  Trees,
  House,
  Building2,
  SquareParking,
  Ruler,
  Layers3,
  Magnet,
  Minus,
  Plus,
  Scan,
  Maximize,
  Minimize,
  CircleHelp,
  ChartPie,
  Grid2x2,
  Sparkles,
  X,
  RotateCw,
  Trash2,
  Copy,
  FileJson,
  Image,
  FileSpreadsheet,
  FolderOpen,
  MapPlus,
  RotateCcw,
  PanelRight,
  Eye,
  EyeOff,
  Mouse,
  Move,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import { Scene, type Layers, type Controls, type Tool } from './Scene'
import { lazy, Suspense } from 'react'
const MapView = lazy(() => import('./MapView'))
import {
  create,
  labels,
  rad,
  sample,
  resizeAt,
  resizeCorner,
  rotateBy,
  nudgeAngle,
  edgeLengths,
  dist,
  footprint,
  entrance,
  type P,
  contained,
  overlaps,
  stats,
  valid,
  simple,
  uid,
  corners,
  type Plan,
  type Item,
  type Kind,
  type LandUse,
  type Orientation,
} from './plan'
import './style.css'
import './review.css'
import './workbench.css'
import './optimizer.css'
const tools: Record<Tool, LucideIcon> = {
  select: MousePointer2,
  pan: Hand,
  plot: SquareDashed,
  road: Road,
  park: Trees,
  house: House,
  flats: Building2,
  parking: SquareParking,
  measure: Ruler,
}
const names = { ...labels, select: 'Select', pan: 'Pan', measure: 'Measure' }
function itemNames(items: Item[]) {
  const counts = new Map<Kind, number>()
  return new Map(
    items.map((t) => {
      const n = (counts.get(t.k) ?? 0) + 1
      counts.set(t.k, n)
      const number = String(n).padStart(2, '0')
      return [t.id, t.k === 'plot' ? 'Plot P' + number : labels[t.k] + ' ' + number]
    }),
  )
}
function ItemList({
  plan,
  titles,
  selected,
  pick,
}: {
  plan: Plan
  titles: Map<string, string>
  selected: string | null
  pick: (t: Item) => void
}) {
  const u = useUnits()
  const [query, search] = useState('')
  const results = plan.items.filter((t) =>
    (titles.get(t.id) + ' ' + u.size(t.w, t.d) + ' ' + (t.k === 'house' ? 'home' : ''))
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  return (
    <div className="item-list">
      <input
        type="search"
        autoFocus
        aria-label="Find item"
        placeholder="Find a plot, home or size"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div>
        {results.map((t) => {
          const Icon = tools[t.k]
          return (
            <button key={t.id} aria-pressed={t.id === selected} onClick={() => pick(t)}>
              <Icon />
              {titles.get(t.id)}
              <span>{t.shape ? u.space(footprint(t)) : u.size(t.w, t.d)}</span>
            </button>
          )
        })}
        {!results.length && <p>No matching items.</p>}
      </div>
    </div>
  )
}
const layerNames = {
  boundary: 'Site boundary',
  dimensions: 'Edge lengths',
  numbers: 'Plot numbers',
  grid: 'Grid in plan view',
  access: 'Road access',
  setbacks: 'Setback lines',
  free: 'Unused pockets',
}
const orientations: Orientation[] = ['Best fit', 'Width first', 'Depth first']
const key = 'plotform-v1'
function load(): Plan {
  try {
    const s = localStorage.getItem(key)
    if (s) return JSON.parse(s)
  } catch {}
  return sample()
}
function validate(p: Plan) {
  if (p.rules && !goodRules(p.rules)) return false
  if (
    p.geo &&
    (p.geo.length !== p.land.length ||
      p.geo.some((pt) => Math.abs(pt[0]) >= 86 || Math.abs(pt[1]) > 180))
  )
    return false
  if (p.assumptions && !isAssumptions(p.assumptions)) return false
  if (
    typeof p.name !== 'string' ||
    !simple(p.land) ||
    p.land.some((pt) => pt.some((n) => Math.abs(n) > 100000)) ||
    !Array.isArray(p.items) ||
    p.items.length > 5000 ||
    new Set(p.items.map((t) => t.id)).size !== p.items.length
  )
    return false
  if (
    p.geo &&
    (!Array.isArray(p.geo) ||
      !p.geo.every((t) => Array.isArray(t) && t.length === 2 && t.every(Number.isFinite)))
  )
    return false
  return p.items.every(
    (o) =>
      typeof o.id === 'string' &&
      (o.villa === undefined || typeof o.villa === 'boolean') &&
      (o.reverse === undefined || typeof o.reverse === 'boolean') &&
      (o.wall === undefined || typeof o.wall === 'boolean') &&
      Object.hasOwn(labels, o.k) &&
      [o.w, o.d, o.x, o.z, o.a, o.floors].every(Number.isFinite) &&
      o.w >= 1 &&
      o.d >= 1 &&
      o.w <= 100000 &&
      o.d <= 100000 &&
      o.floors >= 1 &&
      o.floors <= 30 &&
      valid(o, p),
  )
}
function save(data: string, ext: string, name: string) {
  const link = document.createElement('a')
  link.download = name + '.' + ext
  link.href =
    ext === 'png'
      ? data
      : URL.createObjectURL(new Blob([data], { type: ext === 'json' ? 'application/json' : 'text/csv' }))
  link.click()
  if (ext !== 'png') URL.revokeObjectURL(link.href)
}
function Summary({
  s,
  active,
  onHighlight,
}: {
  s: ReturnType<typeof stats>
  active: LandUse | null
  onHighlight: (group: LandUse) => void
}) {
  const u = useUnits()
  const [open, toggle] = useState(true)
  const types = Object.keys(categories) as LandUse[]
  const control = (group: LandUse) => ({
    'aria-pressed': active === group,
    onClick: () => onHighlight(group),
    title: active === group ? 'Clear highlight' : 'Highlight ' + categories[group].name.toLowerCase(),
  })
  return (
    <section className="card summary">
      <button className="title" onClick={() => toggle(!open)}>
        <ChartPie />
        Site overview{open ? <ChevronUp /> : <ChevronDown />}
      </button>
      {open && (
        <>
          <div className="totals">
            <div>
              Land area
              <strong>
                {(s.total / 43560).toFixed(s.total < 4356 ? 3 : 2)} <small>ac</small>
              </strong>
            </div>
            <div>
              <button className="residential-count" {...control('plots')}>
                Residential plots<strong>{s.count}</strong>
              </button>
            </div>
          </div>
          <div className="row usage">
            <b>Land use</b>
            <small>Tap to highlight</small>
            <span>{u.space(s.total)}</span>
          </div>
          <div className="bar">
            {types.map(
              (group) =>
                s[group] > 0 && (
                  <button
                    key={group}
                    {...control(group)}
                    aria-label={categories[group].name + ' on chart'}
                    style={{
                      background: categories[group].color,
                      width: (s[group] / s.total) * 100 + '%',
                    }}
                  />
                ),
            )}
          </div>
          {types.map((group) => (
            <button
              className="legend"
              key={group}
              {...control(group)}
              aria-label={categories[group].name}
              aria-description={
                u.space(s[group]) + ' · ' + +((s[group] / s.total) * 100).toFixed(1) + '%'
              }
            >
              <i style={{ background: categories[group].color }} />
              {categories[group].name}
              <span>{u.space(s[group])}</span>
              <b>{+((s[group] / s.total) * 100).toFixed(1)}%</b>
            </button>
          ))}
        </>
      )}
    </section>
  )
}
const webgl = !!document.createElement('canvas').getContext('webgl2')
function App() {
  const u = useUnits()
  const [context, setContext] = useState(true),
    [street, walk] = useState(false)
  const [focusId, focusOn] = useState('')
  const [lightMode, lighting] = useState('Daylight'),
    [present, presentation] = useState(false)
  const [review, reviewTab] = useState(-1),
    [shot, capture] = useState(''),
    [sun, time] = useState(0),
    [orbit, play] = useState(false)
  const [plan, setPlan] = useState(load),
    [past, history] = useState<Plan[]>([]),
    [future, forward] = useState<Plan[]>([]),
    [map, showMap] = useState(false),
    [selected, select] = useState<string | null>(null)
  const [tool, choose] = useState<Tool>('select'),
    [template, edit] = useState(() => create('plot', 0, 0)),
    [flat, setFlat] = useState(false),
    [magnet, snap] = useState(true),
    [layers, layer] = useState<Layers>({
      boundary: true,
      dimensions: true,
      numbers: true,
      grid: true,
      access: false,
      free: false,
      setbacks: false,
    })
  const [menu, open] = useState(''),
    [modal, dialog] = useState(''),
    [msg, say] = useState(''),
    [saved, status] = useState(true),
    [wide, expand] = useState(false),
    [panel, showPanel] = useState(window.innerWidth > 800)
  const [w, width] = useState(30),
    [d, depth] = useState(40),
    [mode, orientation] = useState<Orientation>('Best fit'),
    [replace, setReplace] = useState(() => !plan.items.some((t) => t.k === 'plot' && t.shape)),
    [roadOnly, requireRoad] = useState(false)
  const [job, setJob] = useState<Task | null>(null),
    [connected, connect] = useState(false),
    [title, rename] = useState('')
  const [optimization, optimize] = useState<Optimization | null>(null)
  const timer = useRef(0),
    api = useRef<Controls | null>(null),
    file = useRef<HTMLInputElement>(null)
  const picked = plan.items.find((o) => o.id === selected),
    placing = Object.hasOwn(labels, tool),
    editing = !!picked || placing
  const titles = useMemo(() => itemNames(plan.items), [plan.items])
  const totals = useMemo(() => stats(plan), [plan])
  const [highlight, setHighlight] = useState<LandUse | null>(null)
  const [pin, setPin] = useState(-1)
  const [drawing, trace] = useState<P[] | null>(null)
  const [increment, stepBy] = useState('1 in')
  function turnItem(delta: number) {
    edit(rotateBy(template, delta, pin))
  }
  function fineTurn(sign: number) {
    const n = parseFloat(increment)
    turnItem(sign * (increment.endsWith('in') ? nudgeAngle(template, n / 12, pin) : n * rad))
  }
  const sidebar = useRef<HTMLElement | null>(null)
  function focusSize(axis = 0) {
    expand(false)
    showPanel(true)
    play(false)
    requestAnimationFrame(() => {
      const editor = sidebar.current?.querySelector('.editor')
      editor?.querySelector<HTMLButtonElement>('.mode button:first-child')?.click()
      requestAnimationFrame(() => {
        const inputs = sidebar.current?.querySelectorAll<HTMLInputElement>(
          '.editor input[type="number"]',
        )
        const input = inputs?.[axis] ?? inputs?.[0]
        input?.focus()
        input?.select()
      })
    })
  }
  function changeSize(w: number, d: number) {
    const next = { ...template, w, d }
    edit(picked && pin >= 0 ? resizeAt(picked, next, pin) : next)
  }
  function notify(s: string) {
    say(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => say(''), 3500)
  }
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 801px)')
    const handle = () => showPanel(mq.matches)
    mq.addEventListener('change', handle)
    return () => mq.removeEventListener('change', handle)
  }, [])
  function reviewPlan(tab: number) {
    cancel()
    play(false)
    capture(api.current?.picture() || '')
    reviewTab(tab)
  }
  function cancel() {
    setHighlight(null)
    presentation(false)
    focusOn('')
    setPin(-1)
    trace(null)
    walk(false)
    reviewTab(-1)
    select(null)
    choose('select')
    open('')
    dialog('')
    setJob(null)
    optimize(null)
  }
  function commit(next: Plan, id?: string) {
    if (id && next.items.some((o) => o.id === id && o.k === 'plot')) setReplace(false)
    history((p) => [...p.slice(-39), plan])
    forward([])
    setPlan(next)
    if (window.innerWidth <= 800) showPanel(false)
    cancel()
    select(id || null)
  }
  function undo() {
    if (!past.length) return
    forward([plan, ...future])
    setPlan(past[past.length - 1])
    history(past.slice(0, -1))
    cancel()
  }
  function redo() {
    if (!future.length) return
    history([...past, plan])
    setPlan(future[0])
    forward(future.slice(1))
    cancel()
  }
  function remove() {
    if (picked) commit({ ...plan, items: plan.items.filter((o) => o.id !== selected) })
  }
  function useTool(t: Tool, copy?: Item) {
    cancel()
    choose(t)
    pickGuide(0)
    if (Object.hasOwn(labels, t)) {
      if (!copy && ['plot', 'house', 'flats', 'park'].includes(t)) trace([])
      edit(
        copy
          ? { ...copy, id: uid() }
          : t === 'plot'
            ? create('plot', 0, 0, w || 30, d || 40)
            : create(t as Kind, 0, 0),
      )
      showPanel(window.innerWidth > 800)
    }
  }
  function startSite(p: Plan) {
    commit(p)
    showMap(false)
    setFlat(false)
    if (!p.items.length) {
      optimize({ source: p, w: w >= 1 ? w : 30, d: d >= 1 ? d : 40, fixedIds: [], start: true })
      dialog('optimize')
    }
  }
  function make(sweep = false) {
    if (![w, d].every((n) => n >= 1 && n <= 1e5)) {
      notify('Choose valid dimensions of at least ' + u.measure(1) + '.')
      return
    }
    const fixed = replace ? plan.items.filter((o) => o.k !== 'plot') : plan.items
    setJob({ base: { ...plan, items: fixed }, w, d, mode, roadOnly, connected })
    dialog(sweep ? 'compare' : 'preview')
  }
  async function saveModel(full = false) {
    open('')
    notify('Preparing 3D model…')
    try {
      const data = await api.current!.model(full)
      const link = document.createElement('a')
      link.download = plan.name + (full ? ' - Presentation' : '') + '.glb'
      link.href = URL.createObjectURL(new Blob([data], { type: 'model/gltf-binary' }))
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(link.href), 5000)
      notify('3D model exported in metres.')
    } catch (err) {
      console.error(err)
      notify('Unable to export this model. Try a smaller layout.')
    }
  }
  function saveFile(ext: string) {
    open('')
    if (ext === 'png' && !api.current) return notify('Enable WebGL 2 to export an image.')
    let plotNumber = 0
    const data =
      ext === 'geojson'
        ? JSON.stringify(exportGeo(plan))
        : ext === 'dxf'
          ? dxf(plan)
          : ext === 'png'
            ? api.current!.picture()
            : ext === 'json'
              ? JSON.stringify(plan, null, 2)
              : [
                  `No,Type,Width_${u.l},Depth_${u.l},Area_${u.a},Rotation_deg,Floors,Center_X_${u.l},Center_Z_${u.l},Corner_XZ_${u.l}`,
                  ...plan.items.map((o, i) =>
                    [
                      o.k === 'plot' ? 'P' + String(++plotNumber).padStart(2, '0') : i + 1,
                      labels[o.k],
                      (o.w / u.L).toFixed(4),
                      (o.d / u.L).toFixed(4),
                      (footprint(o) / u.A).toFixed(6),
                      +(o.a / rad).toFixed(2),
                      ['house', 'flats'].includes(o.k) ? o.floors : '',
                      (o.x / u.L).toFixed(4),
                      (o.z / u.L).toFixed(4),
                      '"' +
                        corners(o)
                          .map((c) => c.map((n) => (n / u.L).toFixed(4)).join(' '))
                          .join(' | ') +
                        '"',
                    ].join(','),
                  ),
                ].join('\n')
    save(data, ext, plan.name)
  }
  function selectItem(id: string | null) {
    setHighlight(null)
    if (id === selected && tool === 'select') return
    setPin(-1)
    select(id)
    if (id) {
      edit(plan.items.find((t) => t.id === id)!)
      if (window.innerWidth > 800 && !wide) showPanel(true)
    }
  }
  useEffect(() => {
    if (picked) edit(picked)
    if (sidebar.current) sidebar.current.scrollTop = 0
  }, [picked, tool])
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(plan))
      status(true)
    } catch {
      status(false)
    }
  }, [plan])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (wide) expand(false)
        cancel()
        return
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        map ||
        modal ||
        review >= 0
      )
        return
      if (
        drawing &&
        (e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault()
        trace(drawing.slice(0, -1))
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        e.shiftKey ? redo() : undo()
      } else if (e.key === 'Backspace' || e.key === 'Delete') remove()
      else if (e.key === 'r' && editing) rotate()
      else if (e.key === 'v') useTool('select')
      else if (e.key === 'h') useTool('pan')
    }
    function hide(e: PointerEvent) {
      if (!(e.target as HTMLElement).closest('.popwrap')) open('')
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('pointerdown', hide)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('pointerdown', hide)
    }
  })
  function rotate() {
    turnItem(Math.PI / 2)
  }
  function popup(name: string, content: ReactNode) {
    return menu === name && <div className={'menu ' + name}>{content}</div>
  }
  const toggle = (name: string) => open(menu === name ? '' : name)
  const bad =
    ![template.w, template.d].every((n) => n >= 1 && n <= 100000) ||
    template.floors < 1 ||
    template.floors > 30 ||
    !Number.isInteger(template.floors)
  const [guideIndex, pickGuide] = useState(0)
  const guides = useMemo(
    () => (tool === 'road' && !bad ? suggestions(plan, template) : []),
    [tool, bad, plan, template],
  )
  const guide = guides[guideIndex] ?? guides[0]
  const road = template.k === 'road',
    home = template.k === 'house' || template.k === 'flats'
  const draft = picked && template.id === picked.id && !bad ? template : undefined
  const changed =
    draft &&
    (['w', 'd', 'x', 'z', 'a', 'floors', 'k', 'shape', 'villa', 'reverse', 'wall'] as const).some(
      (k) => draft[k] !== picked![k],
    )
  const outside = changed && !contained(draft, plan.land)
  const conflict =
    changed &&
    plan.items.find((o) => o.id !== draft.id && !(o.k === 'road' && road) && overlaps(o, draft))
  function highlightGroup(group: LandUse) {
    if (highlight === group) return setHighlight(null)
    if (totals[group] < 1e-7) {
      setHighlight(null)
      notify(categories[group].name + ' · No area to highlight')
      return
    }
    if (changed || (picked && bad) || drawing?.length) {
      notify('Finish your edit or press Escape before highlighting land use.')
      return
    }
    cancel()
    setHighlight(group)
    if (window.innerWidth <= 800) showPanel(false)
  }
  function applyItem() {
    if (!draft || outside || conflict || !valid(draft, plan)) return
    if (changed)
      commit({ ...plan, items: plan.items.map((o) => (o.id === draft.id ? draft : o)) }, draft.id)
    else cancel()
  }
  return (
    <div className={'app' + (wide ? ' wide' : '') + (!panel ? ' hidden-panel' : '')}>
      {!wide && (
        <header>
          <div className="left">
            <div className="brand">
              <img src="/logo.svg" alt="" />
              Plotform
            </div>
            <span className="divider" />
            <div className="popwrap">
              <button className="project" onClick={() => toggle('projects')}>
                <span>{plan.name}</span>
                <ChevronDown />
              </button>
              {popup(
                'projects',
                <>
                  {!map && (
                    <button onClick={() => reviewPlan(1)}>
                      <FolderOpen />
                      Saved alternatives
                    </button>
                  )}
                  <button
                    onClick={() => {
                      rename(plan.name)
                      dialog('rename')
                      open('')
                    }}
                  >
                    <Pencil />
                    Rename project
                  </button>
                  <button
                    onClick={() => {
                      showMap(true)
                      open('')
                    }}
                  >
                    <MapPlus />
                    Select land on map
                  </button>
                  <button
                    onClick={() => {
                      open('')
                      dialog('blank')
                    }}
                  >
                    <SquareDashed />
                    New rectangular site
                  </button>
                  <button
                    onClick={() => {
                      open('')
                      file.current?.click()
                    }}
                  >
                    <FolderOpen />
                    Import project
                  </button>
                  <button
                    onClick={() => {
                      open('')
                      dialog('clear')
                    }}
                  >
                    <Trash2 />
                    Clear layout
                  </button>
                  <button
                    onClick={() => {
                      commit(sample())
                      showMap(false)
                    }}
                  >
                    <RotateCcw />
                    Load example
                  </button>
                </>,
              )}
            </div>
            <input
              ref={file}
              hidden
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f)
                  try {
                    const p = JSON.parse(await f.text())
                    if (!validate(p)) throw Error()
                    commit(p)
                    showMap(false)
                  } catch {
                    notify('Unable to open this project. Check the JSON file.')
                  }
              }}
            />
          </div>
          <div className="switch">
            {[true, false].map((b) => (
              <button
                key={String(b)}
                className={map === b ? 'active' : ''}
                onClick={() => {
                  showMap(b)
                  play(false)
                  cancel()
                }}
              >
                {b ? <MapIcon /> : <Box />}
                {b ? 'Map' : '3D Studio'}
              </button>
            ))}
            {!map && (
              <button aria-label="Analysis" className="analysis-btn" onClick={() => reviewPlan(0)}>
                <ChartColumn />
                <span>Analysis</span>
              </button>
            )}
          </div>
          <div className="right">
            {!map && (
              <>
                <span className="saved" title="Saved in this browser">
                  {saved ? <CloudCheck /> : <TriangleAlert />}
                  {saved ? 'Saved' : 'Unsaved'}
                </span>
                <span className="divider" />
                <button title="Undo (Ctrl+Z)" disabled={!past.length} onClick={undo}>
                  <Undo2 />
                </button>
                <button title="Redo (Ctrl+Shift+Z)" disabled={!future.length} onClick={redo}>
                  <Redo2 />
                </button>
                <div className="popwrap">
                  <button className="primary export" onClick={() => toggle('exports')}>
                    <Download />
                    <span>Export</span>
                    <ChevronDown />
                  </button>
                  {popup(
                    'exports',
                    <>
                      <button onClick={() => reviewPlan(2)}>
                        <FileText />
                        Client report · PDF
                      </button>
                      {plan.geo?.length && (
                        <button onClick={() => saveFile('geojson')}>
                          <MapIcon />
                          Mapped plan · GeoJSON
                        </button>
                      )}
                      <button onClick={() => saveFile('dxf')}>
                        <DraftingCompass />
                        CAD drawing · DXF
                      </button>
                      <button onClick={() => saveModel(true)}>
                        <Mountain />
                        Blender scene · GLB
                      </button>
                      <button onClick={() => saveModel()}>
                        <Box />
                        3D model · GLB
                      </button>
                      <button onClick={() => saveFile('png')}>
                        <Image />
                        Studio image · PNG
                      </button>
                      <button onClick={() => saveFile('csv')}>
                        <FileSpreadsheet />
                        Site schedule · CSV
                      </button>
                      <button onClick={() => saveFile('json')}>
                        <FileJson />
                        Project file · JSON
                      </button>
                    </>,
                  )}
                </div>
              </>
            )}
          </div>
        </header>
      )}
      {map ? (
        <Suspense fallback={<main className="studio" />}>
          <MapView plan={plan} apply={startSite} />
        </Suspense>
      ) : (
        <main className="studio">
          {webgl ? (
            <Scene
              highlight={highlight}
              present={present}
              focusId={present ? focusId : ''}
              lightMode={lightMode}
              drawing={drawing}
              trace={trace}
              editSize={focusSize}
              draft={changed ? draft : undefined}
              pin={pin}
              guide={guide}
              context={context}
              street={street}
              sun={sun}
              playing={orbit}
              pause={() => play(false)}
              plan={plan}
              layers={layers}
              flat={flat}
              selected={selected}
              tool={bad && placing ? 'select' : tool}
              magnet={magnet}
              template={template}
              api={api}
              commit={commit}
              select={selectItem}
              notify={notify}
              toolChange={choose}
            />
          ) : (
            <div className="no-webgl card">
              Enable WebGL 2 and hardware acceleration in your browser to open the 3D studio.
            </div>
          )}
          {!wide && (
            <>
              <div className="floating top">
                <div className="popwrap">
                  <button
                    className="pill units-button"
                    title="Measurement units"
                    onClick={() => toggle('measures')}
                  >
                    <Ruler />
                    {u.l} · {u.a}
                    <ChevronDown />
                  </button>
                  {popup('measures', <UnitMenu total={area(plan.land)} />)}
                </div>
                {plan.items.length > 0 && (
                  <div className="popwrap">
                    <button
                      className="pill items-button"
                      aria-label="Items"
                      title="Select an item to edit"
                      onClick={() => toggle('items')}
                    >
                      <List />
                      <span>Items</span>
                      <ChevronDown />
                    </button>
                    {popup(
                      'items',
                      <ItemList
                        plan={plan}
                        titles={titles}
                        selected={selected}
                        pick={(t) => {
                          cancel()
                          select(t.id)
                          edit(t)
                          focusSize()
                        }}
                      />,
                    )}
                  </div>
                )}
                <div className="popwrap">
                  <button className="pill" onClick={() => toggle('layers')}>
                    <Layers3 />
                    Layers
                    <ChevronDown />
                  </button>
                  {popup(
                    'layers',
                    <>
                      <button onClick={() => setContext(!context)}>
                        <Mountain />
                        {context ? 'Use blue background' : 'Use grass background'}
                      </button>
                      {(Object.keys(layers) as (keyof Layers)[]).map((k) => (
                        <button
                          key={k}
                          onClick={() => {
                            if (['access', 'free', 'setbacks'].includes(k)) setHighlight(null)
                            layer({ ...layers, [k]: !layers[k] })
                            if (!layers[k] && ['access', 'free', 'setbacks', 'grid'].includes(k)) {
                              setFlat(true)
                              play(false)
                              open('')
                            }
                          }}
                        >
                          {layers[k] ? <Eye /> : <EyeOff />}
                          {layerNames[k]}
                        </button>
                      ))}
                    </>,
                  )}
                </div>
                <button
                  className={'pill snap' + (magnet ? ' on' : '')}
                  aria-pressed={magnet}
                  title="Snap to corners and edges · Hold Alt to bypass"
                  onClick={() => snap(!magnet)}
                >
                  <Magnet />
                  Snap
                  <span className="toggle" />
                </button>
                <div className="popwrap">
                  <button
                    className="pill"
                    title="Lighting and presentation"
                    onClick={() => toggle('lighting')}
                  >
                    <Sun />
                  </button>
                  {popup(
                    'lighting',
                    <>
                      <label>
                        Lighting
                        <select
                          aria-label="Lighting"
                          value={lightMode}
                          onChange={(e) => lighting(e.target.value)}
                        >
                          {['Daylight', 'Golden hour', 'Overcast'].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Sun direction · {sun}°
                        <input
                          type="range"
                          min="-180"
                          max="180"
                          value={sun}
                          onChange={(e) => time(+e.target.value)}
                        />
                      </label>
                      <button
                        onClick={() => {
                          setFlat(false)
                          play(!orbit)
                          open('')
                        }}
                      >
                        {orbit ? <Pause /> : <Play />}
                        {orbit ? 'Pause tour' : 'Orbit tour'}
                      </button>
                      <button
                        onClick={() => {
                          cancel()
                          setFlat(false)
                          setContext(true)
                          expand(true)
                          presentation(true)
                          focusOn(selected ?? '')
                          play(false)
                        }}
                      >
                        <Maximize />
                        Client view
                      </button>
                    </>,
                  )}
                </div>
              </div>
              <nav className="floating dock">
                {(Object.keys(tools) as Tool[]).map((t) => {
                  const Icon = tools[t]
                  return (
                    <div key={t}>
                      {['plot', 'measure'].includes(t) && <hr />}
                      <button
                        aria-label={names[t]}
                        data-tip={names[t]}
                        className={tool === t ? 'active' : ''}
                        onClick={() => useTool(t)}
                      >
                        <Icon />
                      </button>
                    </div>
                  )
                })}
              </nav>
              <button
                className="floating paneltoggle"
                title="Toggle sidebar"
                onClick={() => showPanel(!panel)}
              >
                <PanelRight />
              </button>
              {panel && (
                <aside className="sidebar" ref={sidebar}>
                  {editing ? (
                    <section
                      className="card editor"
                      key={template.id}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
                          e.preventDefault()
                          e.target.blur()
                          if (picked) applyItem()
                          else if (!bad && window.innerWidth <= 800) showPanel(false)
                        }
                      }}
                    >
                      <div className="title">
                        {(() => {
                          const I = tools[template.k]
                          return <I />
                        })()}
                        {picked
                          ? 'Edit ' + titles.get(picked.id)
                          : 'Add ' + labels[template.k].toLowerCase()}
                        <button onClick={cancel} aria-label="Close editor">
                          <X />
                        </button>
                      </div>
                      {!picked &&
                        !template.shape &&
                        ['plot', 'house', 'flats', 'park'].includes(tool) && (
                          <div className="mode">
                            <button
                              aria-pressed={!!drawing}
                              onClick={() => {
                                if (!drawing) trace([])
                              }}
                            >
                              Four corners
                            </button>
                            <button aria-pressed={!drawing} onClick={() => trace(null)}>
                              By size
                            </button>
                          </div>
                        )}
                      {drawing ? (
                        <div className="trace-panel">
                          <div className="trace-progress">
                            {['A', 'B', 'C', 'D'].map((letter, i) => (
                              <span
                                className={
                                  i === drawing.length ? 'next' : i < drawing.length ? 'set' : ''
                                }
                                key={i}
                              >
                                {letter}
                              </span>
                            ))}
                          </div>
                          <strong>Place corner {'ABCD'[drawing.length]}</strong>
                          <p>
                            Click each corner in order around the site. The fourth click closes the
                            shape.
                          </p>
                          {drawing.slice(1).map((q, i) => (
                            <div className="row" key={i}>
                              {'ABCD'.slice(i, i + 2)}
                              <b>{u.measure(dist(drawing[i], q))}</b>
                            </div>
                          ))}
                          <button
                            className="secondary"
                            disabled={!drawing.length}
                            onClick={() => trace(drawing.slice(0, -1))}
                          >
                            <Undo2 />
                            Undo corner
                          </button>
                        </div>
                      ) : (
                        <>
                          <p>
                            {picked
                              ? road
                                ? 'Drag to move or use the round handle to rotate.'
                                : 'Drag one corner freely. The other three stay fixed. Drag the round arrow to rotate.'
                              : road
                                ? 'Click two points to draw a road or use the suggested centreline. Hold Alt to draw freely.'
                                : 'Enter a size and click to place, or drag between two corners to draw the size.'}
                          </p>
                          {template.shape ? (
                            <div className="shape-fields">
                              <div className="row">
                                <strong>Four sides</strong>
                                <b>{u.space(footprint(template))}</b>
                              </div>
                              <div className="quad-inputs">
                                {edgeLengths(template).map((length, i) => (
                                  <Field
                                    key={i}
                                    name={['AB', 'BC', 'CD', 'DA'][i]}
                                    value={length}
                                    onChange={(n) => {
                                      if (!(n > 0 && n <= 100000)) return
                                      const points = corners(template),
                                        a = points[i],
                                        j = (i + 1) % 4,
                                        b = points[j]
                                      edit(
                                        resizeCorner(template, j, [
                                          a[0] + ((b[0] - a[0]) * n) / length,
                                          a[1] + ((b[1] - a[1]) * n) / length,
                                        ]),
                                      )
                                    }}
                                  />
                                ))}
                              </div>
                              <small>Editing a side moves its second corner along that edge.</small>
                            </div>
                          ) : !road ? (
                            <Sizing
                              key={template.id}
                              w={template.w}
                              d={template.d}
                              compact
                              resize={changeSize}
                            />
                          ) : (
                            <div className="inputs">
                              {(!road || picked) && (
                                <Field
                                  name={road ? 'Length' : 'Width'}
                                  value={template.w}
                                  onChange={(w) => edit({ ...template, w })}
                                />
                              )}
                              <Field
                                name={road ? 'Road width' : 'Depth'}
                                value={template.d}
                                onChange={(d) => {
                                  pickGuide(0)
                                  edit({ ...template, d })
                                }}
                              />
                            </div>
                          )}
                          {picked && !road && (
                            <div className="pin-row">
                              <span>{template.shape ? 'Rotate about' : 'Keep fixed'}</span>
                              <div role="group" aria-label="Resize anchor">
                                {['Centre', 'A', 'B', 'C', 'D'].map((name, i) => (
                                  <button
                                    type="button"
                                    key={name}
                                    aria-pressed={pin === i - 1}
                                    title={'Keep ' + (i ? 'corner ' : '') + name + ' fixed'}
                                    onClick={() => {
                                      setPin(i - 1)
                                      edit(resizeAt(picked, template, i - 1))
                                    }}
                                  >
                                    {name}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          {tool === 'road' &&
                            !bad &&
                            (guide ? (
                              <div className="road-options">
                                <div className="row">
                                  <strong>Equal-area guide</strong>
                                  <b className="split-badge">50 / 50</b>
                                </div>
                                <select
                                  aria-label="Split direction"
                                  value={guides.indexOf(guide)}
                                  onChange={(e) => pickGuide(+e.target.value)}
                                >
                                  {guides.map((g, i) => (
                                    <option key={i} value={i}>
                                      {i === 0 ? 'Suggested · ' : ''}
                                      {g.angle}° · {u.measure(g.road.w)} long
                                    </option>
                                  ))}
                                </select>
                                <div className="row">
                                  Land on each side<b>{u.space(guide.sides[0])}</b>
                                </div>
                                <div className="row">
                                  Road footprint<b>{u.space(guide.road.w * guide.road.d)}</b>
                                </div>
                                {guide.gaps.some((n) => n > 0.00001) && (
                                  <p>
                                    Square road ends stop short of angled edges by{' '}
                                    {guide.gaps
                                      .filter((n) => n > 0.00001)
                                      .map((n) => u.measure(n))
                                      .join(' and ')}
                                    . The centreline extends to the boundary.
                                  </p>
                                )}
                                {!!plan.items.length && (
                                  <small>
                                    Side areas include existing uses and exclude this strip only.
                                  </small>
                                )}
                                <button
                                  className="primary"
                                  onClick={() => {
                                    if (valid(guide.road, plan))
                                      commit(
                                        { ...plan, items: [...plan.items, guide.road] },
                                        guide.road.id,
                                      )
                                  }}
                                >
                                  <Plus /> Place suggested road
                                </button>
                              </div>
                            ) : (
                              <p>
                                No clear equal-area route found at this width. Try a narrower road or
                                draw a segment manually.
                              </p>
                            ))}
                          {picked && road && !bad && valid(template, plan) && (
                            <div className="road-options">
                              <div className="row">
                                <strong>Land beside centreline</strong>
                              </div>
                              <div className="row">
                                {roadSides(plan.land, template).map((a, i) => (
                                  <b key={i}>{u.space(a)}</b>
                                ))}
                              </div>
                              <small>Based on the extended line, excluding this road only.</small>
                            </div>
                          )}
                          {(!road || picked) && (
                            <>
                              <div className="inputs">
                                <Field
                                  name="Rotation"
                                  min={-360}
                                  max={360}
                                  unit="°"
                                  value={+(template.a / rad).toFixed(4)}
                                  onChange={(a) => turnItem(a * rad - template.a)}
                                />
                                <button className="secondary" onClick={rotate}>
                                  <RotateCw />
                                  90°
                                </button>
                              </div>
                              {picked && (
                                <div className="fine-turn">
                                  <button
                                    className="secondary"
                                    disabled={bad}
                                    title="Nudge counterclockwise"
                                    aria-label="Nudge counterclockwise"
                                    onClick={() => fineTurn(-1)}
                                  >
                                    <RotateCcw />
                                  </button>
                                  <select
                                    aria-label="Rotation step"
                                    value={increment}
                                    onChange={(e) => stepBy(e.target.value)}
                                  >
                                    {['1 in', '2 in', '0.1°', '1°', '5°', '15°'].map((s) => (
                                      <option key={s} value={s}>
                                        {s.endsWith('in') ? s + ' at far corner' : s + ' per step'}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    className="secondary"
                                    disabled={bad}
                                    title="Nudge clockwise"
                                    aria-label="Nudge clockwise"
                                    onClick={() => fineTurn(1)}
                                  >
                                    <RotateCw />
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </>
                      )}
                      {home && (
                        <>
                          {template.k === 'house' && template.floors === 2 && (
                            <label>
                              House design
                              <select
                                aria-label="House design"
                                value={template.villa ? 'villa' : 'courtyard'}
                                onChange={(e) =>
                                  edit({ ...template, villa: e.target.value === 'villa' })
                                }
                              >
                                <option value="courtyard">Courtyard house</option>
                                <option value="villa">Pavilion villa · Pool & terrace</option>
                              </select>
                            </label>
                          )}
                          <div className="inputs">
                            <Field
                              name="Floors"
                              unit="levels"
                              max={30}
                              value={template.floors}
                              onChange={(floors) => edit({ ...template, floors })}
                            />
                            <button
                              className="secondary"
                              title="Turn the building around inside the same site"
                              onClick={() => edit({ ...template, reverse: !template.reverse })}
                            >
                              <RotateCw />
                              Flip front
                            </button>
                          </div>
                          {template.k === 'house' && (
                            <>
                              <label className="replace">
                                <input
                                  type="checkbox"
                                  checked={!!template.wall}
                                  onChange={(e) => edit({ ...template, wall: e.target.checked })}
                                />
                                Boundary wall & entrance
                              </label>
                              {template.wall && picked && !bad && !outside && (
                                <div className="row size-result">
                                  <span>Wall {u.measure(entrance(template).run)}</span>
                                  <b>Opening {u.measure(entrance(template).opening)}</b>
                                </div>
                              )}
                            </>
                          )}
                        </>
                      )}
                      {picked && picked.k === 'plot' && (
                        <label>
                          Use plot for
                          <select
                            value={template.k}
                            onChange={(e) => edit({ ...template, k: e.target.value as Kind })}
                          >
                            {(['plot', 'house', 'flats', 'park', 'parking'] as Kind[]).map((k) => (
                              <option key={k} value={k}>
                                {labels[k]}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {picked && (
                        <details>
                          <summary>Position & corners ({u.l})</summary>
                          <div className="inputs">
                            <Field
                              name="Centre X"
                              min={-100000}
                              value={+template.x.toFixed(3)}
                              onChange={(x) => edit({ ...template, x })}
                            />
                            <Field
                              name="Centre Z"
                              min={-100000}
                              value={+template.z.toFixed(3)}
                              onChange={(z) => edit({ ...template, z })}
                            />
                          </div>
                          <div className="edges">
                            {corners(template).map(([x, z], i) => (
                              <span key={i}>
                                {'ABCD'[i]} &nbsp;{u.length(x)}, {u.length(z)}
                              </span>
                            ))}
                          </div>
                        </details>
                      )}
                      {bad && (
                        <p className="error">
                          Each side must be {u.measure(1)} to {u.measure(100000)}. Use 1–30 whole floors.
                        </p>
                      )}
                      {outside ? (
                        <p role="alert" className="error">
                          Check the boundary and make sure the four sides do not cross.
                        </p>
                      ) : conflict ? (
                        <p role="alert" className="error">
                          Overlaps {titles.get(conflict.id)}. Try a different fixed point or reduce the
                          size.
                        </p>
                      ) : null}
                      {!picked && (
                        <button
                          className="primary confirm-size"
                          disabled={bad}
                          onClick={() => showPanel(false)}
                        >
                          {drawing ? 'Continue drawing' : 'Done · Place on site'}
                        </button>
                      )}
                      {picked && (
                        <>
                          <button
                            disabled={bad || !!outside || !!conflict}
                            className="primary"
                            onClick={applyItem}
                          >
                            <Check />
                            Apply changes
                          </button>
                          <div className="row">
                            <button onClick={() => useTool(picked.k, picked)}>
                              <Copy />
                              Duplicate
                            </button>
                            <button className="danger" onClick={remove}>
                              <Trash2 />
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </section>
                  ) : null}
                  <Summary s={totals} active={highlight} onHighlight={highlightGroup} />
                  {!editing && (
                    <section className="card generator">
                      <div className="title">
                        <Grid2x2 />
                        Plot generator
                        <button className="compare-link" onClick={() => make(true)}>
                          Compare
                        </button>
                      </div>
                      <Sizing
                        w={w}
                        d={d}
                        resize={(x, y) => {
                          width(x)
                          depth(y)
                        }}
                      />
                      <label>
                        Orientation
                        <div className="selectbox">
                          <select
                            value={mode}
                            onChange={(e) => orientation(e.target.value as Orientation)}
                          >
                            {orientations.map((v) => (
                              <option key={v}>{v}</option>
                            ))}
                          </select>
                          <ChevronDown />
                        </div>
                      </label>
                      <div className="pack-options">
                        <label className="replace">
                          <input
                            type="checkbox"
                            checked={replace}
                            onChange={(e) => setReplace(e.target.checked)}
                          />
                          Replace vacant plots
                        </label>
                        <label
                          className="replace"
                          title="Only include plots sharing an edge with a road"
                        >
                          <input
                            type="checkbox"
                            checked={roadOnly}
                            onChange={(e) => {
                              requireRoad(e.target.checked)
                              if (!e.target.checked) connect(false)
                            }}
                          />
                          Require road frontage
                        </label>
                      </div>
                      {roadOnly && (
                        <label className="replace">
                          <input
                            type="checkbox"
                            checked={connected}
                            onChange={(e) => connect(e.target.checked)}
                          />
                          Require route to site edge
                        </label>
                      )}
                      <div className="generate-actions">
                        <button className="primary" onClick={() => make()}>
                          Generate plots
                        </button>
                        <button
                          className="secondary"
                          title="Optimize the current site with road access"
                          onClick={() => {
                            if (![w, d].every((n) => n >= 1 && n <= 100000))
                              return notify('Choose valid standard plot dimensions.')
                            optimize({
                              source: plan,
                              w,
                              d,
                              fixedIds: replace
                                ? []
                                : plan.items.filter((t) => t.k === 'plot').map((t) => t.id),
                            })
                            dialog('optimize')
                          }}
                        >
                          <Sparkles /> Optimize
                        </button>
                      </div>
                    </section>
                  )}
                </aside>
              )}
              <button
                className="floating compass"
                title="Face north"
                onClick={() => api.current?.north()}
              >
                <span className="needle">
                  <b>N</b>
                  <i />
                </span>
              </button>
              <button className="floating help" title="Studio controls" onClick={() => dialog('help')}>
                <CircleHelp />
              </button>
            </>
          )}
          {highlight && (
            <div className="floating layer-key use-key">
              <i style={{ background: categories[highlight].color }} />
              <strong role="status">
                {categories[highlight].name} · {u.space(totals[highlight])}
              </strong>
              <button title="Clear land use highlight" onClick={() => setHighlight(null)}>
                <X />
              </button>
            </div>
          )}
          {!wide && !highlight && (layers.access || layers.setbacks || layers.free) && (
            <div className="floating layer-key">
              {layers.access && (
                <>
                  <span>Connected</span>
                  <span>Check access</span>
                </>
              )}
              {layers.setbacks && (
                <span data-flag="setback">Setback · {u.measure(plan.rules?.setback ?? 3)}</span>
              )}
              {layers.free && <span data-flag="unused">Unused · {u.space(totals.free)}</span>}
              <button
                title="Clear overlays"
                onClick={() => layer({ ...layers, access: false, setbacks: false, free: false })}
              >
                <X />
              </button>
            </div>
          )}
          <div className={street ? 'floating controls walking' : 'floating controls'}>
            {present ? (
              <>
                <button
                  aria-label="Return to studio"
                  title="Return to studio"
                  onClick={() => {
                    presentation(false)
                    expand(false)
                    play(false)
                  }}
                >
                  <X />
                </button>
                <button title={orbit ? 'Pause orbit' : 'Play orbit'} onClick={() => play(!orbit)}>
                  {orbit ? <Pause /> : <Play />}
                </button>
                <select
                  className="client-light"
                  aria-label="Camera target"
                  value={focusId}
                  onChange={(e) => focusOn(e.target.value)}
                >
                  <option value="">Whole site</option>
                  {plan.items.map((t) => (
                    <option key={t.id} value={t.id}>
                      {titles.get(t.id)}
                    </option>
                  ))}
                </select>
                <select
                  className="client-light"
                  aria-label="Client lighting"
                  value={lightMode}
                  onChange={(e) => lighting(e.target.value)}
                >
                  {['Daylight', 'Golden hour', 'Overcast'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <button title="Save clean image" onClick={() => saveFile('png')}>
                  <Image />
                </button>
              </>
            ) : street ? (
              <button
                onClick={() => {
                  walk(false)
                  expand(false)
                }}
              >
                Return to plan
              </button>
            ) : (
              <>
                <button
                  title="Street view · WASD"
                  aria-label="Street view"
                  onClick={() => {
                    cancel()
                    setFlat(false)
                    setContext(true)
                    play(false)
                    expand(true)
                    walk(true)
                  }}
                >
                  <Footprints />
                </button>
                <span className="divider" />
                {(wide || orbit) && (
                  <button
                    title={orbit ? 'Pause orbit' : 'Play orbit'}
                    onClick={() => {
                      setFlat(false)
                      play(!orbit)
                    }}
                  >
                    {orbit ? <Pause /> : <Play />}
                  </button>
                )}
                <button
                  onClick={() => {
                    play(false)
                    setFlat(!flat)
                  }}
                  title={flat ? 'Switch to 3D' : 'Switch to overhead view'}
                >
                  {flat ? '3D' : '2D'}
                </button>
                <span className="divider" />
                <button title="Zoom out" onClick={() => api.current?.zoom(0.8)}>
                  <Minus />
                </button>
                <button title="Zoom in" onClick={() => api.current?.zoom(1.25)}>
                  <Plus />
                </button>
                <button title="Fit site" onClick={() => api.current?.reset()}>
                  <Scan />
                </button>
                <span className="divider" />
                <button title={wide ? 'Exit focus mode' : 'Focus mode'} onClick={() => expand(!wide)}>
                  {wide ? <Minimize /> : <Maximize />}
                </button>
              </>
            )}
          </div>
          {street && <div className="floating hint">Drag to look · WASD or scroll to walk</div>}
          {(tool !== 'select' || picked) && !(panel && !wide && (tool === 'road' || picked)) && (
            <div className="floating hint">
              {drawing ? (
                <>
                  <span>
                    Place corner {'ABCD'[drawing.length]} · {drawing.length + 1}/4
                  </span>
                  <button
                    disabled={!drawing.length}
                    title="Undo last corner"
                    onClick={() => trace(drawing.slice(0, -1))}
                  >
                    <Undo2 />
                  </button>
                  {(!panel || wide) && (
                    <button
                      className="open-size"
                      onClick={() => {
                        trace(null)
                        focusSize()
                      }}
                    >
                      By size
                    </button>
                  )}
                </>
              ) : editing && (!panel || wide) ? (
                <button className="open-size" onClick={() => focusSize()}>
                  <Pencil />
                  Edit size ·{' '}
                  {template.shape ? u.space(footprint(template)) : u.size(template.w, template.d)}
                </button>
              ) : tool === 'measure' ? (
                'Click two points to measure'
              ) : tool === 'pan' ? (
                'Drag to pan'
              ) : tool === 'road' ? (
                'Click road start, then end'
              ) : (
                'Click to place · Drag to size'
              )}
              <button onClick={cancel}>
                <X />
              </button>
            </div>
          )}
        </main>
      )}
      {review >= 0 && (
        <Review
          plan={plan}
          initial={review}
          shot={shot}
          close={cancel}
          apply={(p) => {
            commit(p)
            notify('Project updated')
          }}
          inspect={(id) => {
            cancel()
            selectItem(id)
            showPanel(true)
          }}
        />
      )}
      {msg && <div className="toast">{msg}</div>}
      {modal && (
        <div
          className="shade"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) cancel()
          }}
        >
          <div
            className={'card dialog ' + (optimization ? 'optimizer' : modal === 'compare' ? 'lab' : '')}
            role="dialog"
            aria-modal="true"
          >
            <button className="close" onClick={cancel}>
              <X />
            </button>
            {modal === 'rename' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (title.trim()) commit({ ...plan, name: title.trim() })
                }}
              >
                <h2>Rename project</h2>
                <input autoFocus maxLength={42} value={title} onChange={(e) => rename(e.target.value)} />
                <button className="primary">Save name</button>
              </form>
            )}
            {modal === 'blank' && <Blank apply={startSite} />}
            {modal === 'clear' && (
              <>
                <h2>Clear layout?</h2>
                <p>Remove all objects and keep the site boundary. You can undo this change.</p>
                <button
                  className="primary"
                  onClick={() => {
                    commit({ ...plan, items: [] })
                    showMap(false)
                  }}
                >
                  Clear layout
                </button>
              </>
            )}
            {job && (
              <div className="fit-shell" hidden={!!optimization}>
                <FitLab
                  job={job}
                  sweep={modal === 'compare'}
                  optimize={(p, x, y) =>
                    optimize({
                      source: p,
                      w: x,
                      d: y,
                      fixedIds: job.base.items.filter((t) => t.k === 'plot').map((t) => t.id),
                    })
                  }
                  apply={(p, x, y) => {
                    width(x)
                    depth(y)
                    commit(p)
                  }}
                />
              </div>
            )}
            {optimization && (
              <Optimizer
                request={optimization}
                back={optimization.start ? cancel : job ? () => optimize(null) : undefined}
                apply={(p, x, y) => {
                  width(x)
                  depth(y)
                  commit(p)
                  notify('Optimized layout applied · Undo to restore the previous plan')
                }}
              />
            )}
            {modal === 'help' && (
              <>
                <h2>Studio controls</h2>
                <p>
                  <Mouse /> Drag to orbit. Scroll or pinch to zoom. Shift-drag or right-drag to pan.
                </p>
                <p>
                  <Move /> Select a footprint, then drag it to move. Press R to adjust rotation and apply
                  the change. Delete removes it.
                </p>
                <p>
                  <Magnet /> Snap picks up corners, midpoints and centres. Road guides show an equal-area
                  split. Hold Alt to bypass snapping. Esc exits a tool.
                </p>
                <p>
                  Tap a land use in Site overview to highlight its area. Tap again to clear. Residential
                  includes vacant plots, row houses and apartment sites. Unused land includes all
                  unallocated strips.
                </p>
                <p>
                  Use Map to trace a site. The model uses a flat surface and approximate dimensions.
                  Export a project file before switching devices.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
function Blank({ apply }: { apply: (p: Plan) => void }) {
  const [w, width] = useState(200),
    [d, depth] = useState(150)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (w >= 1 && d >= 1)
          apply({
            name: 'New site',
            land: [
              [0, 0],
              [w, 0],
              [w, d],
              [0, d],
            ],
            items: [],
          })
      }}
    >
      <h2>New rectangular site</h2>
      <Sizing
        w={w}
        d={d}
        compact
        resize={(x, y) => {
          width(x)
          depth(y)
        }}
      />
      <button className="primary">Create site</button>
    </form>
  )
}
createRoot(document.getElementById('root')!).render(
  <MeasurementProvider>
    <App />
  </MeasurementProvider>,
)
