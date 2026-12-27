import type { Bucket } from '../domain/finance'
import { useSettings } from '../db/hooks'
import { formatIDR } from '../lib/money'
import { Money } from './bits'

export interface Segment {
  key: string
  label: string
  color: string
  value: number
}

/** The "flow line": one bar showing where the money went, with a readable legend. */
export function FlowBar({ segments, limit = 5 }: { segments: Segment[]; limit?: number }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0)
  // Grouping a single leftover category would only hide its name.
  const keep = segments.length > limit + 1 ? limit : segments.length
  const rest = segments.slice(keep).reduce((sum, s) => sum + s.value, 0)
  const shown = rest
    ? [...segments.slice(0, keep), { key: 'rest', label: 'Kategori lain', color: '#8b8f8c', value: rest }]
    : segments
  const share = (value: number) => (value / total) * 100
  return (
    <>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {shown.map((s) => (
          <div key={s.key} style={{ width: `${share(s.value)}%`, background: s.color, minWidth: 3 }} />
        ))}
      </div>
      <ul className="rows mt-2">
        {shown.map((s) => (
          <li key={s.key} className="flex min-h-10 items-center gap-2 text-sm">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
            <span className="min-w-0 truncate">{s.label}</span>
            <span className="text-muted">{Math.round(share(s.value))}%</span>
            <Money value={s.value} className="ml-auto" />
          </li>
        ))}
      </ul>
    </>
  )
}

/** Paired income/expense bars in plain SVG, with a table as the accessible equivalent. */
export function TrendChart({ buckets }: { buckets: Bucket[] }) {
  const { hideBalance } = useSettings()
  const max = Math.max(1, ...buckets.flatMap((b) => [b.income, b.expense]))
  const slot = 100 / buckets.length
  const every = Math.ceil(buckets.length / 6)
  const text = (value: number) => (hideBalance ? 'disembunyikan' : formatIDR(value))
  return (
    <figure>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-36 w-full" aria-hidden>
        {buckets.map((b, i) => (
          <g key={b.start}>
            <title>{`${b.label}: masuk ${text(b.income)}, keluar ${text(b.expense)}`}</title>
            <rect x={i * slot} y="0" width={slot} height="40" fill="transparent" />
            <rect
              x={i * slot + slot * 0.14}
              y={40 - (b.income / max) * 38}
              width={slot * 0.34}
              height={(b.income / max) * 38}
              className="fill-primary"
            />
            <rect
              x={i * slot + slot * 0.52}
              y={40 - (b.expense / max) * 38}
              width={slot * 0.34}
              height={(b.expense / max) * 38}
              className="fill-spend"
            />
          </g>
        ))}
        <line x1="0" x2="100" y1="40" y2="40" className="stroke-line" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="flex text-[11px] text-muted" aria-hidden>
        {buckets.map((b, i) => (
          <span key={b.start} className="min-w-0 flex-1 text-center whitespace-nowrap">
            {i % every === 0 ? b.label : ''}
          </span>
        ))}
      </div>
      <figcaption className="mt-2 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-sm bg-primary" aria-hidden /> Pemasukan
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2.5 rounded-sm bg-spend" aria-hidden /> Pengeluaran
        </span>
      </figcaption>
      <div className="sr-only">
        <table>
          <caption>Tren pemasukan dan pengeluaran</caption>
          <thead>
            <tr>
              <th>Periode</th>
              <th>Pemasukan</th>
              <th>Pengeluaran</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((b) => (
              <tr key={b.start}>
                <th>{b.label}</th>
                <td>{text(b.income)}</td>
                <td>{text(b.expense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
