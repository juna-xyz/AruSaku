/** Import preview, merge planning, and the transactional restore. */
import { db, dataTables } from '../db/db'
import { readData, writeData, type Data } from '../db/data'
import { defaultCategories, defaultWallets } from '../db/defaults'
import { setSettings } from '../db/settings'
import type { Transaction } from '../domain/types'
import { TABLES } from '../domain/validate'
import { checkReferences } from './format'
import { createSnapshot } from './snapshots'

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
        (t) => !ids.has(t.id) && (keys.has(t.occurrenceKey) || (!t.deletedAt && seen.has(signature(t)))),
      )
      .map((t) => t.id),
  )
}

export function previewImport(current: Data, incoming: Data) {
  let added = 0
  let identical = 0
  let conflicts = 0
  for (const table of TABLES) {
    const local = new Map((current[table] as Row[]).map((r) => [r.id, r]))
    for (const row of incoming[table] as Row[]) {
      const existing = local.get(row.id)
      if (!existing) added++
      else if (same(existing, row)) identical++
      else conflicts++
    }
  }
  const dates = incoming.transactions.map((t) => t.date).sort()
  return {
    added,
    identical,
    conflicts,
    lookalikes: lookalikes(current, incoming).size,
    from: dates[0],
    to: dates.at(-1),
    counts: Object.fromEntries(TABLES.map((t) => [t, incoming[t].length])) as Record<
      (typeof TABLES)[number],
      number
    >,
  }
}

export function mergeData(current: Data, incoming: Data, options: ImportOptions): Data {
  if (options.mode === 'replace') return incoming
  const duplicates = lookalikes(current, incoming)
  const result = { settings: current.settings } as Data
  for (const table of TABLES) {
    const merged = new Map((current[table] as Row[]).map((r) => [r.id, r]))
    for (const row of incoming[table] as Row[]) {
      const local = merged.get(row.id)
      if (!local) {
        // A repeated occurrence can never be kept twice (unique key), whatever the option.
        const repeated = table === 'transactions' && duplicates.has(row.id)
        if (repeated && (options.skipLookalikes || (row as Transaction).occurrenceKey)) continue
        merged.set(row.id, row)
      } else if (
        options.conflict === 'file' ||
        (options.conflict === 'newer' && row.updatedAt > local.updatedAt)
      ) {
        merged.set(row.id, row)
      }
    }
    result[table] = [...merged.values()] as never
  }
  return result
}

/** Snapshot first, then apply in one transaction: either everything lands or nothing changes. */
export async function applyImport(incoming: Data, options: ImportOptions, reason = 'Sebelum impor') {
  await createSnapshot(reason)
  await db.transaction('rw', [...dataTables(), db.settings], async () => {
    const result = mergeData(await readData(), incoming, options)
    checkReferences(result)
    await writeData(result)
    await setSettings({ lastChangeAt: Date.now(), dataSince: Date.now() })
  })
}

/** Erases financial records and returns to the starting defaults. Preferences are kept. */
export async function resetAll(removeSnapshots: boolean) {
  if (!removeSnapshots) await createSnapshot('Sebelum hapus semua data')
  await db.transaction('rw', [...dataTables(), db.settings, db.snapshots], async () => {
    for (const table of dataTables()) await table.clear()
    await db.categories.bulkAdd(defaultCategories())
    await db.wallets.bulkAdd(defaultWallets())
    if (removeSnapshots) await db.snapshots.clear()
    await setSettings({
      dataSince: 0,
      lastChangeAt: 0,
      lastBackupAt: 0,
      remindedAt: 0,
      lastSnapshotAt: 0,
      lastWalletId: '',
      lastExpenseCategoryId: '',
      lastIncomeCategoryId: '',
    })
  })
}
