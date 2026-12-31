import { useState, type FormEvent } from 'react'
import { useAll, useCategories, useFlows, useSettings } from '../../db/hooks'
import { setBudget } from '../../db/ops'
import { budgetProgress, effectiveBudgets, OVERALL } from '../../domain/planning'
import type { Flow } from '../../domain/condense'
import type { Budget } from '../../domain/types'
import { addMonths, formatDate, formatRange, monthPeriod, todayISO } from '../../lib/date'
import { sum } from '../../lib/money'
import { AmountInput, Money, PageHeader, Progress, Stepper } from '../../ui/bits'
import { Dialog } from '../../ui/Dialog'
import { attempt } from '../../ui/feedback'
import { Badge } from '../../ui/icons'

interface Target {
  id: string
  name: string
  limit: number
}

function BudgetForm({
  target,
  periodKey,
  onClose,
}: {
  target: Target
  periodKey: string
  onClose: () => void
}) {
  const [amount, setAmount] = useState(target.limit)
  // The page behind the form moves on at midnight.
  const [month] = useState(periodKey)
  const save = async (value: number) => {
    if (await attempt(() => setBudget(target.id, month, value), 'Anggaran disimpan')) onClose()
  }
  return (
    <Dialog title={`Anggaran ${target.name}`} onClose={onClose}>
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          void save(amount)
        }}
        className="space-y-3"
      >
        <AmountInput label="Batas per bulan" value={amount} onChange={setAmount} large />
        <p className="text-sm text-muted">
          Berlaku mulai bulan yang sedang dilihat sampai kamu mengubahnya. Bulan sebelumnya tidak berubah.
        </p>
        <button type="submit" className="btn btn-primary w-full" disabled={!amount}>
          Simpan
        </button>
        {target.limit > 0 && (
          <button type="button" className="btn btn-danger w-full" onClick={() => save(0)}>
            Hapus anggaran
          </button>
        )}
      </form>
    </Dialog>
  )
}

const spentOn = (txs: Flow[], categoryId: string) =>
  sum(
    txs
      .filter((t) => t.type === 'expense' && (categoryId === OVERALL || t.categoryId === categoryId))
      .map((t) => t.amount),
  )

export default function BudgetsPage() {
  const { monthStartDay, warnAt } = useSettings()
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<Target | null>(null)
  const period = monthPeriod(addMonths(monthPeriod(todayISO(), monthStartDay).start, offset), monthStartDay)
  const txs = useFlows(addMonths(period.start, -5), period.end)
  const budgets = useAll<Budget>('budgets')
  const categories = useCategories()
  if (!txs || !budgets || !categories) return null

  const limits = effectiveBudgets(budgets, period.key)
  const current = txs.filter((t) => t.date >= period.start)
  const targets = [
    { id: OVERALL, name: 'Semua pengeluaran', icon: 'cash', color: '#2f6b4f' },
    ...categories.filter((c) => c.kind === 'expense' && (!c.archived || limits.has(c.id))),
  ]

  const history = Array.from({ length: 6 }, (_, i) => monthPeriod(addMonths(period.start, -i), monthStartDay))
    .map((month) => ({
      month,
      limit: effectiveBudgets(budgets, month.key).get(OVERALL),
      spent: spentOn(
        txs.filter((t) => t.date >= month.start && t.date <= month.end),
        OVERALL,
      ),
    }))
    .filter((h) => h.limit)

  return (
    <>
      <PageHeader title="Anggaran" back="/lainnya">
        <Stepper
          label={formatDate(period.start, 'month')}
          onPrevious={() => setOffset(offset - 1)}
          onNext={() => setOffset(offset + 1)}
        />
      </PageHeader>
      <p className="text-sm text-muted">{formatRange(period)}</p>
      <ul className="rows">
        {targets.map((t) => {
          const limit = limits.get(t.id) ?? 0
          const spent = spentOn(current, t.id)
          const progress = budgetProgress(spent, limit, warnAt)
          return (
            <li key={t.id}>
              <button
                type="button"
                className="row"
                onClick={() => setEditing({ id: t.id, name: t.name, limit })}
              >
                <Badge icon={t.icon} color={t.color} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap justify-between gap-x-2">
                    <span className="truncate font-semibold">{t.name}</span>
                    {limit ? (
                      <Money value={limit} />
                    ) : (
                      <span className="text-sm font-semibold text-primary">Atur</span>
                    )}
                  </span>
                  {limit > 0 && (
                    <span className="my-1 block">
                      <Progress
                        ratio={progress.ratio}
                        label={`Anggaran ${t.name} terpakai`}
                        tone={
                          progress.status === 'over'
                            ? 'danger'
                            : progress.status === 'ok'
                              ? 'primary'
                              : 'amber'
                        }
                      />
                    </span>
                  )}
                  <span
                    className={`block text-sm ${progress.status === 'over' && limit ? 'font-semibold text-danger' : 'text-muted'}`}
                  >
                    Terpakai <Money value={spent} />
                    {limit > 0 && (
                      <>
                        {' · '}
                        {progress.remaining < 0 ? 'Terlampaui ' : 'Sisa '}
                        <Money value={Math.abs(progress.remaining)} />
                      </>
                    )}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {history.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2">Riwayat anggaran keseluruhan</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1 font-semibold">Bulan</th>
                  <th className="py-1 text-right font-semibold">Terpakai</th>
                  <th className="py-1 text-right font-semibold">Batas</th>
                </tr>
              </thead>
              <tbody>
                {history.map(({ month, limit, spent }) => (
                  <tr key={month.key} className="border-t border-line">
                    <td className="py-2">{formatDate(month.start, 'monthShort')}</td>
                    <td className="py-2 text-right">
                      <Money value={spent} className={spent > limit! ? 'text-danger' : ''} />
                      {spent > limit! && <span className="sr-only"> melebihi batas</span>}
                    </td>
                    <td className="py-2 text-right">
                      <Money value={limit!} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {editing && <BudgetForm target={editing} periodKey={period.key} onClose={() => setEditing(null)} />}
    </>
  )
}
