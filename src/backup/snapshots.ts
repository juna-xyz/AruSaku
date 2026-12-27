/** Rotating local recovery copies. They live in the same browser storage as the data itself. */
import { db } from '../db/db'
import { readData, writeData, type Data } from '../db/data'
import { getSettings, setSettings } from '../db/settings'
import { validateData } from './format'

/**
 * The data is read in the same transaction that stores the copy, so nothing can change in between.
 * Inside a caller's transaction over all tables, a later failure also undoes the copy and its rotation.
 */
export function createSnapshot(reason: string): Promise<Data> {
  return db.transaction('rw', db.tables, async () => {
    const data = await readData()
    const payload = JSON.stringify(data)
    const { snapshotLimit } = await getSettings()
    const id = crypto.randomUUID()
    await db.snapshots.add({
      id,
      createdAt: Date.now(),
      reason,
      size: payload.length,
      transactions: data.transactions.length,
    })
    await db.snapshotData.add({ id, payload })
    await deleteSnapshots(
      await db.snapshots.orderBy('createdAt').reverse().offset(snapshotLimit).primaryKeys(),
    )
    await setSettings({ lastSnapshotAt: Date.now() })
    return data
  })
}

export const deleteSnapshots = (ids: string[]) =>
  db.transaction('rw', db.snapshots, db.snapshotData, async () => {
    await db.snapshots.bulkDelete(ids)
    await db.snapshotData.bulkDelete(ids)
  })

/** At most one automatic snapshot a day, and only when something changed. */
export async function autoSnapshot(now = Date.now()) {
  const { lastChangeAt, lastSnapshotAt } = await getSettings()
  if (lastChangeAt > lastSnapshotAt && now - lastSnapshotAt > 86_400_000) await createSnapshot('Otomatis')
}

export async function restoreSnapshot(id: string) {
  const snapshot = await db.snapshotData.get(id)
  if (!snapshot) throw new Error('Snapshot tidak ditemukan')
  const data = validateData(JSON.parse(snapshot.payload))
  await db.transaction('rw', db.tables, async () => {
    await createSnapshot('Sebelum memulihkan snapshot')
    await writeData(data)
    await setSettings({ lastChangeAt: Date.now() })
  })
}
