/** Rotating local recovery copies. They live in the same browser storage as the data itself. */
import { db, type Snapshot } from '../db/db'
import { readData, writeData, type Data } from '../db/data'
import { getSettings, setSettings } from '../db/settings'
import { serializeBackup, validateData } from './format'

/** A moment in the future means the clock has since been set back; waiting for it would stop the copies. */
const past = (moment: number, now: number) => (moment > now ? 0 : moment)

/**
 * On its own, a snapshot only locks the snapshot tables, so the app stays usable while it is written.
 * Inside a caller's transaction over all tables it belongs to that transaction: nothing can change
 * in between, and a later failure also undoes the copy and its rotation.
 */
export async function createSnapshot(reason: string): Promise<Data> {
  // Taken before reading: whatever changes meanwhile still counts as newer than this snapshot.
  const now = Date.now()
  const data = await readData()
  await storeSnapshot(data, reason, now)
  return data
}

export async function storeSnapshot(data: Data, reason: string, now = Date.now()) {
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
    // Copies dated in the future go first. By date alone they would stay for good and push out every
    // later copy, starting with the one just made.
    const date = (s: Snapshot) => past(s.createdAt, Date.now())
    const all = await db.snapshots.orderBy('createdAt').reverse().toArray()
    all.sort((a, b) => date(b) - date(a))
    await deleteSnapshots(all.slice(snapshotLimit).map((s) => s.id))
    await setSettings({ lastSnapshotAt: now })
  })
}

export const deleteSnapshots = (ids: string[]) =>
  db.transaction('rw', db.snapshots, db.snapshotData, async () => {
    await db.snapshots.bulkDelete(ids)
    await db.snapshotData.bulkDelete(ids)
  })

const DAY = 86_400_000

/** At most one automatic snapshot a day, and only when something changed. Returns what it copied. */
export async function autoSnapshot(now = Date.now()) {
  const settings = await getSettings()
  const last = past(settings.lastSnapshotAt, now)
  if (settings.lastChangeAt > last && now - last > DAY) return createSnapshot('Otomatis')
}

/** The same rhythm for a copy outside this storage, whatever other snapshots were made meanwhile. */
export async function dailyCopy(
  write: (backup: string) => Promise<void>,
  data?: Data,
  now = Date.now(),
): Promise<void> {
  const settings = await getSettings()
  const last = past(settings.lastKeptAt, now)
  if (settings.lastChangeAt <= last || now - last <= DAY) return
  await write(await serializeBackup(data ?? (await readData())))
  await setSettings({ lastKeptAt: now })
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
