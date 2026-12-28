import { ChevronRight } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import { Link } from '../app/router'
import type { Bucket } from '../domain/finance'
import { daysBetween, formatDate } from '../lib/date'
import { useSettings } from '../db/hooks'
import { formatIDR } from '../lib/money'
import { Money } from './bits'

export interface Segment {
  key: string
  label: string
  color: string
  value: number
  /** Where the legend row leads, usually the matching transactions. */
  href?: string
}

/** The "flow line": one bar showing where the money went, with a readable legend. */
export function FlowBar({ segments, limit = 5 }: { segments: Segment[]; limit?: number }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0)
  // Grouping a single leftover category would only hide its name.
  const keep = segments.length > limit + 1 ? limit : segments.length
  const rest = segments.slice(keep).reduce((sum, s) => sum + s.value, 0)
  const shown: Segment[] = rest
    ? [...segments.slice(0, keep), { key: 'rest', label: 'Kategori lain', color: '#8b8f8c', value: rest }]
    : segments
  const share = (value: number) => (value / total) * 100
  const linked = shown.some((s) => s.href)
  return (
    <>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {shown.map((s) => (
          <div key={s.key} style={{ width: `${share(s.value)}%`, background: s.color, minWidth: 3 }} />
        ))}
      </div>
      <ul className="rows mt-2">
        {shown.map((s) => {
          const row = (
            <>
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
              <span className="flex min-w-0 flex-[1_1_12ch] gap-2">
                <span className="truncate">{s.label}</span>
                <span className="text-muted">{Math.round(share(s.value))}%</span>
              </span>
              <Money value={s.value} className="ml-auto" />
              {/* Kept invisible on rows without a link so the amounts stay aligned. */}
              {linked && (
                <ChevronRight
                  size={16}
                  className={`shrink-0 text-muted ${s.href ? '' : 'invisible'}`}
                  aria-hidden
                />
              )}
            </>
          )
          return (
            <li key={s.key} className="text-sm">
              {s.href ? (
                <Link to={s.href} className="flex min-h-11 flex-wrap items-center gap-x-2 hover:bg-sunken">
                  {row}
                  <span className="sr-only">, lihat transaksi</span>
                </Link>
              ) : (
                <div className="flex min-h-10 flex-wrap items-center gap-x-2">{row}</div>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** A week is named by its first day on the axis, which would read as a single day in the details. */
const periodName = (b: Bucket) => {
  const days = daysBetween(b.start, b.end)
  return days > 0 && days < 7 ? `${formatDate(b.start, 'short')} – ${formatDate(b.end, 'short')}` : b.label
}

/** Radios give one tab stop and arrow keys for free; only Home and End are missing. */
function jumpToEnd(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Home' && event.key !== 'End') return
  event.preventDefault()
  const radios = event.currentTarget.closest('fieldset')!.querySelectorAll('input')
  radios[event.key === 'Home' ? 0 : radios.length - 1]!.focus()
}

/** Paired income/expense bars in plain SVG, with a table as the accessible equivalent. */
export function TrendChart({ buckets }: { buckets: Bucket[] }) {
  const { hideBalance } = useSettings()
  const group = useId()
  // Kept by date, so it follows the same period when the range moves.
  const [selected, setSelected] = useState<string>()
  const index = buckets.findIndex((b) => b.start === selected)
  const current = buckets[index]
  const max = Math.max(1, ...buckets.flatMap((b) => [b.income, b.expense]))
  const slot = 100 / buckets.length
  const every = Math.ceil(buckets.length / 6)
  const text = (value: number) => (hideBalance ? 'disembunyikan' : formatIDR(value))
  return (
    <figure>
      <div className="relative h-36">
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="size-full" aria-hidden>
          {current && <rect x={index * slot} y="0" width={slot} height="40" className="fill-sunken" />}
          {buckets.map((b, i) => (
            <g key={b.start}>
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
          {/* The tint alone is too faint to mark the selection. */}
          {current && (
            <line
              x1={index * slot}
              x2={(index + 1) * slot}
              y1="40"
              y2="40"
              strokeWidth="6"
              className="stroke-ink"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        <fieldset className="absolute inset-0 flex">
          <legend className="sr-only">Periode pada grafik</legend>
          {buckets.map((b) => (
            <label
              key={b.start}
              title={`${b.label}: masuk ${text(b.income)}, keluar ${text(b.expense)}`}
              className="relative min-w-0 flex-1 cursor-pointer rounded-sm has-focus-visible:outline-2 has-focus-visible:outline-primary"
            >
              <input
                type="radio"
                name={group}
                className="sr-only"
                checked={b.start === selected}
                onChange={() => setSelected(b.start)}
                onFocus={() => setSelected(b.start)}
                onKeyDown={jumpToEnd}
              />
              <span className="sr-only">{periodName(b)}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="flex text-[11px] text-muted" aria-hidden>
        {buckets.map((b, i) => (
          <span key={b.start} className="min-w-0 flex-1 text-center whitespace-nowrap">
            {/* A label too close to the edge would widen the page. */}
            {i % every === 0 && buckets.length - i >= every / 2 ? b.label : ''}
          </span>
        ))}
      </div>
      {/* Every line is always present, so selecting a period never shifts the page. It is also the legend. */}
      <div className="@container mt-2 text-xs text-muted" aria-live="polite" aria-atomic="true">
        <p className="font-semibold text-ink">
          {current ? periodName(current) : 'Pilih periode untuk melihat rincian'}
        </p>
        <dl className="grid gap-x-4 @sm:grid-cols-3">
          {(
            [
              ['Pemasukan', 'bg-primary', current?.income],
              ['Pengeluaran', 'bg-spend', current?.expense],
              ['Arus kas', '', current && current.income - current.expense],
            ] as const
          ).map(([label, swatch, value]) => (
            <div key={label} className="flex items-center justify-between gap-2 @sm:block">
              <dt className="flex items-center gap-1">
                {/* The blank swatch only lines labels up in the stacked layout. */}
                <span className={`size-2.5 rounded-sm ${swatch || '@sm:hidden'}`} aria-hidden />
                {label}
              </dt>
              <dd className="text-sm text-ink">
                {value === undefined ? '–' : <Money value={value} sign={!swatch} />}
              </dd>
            </div>
          ))}
        </dl>
      </div>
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
