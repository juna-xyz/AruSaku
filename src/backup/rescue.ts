/**
 * Last resort when the database cannot be opened, for example because an upgrade failed on a full
 * disk. Reads the stores directly, whatever version they are, into an ordinary backup file.
 */
import type { Data } from '../db/data'
import { cleanPreferences, type Settings } from '../db/settings'
import { TABLES } from '../domain/validate'
import type { Envelope } from './crypto'
import { serializeBackup } from './format'

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** `unlock` is asked first when an app lock is set; undefined when it says no. */
export async function rescueBackup(
  unlock: (lock: 'device' | Envelope) => Promise<boolean>,
  name = 'arusaku',
): Promise<string | undefined> {
  const request = indexedDB.open(name)
  // Only fires when there is no database: do not leave an empty one behind.
  request.onupgradeneeded = () => request.transaction!.abort()
  const raw = await result(request)
  try {
    const stores = [...TABLES, 'settings'].filter((store) => raw.objectStoreNames.contains(store))
    const tx = raw.transaction(stores)
    const rows = await Promise.all(stores.map((store) => result(tx.objectStore(store).getAll())))
    const found = Object.fromEntries(stores.map((store, i) => [store, rows[i]]))
    const settings = (found.settings ?? []) as { key: string; value: unknown }[]
    const lock = settings.find((s) => s.key === 'lock')?.value as Settings['lock'] | undefined
    if (lock && !(await unlock(lock))) return
    return await serializeBackup({
      ...Object.fromEntries(TABLES.map((table) => [table, found[table] ?? []])),
      settings: cleanPreferences(Object.fromEntries(settings.map((s) => [s.key, s.value]))),
    } as unknown as Data)
  } finally {
    raw.close()
  }
}
