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
import { db, dataTables } from './db'
import { cleanPreferences, getSettings, setSettings, type Preferences } from './settings'

/** Everything the user owns: the shape of a backup and of a snapshot. */
export interface Data {
  wallets: Wallet[]
  categories: Category[]
  transactions: Transaction[]
  budgets: Budget[]
  goals: Goal[]
  goalEntries: GoalEntry[]
  recurring: Recurring[]
  templates: Template[]
  settings: Partial<Preferences>
}

/** A consistent read of all tables. */
export const readData = (): Promise<Data> =>
  db.transaction('r', [...dataTables(), db.settings], async () => {
    const tables = await Promise.all(TABLES.map(async (name) => [name, await db.table(name).toArray()]))
    return { ...Object.fromEntries(tables), settings: cleanPreferences(await getSettings()) } as Data
  })

/** Replaces all data. Call only inside a `rw` transaction so a failure rolls everything back. */
export async function writeData(data: Data) {
  for (const name of TABLES) {
    await db.table(name).clear()
    await db.table(name).bulkAdd(data[name])
  }
  const preferences = cleanPreferences(data.settings)
  // How many recovery copies to keep is this device's choice; data from a file must not shrink it.
  delete preferences.snapshotLimit
  await setSettings(preferences)
}
