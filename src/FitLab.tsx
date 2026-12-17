import { useEffect, useMemo, useState } from 'react'
import { Check, LoaderCircle, ArrowRight, Sparkles } from 'lucide-react'
import { useUnits } from './Measurement'
import { bounds, corners, type Plan, type P } from './plan'
import { access, limits } from './metrics'
import { type Task, type Candidate } from './solve'
export function MiniPlan({ plan, small }: { plan: Plan; small?: string[] }) {
  const b = bounds(plan.land),
    gap = Math.max(b.w, b.d) * 0.04
  const connected = useMemo(() => access(plan), [plan])
  const shape = (p: P[]) => p.map((c) => c.join(',')).join(' ')
  return (
    <svg
      role="img"
      aria-label="Layout preview"
      className="mini-plan"
      viewBox={[b.l - gap, b.t - gap, b.w + gap * 2, b.d + gap * 2].join(' ')}
    >
      <polygon points={shape(plan.land)} fill="#e4e9ef" stroke="#8b9aad" strokeWidth={gap * 0.11} />
      {plan.items.map((t) => (
        <polygon
          key={t.id}
          points={shape(corners(t))}
          fill={
            {
              plot: small?.includes(t.id) ? '#8560d0' : connected.get(t.id)?.ok ? '#278c78' : '#eab15d',
              house: '#5c82ce',
              flats: '#455d98',
              road: '#3c4d62',
              park: '#97bc68',
              parking: '#8798ac',
            }[t.k]
          }
          stroke={t.k === 'road' ? 'none' : 'white'}
          strokeWidth={Math.min(Math.min(t.w, t.d) * 0.05, gap * 0.11)}
        />
      ))}
    </svg>
  )
}
export function FitLab({
  job,
  sweep,
  apply,
  optimize,
}: {
  job: Task
  sweep: boolean
  apply: (p: Plan, w: number, d: number) => void
  optimize: (p: Plan, w: number, d: number) => void
}) {
  const [rows, add] = useState<Candidate[]>([]),
    [chosen, pick] = useState<number | null>(null),
    [error, setError] = useState(''),
    [done, finish] = useState(false),
    [total, setTotal] = useState(0)
  const u = useUnits()
  useEffect(() => {
    const worker = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      if (data.error) {
        setError(data.error)
        finish(true)
      }
      if (data.done) finish(true)
      if (data.result) {
        add((v) => [...v, data.result])
        setTotal(data.total)
      }
    }
    worker.onerror = () => {
      setError('Calculation failed. Try a smaller area.')
      finish(true)
    }
    worker.postMessage({ ...job, sweep })
    return () => worker.terminate()
  }, [job, sweep])
  const ranked = [...rows].sort((a, b) => b.served - a.served || b.count - a.count)
  const row = rows.find((v) => v.w === chosen) ?? ranked[0]
  const plan = useMemo(
    () => row && { ...job.base, items: [...job.base.items, ...row.items] },
    [job, row],
  )
  const rule = job.base.rules ?? limits
  return (
    <>
      <h2>{sweep ? 'Compare plot shapes' : row ? row.count + ' plots fit' : 'Fitting plots'}</h2>
      <p>Fixed area · {u.space(job.w * job.d)} per plot. Roads and all built sites stay in place.</p>
      {error && <p className="error">{error}</p>}
      {error && (
        <button className="primary" onClick={() => optimize(job.base, job.w, job.d)}>
          Optimize land use
        </button>
      )}
      {!done && (
        <div className="row">
          <LoaderCircle className="spin" />
          Testing layouts {rows.length} / {total || '…'}
        </div>
      )}
      {row && plan && (
        <>
          <div className={sweep ? 'compare-layout' : 'single-layout'}>
            {sweep && (
              <div className="fit-list">
                <div className="fit-row">
                  <b>Size ({u.l})</b>
                  <b>Total</b>
                  <b>Access</b>
                </div>
                {ranked.map((r) => (
                  <button
                    key={r.w}
                    className={'fit-row' + (r === row ? ' is-picked' : '')}
                    onClick={() => pick(r.w)}
                  >
                    <span>
                      {u.length(r.w)} × {u.length(r.d)}
                    </span>
                    <b>{r.count}</b>
                    <b>{r.served}</b>
                  </button>
                ))}
              </div>
            )}
            <div>
              <MiniPlan plan={plan} />
              <div className="fit-key">
                <span>Meets access</span>
                <span>Check access</span>
              </div>
              <div className="row">
                New plots
                <b>
                  {row.count} × {u.size(row.w, row.d)}
                </b>
              </div>
              <div className="row">
                Meet access criteria
                <b>
                  {row.served} of {row.count}
                </b>
              </div>
              <div className="row">
                Unused area<b>{u.space(row.free)}</b>
              </div>
            </div>
          </div>
          {!row.count && (
            <p className="error">
              Nothing fits. Reduce the area, change the access filters or move an obstruction.
            </p>
          )}
          <p>
            Access requires {u.measure(rule.front)} of shared frontage and a road route to the site edge.{' '}
            {sweep ? 'Ranked by access, then total plots. ' : ''}Grid search estimates capacity. Verify
            setbacks and local rules separately.
          </p>
          <button className="secondary optimize-entry" onClick={() => optimize(plan, row.w, row.d)}>
            <Sparkles /> Optimize land use
          </button>
          <button className="primary" disabled={!row.count} onClick={() => apply(plan, row.w, row.d)}>
            {sweep ? <Check /> : null}Apply layout
            <ArrowRight />
          </button>
        </>
      )}
    </>
  )
}
