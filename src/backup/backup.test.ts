import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { readData } from '../db/data'
import {
  addTransaction,
  runRecurring,
  saveGoal,
  saveWallet,
  setWalletArchived,
  type TxInput,
} from '../db/ops'
import { getSettings, setSettings } from '../db/settings'
import { parseBackup, PasswordRequired, serializeBackup } from './format'
import { applyImport, previewImport } from './restore'
import { autoSnapshot, createSnapshot, restoreSnapshot } from './snapshots'
import { backupStatus, shouldRemind } from './status'

const expense = (over: Partial<TxInput> = {}): TxInput => ({
  type: 'expense',
  amount: 25_000,
  walletId: 'wallet-tunai',
  categoryId: 'cat-makanan',
  note: 'nasi "goreng"; =1+1',
  date: '2026-01-15',
  time: '12:00',
  ...over,
})
const replace = { mode: 'replace', conflict: 'newer', skipLookalikes: true } as const
const merge = { ...replace, mode: 'merge' } as const

async function reset() {
  await db.delete()
  await db.open()
}
beforeEach(reset)

async function seeded() {
  await addTransaction(expense({ id: 't1' }), { frequency: 'monthly' })
  await saveGoal({ name: 'Laptop', target: 100, icon: 'study', color: '#000000' })
  await setSettings({ monthStartDay: 25, theme: 'dark' })
  return readData()
}

describe('backup format', () => {
  it('round-trips every record and the preferences into an empty database', async () => {
    const data = await seeded()
    const file = await serializeBackup(data)
    await reset()
    await applyImport(await parseBackup(file), replace)
    expect(await readData()).toEqual(data)
  })

  it('round-trips an encrypted backup and rejects a wrong password', async () => {
    const data = await seeded()
    const file = await serializeBackup(data, 'rahasia-sekali')
    expect(file).not.toContain('goreng')
    await expect(parseBackup(file)).rejects.toThrow(PasswordRequired)
    await expect(parseBackup(file, 'salah')).rejects.toThrow('Password salah')
    expect(await parseBackup(file, 'rahasia-sekali')).toEqual(data)
  }, 20_000)

  it('rejects corrupted, tampered, foreign and newer files', async () => {
    const file = await serializeBackup(await seeded())
    const edit = (change: (f: Record<string, unknown>) => void) => {
      const parsed = JSON.parse(file)
      change(parsed)
      return JSON.stringify(parsed)
    }
    await expect(parseBackup(file.slice(0, 100))).rejects.toThrow('JSON')
    await expect(parseBackup('{"app":"other"}')).rejects.toThrow('bukan backup')
    await expect(parseBackup(file.replace('25000', '95000'))).rejects.toThrow('integritas')
    await expect(parseBackup(edit((f) => (f.schemaVersion = 99)))).rejects.toThrow('Versi')
  })

  it('rejects invalid records and dangling references', async () => {
    const data = await seeded()
    const bad = structuredClone(data)
    bad.transactions[0]!.walletId = 'ghost'
    await expect(parseBackup(await serializeBackup(bad))).rejects.toThrow('dompet')
    const invalid = structuredClone(data)
    invalid.transactions[0]!.amount = -5
    await expect(parseBackup(await serializeBackup(invalid))).rejects.toThrow('baris 1')
  })
})

describe('restore', () => {
  it('previews and merges without duplicating identical or look-alike records', async () => {
    const data = await seeded()
    const incoming = structuredClone(data)
    incoming.transactions.push({ ...data.transactions[0]!, id: 'copy', occurrenceKey: undefined })
    incoming.transactions.push({
      ...data.transactions[0]!,
      id: 'new',
      amount: 1,
      occurrenceKey: undefined,
    })
    const preview = previewImport(data, incoming)
    expect(preview).toMatchObject({ added: 2, conflicts: 0, lookalikes: 1 })
    await applyImport(incoming, merge)
    expect((await db.transactions.toArray()).map((t) => t.id).sort()).toEqual(['new', 't1'])
  })

  it('resolves conflicts in the chosen direction', async () => {
    const data = await seeded()
    const incoming = structuredClone(data)
    incoming.transactions[0] = { ...incoming.transactions[0]!, amount: 99, updatedAt: 1 }
    await applyImport(incoming, merge) // older than local
    expect((await db.transactions.get('t1'))!.amount).toBe(25_000)
    await applyImport(incoming, { ...merge, conflict: 'file' })
    expect((await db.transactions.get('t1'))!.amount).toBe(99)
  })

  it('rolls everything back when writing fails, keeping a snapshot', async () => {
    const data = await seeded()
    const fail = () => {
      throw new Error('QuotaExceededError')
    }
    db.goals.hook('creating', fail)
    await expect(applyImport({ ...data, transactions: [] }, replace)).rejects.toThrow()
    db.goals.hook('creating').unsubscribe(fail)
    expect(await readData()).toEqual(data)
    expect(await db.snapshots.count()).toBe(1)
  })
})

