import { useState } from 'react'
import { useLookup, useFlows, useSettings } from '../../db/hooks'
import { averageDaily, byCategory, change, savingsRate, summarize, trend, upTo } from '../../domain/finance'
import {
  addDays,
  addMonths,
  comparisonRange,
  formatDate,
  formatRange,
  isISODate,
  monthPeriod,
  rangeFor,
  todayISO,
  type PeriodUnit,
  type Range,
} from '../../lib/date'
import { Empty, Field, Money, PageHeader, Segmented, Stepper } from '../../ui/bits'
import { FlowBar, TrendChart } from '../../ui/charts'
import { ExportPanel } from './ExportPanel'

const UNITS = [
  ['day', 'Harian'],
  ['week', 'Mingguan'],
  ['month', 'Bulanan'],
  ['year', 'Tahunan'],
  ['custom', 'Kustom'],
] as const

const percent = (value: number | null) => (value === null ? '–' : `${Math.round(value * 100)}%`)

function Summary({ range, unit }: { range: Range; unit: PeriodUnit }) {
  const today = todayISO()
  const previous = comparisonRange(range, unit, today)
  const txs = useFlows(previous.start, range.end)
  const { categories } = useLookup()
  if (!txs) return <p className="py-8 text-center text-muted">Memuat…</p>

  const current = txs.filter((t) => t.date >= range.start)
  const totals = summarize(current)
  const before = summarize(txs.filter((t) => t.date <= previous.end))
  const soFar = summarize(upTo(current, range, today))
  if (!totals.income && !totals.expense)
    return <Empty title="Belum ada data" body="Tidak ada pemasukan atau pengeluaran pada periode ini." />

  const segments = (type: 'income' | 'expense') =>
    byCategory(current, type).map((c) => ({
      key: c.categoryId,
      label: categories.get(c.categoryId)?.name ?? 'Tanpa kategori',
      color: categories.get(c.categoryId)?.color ?? '#6b6f6c',
      value: c.total,
      href: `/transaksi?kategori=${encodeURIComponent(c.categoryId)}&dari=${range.start}&sampai=${range.end}`,
    }))
  const delta = (value: number | null) =>
    value === null
      ? 'tidak ada pembanding'
      : !Math.round(value * 100)
        ? 'tetap'
        : `${value > 0 ? 'naik' : 'turun'} ${percent(Math.abs(value))}`
  const rows = [
    ['Pemasukan', <Money key="v" value={totals.income} />, delta(change(soFar.income, before.income))],
    ['Pengeluaran', <Money key="v" value={totals.expense} />, delta(change(soFar.expense, before.expense))],
    ['Arus kas bersih', <Money key="v" value={totals.net} sign />, delta(change(soFar.net, before.net))],
    ['Rata-rata pengeluaran harian', <Money key="v" value={averageDaily(soFar.expense, range, today)} />, ''],
    ['Rasio tabungan', percent(savingsRate(totals.income, totals.expense)), 'sisa dari pemasukan'],
  ] as const

  return (
    <div className="space-y-6">
      <section>
        <dl className="rows">
          {rows.map(([label, value, note]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-3 py-2">
              <dt className="text-sm">
                {label}
                {note && <span className="block text-xs text-muted">{note}</span>}
              </dt>
              <dd className="amount ml-auto">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted">Pembanding: {formatRange(previous)}</p>
      </section>
      {unit !== 'day' && (
        <section>
          <h2 className="mb-2">Tren arus kas</h2>
          <TrendChart buckets={trend(current, range)} />
        </section>
      )}
      {totals.expense > 0 && (
        <section>
          <h2 className="mb-2">Sebaran pengeluaran</h2>
          <FlowBar segments={segments('expense')} limit={8} />
        </section>
      )}
      {totals.income > 0 && (
        <section>
          <h2 className="mb-2">Sumber pemasukan</h2>
          <FlowBar segments={segments('income')} />
        </section>
      )}
    </div>
  )
}

export default function ReportsPage() {
  const { monthStartDay } = useSettings()
  const [tab, setTab] = useState<'report' | 'export'>('report')
  const [unit, setUnit] = useState<PeriodUnit>('month')
  const [anchor, setAnchor] = useState(todayISO)
  const [custom, setCustom] = useState<Range>(() => ({
    start: monthPeriod(todayISO(), monthStartDay).start,
    end: todayISO(),
  }))
  const range: Range =
    unit === 'custom'
      ? custom.start <= custom.end
        ? custom
        : { start: custom.end, end: custom.start }
      : rangeFor(unit, anchor, monthStartDay)

  const shift = (step: number) => {
    if (unit === 'day') setAnchor(addDays(anchor, step))
    else if (unit === 'week') setAnchor(addDays(anchor, step * 7))
    else setAnchor(addMonths(range.start, step * (unit === 'year' ? 12 : 1)))
  }
  const label =
    unit === 'year'
      ? range.start.slice(0, 4)
      : unit === 'month'
        ? formatDate(range.start, 'month')
        : formatRange(range)

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Laporan & Ekspor" />
      <Segmented
        label="Tampilan"
        value={tab}
        onChange={setTab}
        options={[
          ['report', 'Laporan'],
          ['export', 'Ekspor'],
        ]}
      />
      {tab === 'export' ? (
        <ExportPanel initial={range} />
      ) : (
        <>
          <div className="my-3 space-y-2">
            <select
              className="input"
              aria-label="Jenis periode"
              value={unit}
              onChange={(e) => setUnit(e.target.value as PeriodUnit)}
            >
              {UNITS.map(([key, text]) => (
                <option key={key} value={key}>
                  {text}
                </option>
              ))}
            </select>
            {unit === 'custom' ? (
              <div className="pair">
                <Field label="Dari">
                  <input
                    type="date"
                    className="input"
                    defaultValue={custom.start}
                    onChange={(e) =>
                      isISODate(e.target.value) && setCustom({ ...custom, start: e.target.value })
                    }
                  />
                </Field>
                <Field label="Sampai">
                  <input
                    type="date"
                    className="input"
                    defaultValue={custom.end}
                    onChange={(e) =>
                      isISODate(e.target.value) && setCustom({ ...custom, end: e.target.value })
                    }
                  />
                </Field>
              </div>
            ) : (
              <div className="flex justify-center">
                <Stepper label={label} onPrevious={() => shift(-1)} onNext={() => shift(1)} />
              </div>
            )}
          </div>
          <Summary range={range} unit={unit} />
        </>
      )}
    </div>
  )
}
