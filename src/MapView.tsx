import { adjustBoundary, parseSurvey, unproject } from './geo'
import { corners } from './plan'
import { Upload } from 'lucide-react'
import { UnitMenu, useUnits } from './Measurement'
import { useState, useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Search, LocateFixed, Undo2, Box, MapPin, Trash2, PenTool } from 'lucide-react'
import { area, project, simple, dist, bounds, type Plan, type P } from './plan'
declare global {
  interface Window {
    PLOTFORM: {
      googleMapsKey: string
      tiles: string
      attribution: string
      photonSearch: string
      initialLocation: P
    }
  }
}
const config = window.PLOTFORM
const key = config.googleMapsKey || import.meta.env.VITE_GOOGLE_MAPS_API_KEY
let sdk: Promise<void> | undefined
function loadMaps() {
  return (sdk ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script')
    Object.assign(window, { mapsReady: resolve, gm_authFailure: reject })
    tag.src =
      'https://maps.googleapis.com/maps/api/js?key=' +
      encodeURIComponent(key) +
      '&loading=async&callback=mapsReady'
    tag.onerror = reject
    document.head.append(tag)
    setTimeout(reject, 10000)
  }))
}
type Api = { fit: (p: P[]) => void; goto: (p: P) => void; draw: (p: P[]) => void }
const cache = new Map<string, P>()
let last = 0
export default function MapView({ plan, apply }: { plan: Plan; apply: (p: Plan) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const u = useUnits()
  const outlines = plan.geo?.length
    ? plan.items.map((t) => corners(t).map((c) => unproject(plan.geo![0], c)))
    : []
  const ref = useRef<HTMLDivElement>(null),
    api = useRef<Api | null>(null)
  const [geo, set] = useState<P[]>(plan.geo || []),
    [name, rename] = useState(plan.geo ? plan.name : 'New site'),
    [error, alert] = useState(''),
    [g, setG] = useState(!!key),
    [busy, wait] = useState(false),
    [query, type] = useState('')
  const land = project(geo),
    valid = simple(land) && Math.max(bounds(land).w, bounds(land).d) < 50000
  const retain = valid && plan.items.length ? adjustBoundary(plan, geo) : null
  const latest = useRef(geo)
  latest.current = geo
  useEffect(() => {
    let active = true,
      cleanup = () => {}
    const el = ref.current!,
      center: P = geo[0] || config.initialLocation
    const add = (p: P) =>
      set((old) => (old.length >= 300 || old.some((q) => dist(p, q) < 1e-7) ? old : [...old, p]))
    if (g) {
      const fail = () => {
        if (active) {
          alert('Google Maps unavailable. Using OpenStreetMap.')
          setG(false)
        }
      }
      loadMaps()
        .then(() => {
          if (!active) return
          Object.assign(window, { gm_authFailure: fail })
          const ll = ([lat, lng]: P) => ({ lat, lng })
          const map = new google.maps.Map(el, {
            center: ll(center),
            zoom: 17,
            mapTypeId: 'hybrid',
            tilt: 0,
            streetViewControl: false,
            fullscreenControl: false,
            clickableIcons: false,
            gestureHandling: 'greedy',
          })
          const poly = new google.maps.Polygon({
            map,
            strokeColor: '#1661ff',
            fillColor: '#1661ff',
            fillOpacity: 0.22,
            clickable: false,
          })
          const listener = map.addListener('click', (e: google.maps.MapMouseEvent) => {
            if (e.latLng) add([e.latLng.lat(), e.latLng.lng()])
          })
          let circles: google.maps.Circle[] = []
          for (const pts of outlines)
            new google.maps.Polygon({
              map,
              paths: pts.map(ll),
              fillColor: '#106064',
              strokeColor: '#065063',
              strokeWeight: 1.3,
              clickable: false,
            })
          api.current = {
            fit(pts) {
              map.fitBounds(
                pts.reduce((b, p) => b.extend(ll(p)), new google.maps.LatLngBounds()),
                60,
              )
            },
            goto(p) {
              map.setCenter(ll(p))
              map.setZoom(18)
            },
            draw(points) {
              poly.setPath(points.map(ll))
              circles.forEach((c) => c.setMap(null))
              circles = points.map(
                (p) =>
                  new google.maps.Circle({
                    map,
                    center: ll(p),
                    radius: 1.15,
                    strokeColor: '#1563ff',
                    fillColor: 'white',
                    fillOpacity: 1,
                    clickable: false,
                  }),
              )
            },
          }
          api.current.draw(latest.current)
          if (geo.length)
            map.fitBounds(
              geo.reduce((b, p) => b.extend(ll(p)), new google.maps.LatLngBounds()),
              80,
            )
          cleanup = () => listener.remove()
        })
        .catch(fail)
    } else {
      const map = L.map(el, { doubleClickZoom: false, maxZoom: 22 }).setView(center, 17)
      const tile = L.tileLayer(config.tiles, {
        maxNativeZoom: 19,
        maxZoom: 22,
        attribution: config.attribution,
      }).addTo(map)
      tile.once('tileerror', () => {
        if (active) alert('Some map tiles failed to load. Check your connection or enter coordinates.')
      })
      if (geo.length) map.fitBounds(geo, { padding: [60, 60] })
      map.on('click', (e) => add([e.latlng.lat, e.latlng.lng]))
      for (const pts of outlines)
        L.polygon(pts, {
          fillColor: '#1f9995',
          color: '#0b646c',
          weight: 1.25,
          interactive: false,
        }).addTo(map)
      const layer = L.layerGroup().addTo(map)
      api.current = {
        fit(pts) {
          map.fitBounds(pts, { padding: [48, 48] })
        },
        goto(p) {
          map.setView(p, 18)
        },
        draw(points) {
          layer.clearLayers()
          if (points.length > 1)
            L.polygon(points, { color: '#1966f6', weight: 3, interactive: false }).addTo(layer)
          points.forEach((p, i) => {
            const marker = L.marker(p, {
              icon: L.divIcon({ className: 'vertex', iconSize: [15, 15] }),
              draggable: true,
            }).addTo(layer)
            marker.on('dragend', () => {
              const { lat, lng } = marker.getLatLng()
              set((old) => old.map((pt, j) => (j === i ? [lat, lng] : pt)))
            })
            marker.on('contextmenu', () => set((old) => old.filter((_, j) => i !== j)))
          })
        },
      }
      api.current.draw(latest.current)
      cleanup = () => map.remove()
    }
    return () => {
      active = false
      cleanup()
      api.current = null
      el.replaceChildren()
    }
  }, [g])
  useEffect(() => api.current?.draw(geo), [geo])
  const parts = query.trim().split(/[,\s]+/),
    coord = parts.filter((p) => p.length > 0).map(Number)
  const pair =
    coord.length === 2 && Math.abs(coord[0]) < 86 && Math.abs(coord[1]) <= 180 ? (coord as P) : null
  async function search() {
    alert('')
    const q = query.trim()
    if (!q) return
    if (pair) return api.current?.goto(pair)
    if (cache.has(q)) return api.current?.goto(cache.get(q)!)
    if (busy || Date.now() - last < 1100) return
    last = Date.now()
    wait(true)
    try {
      let point: P
      if (g) {
        const { Geocoder } = (await google.maps.importLibrary(
          'geocoding',
        )) as google.maps.GeocodingLibrary
        const response = await new Geocoder().geocode({ address: q }),
          pos = response.results[0].geometry.location
        point = [pos.lat(), pos.lng()]
      } else {
        const res = await fetch(config.photonSearch + '?limit=1&q=' + encodeURIComponent(q))
        if (!res.ok) throw Error()
        const data = (await res.json()).features
        if (!data.length) {
          alert('No matching location. Try a nearby town or coordinates.')
          return
        }
        const [lng, lat] = data[0].geometry.coordinates
        point = [lat, lng]
      }
      cache.set(q, point)
      api.current?.goto(point)
    } catch {
      alert('Search unavailable. Enter latitude, longitude or pan the map.')
    } finally {
      wait(false)
    }
  }
  return (
    <main className="map-page">
      <div className="map" ref={ref} />
      <aside className="card mapbox">
        <h2>
          <MapPin />
          Select land
        </h2>
        <p>
          Find your site on {g ? 'Google Maps' : 'OpenStreetMap'}. Click each corner in order to trace
          the boundary.{g ? '' : ' Drag a point to adjust it.'}
        </p>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault()
            search()
          }}
        >
          <input placeholder="Place or lat, lng" value={query} onChange={(e) => type(e.target.value)} />
          <button title="Search" disabled={busy}>
            <Search />
          </button>
          <button
            type="button"
            title="My location"
            onClick={() =>
              navigator.geolocation?.getCurrentPosition(
                ({ coords }) => api.current?.goto([coords.latitude, coords.longitude]),
                () => alert('Location unavailable. Search for a place instead.'),
              )
            }
          >
            <LocateFixed />
          </button>
        </form>
        <input
          ref={file}
          hidden
          type="file"
          accept=".csv,.geojson,.json"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              const pts = parseSurvey(await f.text())
              set(pts)
              rename(f.name.replace(/\.[^.]*$/, '').slice(0, 42))
              api.current?.fit(pts)
              alert('')
            } catch (err) {
              alert(err instanceof SyntaxError ? 'Invalid GeoJSON file.' : (err as Error).message)
            }
          }}
        />
        <button className="secondary" onClick={() => file.current?.click()}>
          <Upload />
          Import GeoJSON or CSV
        </button>
        {pair && (
          <button
            className="mutedBtn"
            onClick={() => {
              set([...geo, pair])
              api.current?.goto(pair)
              type('')
            }}
          >
            Add coordinates as corner
          </button>
        )}
        {error && <p className="error">{error}</p>}
        <details>
          <summary>
            Measurements · {u.l} / {u.a}
          </summary>
          <UnitMenu total={area(land)} />
        </details>
        <label>
          Project name
          <input maxLength={42} value={name} onChange={(e) => rename(e.target.value)} />
        </label>
        <div className="row">
          <strong>
            <PenTool /> {geo.length} corners
          </strong>
          <div>
            <button title="Remove last corner" onClick={() => set(geo.slice(0, -1))}>
              <Undo2 />
            </button>
            <button title="Clear boundary" onClick={() => set([])}>
              <Trash2 />
            </button>
          </div>
        </div>
        {valid ? (
          <>
            <div className="area">
              {u.space(area(land))} · {(area(land) / 43560).toFixed(3)} ac
            </div>
            <div className="edges">
              {land.map((p, i) => (
                <span key={i}>
                  {i + 1}–{((i + 1) % land.length) + 1} &nbsp;{' '}
                  {u.measure(dist(p, land[(i + 1) % land.length]))}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p>
            {geo.length < 3
              ? 'Select at least three corners.'
              : 'Check for crossed edges, duplicate points or a site larger than 50,000 ft across.'}
          </p>
        )}
        {valid && outlines.length > 0 && (
          <>
            <small>
              Existing footprints are shown in teal.{' '}
              {retain
                ? 'You can preserve their placement.'
                : 'Some footprints fall outside this boundary.'}
            </small>
            {retain && (
              <button
                className="secondary"
                onClick={() => apply({ ...retain, name: name.trim() || plan.name })}
              >
                Update boundary & keep layout
              </button>
            )}
          </>
        )}
        <button
          disabled={!valid}
          className="primary"
          onClick={() => apply({ land, geo, name: name.trim() || 'New site', items: [] })}
        >
          <Box />
          Create 3D site
        </button>
        <small>
          Set plot sizes and costs next, or start manually. Dimensions are approximate.
        </small>
      </aside>
    </main>
  )
}
