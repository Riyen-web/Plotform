import { createContext, useContext, useState, type ReactNode } from 'react'
import { areas, lengths, defaults, units, precise, solveDepth, type Preferences } from './units'
import { ArrowLeftRight, Scaling } from 'lucide-react'
type State = Preferences & { local?: boolean }
const key = 'plotform-measures-v2'
function read(): State {
  try {
    const p = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      p &&
      Object.hasOwn(areas, p.area) &&
      Object.hasOwn(lengths, p.length) &&
      p.factor > 0 &&
      typeof p.custom === 'string'
    )
      return p
  } catch {}
  return defaults
}
const Measures = createContext({ u: units(defaults), p: defaults as State, set: (_s: State) => {} })
export function MeasurementProvider({ children }: { children: ReactNode }) {
  const [p, save] = useState(read)
  return (
    <Measures.Provider
      value={{
        u: units(p),
        p,
        set: (s) => {
          save(s)
          try {
            localStorage.setItem(key, JSON.stringify(s))
          } catch {}
        },
      }}
    >
      {children}
    </Measures.Provider>
  )
}
export const useUnits = () => useContext(Measures).u
export function UnitMenu({ total }: { total: number }) {
  const { p, set, u } = useContext(Measures)
  const [custom, name] = useState(p.custom),
    [factor, change] = useState(String(p.factor))
  const local = p.local
  return (
    <div className="unitmenu">
      <div className="row">
        <strong>
          <Scaling />
          Measurement units
        </strong>
      </div>
      <div className="inputs">
        <label>
          Length
          <select
            aria-label="Length"
            value={p.length}
            onChange={(e) => set({ ...p, length: e.target.value as State['length'] })}
          >
            {Object.keys(lengths).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Area
          <select
            aria-label="Area"
            value={local ? 'other' : p.area}
            onChange={(e) =>
              set(
                e.target.value === 'other'
                  ? { ...p, local: true }
                  : { ...p, area: e.target.value as State['area'], local: false },
              )
            }
          >
            {Object.keys(areas).map((k) => (
              <option key={k}>{k}</option>
            ))}
            <option value="other">Custom</option>
          </select>
        </label>
      </div>
      {local && (
        <>
          <div className="inputs">
            <label>
              Unit name
              <input maxLength={12} value={custom} onChange={(e) => name(e.target.value)} />
            </label>
            <label>
              Sq ft per unit
              <input type="number" step="any" value={factor} onChange={(e) => change(e.target.value)} />
            </label>
          </div>
          <button
            className="secondary"
            disabled={
              !/^[\p{L}][\p{L}0-9 ]{0,11}$/u.test(custom.trim()) || !(+factor > 0 && +factor < 1e10)
            }
            onClick={() => set({ ...p, custom: custom.trim(), factor: +factor })}
          >
            Apply custom unit
          </button>
        </>
      )}
      <p>
        1 {u.a} = {precise(u.A).toLocaleString('en-US', { maximumFractionDigits: 6 })} sq ft
      </p>
      <div className="conversion">
        <strong>Whole site</strong>
        {[...new Set([u.a, 'sq ft', 'vaar', 'sq m', 'acre'])].map((k) => (
          <div className="row" key={k}>
            <span>{k}</span>
            <b>
              {k === u.a
                ? u.area(total)
                : units({ ...defaults, area: k as Preferences['area'] }).area(total)}
            </b>
          </div>
        ))}
      </div>
      <small>
        1 vaar = 1 square yard. For units that vary by locality, enter the conversion from your records.
      </small>
    </div>
  )
}
export function Field({
  name,
  value,
  onChange,
  unit = 'ft',
  min = 1,
  max = 100000,
}: {
  name: string
  value: number
  onChange: (n: number) => void
  unit?: string
  min?: number
  max?: number
}) {
  const u = useUnits(),
    f = unit === 'ft' ? u.L : unit === 'area' ? u.A : 1
  const suffix = unit === 'ft' ? u.l : unit === 'area' ? u.a : unit
  const [raw, type] = useState<string | null>(null)
  return (
    <label>
      {name}
      <div className="field">
        <input
          aria-label={name}
          type="number"
          step="any"
          min={min / f}
          max={max / f}
          value={
            raw ??
            (value || min <= 0 ? (unit === 'ft' ? +(value / f).toFixed(4) : precise(value / f)) : '')
          }
          onFocus={(e) => e.target.select()}
          onBlur={() => type(null)}
          onChange={(e) => {
            type(e.target.value)
            onChange(+e.target.value * f)
          }}
        />
        <span>{suffix}</span>
      </div>
    </label>
  )
}
export function Sizing({
  w,
  d,
  resize,
  compact = false,
}: {
  w: number
  d: number
  resize: (w: number, d: number) => void
  compact?: boolean
}) {
  const u = useUnits()
  const [lock, mode] = useState(false),
    [target, keep] = useState(w * d)
  return (
    <div className="sizing">
      <div className="mode">
        <button type="button" aria-pressed={!lock} onClick={() => mode(false)}>
          Dimensions
        </button>
        <button
          type="button"
          aria-pressed={lock}
          onClick={() => {
            keep(w * d)
            mode(true)
          }}
        >
          Target area
        </button>
      </div>
      <div className="inputs">
        {lock ? (
          <Field
            name="Target area"
            unit="area"
            max={1e10}
            value={target}
            onChange={(v) => {
              keep(v)
              resize(w, solveDepth(v, w, 1))
            }}
          />
        ) : (
          <Field name="Width" value={w} onChange={(v) => resize(v, d)} />
        )}
        <button type="button" className="swap" title="Swap width and depth" onClick={() => resize(d, w)}>
          <ArrowLeftRight />
        </button>
        {lock ? (
          <Field name="Frontage" value={w} onChange={(v) => resize(v, solveDepth(target, v, 1))} />
        ) : (
          <Field name="Depth" value={d} onChange={(v) => resize(w, v)} />
        )}
      </div>
      <div className="row size-result">
        <b>{lock ? 'Depth ' + u.measure(d) : u.space(w * d)}</b>
        <span>
          {u.a === 'vaar'
            ? units(defaults).space(w * d)
            : units({ ...defaults, area: 'vaar' }).space(w * d)}
        </span>
      </div>
      {!compact && (
        <div className="presets">
          {[
            [20, 30],
            [30, 40],
            [30, 50],
            [40, 60],
          ].map(([x, z]) => (
            <button
              key={x + ':' + z}
              type="button"
              onClick={() => {
                keep(x * z)
                resize(x, z)
              }}
            >
              {u.length(x)}×{u.length(z)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