describe('snapshots and status', () => {
  it('rotates, never nests, and restores', async () => {
    await seeded()
    await setSettings({ snapshotLimit: 3 })
    for (let i = 0; i < 5; i++) await createSnapshot(`s${i}`)
    const all = await db.snapshots.toArray()
    expect(all).toHaveLength(3)
    expect(all.every((s) => !('snapshots' in JSON.parse(s.payload)))).toBe(true)

    await db.transactions.clear()
    await restoreSnapshot(all[0]!.id)
    expect(await db.transactions.count()).toBe(1)
  })

  it('takes at most one automatic snapshot a day', async () => {
    await seeded()
    await autoSnapshot()
    await autoSnapshot()
    expect(await db.snapshots.count()).toBe(1)
    expect((await getSettings()).lastSnapshotAt).toBeGreaterThan(0)
  })

  it('reports backup freshness and reminds weekly only with unsaved changes', () => {
    const day = 86_400_000
    const now = 100 * day
    expect(backupStatus({ lastBackupAt: 0, lastChangeAt: now }, now)).toBe('never')
    expect(backupStatus({ lastBackupAt: now - 30 * day, lastChangeAt: 0 }, now)).toBe('fresh')
    expect(backupStatus({ lastBackupAt: now - 8 * day, lastChangeAt: now }, now)).toBe('stale')
    const base = { lastBackupAt: 0, lastChangeAt: now, dataSince: now - 8 * day, remindedAt: 0 }
    expect(shouldRemind(base, now)).toBe(true)
    expect(shouldRemind({ ...base, remindedAt: now - day }, now)).toBe(false)
    expect(shouldRemind({ ...base, lastBackupAt: now }, now)).toBe(false)
  })
})

describe('merging two devices', () => {
  const monthly = { frequency: 'monthly' } as const

  it('keeps both of two identical schedules', async () => {
    await addTransaction(expense({ id: 'a', time: '00:00' }), monthly)
    await runRecurring('2026-03-20')
    const phone = await readData()
    await reset()
    await addTransaction(expense({ id: 'b', time: '00:00' }), monthly)
    await runRecurring('2026-03-20')
    const before = (await readData()).transactions.length
    await applyImport(phone, { ...merge, skipLookalikes: false })
    expect((await readData()).transactions).toHaveLength(before + phone.transactions.length)
  })

  it('never leaves every wallet or category kind archived', async () => {
    await saveWallet({ name: 'Bank', kind: 'bank', icon: 'bank', color: '#000000', openingBalance: 0 })
    const other = (await readData()).wallets.find((w) => w.name === 'Bank')!
    await setWalletArchived(other.id, true)
    const data = await readData()
    data.wallets = data.wallets.map((w) => ({ ...w, archived: true, updatedAt: Date.now() + 1 }))
    data.categories = data.categories.map((c) => ({ ...c, archived: true, updatedAt: Date.now() + 1 }))
    for (const options of [merge, replace]) {
      await applyImport(data, options)
      const after = await readData()
      expect(after.wallets.some((w) => !w.archived)).toBe(true)
      for (const kind of ['income', 'expense'])
        expect(after.categories.some((c) => c.kind === kind && !c.archived)).toBe(true)
    }
  })

  it('takes preferences from the file only on a device with nothing recorded', async () => {
    const data = await seeded()
    await reset()
    await applyImport(data, merge)
    expect((await getSettings()).monthStartDay).toBe(25)
    await setSettings({ monthStartDay: 5 })
    await applyImport(data, merge)
    expect((await getSettings()).monthStartDay).toBe(5)
  })

  it('rejects a schedule that would run past the supported dates', async () => {
    const data = await seeded()
    data.recurring[0]!.nextIndex = 1e12
    await expect(parseBackup(await serializeBackup(data))).rejects.toThrow('baris 1')
  })
})
