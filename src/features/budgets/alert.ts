import { db } from '../../db/db'
import { getSettings } from '../../db/settings'
import { wholePercent } from '../../domain/finance'
import { budgetProgress, effectiveBudgets, OVERALL } from '../../domain/planning'
import { monthPeriod, type ISODate } from '../../lib/date'
import { sum } from '../../lib/money'

/** A short warning when an expense pushes a budget past the warning threshold or its limit. */
export async function budgetAlert(categoryId: string, date: ISODate, amount: number) {
  const { monthStartDay, warnAt } = await getSettings()
  const period = monthPeriod(date, monthStartDay)
  const limits = effectiveBudgets(await db.budgets.toArray(), period.key)
  if (!limits.size) return ''
  const spending = await db.transactions
    .where('date')
    .between(period.start, period.end, true, true)
    .filter((t) => !t.deletedAt && t.type === 'expense')
    .toArray()
  for (const id of [categoryId, OVERALL]) {
    const limit = limits.get(id)
    if (!limit) continue
    const spent = sum(spending.filter((t) => id === OVERALL || t.categoryId === id).map((t) => t.amount))
    const now = budgetProgress(spent, limit, warnAt)
    if (now.status === 'ok' || now.status === budgetProgress(spent - amount, limit, warnAt).status) continue
    const name = id === OVERALL ? 'bulanan' : ((await db.categories.get(id))?.name ?? '')
    return now.status === 'over'
      ? ` Anggaran ${name} terlampaui.`
      : ` Anggaran ${name} sudah ${wholePercent(now.ratio)}%.`
  }
  return ''
}
