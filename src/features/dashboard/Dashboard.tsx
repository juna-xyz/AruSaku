import { useLiveQuery } from 'dexie-react-hooks'
import { Eye, EyeOff, TrendingDown, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { Link } from '../../app/router'
import { AndroidPromo } from '../android/AndroidPromo'
import { shouldRemind } from '../../backup/status'
import { db } from '../../db/db'
import { useAll, useBalances, useLookup, useFlows, useSettings } from '../../db/hooks'
import { byCategory, change, summarize, trend, upTo, wholePercent } from '../../domain/finance'
import { budgetProgress, dailyAllowance, effectiveBudgets, goalSaved, OVERALL } from '../../domain/planning'
import type { Budget, Goal, GoalEntry } from '../../domain/types'
import { addMonths, comparisonRange, formatDate, formatRange, monthPeriod, todayISO } from '../../lib/date'
import { formatIDR, sum } from '../../lib/money'
import { OLD_SITE, SITE, TEXT_ZOOM } from '../../lib/platform'
import { Empty, HIDDEN, Money, Progress, Stepper } from '../../ui/bits'
import { FlowBar, TrendChart } from '../../ui/charts'
import { saveSettings } from '../../ui/feedback'
import { BackupStatusLine } from '../backup/BackupStatusLine'
import { openTxForm } from '../transactions/form-store'
import { TransactionRow } from '../transactions/TransactionList'

function Change({ value, goodWhenUp }: { value: number | null; goodWhenUp: boolean }) {
  if (value === null) return <span className="block text-xs text-muted">–</span>
  if (!Math.round(value * 100)) return <span className="block text-xs text-muted">tetap</span>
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
  const { start: previousStart, end: previousEnd } = comparisonRange(period, 'month', today)

  const history = useFlows(addMonths(period.start, -5), period.end)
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
  const soFar = summarize(upTo(inPeriod, period, today))
  const total = sum(balances.values())
  const shown = settings.hideBalance ? HIDDEN : formatIDR(total)
  const activeGoals = goals.filter((g) => !g.archived)
  const allocated = sum(activeGoals.map((g) => goalSaved(entries, g.id)))

  const limits = effectiveBudgets(budgets, period.key)
  const overall = limits.get(OVERALL)
  const budgetLimit = overall ?? sum(limits.values())
  const budgeted = inPeriod.filter((t) => t.type === 'expense' && (overall || limits.has(t.categoryId!)))
  const budgetSpent = sum(budgeted.map((t) => t.amount))
  const budget = budgetProgress(budgetSpent, budgetLimit, settings.warnAt)
  const spentToday = sum(budgeted.filter((t) => t.date === today).map((t) => t.amount))
  const daily =
    settings.dailyBudget && offset === 0
      ? dailyAllowance(budgetLimit, budgetSpent, spentToday, today, period.end)
      : null

  const segments = byCategory(inPeriod).map((c) => ({
    key: c.categoryId,
    label: categories.get(c.categoryId)?.name ?? 'Tanpa kategori',
    color: categories.get(c.categoryId)?.color ?? '#6b6f6c',
    value: c.total,
    href: `/transaksi?kategori=${encodeURIComponent(c.categoryId)}&dari=${period.start}&sampai=${period.end}`,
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
      </header>

      {OLD_SITE && (
        <section
          aria-labelledby="moved"
          className="panel mb-3 flex flex-wrap items-center gap-2 !border-primary"
        >
          <div className="max-w-prose grow basis-60 text-sm">
            <h2 id="moved" className="!text-sm">
              AruSaku pindah ke <span className="inline-block">{SITE}</span>
            </h2>
            <p>
              Catatan di sini tetap aman, tetapi tidak ikut pindah sendiri. Unduh backup, lalu pulihkan
              filenya di alamat baru dan catat di sana saja.
            </p>
          </div>
          <Link to="/backup" className="btn btn-primary lg:ml-auto">
            Unduh backup
          </Link>
          <a href={`https://${SITE}/backup`} className="btn">
            Buka alamat baru
          </a>
        </section>
      )}

      {shouldRemind(settings) && (
        <div className="panel mb-3 flex flex-wrap items-center gap-2 !border-amber">
          <p className="mr-auto basis-60 text-sm">Ada catatan yang belum di-backup lebih dari seminggu.</p>
          <Link to="/backup" className="btn btn-primary">
            Backup sekarang
          </Link>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => saveSettings({ remindedAt: Date.now() })}
          >
            Nanti
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-8">
        <div className="space-y-5">
          <section className="panel" aria-labelledby="balance">
            <div className="-mt-2 -mr-2 flex items-center justify-between">
              <h2 id="balance" className="!text-sm !font-semibold text-muted">
                Total saldo
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-pressed={settings.hideBalance}
                aria-label="Sembunyikan saldo"
                onClick={() => saveSettings({ hideBalance: !settings.hideBalance })}
              >
                {settings.hideBalance ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
              </button>
            </div>
            <div className="@container">
              {/* Sized from the text length so even the largest balance stays on one line. The hidden one
                  has a length of its own, or its size would still tell millions from billions. */}
              <p style={{ fontSize: `min(2.5rem, ${165 / shown.length / TEXT_ZOOM}cqi)` }}>
                <Money value={total} className="block leading-tight tracking-tight" />
              </p>
            </div>
            {allocated > 0 && (
              <p className="text-sm text-muted">
                Ditandai untuk target <Money value={allocated} /> · bebas dipakai{' '}
                <Money value={total - allocated} />
              </p>
            )}
            <dl className="mt-3 flex flex-col gap-x-4 gap-y-1 border-t border-line pt-3 min-[360px]:flex-row min-[360px]:flex-wrap">
              {(
                [
                  ['Pemasukan', totals.income, change(soFar.income, before.income), true],
                  ['Pengeluaran', totals.expense, change(soFar.expense, before.expense), false],
                  ['Arus kas', totals.net, change(soFar.net, before.net), true],
                ] as const
              ).map(([label, value, delta, goodWhenUp]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-2 min-[360px]:block min-[360px]:grow"
                >
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd>
                    <Money value={value} compact className="text-sm" />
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
                {daily && daily.perDay > 0 && (
                  <p className="mt-1 text-sm text-muted">
                    Jatah hari ini <Money value={daily.perDay} />
                    {daily.left >= 0 ? ', tersisa ' : ', terlewati '}
                    <Money value={Math.abs(daily.left)} className={daily.left < 0 ? 'text-danger' : ''} />
                    {daily.days > 1 && ` · ${daily.days} hari lagi`}
                  </p>
                )}
                {budget.status !== 'ok' && (
                  <p
                    className={`mt-1 text-sm font-semibold ${budget.status === 'over' ? 'text-danger' : 'text-amber'}`}
                  >
                    {budget.status === 'over'
                      ? 'Anggaran terlampaui'
                      : budget.status === 'full'
                        ? 'Anggaran habis'
                        : `Sudah ${wholePercent(budget.ratio)}% terpakai`}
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
                        <span className="text-muted">{wholePercent(saved / g.target)}%</span>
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
          <AndroidPromo />
        </div>
      </div>
    </>
  )
}
