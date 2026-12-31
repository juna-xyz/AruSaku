import { describe, expect, it } from 'vitest'
import { escapeCell } from '../export/csv'
import {
  addMonths,
  comparisonRange,
  isISODate,
  monthPeriod,
  previousRange,
  rangeFor,
  toISO,
} from '../lib/date'
import { formatIDR, isAmount, MAX_AMOUNT, parseDigits, sum } from '../lib/money'
import {
  averageDaily,
  byCategory,
  change,
  savingsRate,
  summarize,
  trend,
  upTo,
  walletBalances,
  wholePercent,
} from './finance'
import {
  budgetProgress,
  dailyAllowance,
  dueOccurrences,
  effectiveBudgets,
  occurrenceDate,
  requiredSaving,
} from './planning'
import type { Recurring, Transaction } from './types'
import { validateRecord } from './validate'

const tx = (over: Partial<Transaction>): Transaction => ({
  id: crypto.randomUUID(),
  type: 'expense',
  amount: 1000,
  walletId: 'a',
  categoryId: 'food',
  note: '',
  date: '2026-03-10',
  time: '10:00',
  deletedAt: 0,
  createdAt: 0,
  updatedAt: 0,
  ...over,
})

describe('money', () => {
  it('accepts only positive safe integers as amounts', () => {
    expect([1, MAX_AMOUNT].every(isAmount)).toBe(true)
    expect([0, -1, 1.5, MAX_AMOUNT + 1, NaN, '5'].some(isAmount)).toBe(false)
  })
  it('refuses unsafe sums instead of losing precision', () => {
    expect(() => sum([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError)
    expect(sum([1, 2, -3])).toBe(0)
  })
  it('formats and parses rupiah', () => {
    expect(formatIDR(1250000).replace(/\s/g, ' ')).toBe('Rp 1.250.000')
    expect(parseDigits('Rp 1.250.000')).toBe(1250000)
    expect(parseDigits('')).toBe(0)
  })
})

describe('untrusted input', () => {
  it('drops a pasted decimal tail instead of reading it as digits', () => {
    expect(parseDigits('Rp25.000,00')).toBe(25_000)
    expect(parseDigits('Rp25.000,-')).toBe(25_000)
    expect(parseDigits('1.0005')).toBe(10_005)
    expect(parseDigits('Rp 25,000.00')).toBe(25_000)
    expect(parseDigits('250.00')).toBe(25_000)
  })

  it('neutralises formulas in CSV cells, including after other delimiters', () => {
    expect(escapeCell('=1+1')).toBe("'=1+1")
    expect(escapeCell('x,=1+1')).toBe("x,'=1+1")
    expect(escapeCell('x\n=1+1')).toBe('"x\n\'=1+1"')
    expect(escapeCell('x,-1+1')).toBe("x,'-1+1")
    expect(escapeCell('Rp5.000,- saja')).toBe('Rp5.000,- saja')
    expect(escapeCell(-5000)).toBe('-5000')
    // Checked with LibreOffice, which drops the invisible ones and then evaluates the rest.
    expect(escapeCell('\r=1+1')).toBe('"\r\'=1+1"')
    expect(escapeCell('\0=1+1')).toBe("'=1+1")
    expect(escapeCell(' =1+1')).toBe(" '=1+1")
    expect(escapeCell('\uff1d1+1')).toBe("'\uff1d1+1")
    expect(escapeCell('\t- 1+1')).toBe("\t'- 1+1")
    expect(escapeCell('\tkopi')).toBe('\tkopi')
  })

  it('rejects dates far outside the supported range', () => {
    expect(isISODate('0202-01-01')).toBe(false)
    expect(isISODate('9999-01-01')).toBe(false)
  })
})

describe('dates', () => {
  it('clamps month arithmetic to the end of the month', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15')
  })
  it('keeps the local calendar date', () => {
    expect(toISO(new Date(2026, 0, 1, 0, 30))).toBe('2026-01-01')
    expect(isISODate('2026-02-29')).toBe(false)
    expect(isISODate('2028-02-29')).toBe(true)
    expect(isISODate('2026-13-01')).toBe(false)
  })
  it('supports a custom month start day across year boundaries', () => {
    expect(monthPeriod('2027-01-10', 25)).toEqual({ key: '2026-12', start: '2026-12-25', end: '2027-01-24' })
    expect(monthPeriod('2026-12-25', 25).start).toBe('2026-12-25')
    expect(monthPeriod('2026-02-28', 1)).toMatchObject({ start: '2026-02-01', end: '2026-02-28' })
  })
  it('computes week, year and previous ranges', () => {
    expect(rangeFor('week', '2026-12-27')).toEqual({ start: '2026-12-21', end: '2026-12-27' })
    expect(rangeFor('year', '2026-05-05')).toEqual({ start: '2026-01-01', end: '2026-12-31' })
    expect(previousRange(rangeFor('month', '2026-03-05'), 'month')).toEqual({
      start: '2026-02-01',
      end: '2026-02-28',
    })
    expect(previousRange({ start: '2026-03-10', end: '2026-03-19' }, 'custom')).toEqual({
      start: '2026-02-28',
      end: '2026-03-09',
    })
  })
})

describe('comparison periods', () => {
  const december = { start: '2026-12-01', end: '2026-12-31' }

  it('matches a running period day for day', () => {
    expect(comparisonRange(december, 'month', '2026-12-10')).toEqual({
      start: '2026-11-01',
      end: '2026-11-10',
    })
    const march = { start: '2026-03-01', end: '2026-03-31' }
    expect(comparisonRange(march, 'month', '2026-03-30').end).toBe('2026-02-28')
  })

  it('uses the whole previous period once the range has ended', () => {
    expect(comparisonRange(december, 'month', '2027-01-05')).toEqual({
      start: '2026-11-01',
      end: '2026-11-30',
    })
  })
})

describe('finance', () => {
  const wallets = [
    { id: 'a', openingBalance: 10_000 },
    { id: 'b', openingBalance: 0 },
  ]
  const txs = [
    tx({ type: 'income', amount: 50_000, categoryId: 'pay' }),
    tx({ amount: 20_000 }),
    tx({ amount: 5_000, categoryId: 'fun' }),
    tx({ type: 'transfer', amount: 30_000, toWalletId: 'b', categoryId: undefined }),
  ]

  it('derives balances from opening balances and transactions', () => {
    expect(Object.fromEntries(walletBalances(wallets, txs))).toEqual({ a: 5_000, b: 30_000 })
  })
  it('never counts transfers as income or expense', () => {
    expect(summarize(txs)).toEqual({ income: 50_000, expense: 25_000, net: 25_000 })
  })
  it('ranks categories with their share', () => {
    expect(byCategory(txs).map((c) => [c.categoryId, c.share])).toEqual([
      ['food', 0.8],
      ['fun', 0.2],
    ])
  })
  it('buckets the trend without losing money', () => {
    const buckets = trend(txs, { start: '2026-01-01', end: '2026-12-31' })
    expect(buckets).toHaveLength(12)
    expect(sum(buckets.map((b) => b.expense))).toBe(25_000)
    expect(trend(txs, rangeFor('week', '2026-03-10'))).toHaveLength(7)
  })
  it('leaves what is dated ahead out of the period so far', () => {
    const march = { start: '2026-03-01', end: '2026-03-31' }
    const bills = [tx({ date: '2026-03-03', amount: 1 }), tx({ date: '2026-03-31', amount: 30 })]
    const spent = (today: string) => summarize(upTo(bills, march, today)).expense
    expect(['2026-02-28', '2026-03-05', '2026-04-01'].map(spent)).toEqual([31, 1, 31])
  })
  it('handles zero income and empty periods', () => {
    expect(savingsRate(0, 100)).toBeNull()
    expect(savingsRate(100, 25)).toBe(0.75)
    expect(change(100, 0)).toBeNull()
    expect(change(150, 100)).toBe(0.5)
    expect(averageDaily(0, { start: '2026-03-01', end: '2026-03-31' }, '2026-03-10')).toBe(0)
    expect(averageDaily(100_000, { start: '2026-03-01', end: '2026-03-31' }, '2026-03-10')).toBe(10_000)
    expect(averageDaily(5, { start: '2026-05-01', end: '2026-05-31' }, '2026-03-10')).toBe(0)
  })
})

describe('budgets, goals and recurrence', () => {
  it('says 100% only once it is reached', () => {
    expect([0, 0.29, 0.996, 1, 1.004, 1.5].map(wholePercent)).toEqual([0, 29, 99, 100, 100, 150])
  })
  const budget = (categoryId: string, periodKey: string, amount: number) => ({
    id: `${categoryId}:${periodKey}`,
    categoryId,
    periodKey,
    amount,
    updatedAt: 0,
  })
  it('carries a budget forward without rewriting history', () => {
    const all = [budget('*', '2026-01', 100), budget('*', '2026-03', 200), budget('*', '2026-05', 0)]
    expect(effectiveBudgets(all, '2025-12').size).toBe(0)
    expect(effectiveBudgets(all, '2026-02').get('*')).toBe(100)
    expect(effectiveBudgets(all, '2026-04').get('*')).toBe(200)
    expect(effectiveBudgets(all, '2026-06').size).toBe(0)
  })
  it('flags warning, full and overspent budgets', () => {
    expect([79, 80, 100, 101].map((s) => budgetProgress(s, 100).status)).toEqual([
      'ok',
      'warn',
      'full',
      'over',
    ])
    expect(budgetProgress(120, 100).remaining).toBe(-20)
  })
  it('estimates periodic savings', () => {
    expect(requiredSaving(700, '2026-01-01', '2026-01-08')?.perWeek).toBe(700)
    expect(requiredSaving(0, '2026-01-01', '2026-02-01')).toBeNull()
    expect(requiredSaving(100, '2026-02-02', '2026-02-01')).toBeNull()
  })
  const rule = (over: Partial<Recurring>) =>
    ({ startDate: '2026-01-31', frequency: 'monthly', nextIndex: 0, ...over }) as Recurring
  it('returns to the anchor day after a short month', () => {
    expect([0, 1, 2].map((n) => occurrenceDate(rule({}), n))).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
    ])
  })
  it('lists missed occurrences up to today, the end date and the cap', () => {
    expect(dueOccurrences(rule({ nextIndex: 1 }), '2026-04-30')).toHaveLength(3)
    expect(dueOccurrences(rule({ endDate: '2026-02-28' }), '2026-12-31')).toHaveLength(2)
    expect(dueOccurrences(rule({ frequency: 'daily' }), '2030-01-01', 10)).toHaveLength(10)
  })
})

