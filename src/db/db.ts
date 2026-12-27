import Dexie, { type Table, type Transaction as DexieTransaction } from 'dexie'
import type { Budget, Category, Goal, GoalEntry, Recurring, Transaction, Wallet } from '../domain/types'
import { TABLES } from '../domain/validate'
import { defaultCategories, defaultWallets } from './defaults'

export interface Setting {
  key: string
  value: unknown
}

export interface Snapshot {
  id: string
  createdAt: number
  reason: string
  size: number
  transactions: number
  /** JSON of all data tables. Snapshots never contain other snapshots. */
  payload: string
}

export class ArusDB extends Dexie {
  wallets!: Table<Wallet, string>
  categories!: Table<Category, string>
  transactions!: Table<Transaction, string>
  budgets!: Table<Budget, string>
  goals!: Table<Goal, string>
  goalEntries!: Table<GoalEntry, string>
  recurring!: Table<Recurring, string>
  settings!: Table<Setting, string>
  snapshots!: Table<Snapshot, string>

  constructor(name = 'arusaku') {
    super(name)
    // Never edit a released version. Add `version(n + 1)` with an upgrade that
    // first calls `snapshotInUpgrade` (see AGENTS.md).
    this.version(1).stores({
      wallets: 'id',
      categories: 'id',
      transactions: 'id, [date+time], date, deletedAt, walletId, toWalletId, categoryId, &occurrenceKey',
      budgets: 'id',
      goals: 'id',
      goalEntries: 'id, goalId',
      recurring: 'id',
      settings: 'key',
      snapshots: 'id, createdAt',
    })
    this.on('populate', (tx) => {
      tx.table('categories').bulkAdd(defaultCategories())
      tx.table('wallets').bulkAdd(defaultWallets())
    })
  }
}

/** Keeps a restorable copy of every record before a schema upgrade changes them. */
export async function snapshotInUpgrade(tx: DexieTransaction) {
  const data: Record<string, unknown[]> = {}
  for (const table of TABLES) data[table] = await tx.table(table).toArray()
  const payload = JSON.stringify({ ...data, settings: {} })
  await tx.table('snapshots').add({
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    reason: 'Sebelum migrasi database',
    size: payload.length,
    transactions: data.transactions?.length ?? 0,
    payload,
  })
}

export const db = new ArusDB()

export const dataTables = () => TABLES.map((name) => db.table(name))
