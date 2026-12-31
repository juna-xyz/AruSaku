import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, newestFirst } from '../db/db'
import { readData, type Data } from '../db/data'
import {
  addTransaction,
  deleteTransaction,
  destroyTransactions,
  runRecurring,
  saveGoal,
  saveWallet,
  setWalletArchived,
  updateTransaction,
  type TxInput,
} from '../db/ops'
import { getSettings, setSettings } from '../db/settings'
import { walletBalances } from '../domain/finance'
import { addDays, todayISO } from '../lib/date'
import { parseBackup, PasswordRequired, serializeBackup } from './format'
import { rescueBackup } from './rescue'
import { applyImport, previewImport, resetAll } from './restore'
import { autoSnapshot, createSnapshot, restoreSnapshot, dailyCopy, storeSnapshot } from './snapshots'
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

  it('keeps an edit when the file it once came from is merged again, although its clock was ahead', async () => {
    const data = await seeded()
    const file = structuredClone(data)
    file.transactions[0] = { ...file.transactions[0]!, amount: 99, updatedAt: Date.now() + 365 * 86_400_000 }
    await applyImport(file, replace)
    await updateTransaction('t1', expense({ amount: 75_000 }))
    await applyImport(file, merge)
    expect((await db.transactions.get('t1'))!.amount).toBe(75_000)
  })

  it('takes the last change from a device whose clock is a little ahead', async () => {
    const id = await addTransaction(expense())
    const data = await readData()
    const minute = Date.now() + 60_000
    const file = {
      ...data,
      transactions: data.transactions.map((t) => ({
        ...t,
        amount: 99_000,
        deletedAt: minute,
        updatedAt: minute,
      })),
    }
    await applyImport(file, merge)
    expect(await db.transactions.get(id)).toMatchObject({ amount: 99_000, deletedAt: minute })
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
    // A failed import undoes its own snapshot too, so retries cannot rotate out the good copies.
    expect(await db.snapshots.count()).toBe(0)
  })
})

