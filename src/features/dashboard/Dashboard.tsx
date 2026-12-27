import { useLiveQuery } from 'dexie-react-hooks'
import { Eye, EyeOff, TrendingDown, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { Link } from '../../app/router'
import { shouldRemind } from '../../backup/status'
import { db } from '../../db/db'
import { useAll, useBalances, useLookup, useRange, useSettings } from '../../db/hooks'
import { setSettings } from '../../db/settings'
import { byCategory, change, summarize, trend } from '../../domain/finance'
import { budgetProgress, effectiveBudgets, goalSaved, OVERALL } from '../../domain/planning'
import type { Budget, Goal, GoalEntry } from '../../domain/types'
import {
  addDays,
  addMonths,
  daysBetween,
  formatDate,
  formatRange,
  monthPeriod,
  todayISO,
} from '../../lib/date'
import { sum } from '../../lib/money'
import { Empty, Money, Progress, Stepper } from '../../ui/bits'
import { FlowBar, TrendChart } from '../../ui/charts'
import { BackupStatusLine } from '../backup/BackupStatusLine'
import { openTxForm } from '../transactions/form-store'
import { TransactionRow } from '../transactions/TransactionList'

function Change({ value, goodWhenUp }: { value: number | null; goodWhenUp: boolean }) {
  if (value === null) return <span className="block text-xs text-muted">–</span>
  const up = value > 0
  const Icon = up ? TrendingUp : TrendingDown
  return (
    <span className={`flex items-center gap-1 text-xs ${up === goodWhenUp ? 'text-primary' : 'text-danger'}`}>
      <Icon size={13} aria-hidden />
      <span className="sr-only">{up ? 'Naik' : 'Turun'}</span>
      {Math.abs(Math.round(value * 100))}%
    </span>
  )
}

export default function Dashboard() {
  const settings = useSettings()
  const [offset, setOffset] = useState(0)
  const today = todayISO()
  const startDay = settings.monthStartDay
  const period = monthPeriod(addMonths(monthPeriod(today, startDay).start, offset), startDay)
  const previousStart = addMonths(period.start, -1)
  // While a month is running, compare with the same number of days of the month before.
  const elapsed = daysBetween(period.start, today < period.end ? today : period.end)
  const sameDays = addDays(previousStart, Math.max(0, elapsed))
  const previousEnd = sameDays < period.start ? sameDays : addDays(period.start, -1)

  const history = useRange(addMonths(period.start, -5), period.end)
  const balances = useBalances()
  const { categories } = useLookup()
  const budgets = useAll<Budget>('budgets')
  const goals = useAll<Goal>('goals')
  const entries = useAll<GoalEntry>('goalEntries')
  const recent = useLiveQuery(() =>
    db.transactions
      .orderBy('[date+time]')
      .reverse()
      .filter((t) => !t.deletedAt)
      .limit(5)
      .toArray(),
  )

  if (!history || !balances || !budgets || !goals || !entries || !recent) return null

  const inPeriod = history.filter((t) => t.date >= period.start)
  const totals = summarize(inPeriod)
  const before = summarize(history.filter((t) => t.date >= previousStart && t.date <= previousEnd))
  const total = sum(balances.values())
  const activeGoals = goals.filter((g) => !g.archived)
  const allocated = sum(activeGoals.map((g) => goalSaved(entries, g.id)))

  const limits = effectiveBudgets(budgets, period.key)
  const overall = limits.get(OVERALL)
  const budgetLimit = overall ?? sum(limits.values())
  const budgetSpent = overall
    ? totals.expense
    : sum(inPeriod.filter((t) => t.type === 'expense' && limits.has(t.categoryId!)).map((t) => t.amount))
  const budget = budgetProgress(budgetSpent, budgetLimit, settings.warnAt)

  const segments = byCategory(inPeriod).map((c) => ({
    key: c.categoryId,
    label: categories.get(c.categoryId)?.name ?? 'Tanpa kategori',
    color: categories.get(c.categoryId)?.color ?? '#6b6f6c',
    value: c.total,
  }))
  const months = trend(history, { start: addMonths(period.start, -5), end: period.end })

  return (
    <>
      <header className="mb-3 flex flex-wrap items-center gap-x-2">
        <h1 className="mr-auto">Beranda</h1>
        <Stepper
          label={formatDate(period.start, 'month')}
          onPrevious={() => setOffset(offset - 1)}
          onNext={() => setOffset(offset + 1)}
        />
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          aria-pressed={settings.hideBalance}
          aria-label="Sembunyikan saldo"
          onClick={() => setSettings({ hideBalance: !settings.hideBalance })}
        >
          {settings.hideBalance ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
        </button>
      </header>

      {shouldRemind(settings) && (
        <div className="panel mb-3 flex flex-wrap items-center gap-2 !border-amber">
          <p className="mr-auto basis-60 text-sm">Ada catatan yang belum di-backup lebih dari seminggu.</p>
          <Link to="/backup" className="btn btn-primary">
            Backup sekarang
          </Link>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setSettings({ remindedAt: Date.now() })}
          >
            Nanti
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-8">
        <div className="space-y-5">
          <section className="panel" aria-labelledby="balance">
            <h2 id="balance" className="!text-sm !font-semibold text-muted">
              Total saldo
            </h2>
            <Money
              value={total}
              className="block text-[clamp(28px,9vw,40px)] leading-tight tracking-tight !whitespace-normal break-all"
            />
            {allocated > 0 && (
              <p className="text-sm text-muted">
                Ditandai untuk target <Money value={allocated} /> · bebas dipakai{' '}
                <Money value={total - allocated} />
              </p>
            )}
            <dl className="mt-3 grid grid-cols-1 gap-x-3 border-t border-line pt-3 min-[360px]:grid-cols-3">
              {(
                [
                  ['Pemasukan', totals.income, change(totals.income, before.income), true],
                  ['Pengeluaran', totals.expense, change(totals.expense, before.expense), false],
                  ['Arus kas', totals.net, change(totals.net, before.net), true],
                ] as const
              ).map(([label, value, delta, goodWhenUp]) => (
                <div
                  key={label}
                  className="flex min-w-0 items-baseline justify-between gap-2 min-[360px]:block"
                >
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd>
                    <Money value={value} compact className="text-sm !whitespace-normal" />
                    <Change value={delta} goodWhenUp={goodWhenUp} />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-1 text-[11px] text-muted">
              Dibandingkan {formatRange({ start: previousStart, end: previousEnd })}
            </p>
          </section>

          {recent.length === 0 ? (
            <Empty
              title="Mulai dari satu transaksi"
              body="Catat pengeluaran hari ini, lalu lihat ke mana uangmu pergi."
            >
              <button type="button" className="btn btn-primary" onClick={() => openTxForm()}>
                Catat sekarang
              </button>
              <Link to="/dompet" className="btn">
                Atur saldo awal
              </Link>
            </Empty>
          ) : (
            <>
              <section>
                <h2 className="mb-2">Ke mana uangmu pergi</h2>
                {segments.length ? (
                  <FlowBar segments={segments} />
                ) : (
                  <p className="text-sm text-muted">Belum ada pengeluaran pada periode ini.</p>
                )}
              </section>
              <section>
                <h2 className="mb-2">Tren 6 bulan</h2>
                <TrendChart buckets={months} />
              </section>
            </>
          )}
        </div>

        <div className="space-y-5">
          <section>
            <div className="flex items-center justify-between">
              <h2>Anggaran</h2>
              <Link to="/anggaran" className="btn btn-ghost -mr-3 text-primary">
                {budgetLimit ? 'Rincian' : 'Atur'}
              </Link>
            </div>
            {budgetLimit ? (
              <>
                <p className="mb-1 text-sm">
                  {budget.remaining >= 0 ? 'Sisa ' : 'Lebih '}
                  <Money value={Math.abs(budget.remaining)} />
                  <span className="text-muted">
                    {' '}
                    dari <Money value={budgetLimit} />
                  </span>
                </p>
                <Progress
                  ratio={budget.ratio}
                  label="Anggaran terpakai"
                  tone={budget.status === 'over' ? 'danger' : budget.status === 'ok' ? 'primary' : 'amber'}
                />
                {budget.status !== 'ok' && (
                  <p
                    className={`mt-1 text-sm font-semibold ${budget.status === 'over' ? 'text-danger' : 'text-amber'}`}
                  >
                    {budget.status === 'over'
                      ? 'Anggaran terlampaui'
                      : budget.status === 'full'
                        ? 'Anggaran habis'
                        : `Sudah ${Math.round(budget.ratio * 100)}% terpakai`}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted">Belum ada batas pengeluaran bulan ini.</p>
            )}
          </section>

          {activeGoals.length > 0 && (
            <section>
              <div className="flex items-center justify-between">
                <h2>Target tabungan</h2>
                <Link to="/target" className="btn btn-ghost -mr-3 text-primary">
                  Semua
                </Link>
              </div>
              <ul className="space-y-3">
                {activeGoals.slice(0, 3).map((g) => {
                  const saved = goalSaved(entries, g.id)
                  return (
                    <li key={g.id}>
                      <div className="mb-1 flex justify-between gap-2 text-sm">
                        <span className="truncate">{g.name}</span>
                        <span className="text-muted">{Math.round((saved / g.target) * 100)}%</span>
                      </div>
                      <Progress ratio={saved / g.target} label={`Progres ${g.name}`} />
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {recent.length > 0 && (
            <section>
              <div className="flex items-center justify-between">
                <h2>Terbaru</h2>
                <Link to="/transaksi" className="btn btn-ghost -mr-3 text-primary">
                  Lihat semua
                </Link>
              </div>
              <ul className="rows">
                {recent.map((t) => (
                  <TransactionRow key={t.id} tx={t} showDate />
                ))}
              </ul>
            </section>
          )}

          <BackupStatusLine />
        </div>
      </div>
    </>
  )
}
