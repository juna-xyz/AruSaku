/** Rotating local recovery copies. They live in the same browser storage as the data itself. */
import { db, dataTables } from '../db/db'
import { readData, writeData } from '../db/data'
import { getSettings, setSettings } from '../db/settings'
import { validateData } from './format'

export async function createSnapshot(reason: string) {
  const data = await readData()
  const payload = JSON.stringify(data)
  await db.transaction('rw', db.snapshots, db.settings, async () => {
    const { snapshotLimit } = await getSettings()
    await db.snapshots.add({
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      reason,
      size: payload.length,
      transactions: data.transactions.length,
      payload,
    })
    const stale = await db.snapshots.orderBy('createdAt').reverse().offset(snapshotLimit).primaryKeys()
    await db.snapshots.bulkDelete(stale)
    await setSettings({ lastSnapshotAt: Date.now() })
  })
}

/** At most one automatic snapshot a day, and only when something changed. */
export async function autoSnapshot(now = Date.now()) {
  const { lastChangeAt, lastSnapshotAt } = await getSettings()
  if (lastChangeAt > lastSnapshotAt && now - lastSnapshotAt > 86_400_000) await createSnapshot('Otomatis')
}

export async function restoreSnapshot(id: string) {
  const snapshot = await db.snapshots.get(id)
  if (!snapshot) throw new Error('Snapshot tidak ditemukan')
  const data = validateData(JSON.parse(snapshot.payload))
  await createSnapshot('Sebelum memulihkan snapshot')
  await db.transaction('rw', [...dataTables(), db.settings], async () => {
    await writeData(data)
    await setSettings({ lastChangeAt: Date.now() })
  })
}
