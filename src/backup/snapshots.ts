/** Rotating local recovery copies. They live in the same browser storage as the data itself. */
import { db } from '../db/db'
import { readData, writeData, type Data } from '../db/data'
import { getSettings, setSettings } from '../db/settings'
import { validateData } from './format'

/**
 * On its own, a snapshot only locks the snapshot tables, so the app stays usable while it is written.
 * Inside a caller's transaction over all tables it belongs to that transaction: nothing can change
 * in between, and a later failure also undoes the copy and its rotation.
 */
export async function createSnapshot(reason: string): Promise<Data> {
  // Taken before reading: whatever changes meanwhile still counts as newer than this snapshot.
  const now = Date.now()
  const data = await readData()
  const payload = JSON.stringify(data)
  await db.transaction('rw', db.snapshots, db.snapshotData, db.settings, async () => {
    const { snapshotLimit } = await getSettings()
    const id = crypto.randomUUID()
    await db.snapshots.add({
      id,
      createdAt: now,
      reason,
      size: payload.length,
      transactions: data.transactions.length,
    })
    await db.snapshotData.add({ id, payload })
    await deleteSnapshots(
      await db.snapshots.orderBy('createdAt').reverse().offset(snapshotLimit).primaryKeys(),
    )
    await setSettings({ lastSnapshotAt: now })
  })
  return data
}

export const deleteSnapshots = (ids: string[]) =>
  db.transaction('rw', db.snapshots, db.snapshotData, async () => {
    await db.snapshots.bulkDelete(ids)
    await db.snapshotData.bulkDelete(ids)
  })

/** At most one automatic snapshot a day, and only when something changed. Returns what it copied. */
export async function autoSnapshot(now = Date.now()) {
  const { lastChangeAt, lastSnapshotAt } = await getSettings()
  if (lastChangeAt > lastSnapshotAt && now - lastSnapshotAt > 86_400_000) return createSnapshot('Otomatis')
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
