import { useMemo, type ReactNode } from 'react'
import { calculate, parcels, goodRules, type Rules } from './metrics'
import { type Plan } from './plan'
import { Field, useUnits } from './Measurement'
export function StudyPanel({
  plan,
  r,
  set,
  save,
  report = false,
}: {
  plan: Plan
  r: Rules
  set?: (v: Rules) => void
  save?: () => void
  report?: boolean
}) {
  const u = useUnits()
  const m = useMemo(() => calculate(plan, r), [plan, r]),
    s = m.s
  const open = useMemo(() => parcels(plan), [plan.items, plan.land])
  const money = (n: number) =>
    n.toLocaleString('en-US', {
      style: 'currency',
      currency: plan.assumptions?.currency || 'USD',
      maximumFractionDigits: 0,
    })
  const ratio = (n: number | null) => (n === null ? '—' : (100 * n).toFixed(1) + '%')
  const row = (label: string, value: ReactNode, warn = false) => (
    <div className={'row' + (warn ? ' warn' : '')}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
  return (
    <div className={'metrics' + (report ? ' printed' : '')}>
      {!report && set && (
        <div className="sheet criteria">
          <h3>Project criteria</h3>
          <div className="rule-inputs">
            {(
              [
                ['setback', 'Setback / side', 'ft'],
                ['front', 'Min. frontage', 'ft'],
                ['far', 'FSI limit', '×'],
                ['green', 'Green target', '%'],
                ['parking', 'Bays / home', 'bay'],
              ] as const
            ).map(([k, label, unit]) => (
              <Field
                key={k}
                value={r[k]}
                min={0}
                max={k === 'green' ? 100 : 100000}
                name={label}
                unit={unit}
                onChange={(v) => set({ ...r, [k]: v })}
              />
            ))}
          </div>
          <div className="row">
            <p>Editable design assumptions. Confirm all applicable local rules.</p>
            <button disabled={!goodRules(r)} className="primary" onClick={save}>
              Save criteria
            </button>
          </div>
        </div>
      )}
      {report && (
        <p>
          Study criteria · {u.measure(r.setback)} setback on each side · {u.measure(r.front)} shared road
          edge · {r.far} FSI · {r.green}% green space · {r.parking} bays per home.
        </p>
      )}
      <div className="study-grid">
        <section className="sheet">
          <h3>Development capacity</h3>
          {row('Envelope footprint', u.space(m.footprints))}
          {row('Potential floor area', u.space(m.gfa))}
          {row('Floor space index', m.ratio.toFixed(2) + ' / ' + r.far, m.remaining < 0)}
          {row(
            m.remaining >= 0 ? 'Remaining floor allowance' : 'Over floor allowance',
            u.space(Math.abs(m.remaining)),
            m.remaining < 0,
          )}
          {row('Site coverage', ratio(m.footprints / s.total))}
          {row('Homes per acre', m.housesPerAcre.toFixed(2))}
          {row('Sites too small for setback', m.tooSmall, m.tooSmall > 0)}
          <p>
            Setbacks apply to a rectangle fitted inside each housing site. Floor area multiplies this
            envelope by floors. Vacant plots are excluded. Actual buildings can differ.
          </p>
        </section>
        <section className="sheet">
          <h3>Access & infrastructure</h3>
          {row('Sites with a route to the edge', m.good + ' / ' + s.count, m.good < s.count)}
          {row('Isolated road segments', m.isolated, m.isolated > 0)}
          {row('Road surface', u.space(m.roadArea))}
          {row('Road centreline sum', u.measure(m.roadLength))}
          {row('Parking supply / target', s.parking + ' / ' + m.demand, s.parking < m.demand)}
          {row(
            m.greenDelta < 0 ? 'Green space shortfall' : 'Green space surplus',
            u.space(Math.abs(m.greenDelta)),
            m.greenDelta < 0,
          )}
          {row('Vacant area passing access', u.space(m.linkedArea))}
          <p>
            Checks shared frontage and connected roads reaching a boundary edge. A public connection
            outside the site needs verification.
          </p>
        </section>
        <section className="sheet">
          <h3>Plot distribution & leftovers</h3>
          {row('Smallest / largest', u.area(m.min) + ' / ' + u.space(m.largest))}
          {row('Mean area', u.space(m.mean))}
          {row('Median area', u.space(m.median))}
          {row('Standard deviation', u.space(m.spread))}
          {row('Unused pockets', open?.length ?? 'Unavailable')}
          {row('Largest unused pocket', open ? u.space(open[0]?.area ?? 0) : 'Unavailable')}
          {row('Residential share', ratio(s.plots / s.total))}
          <p>
            Statistics describe vacant plots. A connected pocket may have an irregular shape and may not
            fit a full plot.
          </p>
        </section>
        <section className="sheet">
          <h3>Commercial sensitivity</h3>
          {row('Margin on sales', ratio(m.margin))}
          {row('Return on cost', ratio(m.returnOnCost))}
          {row('Land budget at break-even', money(m.maxLand), m.maxLand < 0)}
          {row('Break-even rate / ' + u.a, m.breakEven === null ? '—' : money(m.breakEven * u.A))}
          {row('Vacant sales without access', money(m.disconnectedValue), m.disconnectedValue > 0)}
          <p>
            Land budget holds other costs fixed. Break-even vacant rate holds house and flat sales fixed.
            Missing inputs are treated as zero.
          </p>
        </section>
      </div>
      <section className="sheet sensitivity">
        <h3>Sales less costs · {plan.assumptions?.currency ?? 'USD'}</h3>
        <p>Rows change total sales. Columns change total costs, including land.</p>
        <table>
          <thead>
            <tr>
              <th>Sales / costs</th>
              {[-10, 0, 10].map((x) => (
                <th key={x}>
                  {x > 0 ? '+' : ''}
                  {x}%
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[-10, 0, 10].map((x) => (
              <tr key={x}>
                <th>
                  {x > 0 ? '+' : ''}
                  {x}%
                </th>
                {[-10, 0, 10].map((y) => {
                  const delta = s.sales * (1 + x / 100) - s.cost * (1 + y / 100)
                  return (
                    <td className={delta > 0 ? 'positive' : delta < 0 ? 'negative' : ''} key={y}>
                      {money(delta)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
