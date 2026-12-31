import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { walletBalances } from '../domain/finance'
import { goalSaved } from '../domain/planning'
import { ArusDB, db, newestFirst, snapshotInUpgrade } from './db'
import {
  addGoalEntry,
  addTransaction,
  deleteCategory,
  deleteGoalEntry,
  deleteTransaction,
  deleteWallet,
  destroyTransactions,
  purgeTrash,
  restoreTransaction,
  runRecurring,
  saveGoal,
  saveTemplate,
  saveWallet,
  setBudget,
  setRecurringActive,
  setWalletArchived,
  updateRecurring,
  updateTransaction,
  type TxInput,
} from './ops'
import { getSettings } from './settings'

const expense = (over: Partial<TxInput> = {}): TxInput => ({
  type: 'expense',
  amount: 25_000,
  walletId: 'wallet-tunai',
  categoryId: 'cat-makanan',
  note: '',
  date: '2026-01-31',
  time: '12:00',
  ...over,
})
const balance = async () =>
  walletBalances(await db.wallets.toArray(), await db.transactions.where('deletedAt').equals(0).toArray())

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('transactions', () => {
  it('starts with the default categories and wallet', async () => {
    expect(await db.categories.count()).toBe(11)
    expect(await db.wallets.count()).toBe(1)
  })

  it('recalculates balances through create, edit, delete and restore', async () => {
    const id = await addTransaction(expense())
    expect((await balance()).get('wallet-tunai')).toBe(-25_000)
    await updateTransaction(id, expense({ amount: 10_000 }))
    expect((await balance()).get('wallet-tunai')).toBe(-10_000)
    await deleteTransaction(id)
    expect((await balance()).get('wallet-tunai')).toBe(0)
    await restoreTransaction(id)
    expect((await balance()).get('wallet-tunai')).toBe(-10_000)
    expect((await getSettings()).lastChangeAt).toBeGreaterThan(0)
  })

  it('saves a form only once even when submitted twice', async () => {
    const input = expense({ id: 'form-1' })
    const results = await Promise.allSettled([addTransaction(input), addTransaction(input)])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await db.transactions.count()).toBe(1)
  })

  it('rejects invalid input and leaves nothing behind', async () => {
    await expect(addTransaction(expense({ amount: 0 }))).rejects.toThrow('Nominal')
    await expect(addTransaction(expense({ walletId: 'nope' }))).rejects.toThrow('Dompet')
    await expect(addTransaction(expense({ categoryId: 'cat-gaji' }))).rejects.toThrow('Kategori')
    await expect(addTransaction(expense({ date: '2026-02-30' }))).rejects.toThrow('Tanggal')
    expect(await db.transactions.count()).toBe(0)
  })

  it('purges only entries older than 30 days from the recycle bin', async () => {
    const old = await addTransaction(expense())
    const recent = await addTransaction(expense())
    await db.transactions.update(old, { deletedAt: Date.now() - 31 * 86_400_000 })
    await deleteTransaction(recent)
    await purgeTrash()
    expect((await db.transactions.toArray()).map((t) => t.id)).toEqual([recent])
  })
})

describe('recurring', () => {
  it('creates missed occurrences exactly once, even when run concurrently', async () => {
    await addTransaction(expense(), { frequency: 'monthly' })
    await Promise.all([runRecurring('2026-04-30'), runRecurring('2026-04-30')])
    await runRecurring('2026-04-30')
    const dates = (await db.transactions.orderBy('date').toArray()).map((t) => t.date)
    expect(dates).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
  })

  it('does not recreate a deleted occurrence and skips the paused gap', async () => {
    await addTransaction(expense({ date: '2026-01-01' }), { frequency: 'monthly' })
    await runRecurring('2026-02-01')
    const [rule] = await db.recurring.toArray()
    await deleteTransaction(`${rule!.id}:2026-02-01`)
    await runRecurring('2026-02-02')
    await setRecurringActive(rule!.id, false)
    await setRecurringActive(rule!.id, true, '2026-05-15')
    await runRecurring('2026-06-01')
    const active = await db.transactions.where('deletedAt').equals(0).sortBy('date')
    expect(active.map((t) => t.date)).toEqual(['2026-01-01', '2026-06-01'])
  })

  it('pauses a rule whose wallet was archived', async () => {
    await saveWallet({ name: 'Bank', kind: 'bank', icon: 'bank', color: '#000000', openingBalance: 0 })
    await addTransaction(expense({ date: '2026-01-01' }), { frequency: 'daily' })
    await setWalletArchived('wallet-tunai', true)
    expect(await runRecurring('2026-01-05')).toBe(0)
    expect((await db.recurring.toArray())[0]!.active).toBe(false)
  })
})

