/** Builds the deterministic dataset that every export format renders. */
import type { Data } from '../db/data'
import { byCategory, summarize, trend, walletBalances, type Bucket } from '../domain/finance'
import { effectiveBudgets, goalSaved, OVERALL } from '../domain/planning'
import type { Transaction, TxType, WalletKind } from '../domain/types'
import { addDays, formatRange, monthPeriod, type ISODate } from '../lib/date'
import { sum } from '../lib/money'

export interface ReportFilter {
  start: ISODate
  end: ISODate
  walletId?: string
  categoryId?: string
}

const TYPE_LABEL: Record<TxType, string> = {
  income: 'Pemasukan',
  expense: 'Pengeluaran',
  transfer: 'Transfer',
}
export const WALLET_KIND_LABEL: Record<WalletKind, string> = {
  cash: 'Tunai',
  bank: 'Rekening bank',
  ewallet: 'E-wallet',
  savings: 'Tabungan',
  custom: 'Lainnya',
}

export type ReportData = ReturnType<typeof buildReport>

export function buildReport(data: Data, filter: ReportFilter, today: ISODate) {
  const { start, end, walletId, categoryId } = filter
  const walletName = new Map(data.wallets.map((w) => [w.id, w.name]))
  const categoryById = new Map(data.categories.map((c) => [c.id, c]))
  const active = data.transactions.filter((t) => !t.deletedAt)
  const wallets = walletId ? data.wallets.filter((w) => w.id === walletId) : data.wallets
  const inWallet = (t: Transaction) => !walletId || t.walletId === walletId || t.toWalletId === walletId
  const inRange = active.filter((t) => t.date >= start && t.date <= end)

  const selected = inRange
    .filter((t) => inWallet(t) && (!categoryId || t.categoryId === categoryId))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time) || a.createdAt - b.createdAt)
  // Money received by the selected wallet through a transfer is not income.
  const flows = selected.filter((t) => t.type !== 'transfer')
  const totals = summarize(flows)

  const before = walletBalances(
    data.wallets,
    active.filter((t) => t.date < start),
  )
  const after = walletBalances(
    data.wallets,
    active.filter((t) => t.date <= end),
  )
  const balanceOf = (map: Map<string, number>) => sum(wallets.map((w) => map.get(w.id) ?? 0))

  const walletRows = wallets.map((w) => {
    const own = inRange.filter((t) => t.walletId === w.id)
    const moved = (type: TxType) => sum(own.filter((t) => t.type === type).map((t) => t.amount))
    return {
      name: w.name,
      kind: WALLET_KIND_LABEL[w.kind],
      archived: w.archived,
      opening: before.get(w.id) ?? 0,
      income: moved('income'),
      expense: moved('expense'),
      transferIn: sum(inRange.filter((t) => t.toWalletId === w.id).map((t) => t.amount)),
      transferOut: moved('transfer'),
      closing: after.get(w.id) ?? 0,
    }
  })

  const named = (type: 'income' | 'expense') =>
    byCategory(flows, type).map((c) => ({
      name: categoryById.get(c.categoryId)?.name ?? 'Tanpa kategori',
      color: categoryById.get(c.categoryId)?.color ?? '#6b6f6c',
      total: c.total,
      count: c.count,
      share: c.share,
    }))

  const budgets: { month: string; category: string; limit: number; spent: number }[] = []
  for (
    let month = monthPeriod(start, data.settings.monthStartDay);
    month.start <= end;
    month = monthPeriod(addDays(month.end, 1), data.settings.monthStartDay)
  ) {
    const limits = effectiveBudgets(data.budgets, month.key)
    if (!limits.size) continue
    const spending = active.filter(
      (t) => t.type === 'expense' && t.date >= month.start && t.date <= month.end,
    )
    for (const [id, limit] of limits) {
      budgets.push({
        month: month.key,
        category: id === OVERALL ? 'Semua pengeluaran' : (categoryById.get(id)?.name ?? id),
        limit,
        spent: sum(spending.filter((t) => id === OVERALL || t.categoryId === id).map((t) => t.amount)),
      })
    }
  }

  return {
    filter,
    generatedOn: today,
    periodLabel: formatRange(filter),
    walletLabel: walletId ? (walletName.get(walletId) ?? '-') : 'Semua dompet',
    categoryLabel: categoryId ? (categoryById.get(categoryId)?.name ?? '-') : 'Semua kategori',
    // Balances are meaningless for a single category, so they are omitted then.
    opening: categoryId ? null : balanceOf(before),
    closing: categoryId ? null : balanceOf(after),
    ...totals,
    // Only for one wallet do transfers change the balance; without them the summary would not add up.
    transfers:
      walletId && !categoryId && walletRows[0]
        ? { in: walletRows[0].transferIn, out: walletRows[0].transferOut }
        : null,
    expenseByCategory: named('expense'),
    incomeByCategory: named('income'),
    trend: trend(flows, filter) as Bucket[],
    rows: selected.map((t) => ({
      date: t.date,
      time: t.time,
      type: TYPE_LABEL[t.type],
      category: t.categoryId ? (categoryById.get(t.categoryId)?.name ?? '-') : '',
      wallet: walletName.get(t.walletId) ?? '-',
      toWallet: t.toWalletId ? (walletName.get(t.toWalletId) ?? '-') : '',
      signed: t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0,
      amount: t.amount,
      note: t.note,
    })),
    wallets: categoryId ? [] : walletRows,
    categories: data.categories.map((c) => {
      const own = flows.filter((t) => t.categoryId === c.id)
      return {
        name: c.name,
        kind: TYPE_LABEL[c.kind],
        status: c.archived ? 'Diarsipkan' : 'Aktif',
        count: own.length,
        total: sum(own.map((t) => t.amount)),
      }
    }),
    budgets,
    goals: data.goals.map((g) => ({
      name: g.name,
      target: g.target,
      saved: goalSaved(data.goalEntries, g.id),
      targetDate: g.targetDate,
      archived: g.archived,
    })),
  }
}
