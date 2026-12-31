/** Import preview, merge planning, and the transactional restore. */
import { db, dataTables } from '../db/db'
import { writeData, type Data } from '../db/data'
import { defaultCategories, defaultWallets } from '../db/defaults'
import { setSettings } from '../db/settings'
import { todayISO } from '../lib/date'
import { sum } from '../lib/money'
import { walletBalances } from '../domain/finance'
import { countDue, dueOccurrences } from '../domain/planning'
import type { Frequency, Recurring, Transaction } from '../domain/types'
import { TABLES } from '../domain/validate'
import { checkConsistency, MAX_TOTAL } from './format'
import { createSnapshot, past } from './snapshots'

export interface ImportOptions {
  mode: 'merge' | 'replace'
  /** Which side wins when the same record differs. */
  conflict: 'newer' | 'local' | 'file'
  /** Skip transactions that look identical to existing ones but have another id. */
  skipLookalikes: boolean
}

type Row = { id: string; updatedAt: number }

const same = (a: object, b: object) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every((k) => (a as never)[k] === (b as never)[k])
}

const signature = (t: Transaction) =>
  JSON.stringify([t.type, t.amount, t.walletId, t.toWalletId, t.categoryId, t.date, t.time, t.note])

/** Incoming transactions that are new by id but duplicate an existing one by content. */
function lookalikes(current: Data, incoming: Data) {
  const ids = new Set(current.transactions.map((t) => t.id))
  const keys = new Set(current.transactions.map((t) => t.occurrenceKey).filter(Boolean))
  const seen = new Set(current.transactions.filter((t) => !t.deletedAt).map(signature))
  return new Set(
    incoming.transactions
      .filter(
        // Occurrences are identified by their schedule: two identical schedules are not duplicates.
        (t) =>
          !ids.has(t.id) &&
          (t.occurrenceKey ? keys.has(t.occurrenceKey) : !t.deletedAt && seen.has(signature(t))),
      )
      .map((t) => t.id),
  )
}

const AT_ONCE = 5_000
const PER_YEAR: Record<Frequency, number> = { daily: 366, weekly: 53, monthly: 12, yearly: 1 }

/**
 * Schedules from a file arrive paused when they would record more than anyone means to: all at once, or
 * within a year of starting, because a file can also set thousands of them to start next week.
 */
function floods({ recurring }: Data, today: string) {
  let atOnce = 0
  let inYear = 0
  let money = 0
  for (const rule of recurring) {
    if (!rule.active) continue
    const due = dueOccurrences(rule, today, AT_ONCE + 1).length
    const later = PER_YEAR[rule.frequency]
    atOnce += due
    inYear += later
    money += (due + later) * rule.amount
    if (atOnce > AT_ONCE || inYear > 50_000 || money > MAX_TOTAL) return true
  }
  return false
}

const withoutFlood = (data: Data): Data =>
  floods(data, todayISO())
    ? { ...data, recurring: data.recurring.map((r) => ({ ...r, active: false })) }
    : data

export function previewImport(current: Data, incoming: Data, today = todayISO()) {
  let added = 0
  let identical = 0
  let conflicts = 0
  let missing = 0
  for (const table of TABLES) {
    const local = new Map((current[table] as Row[]).map((r) => [r.id, r]))
    for (const row of incoming[table] as Row[]) {
      const existing = local.get(row.id)
      if (!existing) added++
      else if (same(existing, row)) identical++
      else conflicts++
      local.delete(row.id)
    }
    missing += local.size
  }
  const dates = incoming.transactions.map((t) => t.date).sort()
  return {
    added,
    identical,
    conflicts,
    /** Transactions on this device: without any, there is nothing the file could be a backup of. */
    recorded: current.transactions.length,
    /** Records on this device that the file does not have. */
    missing,
    balance: sum(
      walletBalances(
        incoming.wallets,
        incoming.transactions.filter((t) => !t.deletedAt),
      ).values(),
    ),
    backlog: countDue(incoming.recurring, today, AT_ONCE),
    paused: floods(incoming, today),
    lookalikes: lookalikes(current, incoming).size,
    from: dates[0],
    to: dates.at(-1),
    counts: Object.fromEntries(TABLES.map((t) => [t, incoming[t].length])) as Record<
      (typeof TABLES)[number],
      number
    >,
  }
}