describe('wallets, categories, budgets and goals', () => {
  it('keeps history: used wallets cannot be deleted and one stays active', async () => {
    await addTransaction(expense())
    await expect(deleteWallet('wallet-tunai')).rejects.toThrow('riwayat')
    await expect(setWalletArchived('wallet-tunai', true)).rejects.toThrow('minimal satu')
  })

  it('moves history when a category is deleted', async () => {
    const id = await addTransaction(expense())
    await setBudget('cat-makanan', '2026-01', 100_000)
    await expect(deleteCategory('cat-makanan')).rejects.toThrow('pengganti')
    await expect(deleteCategory('cat-makanan', 'cat-gaji')).rejects.toThrow('sejenis')
    await deleteCategory('cat-makanan', 'cat-belanja')
    expect((await db.transactions.get(id))!.categoryId).toBe('cat-belanja')
    expect(await db.budgets.count()).toBe(0)
  })

  it('tracks savings without touching wallet balances', async () => {
    await saveGoal({ name: 'Laptop', target: 5_000_000, icon: 'study', color: '#000000' })
    const [goal] = await db.goals.toArray()
    await addGoalEntry(goal!.id, 100_000, '2026-01-01')
    await expect(addGoalEntry(goal!.id, -200_000, '2026-01-02')).rejects.toThrow('melebihi')
    await addGoalEntry(goal!.id, -40_000, '2026-01-02')
    expect(goalSaved(await db.goalEntries.toArray(), goal!.id)).toBe(60_000)
    expect((await balance()).get('wallet-tunai')).toBe(0)
    expect(await db.transactions.count()).toBe(0)
  })
})

describe('guards found by audit', () => {
  it('refuses a budget for a category that no longer exists', async () => {
    await expect(setBudget('gone', '2026-01', 1000)).rejects.toThrow('Kategori')
    expect(await db.budgets.count()).toBe(0)
  })

  it('lets a goal left negative by a merge be repaired', async () => {
    await saveGoal({ name: 'Laptop', target: 1000, icon: 'save', color: '#000000' })
    const [goal] = await db.goals.toArray()
    const entry = { goalId: goal!.id, date: '2026-01-01', note: '', createdAt: 1, updatedAt: 1 }
    await db.goalEntries.bulkAdd([
      { ...entry, id: 'w1', amount: -100 },
      { ...entry, id: 'w2', amount: -100 },
    ])
    await addGoalEntry(goal!.id, 50, '2026-01-02')
    await deleteGoalEntry('w1')
    await deleteGoalEntry('w2')
    expect(goalSaved(await db.goalEntries.toArray(), goal!.id)).toBe(50)
  })
})

describe('schedules and their wallet', () => {
  const addBank = async () => {
    await saveWallet({ name: 'Bank', kind: 'bank', icon: 'bank', color: '#000000', openingBalance: 0 })
    return (await db.wallets.toArray()).find((w) => w.name === 'Bank')!.id
  }

  it('pauses schedules on archive, refuses a resume, and recovers after editing the wallet', async () => {
    const bank = await addBank()
    await addTransaction(expense({ walletId: bank }), { frequency: 'monthly' })
    expect(await setWalletArchived(bank, true)).toBe(1)
    const rule = (await db.recurring.toArray())[0]!
    expect(rule.active).toBe(false)
    await expect(setRecurringActive(rule.id, true)).rejects.toThrow('diarsipkan')
    await updateRecurring(rule.id, { ...rule, walletId: 'wallet-tunai', endDate: undefined })
    await setRecurringActive(rule.id, true)
    expect((await db.recurring.get(rule.id))!.active).toBe(true)
  })

  it('edits only future occurrences', async () => {
    await addTransaction(expense({ date: '2026-01-10' }), { frequency: 'monthly' })
    await runRecurring('2026-02-10')
    const rule = (await db.recurring.toArray())[0]!
    await updateRecurring(rule.id, { ...rule, amount: 30_000, endDate: undefined })
    await runRecurring('2026-03-10')
    const amounts = (await db.transactions.orderBy('date').toArray()).map((t) => t.amount)
    expect(amounts).toEqual([25_000, 25_000, 30_000])
  })
})

describe('changes from another tab', () => {
  it('refuses a save from a form that no longer matches the record', async () => {
    const id = await addTransaction(expense())
    const seen = (await db.transactions.get(id))!.updatedAt
    await new Promise((resolve) => setTimeout(resolve, 2))
    await deleteTransaction(id)
    await expect(updateTransaction(id, expense({ amount: 1 }), seen)).rejects.toThrow('tempat lain')
    expect((await db.transactions.get(id))!.amount).toBe(25_000)
  })

  it('never permanently deletes an entry that has been restored', async () => {
    const id = await addTransaction(expense())
    await deleteTransaction(id)
    await restoreTransaction(id)
    await destroyTransactions([id])
    expect(await db.transactions.count()).toBe(1)
  })
})

