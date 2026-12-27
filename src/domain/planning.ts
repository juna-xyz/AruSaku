import { addDays, addMonths, daysBetween, isISODate, type ISODate } from '../lib/date'
import { sum } from '../lib/money'
import type { Budget, GoalEntry, Recurring } from './types'

export const OVERALL = '*'

/** The budgets in force for a month: the newest entry at or before it, per category. */
export function effectiveBudgets(budgets: Budget[], periodKey: string) {
  const latest = new Map<string, Budget>()
  for (const b of budgets) {
    if (b.periodKey > periodKey) continue
    const current = latest.get(b.categoryId)
    if (!current || b.periodKey > current.periodKey) latest.set(b.categoryId, b)
  }
  return new Map([...latest].filter(([, b]) => b.amount > 0).map(([id, b]) => [id, b.amount]))
}

type BudgetStatus = 'ok' | 'warn' | 'full' | 'over'

export function budgetProgress(spent: number, limit: number, warnAt = 80) {
  const ratio = limit > 0 ? spent / limit : 0
  const status: BudgetStatus =
    spent > limit ? 'over' : spent === limit ? 'full' : ratio * 100 >= warnAt ? 'warn' : 'ok'
  return { ratio, status, remaining: limit - spent }
}

/**
 * How much is left to spend today: what remained of the budget this morning, spread evenly over the
 * days left in the period. Counted from the morning, so today's spending does not shrink its own share.
 */
export function dailyAllowance(
  limit: number,
  spent: number,
  spentToday: number,
  today: ISODate,
  end: ISODate,
) {
  const days = daysBetween(today, end) + 1
  const perDay = Math.max(0, Math.floor((limit - (spent - spentToday)) / days))
  return { days, perDay, left: perDay - spentToday }
}

export const goalSaved = (entries: GoalEntry[], goalId: string) =>
  sum(entries.filter((e) => e.goalId === goalId).map((e) => e.amount))

/** How much to set aside per week and per month to reach the target date. */
export function requiredSaving(remaining: number, today: ISODate, targetDate: ISODate) {
  const days = daysBetween(today, targetDate)
  if (remaining <= 0 || days < 0) return null
  return {
    perWeek: Math.ceil(remaining / Math.max(1, days / 7)),
    perMonth: Math.ceil(remaining / Math.max(1, days / 30.44)),
  }
}

/**
 * The nth occurrence (0 = start). Always derived from the start date, so a monthly rule set on the
 * 31st returns to the 31st after passing through February.
 */
export function occurrenceDate(rule: Pick<Recurring, 'startDate' | 'frequency'>, n: number): ISODate {
  if (rule.frequency === 'daily') return addDays(rule.startDate, n)
  if (rule.frequency === 'weekly') return addDays(rule.startDate, n * 7)
  return addMonths(rule.startDate, rule.frequency === 'monthly' ? n : n * 12)
}

/** Occurrences due up to `today` that have not been handled, capped so one run stays bounded. */
export function dueOccurrences(rule: Recurring, today: ISODate, limit = 500) {
  const due: { index: number; date: ISODate }[] = []
  for (let index = rule.nextIndex; due.length < limit; index++) {
    const date = occurrenceDate(rule, index)
    if (!isISODate(date) || date > today || (rule.endDate && date > rule.endDate)) break
    due.push({ index, date })
  }
  return due
}

/** How many transactions the active schedules would record at once, counted only up to `cap`. */
export function countDue(rules: Recurring[], today: ISODate, cap: number) {
  let total = 0
  for (const rule of rules) {
    if (total >= cap) break
    if (rule.active) total += dueOccurrences(rule, today, cap - total).length
  }
  return total
}