describe('hostile files', () => {
  const daily = (startDate: string) => ({
    id: 'evil',
    type: 'expense' as const,
    amount: 1,
    walletId: 'wallet-tunai',
    categoryId: 'cat-makanan',
    note: '',
    frequency: 'daily' as const,
    startDate,
    nextIndex: 0,
    active: true,
    createdAt: 1,
    updatedAt: 1,
  })
  const parsed = async (data: object) => parseBackup(await serializeBackup(data as never))

  it('rejects budgets under another id, duplicate occurrences and uncountable totals', async () => {
    const data = await seeded()
    const budget = { id: '0', categoryId: 'cat-makanan', periodKey: '2026-01', amount: 1, updatedAt: 1 }
    await expect(parsed({ ...data, budgets: [budget] })).rejects.toThrow('Anggaran')
    const twice = ['a', 'b'].map((id) => ({ ...data.transactions[0]!, id, occurrenceKey: 'r:2026-01-15' }))
    await expect(parsed({ ...data, transactions: twice })).rejects.toThrow('ganda')
    const huge = Array.from({ length: 2300 }, (_, i) => ({
      ...data.transactions[0]!,
      id: `huge-${i}`,
      occurrenceKey: undefined,
      amount: 999_999_999_999,
    }))
    await expect(parsed({ ...data, transactions: huge })).rejects.toThrow('batas')
    const budgets = Array.from({ length: 2300 }, (_, i) => {
      const periodKey = `${2000 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
      return { ...budget, id: `cat-makanan:${periodKey}`, periodKey, amount: 999_999_999_999 }
    })
    await expect(parsed({ ...data, budgets })).rejects.toThrow('batas')
    // More goals than anyone sets up by hand, all of which the app would list.
    const goals = Array.from({ length: 2001 }, (_, i) => ({ ...data.goals[0]!, id: `g${i}` }))
    await expect(parsed({ ...data, goals })).rejects.toThrow('Bagian goals')
  })

  it('pauses schedules that would flood the ledger, now or once they start', async () => {
    const data = await seeded()
    const soon = addDays(todayISO(), 3)
    const many = (count: number, start: string, amount = 1) =>
      Array.from({ length: count }, (_, i) => ({ ...daily(start), id: `r${i}`, amount }))
    const paused = async (recurring: Data['recurring']) => {
      const file = { ...data, recurring }
      const announced = previewImport(data, file).paused
      await applyImport(file, replace)
      expect((await db.recurring.toArray()).every((r) => r.active !== announced)).toBe(true)
      return announced
    }
    expect(await paused([daily('1990-01-01')])).toBe(true)
    expect(await paused(many(200, soon))).toBe(true)
    // Few entries, but more money than can be added up.
    expect(await paused(many(7, soon, 999_999_999_999))).toBe(true)
    expect(await paused(many(1, '2020-01-01', 999_999_999_999))).toBe(true)
    // A year of catching up on ten daily habits is still ordinary use.
    const lastYear = many(10, addDays(todayISO(), -365), 50_000)
    expect(previewImport(data, { ...data, recurring: lastYear }).backlog).toBe(3660)
    expect(await paused(lastYear)).toBe(false)
  })

  it('cannot shrink the number of snapshots kept on this device', async () => {
    const data = await seeded()
    await applyImport({ ...data, settings: { snapshotLimit: 1 } }, replace)
    expect((await getSettings()).snapshotLimit).toBe(5)
  })

  it('cannot stall every schedule by taking an occurrence id', async () => {
    const data = await seeded()
    const squatter = { ...data.transactions[0]!, id: 'evil:2026-03-01', occurrenceKey: undefined }
    await applyImport({ ...data, transactions: [squatter], recurring: [daily('2026-03-01')] }, replace)
    expect(await runRecurring('2026-03-03')).toBe(2)
  })
})

describe('files made by 1.0.1', () => {
  const file = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

  it('restores an unencrypted backup completely', async () => {
    const data = await parseBackup(file('v1.0.1.json'))
    await applyImport(data, replace)
    const restored = await readData()
    // Everything in the file, record for record; only the new, empty table is added.
    expect({ ...restored, settings: {} }).toEqual({ ...data, settings: {} })
    expect(data.templates).toEqual([])
    const source = JSON.parse(file('v1.0.1.json')).data
    for (const table of ['wallets', 'categories', 'transactions', 'budgets', 'goals', 'goalEntries'] as const)
      expect(restored[table]).toHaveLength(source[table].length)
    const balances = walletBalances(
      restored.wallets,
      restored.transactions.filter((t) => !t.deletedAt),
    )
    const bank = restored.wallets.find((w) => w.name === 'Bank Contoh')!.id
    // 1.000.000 + 2.500.000 − 300.000 − 15.000; the deleted 99.000 does not count.
    expect(balances.get(bank)).toBe(3_185_000)
    expect(balances.get('wallet-tunai')).toBe(254_500)
    expect((await getSettings()).monthStartDay).toBe(25)
  })

  it('opens an encrypted backup with its password only', async () => {
    const text = file('v1.0.1-encrypted.json')
    await expect(parseBackup(text)).rejects.toThrow(PasswordRequired)
    await expect(parseBackup(text, 'salah-besar')).rejects.toThrow('Password salah')
    expect(await parseBackup(text, 'rahasia-contoh')).toEqual(await parseBackup(file('v1.0.1.json')))
  })
})

describe('rescue', () => {
  const refuse = async () => false

  it('turns a database that cannot be opened into a restorable backup', async () => {
    const data = await seeded()
    db.close()
    const text = await rescueBackup(refuse)
    await db.open()
    expect((await parseBackup(text!)).transactions).toEqual(data.transactions)
  })

  it('asks for the lock first, and gives nothing without it', async () => {
    await seeded()
    await setSettings({ lock: 'device' })
    db.close()
    expect(await rescueBackup(refuse)).toBeUndefined()
    const text = await rescueBackup(async (lock) => lock === 'device')
    await db.open()
    expect((await parseBackup(text!)).transactions).toHaveLength(1)
  })

  it('does not create a database when there is none', async () => {
    await expect(rescueBackup(refuse, 'tidak-ada')).rejects.toBeTruthy()
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain('tidak-ada')
  })
})

describe('snapshots and status', () => {
  it('rotates, never nests, and restores', async () => {
    await seeded()
    await setSettings({ snapshotLimit: 3 })
    for (let i = 0; i < 5; i++) await createSnapshot(`s${i}`)
    const all = await db.snapshots.toArray()
    expect(all).toHaveLength(3)
    const contents = await db.snapshotData.toArray()
    expect(contents.map((s) => s.id).sort()).toEqual(all.map((s) => s.id).sort())
    expect(contents.every((s) => !('snapshots' in JSON.parse(s.payload)))).toBe(true)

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

  it('goes on copying after the clock was a year ahead for a while', async () => {
    await seeded()
    const ahead = Date.now() + 365 * 86_400_000
    await setSettings({ lastSnapshotAt: ahead, lastKeptAt: ahead })
    let written = 0
    await dailyCopy(async () => void written++)
    expect(await autoSnapshot()).toBeDefined()
    expect(written).toBe(1)
  })

  it('keeps the last copies written, whatever the clock said at the time', async () => {
    const data = await seeded()
    const now = Date.now()
    const year = 365 * 86_400_000
    const write = async (dates: number[], reason: string) => {
      for (const at of dates) await storeSnapshot(data, reason, at)
    }
    const kept = async () => newestFirst(await db.snapshots.toArray()).map((s) => s.reason)
    // Made by 1.1.1 while the clock was a year ahead: these used to push out every later copy.
    await write(
      [1, 2, 3, 4, 5].map((n) => now + year + n),
      'ahead',
    )
    await db.snapshots.toCollection().modify((s) => void delete s.seq)
    await write([now], 'right')
    expect(await kept()).toEqual(['right', 'ahead', 'ahead', 'ahead', 'ahead'])
    // Reset to 2000 by an empty battery, and then set right.
    await write([now - 26 * year, now - 26 * year + 1], 'behind')
    await write([now + 1, now + 2], 'right again')
    expect(await kept()).toEqual(['right again', 'right again', 'behind', 'behind', 'right'])
  })

  it('keeps a daily copy elsewhere, also when snapshots are made by hand', async () => {
    await seeded()
    await createSnapshot('Manual')
    const written: string[] = []
    const write = async (backup: string) => void written.push(backup)
    await dailyCopy(write)
    await dailyCopy(write)
    expect(written).toHaveLength(1)
    expect((await parseBackup(written[0]!)).transactions).toHaveLength(1)

    await storeSnapshot(await parseBackup(written[0]!), 'Salinan pemulihan')
    expect((await db.snapshots.toArray()).map((s) => s.reason)).toContain('Salinan pemulihan')
  })

  it('does not call the first record after a reset a week old', async () => {
    await seeded()
    await resetAll(false)
    await addTransaction(expense())
    expect(shouldRemind(await getSettings())).toBe(false)
    expect(shouldRemind(await getSettings(), Date.now() + 8 * 86_400_000)).toBe(true)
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
    // The clock was a year ahead and has been corrected.
    expect(backupStatus({ lastBackupAt: now + 365 * day, lastChangeAt: now }, now)).toBe('stale')
    expect(shouldRemind({ ...base, remindedAt: now + 365 * day }, now)).toBe(true)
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

  it('does not bring back an occurrence that was deleted for good', async () => {
    await addTransaction(expense({ date: '2026-01-10' }), monthly)
    const january = await readData()
    await runRecurring('2026-04-15')
    const skipped = `${january.recurring[0]!.id}:2026-03-10`
    await deleteTransaction(skipped)
    await destroyTransactions([skipped])
    const april = await readData()
    // An old file into the current data, and the current file into a device left behind.
    for (const [device, file, conflict] of [
      [april, january, 'file'],
      [january, april, 'newer'],
      [january, april, 'local'],
    ] as const) {
      await applyImport(device, replace)
      await applyImport(file, { ...merge, conflict })
      await runRecurring('2026-05-15')
      const dates = (await db.transactions.orderBy('date').toArray()).map((t) => t.date)
      expect(dates, conflict).toEqual(['2026-01-10', '2026-02-10', '2026-04-10', '2026-05-10'])
    }
    // The position belongs to one rhythm: in yearly steps, that of a daily schedule would pass the year 2200.
    const [rule] = january.recurring
    const edited = (changes: object) => ({ ...january, recurring: [{ ...rule!, ...changes }] })
    await applyImport(edited({ frequency: 'daily', nextIndex: 400 }), replace)
    await applyImport(edited({ frequency: 'yearly' }), { ...merge, conflict: 'file' })
    await expect(parseBackup(await serializeBackup(await readData()))).resolves.toBeDefined()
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