describe('validation', () => {
  it('drops unknown keys and rejects inconsistent transfers', () => {
    const clean = validateRecord<Transaction>('transactions', { ...tx({}), evil: 1 })
    expect(clean).not.toHaveProperty('evil')
    expect(() => validateRecord('transactions', tx({ type: 'transfer', toWalletId: 'a' }))).toThrow()
    expect(() => validateRecord('transactions', tx({ amount: 1.5 }))).toThrow('Nominal')
    expect(() => validateRecord('transactions', tx({ categoryId: undefined }))).toThrow('kategori')
  })
})

describe('daily allowance', () => {
  const at = (spent: number, today: number, date = '2026-02-10') =>
    dailyAllowance(300_000, spent, today, date, '2026-02-24')

  it('spreads what was left this morning over the days that remain, today included', () => {
    expect(at(0, 0)).toEqual({ days: 15, perDay: 20_000, left: 20_000 })
    // Spending today uses up today's share without changing it.
    expect(at(5_000, 5_000)).toEqual({ days: 15, perDay: 20_000, left: 15_000 })
    expect(at(26_000, 26_000).left).toBe(-6_000)
  })

  it('handles the last day of the period and an exhausted budget', () => {
    expect(at(290_000, 0, '2026-02-24')).toEqual({ days: 1, perDay: 10_000, left: 10_000 })
    expect(at(350_000, 10_000)).toEqual({ days: 15, perDay: 0, left: -10_000 })
  })
})
