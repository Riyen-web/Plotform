import { useUnits } from './Measurement'
import { StudyPanel } from './StudyPanel'
import { limits, goodRules } from './metrics'
import { precise } from './units'
import { ChartNoAxesCombined } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  ArrowRight,
  ChartColumn,
  Check,
  CopyPlus,
  FileText,
  FolderOpen,
  Printer,
  Trash2,
  X,
} from 'lucide-react'
import { labels, dist, uid, footprint, edgeLengths, type Plan } from './plan'
import { baseline, study, frontage, isAssumptions } from './analysis'

type Snapshot = { id: string; label: string; time: string; plan: Plan }
const key = 'plotform-library'
function library(): Snapshot[] {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]')
  } catch {
    return []
  }
}
const fieldLabels = {
  units: 'Flats per floor',
  landCost: 'Land purchase',
  civil: 'Roads & parking / sq ft',
  garden: 'Landscaping / sq ft',
  houseCost: 'Build / house',
  flatCost: 'Build / flat',
  other: 'Other costs',
  contingency: 'Contingency (%)',
  plotRate: 'Vacant land / sq ft',
  houseRate: 'Sale / house',
  flatRate: 'Sale / flat',
}
const tabs = ['Feasibility', 'Alternatives', 'Client report', 'Statistics']
export default function Review({
  plan,
  shot,
  initial,
  apply,
  close,
  inspect,
}: {
  plan: Plan
  shot: string
  initial: number
  apply: (p: Plan) => void
  close: () => void
  inspect: (id: string) => void
}) {
  const u = useUnits()
  const [rules, setRules] = useState(plan.rules ?? limits)
  const fields = Object.fromEntries(
    Object.entries(fieldLabels).map(([k, v]) => [k, v.replace('sq ft', u.a)]),
  ) as typeof fieldLabels
  const rate = (k: string) => (['plotRate', 'civil', 'garden'].includes(k) ? u.A : 1)
  const [tab, go] = useState(initial),
    [a, set] = useState(plan.assumptions || baseline),
    [saved, update] = useState(library),
    [label, rename] = useState(plan.name + ' · ' + (saved.length + 1)),
    [message, tell] = useState('')
  const s = useMemo(() => study(plan, a), [plan, a])
  const money = (v: number, c = a.currency) =>
    v.toLocaleString(c === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: c,
      maximumFractionDigits: 0,
    })
  const modified = { ...plan, assumptions: a, rules }
  const check = isAssumptions(a) && goodRules(rules)
  function store(rows: Snapshot[]) {
    try {
      localStorage.setItem(key, JSON.stringify(rows))
      update(rows)
      tell('Library updated on this device.')
    } catch {
      tell('Device storage full. Export projects as JSON for backup.')
    }
  }
  const kpi = (
    <div className="kpis">
      {[
        [u.area(s.total), 'Site · ' + u.a],
        [s.vacant, 'Vacant plots'],
        [s.houses, 'Row houses'],
        [s.flats, 'Flats'],
        [s.parking, 'Parking bays*'],
        [((100 * s.free) / s.total).toFixed(1) + '%', 'Unused'],
      ].map(([n, k]) => (
        <div key={k}>
          {k}
          <strong>{n}</strong>
        </div>
      ))}
    </div>
  )
  const costs = (
    <>
      <div className="row">
        Projected sales<b>{money(s.sales)}</b>
      </div>
      <div className="row">
        Estimated costs<b>{money(s.cost)}</b>
      </div>
      <div className="row balance">
        Sales less costs<b>{money(s.balance)}</b>
      </div>
    </>
  )
  const caveat = (
    <p className="notes">
      *Parking assumes one row of 9 ft bays and a minimum 34 ft block width including an aisle. Flat
      counts use {a.units} units per apartment floor. Road frontage checks for a shared edge only. Verify
      site dimensions, access, parking, setbacks and approvals independently.
    </p>
  )
  const roads = plan.items.filter((t) => t.k === 'road')
  const ids = new Map(
    plan.items.filter((t) => t.k === 'plot').map((t, i) => [t.id, 'P' + String(i + 1).padStart(2, '0')]),
  )
  const ref = (t: Plan['items'][number]) => ids.get(t.id) ?? '#' + (plan.items.indexOf(t) + 1)
  return (
    <div className="shade review-shade">
      <article className="review">
        <div className="review-head">
          <h2>{plan.name}</h2>
          <button title="Close review" onClick={close}>
            <X />
          </button>
        </div>
        <div className="tabs">
          {[ChartColumn, FolderOpen, FileText, ChartNoAxesCombined].map((Icon, i) => (
            <button key={i} className={tab === i ? 'current' : ''} onClick={() => go(i)}>
              <Icon />
              {tabs[i]}
            </button>
          ))}
        </div>
        <div className="review-body">
          {tab === 3 && (
            <StudyPanel
              plan={modified}
              r={rules}
              set={setRules}
              save={check ? () => apply(modified) : undefined}
            />
          )}
          {tab === 0 && (
            <>
              {kpi}
              <div className="study-grid">
                <section className="sheet">
                  <div className="row">
                    <h3>Project assumptions</h3>
                    <select
                      aria-label="Currency"
                      value={a.currency}
                      onChange={(e) => set({ ...a, currency: e.target.value })}
                    >
                      {['USD', 'INR', 'EUR', 'GBP', 'AED', 'CAD', 'AUD'].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="cost-inputs">
                    {Object.entries(fields).map(([k, name]) => (
                      <label key={k}>
                        {name}
                        <input
                          type="number"
                          min={k === 'units' ? 1 : 0}
                          value={precise(a[k as keyof typeof fields] * rate(k)) || ''}
                          placeholder="0"
                          step="any"
                          onChange={(e) => set({ ...a, [k]: +e.target.value / rate(k) })}
                        />
                      </label>
                    ))}
                  </div>
                  <p>
                    Enter your own rates. Contingency applies to all costs except the land purchase.
                    Include finance, taxes and fees under other costs as needed.
                  </p>
                  {!check && (
                    <p className="error">
                      Use nonnegative costs, whole units above zero and 0–100% contingency.
                    </p>
                  )}
                  <button className="primary" disabled={!check} onClick={() => apply(modified)}>
                    <Check />
                    Save assumptions
                  </button>
                </section>
                <div className="sheets">
                  <section className="sheet">
                    <h3>Development estimate</h3>
                    {costs}
                    <p>
                      Based on {u.space(s.empty)} of vacant land, {s.houses} houses and {s.flats} flats.
                    </p>
                  </section>
                  <section className="sheet">
                    <h3>Site checks</h3>
                    <div className="row">
                      Boundary length<b>{u.measure(s.perimeter)}</b>
                    </div>
                    <div className="row">
                      Unallocated area<b>{u.space(s.free)}</b>
                    </div>
                    <div className="row">
                      No road frontage
                      <b>
                        {s.missed.length} of {s.count}
                      </b>
                    </div>
                    <div className="flag-list">
                      {s.missed.map((t) => (
                        <button key={t.id} onClick={() => inspect(t.id)}>
                          {labels[t.k]} · {ref(t)}
                          <ArrowRight />
                        </button>
                      ))}
                    </div>
                    {caveat}
                  </section>
                </div>
              </div>
            </>
          )}
          {tab === 1 && (
            <section className="sheet">
              <h3>Saved alternatives</h3>
              <p>
                Save the current design and assumptions, then compare it with other layouts. This library
                stays in this browser. Use project exports for permanent copies.
              </p>
              <div className="snapshot">
                <input maxLength={64} value={label} onChange={(e) => rename(e.target.value)} />
                <button
                  disabled={!label.trim() || !check}
                  className="primary"
                  onClick={() => {
                    store([
                      {
                        id: uid(),
                        label: label.trim(),
                        time: new Date().toLocaleString(),
                        plan: modified,
                      },
                      ...saved,
                    ])
                    rename(plan.name + ' · ' + (saved.length + 2))
                  }}
                >
                  <CopyPlus />
                  Save alternative
                </button>
              </div>
              {message && <p>{message}</p>}
              <div className="tablebox">
                <table>
                  <thead>
                    <tr>
                      {['Design', 'Plots', 'Houses', 'Flats', 'Unused', 'Sales less costs', ''].map(
                        (k) => (
                          <th key={k}>{k}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {[{ label: 'Current design', plan: modified, time: 'Live', id: '' }, ...saved].map(
                      (row) => {
                        const stats = study(row.plan)
                        return (
                          <tr key={row.id}>
                            <td>
                              <b>{row.label}</b>
                              <small>{row.time}</small>
                            </td>
                            <td>{stats.vacant}</td>
                            <td>{stats.houses}</td>
                            <td>{stats.flats}</td>
                            <td>{u.space(stats.free)}</td>
                            <td>{money(stats.balance, row.plan.assumptions?.currency || 'USD')}</td>
                            <td>
                              {row.id && (
                                <div className="row">
                                  <button className="secondary" onClick={() => apply(row.plan)}>
                                    Open
                                  </button>
                                  <button
                                    title="Delete alternative"
                                    onClick={() => {
                                      if (window.confirm('Remove this saved alternative?'))
                                        store(saved.filter((v) => v.id !== row.id))
                                    }}
                                  >
                                    <Trash2 />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        )
                      },
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {tab === 2 && (
            <>
              <div className="report-tools">
                <label>
                  Prepared for
                  <input
                    maxLength={100}
                    value={a.client}
                    onChange={(e) => set({ ...a, client: e.target.value })}
                  />
                </label>
                <label>
                  Prepared by
                  <input
                    maxLength={100}
                    value={a.preparedBy}
                    onChange={(e) => set({ ...a, preparedBy: e.target.value })}
                  />
                </label>
                <button className="primary" disabled={!check} onClick={() => window.print()}>
                  <Printer />
                  Print / Save PDF
                </button>
              </div>
              <section className="sheet report">
                <div className="row">
                  <b>CONCEPT SITE PLAN</b>
                  {new Date().toLocaleDateString()}
                </div>
                <h1>{plan.name}</h1>
                <p>
                  {a.client && 'For ' + a.client}
                  {a.preparedBy && (a.client ? ' · ' : '') + 'Prepared by ' + a.preparedBy}
                </p>
                <img className="report-image" alt="Current site view" src={shot} />
                {kpi}
                <div className="study-grid">
                  <div className="sheets">
                    <h3>Land allocation</h3>
                    {[
                      ['Residential', s.plots],
                      ['Roads & parking', s.infra],
                      ['Green space', s.green],
                      ['Unallocated', s.free],
                    ].map(([k, n]) => (
                      <div key={k} className="row">
                        {k}
                        <b>{u.space(+n)}</b>
                      </div>
                    ))}
                  </div>
                  <div className="sheets">
                    <h3>Estimate · {a.currency}</h3>
                    {costs}
                    <p>Based on user inputs. Zero rates may indicate missing data.</p>
                  </div>
                </div>
                {caveat}
                <h3 className="schedule">Site schedule</h3>
                <div className="tablebox">
                  <table>
                    <thead>
                      <tr>
                        {[
                          '#',
                          'Use',
                          'Size (' + u.l + ')',
                          'Area (' + u.a + ')',
                          'Floors',
                          'Longest frontage (' + u.l + ')',
                        ].map((k) => (
                          <th key={k}>{k}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {plan.items.map((t, i) => (
                        <tr key={t.id}>
                          <td>{ids.get(t.id) ?? i + 1}</td>
                          <td>{labels[t.k]}</td>
                          <td>
                            {t.shape
                              ? edgeLengths(t).map(u.length).join(' / ')
                              : u.length(t.w) + ' × ' + u.length(t.d)}
                          </td>
                          <td>{u.area(footprint(t))}</td>
                          <td>{['house', 'flats'].includes(t.k) ? t.floors : '—'}</td>
                          <td>{t.k === 'road' ? '—' : u.length(frontage(t, roads))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p>
                  {plan.items.some((t) => t.shape) && 'Custom sites list edges AB / BC / CD / DA. '}
                  Individual road areas include intersections. The allocation above counts each
                  intersection once. {s.missed.length} residential sites have no shared road edge.
                </p>
                <h3>Boundary schedule</h3>
                <div className="tablebox">
                  <table>
                    <thead>
                      <tr>
                        <th>Corner</th>
                        <th>Local X, Z ({u.l})</th>
                        <th>Latitude, longitude</th>
                        <th>To next corner</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.land.map((pt, i) => (
                        <tr key={i}>
                          <td>{i + 1}</td>
                          <td>{pt.map(u.length).join(', ')}</td>
                          <td>{plan.geo?.[i]?.map((n) => n.toFixed(7)).join(', ') || '—'}</td>
                          <td>{u.measure(dist(pt, plan.land[(i + 1) % plan.land.length]))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <h3>Input assumptions · {a.currency}</h3>
                <div className="rates">
                  {Object.entries(fields).map(([k, name]) => (
                    <span key={k}>
                      {name} <b>{precise(a[k as keyof typeof fields] * rate(k))}</b>
                    </span>
                  ))}
                </div>
                <h3 className="schedule">Design statistics</h3>
                <StudyPanel plan={modified} r={rules} report />
              </section>
            </>
          )}
        </div>
      </article>
    </div>
  )
}
