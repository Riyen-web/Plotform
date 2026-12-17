import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Trees,
  SquareParking,
  Grid2x2,
  TrendingUp,
  PanelsTopLeft,
  LoaderCircle,
  Check,
  SlidersHorizontal,
} from 'lucide-react'
import { Field, useUnits } from './Measurement'
import { MiniPlan } from './FitLab'
import { baseline, isAssumptions, study, type Assumptions } from './analysis'
import { access, limits } from './metrics'
import { footprint, type Plan } from './plan'
import { defaultsFor, type Request, type SearchResult } from './optimize'

const kinds = {
  relaxed: ['Interior plots', PanelsTopLeft],
  more: ['Most plots', Grid2x2],
  park: ['Shared garden', Trees],
  parking: ['Shared parking', SquareParking],
  standard: ['Standard sizes', PanelsTopLeft],
  value: ['Highest profit', TrendingUp],
  mixed: ['Compact row', Grid2x2],
  unused: ['Least unused land', PanelsTopLeft],
} as const

function overview(plan: Plan, allowInterior = false) {
  const s = study(plan),
    a = plan.assumptions ?? baseline,
    check = access(plan)
  const blocked = plan.items
    .filter((t) => t.k === 'plot' && !check.get(t.id)?.ok)
    .reduce((n, t) => n + footprint(t), 0)
  const civil = s.infra * a.civil,
    garden = s.green * a.garden,
    build = s.houses * a.houseCost + s.flats * a.flatCost
  const sales = s.sales - (allowInterior ? 0 : blocked * a.plotRate)
  const profit = sales - s.cost
  return {
    ...s,
    sales,
    profit,
    blocked,
    saleArea: allowInterior ? s.empty : s.empty - blocked,
    gardens: plan.items.filter((t) => t.k === 'park').length,
    parkingCost:
      plan.items.filter((t) => t.k === 'parking').reduce((n, t) => n + footprint(t), 0) * a.civil,
    usable: s.empty - blocked,
    civil,
    garden,
    build,
    allowance: ((civil + garden + build + a.other) * a.contingency) / 100,
    served: [...check.values()].filter((c) => c.ok).length,
    roads: plan.items.filter((t) => t.k === 'road').length,
  }
}

