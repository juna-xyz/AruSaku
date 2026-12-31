import Dexie, { type Table, type Transaction as DexieTransaction } from 'dexie'
import type {
  Budget,
  Category,
  Goal,
  GoalEntry,
  Recurring,
  Template,
  Transaction,
  Wallet,
} from '../domain/types'
import { TABLES } from '../domain/validate'
import { defaultCategories, defaultWallets } from './defaults'

export interface Setting {
  key: string
  value: unknown
}

export interface Snapshot {
  id: string
  /** Order of writing. Missing on copies from 1.1.1 and before, which count as the oldest. */
  seq?: number
  createdAt: number
  reason: string
  size: number
  transactions: number
}

/** By the order of writing, because the clock may have been wrong when some of them were made. */
export const newestFirst = (snapshots: Snapshot[]) =>
  snapshots.sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0) || b.createdAt - a.createdAt)

/** Kept apart from its description, so listing snapshots does not load megabytes of text. */
export interface SnapshotData {
  id: string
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
  templates!: Table<Template, string>
  settings!: Table<Setting, string>
  snapshots!: Table<Snapshot, string>
  snapshotData!: Table<SnapshotData, string>

  constructor(name = 'arusaku') {
    super(name, {
      // Dexie's query cache deep-copies every result; the ledger already avoids repeated reads.
      cache: 'disabled',
      // Wait until a change is on disk before reporting it as saved, also if the phone dies right after.
      chromeTransactionDurability: 'strict',
    })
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
    // 1.1.0: favourites, and snapshot contents in their own table.
    this.version(2)
      .stores({ templates: 'id', snapshotData: 'id' })
      .upgrade(async (tx) => {
        const snapshots = tx.table('snapshots')
        // One at a time: together they can be larger than a phone's free memory.
        for (const id of await snapshots.toCollection().primaryKeys()) {
          const { payload, ...description } = await snapshots.get(id)
          await tx.table('snapshotData').put({ id, payload })
          await snapshots.put(description)
        }
        await snapshotInUpgrade(tx)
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
  const id = crypto.randomUUID()
  const [latest] = newestFirst(await tx.table('snapshots').toArray())
  await tx.table('snapshots').add({
    id,
    seq: (latest?.seq ?? 0) + 1,
    createdAt: Date.now(),
    reason: 'Sebelum migrasi database',
    size: payload.length,
    transactions: data.transactions?.length ?? 0,
  })
  await tx.table('snapshotData').add({ id, payload })
}

export const db = new ArusDB()

export const dataTables = () => TABLES.map((name) => db.table(name))