describe('favourites', () => {
  const template = { ...expense(), name: 'Kopi pagi' }
  const save = async () => {
    await saveTemplate(template)
    return (await db.templates.toArray())[0]!
  }

  it('is separate from the transaction it was made from', async () => {
    const tx = (await db.transactions.get(await addTransaction(expense())))!
    await saveTemplate({ ...tx, name: 'Pertama' })
    await saveTemplate({ ...tx, name: 'Kedua' })
    const saved = await db.templates.toArray()
    expect(saved.map((t) => t.name).sort()).toEqual(['Kedua', 'Pertama'])
    expect(saved.map((t) => t.id)).not.toContain(tx.id)
  })

  it('stores only template fields and checks what they point to', async () => {
    expect(await save()).not.toHaveProperty('date')
    await expect(saveTemplate({ ...template, walletId: 'hilang' })).rejects.toThrow('Dompet')
    await expect(saveTemplate({ ...template, name: ' ' })).rejects.toThrow('Nama')
  })

  it('follows a replaced category and keeps its wallet from being deleted', async () => {
    const { id } = await save()
    await saveWallet({ name: 'Dua', kind: 'cash', icon: 'cash', color: '#2f6b4f', openingBalance: 0 })
    await expect(deleteWallet('wallet-tunai')).rejects.toThrow('favorit')
    await expect(deleteCategory('cat-makanan')).rejects.toThrow('pengganti')
    await deleteCategory('cat-makanan', 'cat-belanja')
    expect((await db.templates.get(id))!.categoryId).toBe('cat-belanja')
  })
})

describe('schema migration', () => {
  const name = 'migration-test'
  const record = { ...expense(), id: 'keep', createdAt: 1, updatedAt: 1, deletedAt: 0 }

  /** A database exactly as 1.0.1 leaves it. */
  async function released() {
    const v1 = new Dexie(name)
    v1.version(1).stores({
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
    await v1.table('transactions').add(record)
    await v1.table('settings').add({ key: 'monthStartDay', value: 25 })
    const old = { id: 'old', createdAt: 5, reason: 'Otomatis', size: 2, transactions: 1, payload: '{"a":1}' }
    await v1.table('snapshots').add(old)
    v1.close()
  }

  afterEach(() => Dexie.delete(name))

  it('upgrades a 1.0.1 database without losing records or snapshots', async () => {
    await released()
    const now = new ArusDB(name)
    expect(await now.transactions.toArray()).toEqual([record])
    expect(await now.settings.get('monthStartDay')).toEqual({ key: 'monthStartDay', value: 25 })
    const snapshots = await now.snapshots.orderBy('createdAt').toArray()
    expect(snapshots.map((s) => s.reason)).toEqual(['Otomatis', 'Sebelum migrasi database'])
    expect(snapshots.some((s) => 'payload' in s)).toBe(false)
    expect((await now.snapshotData.get('old'))!.payload).toBe('{"a":1}')
    const copy = JSON.parse((await now.snapshotData.get(snapshots[1]!.id))!.payload)
    expect(copy.transactions).toEqual([record])
    now.close()
  })

  it('leaves the old database intact when the upgrade fails, and succeeds on the next try', async () => {
    await released()
    const uuid = vi.spyOn(crypto, 'randomUUID').mockImplementationOnce(() => {
      throw new Error('mati di tengah jalan')
    })
    const broken = new ArusDB(name)
    await expect(broken.open()).rejects.toThrow('mati di tengah jalan')
    broken.close()
    uuid.mockRestore()
    expect((await indexedDB.databases()).find((d) => d.name === name)!.version).toBe(10)
    const retry = new ArusDB(name)
    expect(await retry.transactions.toArray()).toEqual([record])
    expect(await retry.snapshots.count()).toBe(2)
    retry.close()
  })

  it('snapshots existing records before a later upgrade changes them', async () => {
    const current = new ArusDB(name)
    await current.transactions.add(record)
    // Made earlier, while the clock was ahead.
    const ahead = { id: 'old', seq: 7, createdAt: Date.now() + 86_400_000, reason: 'Otomatis' }
    await current.snapshots.add({ ...ahead, size: 2, transactions: 0 })
    current.close()

    class NextDB extends ArusDB {
      constructor() {
        super(name)
        this.version(3)
          .stores({})
          .upgrade(async (tx) => {
            await snapshotInUpgrade(tx)
            await tx.table('transactions').toCollection().modify({ note: 'migrated' })
          })
      }
    }
    const next = new NextDB()
    expect((await next.transactions.get('keep'))!.note).toBe('migrated')
    const [newest] = newestFirst(await next.snapshots.toArray())
    expect(newest!.reason).toBe('Sebelum migrasi database')
    const copy = JSON.parse((await next.snapshotData.get(newest!.id))!.payload)
    expect(copy.transactions[0]).toMatchObject({ id: 'keep', note: '' })
    next.close()
  })
})
