/**
 * Record validation, shared by write operations and backup import (a trust boundary).
 * Only known fields are copied, so unexpected keys never reach the database.
 */
import { isISODate, isTime } from '../lib/date'
import { isAmount, isMoney } from '../lib/money'
import { occurrenceDate } from './planning'
import type { Recurring } from './types'

type Check = (value: unknown) => boolean

const text =
  (max: number, min = 0): Check =>
  (v) =>
    typeof v === 'string' && v.length >= min && v.length <= max
const oneOf =
  (...options: string[]): Check =>
  (v) =>
    options.includes(v as string)
const optional =
  (check: Check): Check =>
  (v) =>
    v === undefined || check(v)
const id = text(120, 1)
const flag: Check = (v) => typeof v === 'boolean'
const count: Check = (v) => Number.isSafeInteger(v) && (v as number) >= 0
const color: Check = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const name = (v: unknown) => text(60, 1)(v) && (v as string).trim().length > 0

const stamps = { id, createdAt: count, updatedAt: count }
const txFields = {
  type: oneOf('income', 'expense', 'transfer'),
  amount: isAmount,
  walletId: id,
  toWalletId: optional(id),
  categoryId: optional(id),
  note: text(500),
}

const schemas = {
  wallets: {
    ...stamps,
    name,
    kind: oneOf('cash', 'bank', 'ewallet', 'savings', 'custom'),
    icon: text(30),
    color,
    openingBalance: isMoney,
    archived: flag,
  },
  categories: { ...stamps, name, kind: oneOf('income', 'expense'), icon: text(30), color, archived: flag },
  transactions: {
    ...stamps,
    ...txFields,
    date: isISODate,
    time: isTime,
    deletedAt: count,
    recurringId: optional(id),
    occurrenceKey: optional(text(160, 1)),
  },
  budgets: {
    id,
    categoryId: id,
    periodKey: (v: unknown) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v),
    amount: (v: unknown) => count(v) && isMoney(v),
    updatedAt: count,
  },
  goals: {
    ...stamps,
    name,
    target: isAmount,
    targetDate: optional(isISODate),
    icon: text(30),
    color,
    archived: flag,
  },
  goalEntries: {
    ...stamps,
    goalId: id,
    amount: (v: unknown) => isMoney(v) && v !== 0,
    date: isISODate,
    note: text(500),
  },
  recurring: {
    ...stamps,
    ...txFields,
    // Occurrence ids are `ruleId:date` and must stay within the id limit.
    id: text(100, 1),
    frequency: oneOf('daily', 'weekly', 'monthly', 'yearly'),
    startDate: isISODate,
    nextIndex: (v: unknown) => count(v) && (v as number) <= 100_000,
    endDate: optional(isISODate),
    active: flag,
  },
  templates: { ...stamps, ...txFields, name },
} satisfies Record<string, Record<string, Check>>

export type TableName = keyof typeof schemas
export const TABLES = Object.keys(schemas) as TableName[]

const labels: Record<string, string> = {
  name: 'Nama',
  amount: 'Nominal',
  target: 'Target',
  date: 'Tanggal',
  time: 'Jam',
  openingBalance: 'Saldo awal',
  walletId: 'Dompet',
  categoryId: 'Kategori',
  note: 'Catatan',
}

export class ValidationError extends Error {}

/** Returns a clean copy of `record`, or throws a readable error. */
export function validateRecord<T>(table: TableName, record: unknown): T {
  if (typeof record !== 'object' || record === null) throw new ValidationError(`Data ${table} tidak valid`)
  const source = record as Record<string, unknown>
  const clean: Record<string, unknown> = {}
  for (const [key, check] of Object.entries<Check>(schemas[table])) {
    const value = Object.hasOwn(source, key) ? source[key] : undefined
    if (!check(value)) throw new ValidationError(`${labels[key] ?? key} tidak valid`)
    if (value !== undefined) clean[key] = value
  }
  if ('walletId' in schemas[table]) checkShape(clean)
  // One budget per category and month: another id would sit beside the real one and override it.
  if (table === 'budgets' && clean.id !== `${clean.categoryId}:${clean.periodKey}`)
    throw new ValidationError('Anggaran tidak valid')
  if (table === 'recurring') {
    const rule = clean as unknown as Recurring
    if (!isISODate(occurrenceDate(rule, rule.nextIndex))) throw new ValidationError('Jadwal tidak valid')
  }
  return clean as T
}

function checkShape(t: Record<string, unknown>) {
  if (t.type === 'transfer') {
    if (!t.toWalletId) throw new ValidationError('Pilih dompet tujuan')
    if (t.toWalletId === t.walletId) throw new ValidationError('Dompet asal dan tujuan harus berbeda')
    if (t.categoryId) throw new ValidationError('Transfer tidak memakai kategori')
  } else {
    if (!t.categoryId) throw new ValidationError('Pilih kategori')
    if (t.toWalletId) throw new ValidationError('Hanya transfer yang punya dompet tujuan')
  }
}