/** A merge or a hand-made file must not leave nothing to record into. */
function keepUsable(data: Data): Data {
  const ensure = <T extends { archived: boolean }>(rows: T[], mine: (r: T) => boolean, defaults: T[]) => {
    if (rows.some((r) => mine(r) && !r.archived)) return rows
    const first = rows.find(mine)
    return first
      ? rows.map((r) => (r === first ? { ...r, archived: false } : r))
      : [...rows, ...defaults.filter(mine)]
  }
  let categories = data.categories
  for (const kind of ['income', 'expense'])
    categories = ensure(categories, (c) => c.kind === kind, defaultCategories())
  return { ...data, categories, wallets: ensure(data.wallets, () => true, defaultWallets()) }
}

function mergeData(current: Data, incoming: Data, options: ImportOptions): Data {
  if (options.mode === 'replace') return keepUsable(incoming)
  const duplicates = lookalikes(current, incoming)
  // A date more than a day ahead comes from a clock that was wrong and does not make a change the last one.
  // Less than that is the ordinary difference between two devices.
  const limit = Date.now() + 86_400_000
  const newer = (a: Row, b: Row) =>
    (past(a.updatedAt, limit) - past(b.updatedAt, limit) || a.updatedAt - b.updatedAt) > 0
  // A device with nothing recorded yet takes the preferences from the file.
  const fresh = [current.transactions, current.budgets, current.goals, current.recurring].every(
    (rows) => !rows.length,
  )
  const result = { settings: fresh ? incoming.settings : current.settings } as Data
  for (const table of TABLES) {
    const merged = new Map((current[table] as Row[]).map((r) => [r.id, r]))
    for (const row of incoming[table] as Row[]) {
      const local = merged.get(row.id)
      if (!local) {
        // A repeated occurrence can never be kept twice (unique key), whatever the option.
        const repeated = table === 'transactions' && duplicates.has(row.id)
        if (repeated && (options.skipLookalikes || (row as Transaction).occurrenceKey)) continue
        merged.set(row.id, row)
      } else if (options.conflict === 'file' || (options.conflict === 'newer' && newer(row, local))) {
        merged.set(row.id, row)
      }
    }
    result[table] = [...merged.values()] as never
  }
  // What either side has handled stays handled, or an occurrence deleted for good would be recorded again.
  const schedule = (r: Recurring) => `${r.frequency}:${r.startDate}:${r.id}`
  const handled = new Map<string, number>()
  for (const r of [...current.recurring, ...incoming.recurring])
    handled.set(schedule(r), Math.max(r.nextIndex, handled.get(schedule(r)) ?? 0))
  result.recurring = result.recurring.map((r) => ({ ...r, nextIndex: handled.get(schedule(r))! }))
  return keepUsable(result)
}

/** Snapshot first, then apply in one transaction: either everything lands or nothing changes. */
export async function applyImport(incoming: Data, options: ImportOptions, reason = 'Sebelum impor') {
  await db.transaction('rw', db.tables, async () => {
    const result = mergeData(await createSnapshot(reason), withoutFlood(incoming), options)
    checkConsistency(result)
    await writeData(result)
    await setSettings({ lastChangeAt: Date.now(), dataSince: Date.now() })
  })
}

/** Erases financial records and returns to the starting defaults. Preferences are kept. */
export async function resetAll(removeSnapshots: boolean) {
  await db.transaction('rw', db.tables, async () => {
    if (!removeSnapshots) await createSnapshot('Sebelum hapus semua data')
    for (const table of dataTables()) await table.clear()
    await db.categories.bulkAdd(defaultCategories())
    await db.wallets.bulkAdd(defaultWallets())
    if (removeSnapshots) await Promise.all([db.snapshots.clear(), db.snapshotData.clear()])
    await setSettings({
      dataSince: 0,
      lastChangeAt: 0,
      lastBackupAt: 0,
      remindedAt: 0,
      lastSnapshotAt: 0,
      lastKeptAt: 0,
      lastWalletId: '',
      lastExpenseCategoryId: '',
      lastIncomeCategoryId: '',
    })
  })
}