export function Optimizer({
  request,
  apply,
  back,
}: {
  request: Request
  apply: (plan: Plan, w: number, d: number) => void
  back?: () => void
}) {
  const u = useUnits(),
    { source, start } = request
  const [w, setW] = useState(request.w),
    [d, setD] = useState(request.d)
  const [plotPrice, setPrice] = useState(0)
  const [opt, setOpt] = useState(() => defaultsFor(request))
  const [rates, price] = useState(() => ({ ...baseline, ...source.assumptions }))
  const [run, search] = useState<{ request: Request; options: typeof opt; areaOnly: boolean } | null>(
    null,
  )
  const [results, finish] = useState<SearchResult | null>(null)
  const [error, warn] = useState('')
  const [selected, select] = useState(0)
  const [original, before] = useState(false)
  const [areaOnly, skip] = useState(false)
  const [lock, keep] = useState(false)
  const current = useMemo(() => overview(run?.request.source ?? source), [source, run])
  const rows = useMemo(
    () => results?.proposals.map((p) => ({ ...p, s: overview(p.plan, p.kind === 'relaxed') })) ?? [],
    [results],
  )
  const row = rows[selected]
  const front = (source.rules ?? limits).front
  const locked = source.items.filter(
    (t) => t.k === 'plot' && (t.shape || request.fixedIds.includes(t.id)),
  ).length
  const plots = source.items.filter((t) => t.k === 'plot').length
  const hasHouse = source.items.some((t) => t.k === 'house'),
    hasFlat = source.items.some((t) => t.k === 'flats')
  const money = (n: number) =>
    n.toLocaleString(rates.currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: rates.currency,
      maximumFractionDigits: 0,
    })
  const delta = (n: number) => (n > 0.5 ? '+' : '') + money(n)
  const rate = (
    key: Exclude<keyof Assumptions, 'client' | 'preparedBy' | 'currency'>,
    name: string,
    per = false,
  ) => {
    const factor = per ? u.A : 1
    return (
      <label>
        {name}
        {per ? ' / ' + u.a : ''}
        <input
          type="number"
          placeholder="0"
          min={key === 'units' ? 1 : 0}
          step={key === 'units' ? 1 : 'any'}
          defaultValue={rates[key] === 0 ? '' : +(rates[key] * factor).toPrecision(12)}
          onChange={(e) => price({ ...rates, [key]: +e.target.value / factor })}
        />
      </label>
    )
  }
  function reset() {
    search(null)
    finish(null)
    select(0)
    before(false)
    warn('')
  }
  useEffect(() => {
    if (!run) return
    const worker = new Worker(new URL('./optimize.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      if (data.error) {
        search(null)
        warn(data.error)
      } else finish(data.result)
      worker.terminate()
    }
    worker.onerror = () => {
      search(null)
      warn('Search interrupted. Try a smaller site or fewer roads.')
    }
    worker.postMessage(run)
    return () => worker.terminate()
  }, [run])
  function generate() {
    warn('')
    const inputs = start ? { ...rates, plotRate: plotPrice / (w * d) } : rates
    if (!areaOnly && (!isAssumptions(inputs) || inputs.plotRate <= 0)) {
      warn('Enter a positive plot sale rate and valid costs, or compare areas only.')
      return
    }
    if (opt.roads === 'keep' && !current.roads) {
      warn('Allow road changes or draw a road first.')
      return
    }
    const fixedIds = lock
      ? source.items.filter((t) => t.k === 'plot').map((t) => t.id)
      : request.fixedIds
    const assumptions = areaOnly ? { ...(source.assumptions ?? baseline), plotRate: 0 } : inputs
    search({
      request: { ...request, w, d, fixedIds, source: { ...source, assumptions } },
      options: opt,
      areaOnly,
    })
  }
  if (!run)
    return (
      <>
        <div className="opt-title">
          <h2>
            <Sparkles /> {start ? 'Plan your site' : 'Optimize land use'}
          </h2>
          <p>
            {start
              ? source.name +
                ' · ' +
                u.space(current.total) +
                ' · Choose your plot size and minimum amenities.'
              : 'Set prices and design limits before comparing proposals for ' + source.name + '.'}
          </p>
        </div>
        <form
          className="opt-form"
          onSubmit={(e) => {
            e.preventDefault()
            generate()
          }}
        >
          <div className={'opt-settings' + (start ? ' starting' : '')}>
            <section>
              <h3>Project economics</h3>
              <div className="opt-fields">
                <label>
                  Currency
                  <select
                    aria-label="Currency"
                    value={rates.currency}
                    onChange={(e) => price({ ...rates, currency: e.target.value })}
                  >
                    {['USD', 'INR', 'EUR', 'GBP', 'AED', 'CAD', 'AUD'].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                {start ? (
                  <label>
                    Price per standard plot
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="0"
                      defaultValue={plotPrice || ''}
                      onChange={(e) => setPrice(+e.target.value)}
                    />
                  </label>
                ) : (
                  rate('plotRate', 'Plot sale rate', true)
                )}
                {rate('landCost', 'Total land cost')}
                {rate('civil', 'Roads & parking', true)}
                {rate('garden', 'Landscaping', true)}
                {rate('other', 'Other costs')}
                {hasHouse && rate('houseCost', 'Build / house')}
                {hasHouse && rate('houseRate', 'Sale / house')}
                {hasFlat && rate('flatCost', 'Build / flat')}
                {hasFlat && rate('flatRate', 'Sale / flat')}
                {hasFlat && rate('units', 'Flats per floor')}
                {rate('contingency', 'Contingency (%)')}
              </div>
              <label className="replace">
                <input type="checkbox" checked={areaOnly} onChange={(e) => skip(e.target.checked)} />
                Compare areas only
              </label>
              <p>
                {start && 'Smaller plots are priced in proportion to area. '}
                Blank costs count as zero. Add fees, finance and other expenses under Other costs.
                Currency changes the label only.
              </p>
            </section>
            <section>
              <h3>{start ? 'What should fit?' : 'Layout rules'}</h3>
              {start ? (
                <>
                  <div className="opt-fields">
                    <Field
                      name="Plot width"
                      value={w}
                      onChange={(n) => {
                        setW(n)
                        setOpt({ ...opt, cw: Math.max(1, +(n * 0.8).toFixed(2)) })
                      }}
                    />
                    <Field
                      name="Plot depth"
                      value={d}
                      onChange={(n) => {
                        setD(n)
                        setOpt({ ...opt, cd: Math.max(1, +(n * 0.75).toFixed(2)) })
                      }}
                    />
                    <label>
                      Minimum gardens
                      <input
                        type="number"
                        min="0"
                        step="1"
                        defaultValue={opt.gardens}
                        onChange={(e) => setOpt({ ...opt, gardens: +e.target.value })}
                      />
                    </label>
                    <label>
                      Parking spaces needed
                      <input
                        type="number"
                        min="0"
                        step="1"
                        defaultValue={opt.spaces}
                        onChange={(e) => setOpt({ ...opt, spaces: +e.target.value })}
                      />
                    </label>
                  </div>
                  <label className="replace">
                    <input
                      type="checkbox"
                      checked={opt.frontage}
                      onChange={(e) => setOpt({ ...opt, frontage: e.target.checked })}
                    />
                    Require road access for every plot
                  </label>
                </>
              ) : (
                <div className="opt-baseline">
                  <div>
                    Standard plot<b>{u.size(w, d)}</b>
                  </div>
                  <div>
                    Minimum frontage<b>{u.measure(front)}</b>
                  </div>
                </div>
              )}
              <div className="opt-fields">
                <label>
                  Road layout
                  <select
                    aria-label="Road layout"
                    value={opt.roads}
                    onChange={(e) => setOpt({ ...opt, roads: e.target.value as typeof opt.roads })}
                  >
                    <option value="shift">{start ? 'One road' : 'Replan · up to +1'}</option>
                    <option value="auto">Auto network</option>
                    {!start && <option value="keep">Keep roads</option>}
                  </select>
                </label>
                {opt.roads !== 'keep' && (
                  <Field
                    name="New road width"
                    value={opt.width}
                    onChange={(width) => setOpt({ ...opt, width })}
                  />
                )}
              </div>
              <label className="replace">
                <input
                  type="checkbox"
                  checked={opt.compact}
                  onChange={(e) => setOpt({ ...opt, compact: e.target.checked })}
                />
                Allow one smaller row
              </label>
              {opt.compact && (
                <div className="opt-fields">
                  <Field name="Compact width" value={opt.cw} onChange={(cw) => setOpt({ ...opt, cw })} />
                  <Field name="Compact depth" value={opt.cd} onChange={(cd) => setOpt({ ...opt, cd })} />
                </div>
              )}
              {plots > locked && (
                <label className="replace">
                  <input type="checkbox" checked={lock} onChange={(e) => keep(e.target.checked)} />
                  Keep all {plots} vacant plots in place
                </label>
              )}
              {start ? (
                <p>
                  {opt.frontage
                    ? 'Each plot needs ' +
                      u.measure(front) +
                      ' of shared frontage and a route to the site edge.'
                    : 'An extra option may include interior plots without road access.'}{' '}
                  Garden and parking counts are minimums.
                </p>
              ) : (
                <p>
                  Buildings, amenities and {locked} protected plots stay fixed. Other vacant plots can be
                  rearranged or replaced. Each residence needs road frontage and a route to the boundary.
                </p>
              )}
            </section>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="opt-actions">
            {back && (
              <button type="button" onClick={back}>
                <ArrowLeft /> {start ? 'Start manually' : 'First result'}
              </button>
            )}
            <button className="primary">
              Generate options <ArrowRight />
            </button>
          </div>
        </form>
      </>
    )
  if (!results)
    return (
      <div className="opt-empty">
        <LoaderCircle className="spin" />
        <h2>Testing road positions and plot rows</h2>
        <p>Checking frontage, boundary access, shared amenities and unused land.</p>
        <button className="secondary" onClick={reset}>
          Cancel search
        </button>
      </div>
    )
  if (!row)
    return (
      <div className="opt-empty">
        <h2>No fully connected option found</h2>
        <p>
          The search could not fit the requested mix. Check plot size, garden count, parking demand and
          road width, or draw a connecting road.
        </p>
        <button className="secondary" onClick={reset}>
          Edit settings
        </button>
      </div>
    )

  const s = row.s
  const difference = s.profit - current.profit
  const isProfit = !run.areaOnly
  const score = (o: typeof row) => (isProfit ? o.s.profit : o.s.usable)
  const best = Math.max(...rows.map(score))
  const pick = (i: number) => {
    select(i)
    before(false)
  }
  const label = (o: typeof row) => {
    if (!opt.frontage && o.kind === 'more') return 'Most with access'
    if (o.kind === 'value')
      return !isProfit ? 'Most served area' : !opt.frontage ? 'Best with access' : 'Highest profit'
    return kinds[o.kind][0]
  }
  const compare = (text: string, from: string | number, to: string | number) => (
    <div className="opt-line">
      <span>{text}</span>
      <span>{from}</span>
      <b>{to}</b>
    </div>
  )
  const metric = (text: string, n: number) => (
    <div className="row">
      {text}
      <b>{money(n)}</b>
    </div>
  )
  const lost = current.vacant - s.vacant
  const emptyCosts =
    isProfit &&
    (!rates.landCost ||
      !rates.civil ||
      (s.green && !rates.garden) ||
      (hasHouse && !rates.houseCost) ||
      (hasFlat && !rates.flatCost))
  return (
    <>
      <div className="opt-title">
        <h2>Compare layouts</h2>
        <p>{results.tested} layouts tested · Hover, focus or tap a proposal to preview it.</p>
      </div>
      <div
        className="opt-choices"
        style={{ gridTemplateColumns: 'repeat(' + rows.length + ',minmax(0,1fr))' }}
      >
        {rows.map((o, i) => {
          const Icon = kinds[o.kind][1]
          return (
            <button
              key={o.kind}
              aria-label={label(o)}
              aria-pressed={selected === i}
              onMouseEnter={() => pick(i)}
              onFocus={() => pick(i)}
              onClick={() => pick(i)}
            >
              <span>
                <Icon />
                {label(o)}
              </span>
              <strong>{isProfit ? money(o.s.profit) : u.space(o.s.usable)}</strong>
              <small>
                {o.s.vacant} plots · {isProfit ? 'est. profit' : 'saleable'}
              </small>
            </button>
          )
        })}
      </div>
      <div className="opt-detail" aria-live="polite">
        <section className="opt-map">
          <div className="row">
            <b>{original ? 'Original layout' : label(row)}</b>
            <button onClick={() => before(!original)}>
              {original ? 'Show proposal' : 'Show original'}
            </button>
          </div>
          <MiniPlan plan={original ? source : row.plan} small={original ? undefined : row.small} />
          <div className="opt-legend">
            <span>Plot</span>
            {(original ? current.served < current.count : s.served < s.count) && (
              <span className="missing">No access</span>
            )}
            {!original && row.small.length > 0 && <span className="compact-lot">Compact</span>}
            <span className="street-lot">Road</span>
            <span className="garden-lot">Garden</span>
            <span className="parking-lot">Parking</span>
          </div>
          <div className="opt-mix">
            <b>
              {row.standard} × {u.size(w, d)}
            </b>
            {!!row.small.length && (
              <b>
                {' '}
                + {row.small.length} × {u.size(opt.cw, opt.cd)}
              </b>
            )}
            {!!row.retained && <span> · {row.retained} other plots retained</span>}
            {row.extra && (
              <span>
                {' '}
                · {row.extra.k === 'park' ? 'Garden' : 'Parking'} {u.space(footprint(row.extra))}
              </span>
            )}
          </div>
          <p>
            {row.changedRoads ? 'Roads replanned' : 'Road layout retained'} · {s.served}/{s.count}{' '}
            residential sites meet access rules.
          </p>
          {row.kind === 'relaxed' && (
            <p className="error">
              Includes plots without road access. Their estimated sales assume future access.
            </p>
          )}
        </section>
        <section className="opt-summary">
          <div className="opt-profit">
            <span>
              {isProfit ? 'Estimated project profit' : 'Road-served plot area'}{' '}
              {Math.abs(best - score(row)) < 1e-6 && <b>Highest</b>}
            </span>
            <strong>{isProfit ? money(s.profit) : u.space(s.usable)}</strong>
            <small>
              {start
                ? isProfit && s.sales > 0
                  ? ((100 * s.profit) / s.sales).toFixed(1) + '% margin'
                  : u.space(s.total) + ' total'
                : (isProfit
                    ? delta(difference)
                    : (s.usable >= current.usable ? '+' : '') + u.space(s.usable - current.usable)) +
                  ' vs original'}
              {isProfit && s.cost > 0
                ? ' · ' + ((100 * s.profit) / s.cost).toFixed(1) + '% return on cost'
                : ''}
            </small>
          </div>
          <div className="opt-line opt-head">
            <b>Land use</b>
            <b>Before</b>
            <b>Proposal</b>
          </div>
          {compare('Vacant plots', current.vacant, s.vacant)}
          {compare('Road access', current.served + '/' + current.count, s.served + '/' + s.count)}
          {compare('Served area', u.space(current.usable), u.space(s.usable))}
          {compare('Roads', current.roads, s.roads)}
          {compare('Gardens', current.gardens, s.gardens)}
          {compare('Green area', u.space(current.green), u.space(s.green))}
          {compare('Parking spaces', current.parking, s.parking)}
          {compare('Unused', u.space(current.free), u.space(s.free))}
          <div className={'opt-impact' + (s.free > current.free + 0.01 ? ' increase' : '')}>
            {((100 * s.free) / s.total).toFixed(1)}% unused ·{' '}
            {Math.abs(current.free - s.free) < 0.01
              ? 'No change'
              : u.space(Math.abs(current.free - s.free)) + (s.free < current.free ? ' less' : ' more')}
          </div>
        </section>
        {isProfit && (
          <section className="opt-money">
            <h3>Project estimate · {rates.currency}</h3>
            {metric('Plot sales', s.saleArea * run.request.source.assumptions!.plotRate)}
            {(hasHouse || hasFlat) &&
              metric('Home sales', s.sales - s.saleArea * run.request.source.assumptions!.plotRate)}
            {metric('Total sales', s.sales)}
            <hr />
            {metric('Land', rates.landCost)}
            {metric('Road cost', s.civil - s.parkingCost)}
            {metric('Parking cost', s.parkingCost)}
            {metric('Landscaping', s.garden)}
            {(hasHouse || hasFlat) && metric('Construction', s.build)}
            {metric('Other costs', rates.other)}
            {metric('Contingency', s.allowance)}
            {metric('Total cost', s.cost)}
            <hr />
            {start
              ? metric('Break-even / standard plot', (s.cost * w * d) / s.saleArea)
              : metric('Original profit', current.profit)}
            {metric('Proposed profit', s.profit)}
            {current.blocked > 0.01 && (
              <p className="cost-note">
                Original sales exclude {u.space(current.blocked)} of plots without qualifying access.
              </p>
            )}
            {emptyCosts ? (
              <p className="cost-note">Some costs are zero. Profit only reflects entered costs.</p>
            ) : null}
          </section>
        )}
      </div>
      <div className="opt-foot">
        <p>
          {lost > 0 && (
            <b>
              This option removes {lost} vacant {lost === 1 ? 'plot' : 'plots'}.{' '}
            </b>
          )}
          {isProfit && row.kind !== 'relaxed'
            ? 'One sale rate applies to all vacant plots with access. No premium for amenities. '
            : ''}
          Concept search only. Verify local requirements and actual site entrances. Apply saves the
          layout{isProfit ? ' and rates' : ''}.
        </p>
        <div className="opt-actions">
          <button onClick={reset}>
            <SlidersHorizontal /> Edit inputs
          </button>
          <button
            className="primary"
            disabled={original}
            onClick={() =>
              apply(
                { ...row.plan, assumptions: isProfit ? row.plan.assumptions : source.assumptions },
                w,
                d,
              )
            }
          >
            <Check /> Apply proposal
          </button>
        </div>
      </div>
    </>
  )
}
