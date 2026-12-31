import { addDays, addMonths, daysBetween, formatDate, type ISODate, type Range } from '../lib/date'
import { sum } from '../lib/money'
import type { Move } from './condense'
import type { Transaction, TxType, Wallet } from './types'

/** Balance per wallet: opening balance plus every active transaction. Balances are never stored. */
export function walletBalances(wallets: Pick<Wallet, 'id' | 'openingBalance'>[], txs: Iterable<Move>) {
  const balances = new Map(wallets.map((w) => [w.id, w.openingBalance]))
  const apply = (id: string, delta: number) => balances.set(id, sum([balances.get(id) ?? 0, delta]))
  for (const t of txs) {
    apply(t.walletId, t.type === 'income' ? t.amount : -t.amount)
    if (t.type === 'transfer' && t.toWalletId) apply(t.toWalletId, t.amount)
  }
  return balances
}

/** Income and expense totals. Transfers only move money, so they count as neither. */
export function summarize(txs: Pick<Transaction, 'type' | 'amount'>[]) {
  const total = (type: TxType) => sum(txs.filter((t) => t.type === type).map((t) => t.amount))
  const income = total('income')
  const expense = total('expense')
  return { income, expense, net: income - expense }
}

export interface CategoryTotal {
  categoryId: string
  total: number
  count: number
  share: number
}

/** Accepts transactions as well as condensed flows, which carry the `count` they stand for. */
export function byCategory(
  txs: (Pick<Transaction, 'type' | 'amount' | 'categoryId'> & { count?: number })[],
  type: 'income' | 'expense' = 'expense',
): CategoryTotal[] {
  const groups = new Map<string, { total: number; count: number }>()
  for (const t of txs) {
    if (t.type !== type || !t.categoryId) continue
    const group = groups.get(t.categoryId) ?? { total: 0, count: 0 }
    groups.set(t.categoryId, { total: sum([group.total, t.amount]), count: group.count + (t.count ?? 1) })
  }
  const all = sum([...groups.values()].map((g) => g.total))
  return [...groups]
    .map(([categoryId, g]) => ({ categoryId, ...g, share: all ? g.total / all : 0 }))
    .sort((a, b) => b.total - a.total)
}

export interface Bucket extends Range {
  label: string
  income: number
  expense: number
}

/** Daily buckets up to a week, weekly up to ~3 months, otherwise monthly. */
export function trend(txs: Pick<Transaction, 'type' | 'amount' | 'date'>[], range: Range): Bucket[] {
  const days = daysBetween(range.start, range.end) + 1
  const buckets: Bucket[] = []
  for (let start = range.start, i = 0; start <= range.end; i++) {
    const next =
      days <= 7 ? addDays(start, 1) : days <= 92 ? addDays(start, 7) : addMonths(range.start, i + 1)
    const last = addDays(next, -1)
    const end = last < range.end ? last : range.end
    const label = formatDate(start, days <= 92 ? 'short' : 'monthShort')
    buckets.push({ start, end, label, income: 0, expense: 0 })
    start = next
  }
  for (const t of txs) {
    if (t.type === 'transfer') continue
    const bucket = buckets.find((b) => t.date >= b.start && t.date <= b.end)
    if (bucket) bucket[t.type] = sum([bucket[t.type], t.amount])
  }
  return buckets
}

/** Relative change versus the previous period, or null when there is nothing to compare with. */
export const change = (current: number, previous: number) =>
  previous === 0 ? null : (current - previous) / Math.abs(previous)

export const savingsRate = (income: number, expense: number) =>
  income > 0 ? (income - expense) / income : null

/**
 * What has happened in a period that is still running. Entries dated ahead have no counterpart in the days
 * it is compared with or averaged over.
 */
export const upTo = <T extends { date: ISODate }>(txs: T[], range: Range, today: ISODate) =>
  today < range.start ? txs : txs.filter((t) => t.date <= today)

/** Average spend per day, counting only days that have already happened. */
export function averageDaily(expense: number, range: Range, today: ISODate) {
  const end = today < range.end ? today : range.end
  const days = daysBetween(range.start, end) + 1
  return days > 0 ? Math.round(expense / days) : 0
}

/** A share in whole percent that says 100 only once it is reached. */
export const wholePercent = (ratio: number) => {
  const percent = Math.round(ratio * 100)
  return ratio < 1 ? Math.min(99, percent) : percent
}
