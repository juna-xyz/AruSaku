/** Every data mutation lives here: validated, atomic, and recorded as an unsaved change. */
import { dueOccurrences, goalSaved, occurrenceDate, OVERALL } from '../domain/planning'
import type { CategoryKind, Frequency, Recurring, Template, Transaction, TxFields } from '../domain/types'
import { validateRecord, ValidationError, type TableName } from '../domain/validate'
import { todayISO, type ISODate } from '../lib/date'
import { db, dataTables } from './db'

export const TRASH_DAYS = 30

export type TxInput = TxFields & { date: ISODate; time: string; id?: string }
export interface Repeat {
  frequency: Frequency
  endDate?: ISODate
}

const stamp = (id: string = crypto.randomUUID()) => {
  const now = Date.now()
  return { id, createdAt: now, updatedAt: now }
}

function mutate<T>(work: () => Promise<T>): Promise<T> {
  return db.transaction('rw', [...dataTables(), db.settings], async () => {
    const result = await work()
    const now = Date.now()
    await db.settings.put({ key: 'lastChangeAt', value: now })
    // Zero after everything was erased.
    if (!(await db.settings.get('dataSince'))?.value) await db.settings.put({ key: 'dataSince', value: now })
    return result
  })
}

async function required<T>(table: TableName, id: string, label: string): Promise<T> {
  const found = await db.table(table).get(id)
  if (!found) throw new ValidationError(`${label} tidak ditemukan`)
  return found as T
}

async function checkReferences(t: TxFields) {
  await required('wallets', t.walletId, 'Dompet')
  if (t.toWalletId) await required('wallets', t.toWalletId, 'Dompet tujuan')
  if (t.categoryId) {
    const category = await required<{ kind: CategoryKind }>('categories', t.categoryId, 'Kategori')
    if (category.kind !== t.type) throw new ValidationError('Kategori tidak cocok dengan jenis transaksi')
  }
}

// Transactions

export const addTransaction = (input: TxInput, repeat?: Repeat) =>
  mutate(async () => {
    const tx = validateRecord<Transaction>('transactions', {
      ...input,
      ...stamp(input.id),
      deletedAt: 0,
    })
    await checkReferences(tx)
    if (repeat) {
      const rule = validateRecord<Recurring>('recurring', {
        ...input,
        ...stamp(),
        ...repeat,
        startDate: input.date,
        nextIndex: 1,
        active: true,
      })
      await db.recurring.add(rule)
      tx.recurringId = rule.id
      tx.occurrenceKey = `${rule.id}:${input.date}`
    }
    // `add` (not `put`): submitting the same form twice cannot create a second record.
    await db.transactions.add(tx)
    await db.settings.put({ key: 'lastWalletId', value: tx.walletId })
    if (tx.categoryId) {
      const key = tx.type === 'income' ? 'lastIncomeCategoryId' : 'lastExpenseCategoryId'
      await db.settings.put({ key, value: tx.categoryId })
    }
    return tx.id
  })

export const updateTransaction = (id: string, input: TxInput, seenAt?: number) =>
  mutate(async () => {
    const old = await required<Transaction>('transactions', id, 'Transaksi')
    if (seenAt !== undefined && old.updatedAt !== seenAt)
      throw new ValidationError(
        'Transaksi ini sudah diubah atau dihapus di tempat lain. Tutup lalu buka lagi.',
      )
    const next = validateRecord<Transaction>('transactions', {
      ...input,
      id,
      createdAt: old.createdAt,
      updatedAt: Date.now(),
      deletedAt: old.deletedAt,
      recurringId: old.recurringId,
      occurrenceKey: old.occurrenceKey,
    })
    await checkReferences(next)
    await db.transactions.put(next)
  })

/** Reverts a just-added transaction, including the schedule it created. */
export const undoAdd = (id: string) =>
  mutate(async () => {
    const tx = await required<Transaction>('transactions', id, 'Transaksi')
    await db.transactions.delete(id)
    if (tx.recurringId && tx.occurrenceKey === `${tx.recurringId}:${tx.date}`) {
      const rule = await db.recurring.get(tx.recurringId)
      if (rule?.startDate === tx.date) {
        await db.transactions.filter((t) => t.recurringId === rule.id).delete()
        await db.recurring.delete(rule.id)
      }
    }
  })

const setDeleted = (id: string, deletedAt: number) =>
  mutate(async () => {
    const changed = await db.transactions.update(id, { deletedAt, updatedAt: Date.now() })
    if (!changed) throw new ValidationError('Transaksi tidak ditemukan')
  })

export const deleteTransaction = (id: string) => setDeleted(id, Date.now())
export const restoreTransaction = (id: string) => setDeleted(id, 0)
export const destroyTransactions = (ids: string[]) =>
  mutate(() =>
    db.transactions
      .where('id')
      .anyOf(ids)
      .and((t) => t.deletedAt > 0)
      .delete(),
  )

/** Removes recycle-bin entries older than 30 days. */
export const purgeTrash = (now = Date.now()) =>
  db.transactions
    .where('deletedAt')
    .between(1, now - TRASH_DAYS * 86_400_000, true, true)
    .delete()

// Wallets and categories

export const saveWallet = (input: object, id?: string) =>
  mutate(async () => {
    const old = id ? await required<object>('wallets', id, 'Dompet') : { ...stamp(), archived: false }
    await db.wallets.put(validateRecord('wallets', { ...old, ...input, updatedAt: Date.now() }))
  })

/** Returns how many recurring schedules were paused because they use the archived wallet. */
export const setWalletArchived = (id: string, archived: boolean) =>
  mutate(async () => {
    if (archived && (await db.wallets.filter((w) => !w.archived && w.id !== id).count()) === 0)
      throw new ValidationError('Sisakan minimal satu dompet aktif')
    await db.wallets.update(id, { archived, updatedAt: Date.now() })
    if (!archived) return 0
    return db.recurring
      .filter((r) => r.active && (r.walletId === id || r.toWalletId === id))
      .modify({ active: false, updatedAt: Date.now() })
  })

export const deleteWallet = (id: string) =>
  mutate(async () => {
    const used =
      (await db.transactions.where('walletId').equals(id).count()) +
      (await db.transactions.where('toWalletId').equals(id).count()) +
      (await db.recurring.filter((r) => r.walletId === id || r.toWalletId === id).count()) +
      (await db.templates.filter((t) => t.walletId === id || t.toWalletId === id).count())
    if (used)
      throw new ValidationError(
        'Dompet punya riwayat, jadwal, atau favorit. Arsipkan saja agar catatan tetap utuh.',
      )
    if ((await db.wallets.filter((w) => !w.archived && w.id !== id).count()) === 0)
      throw new ValidationError('Sisakan minimal satu dompet aktif')
    await db.wallets.delete(id)
  })

export const saveCategory = (input: object, id?: string) =>
  mutate(async () => {
    const old = id ? await required<object>('categories', id, 'Kategori') : { ...stamp(), archived: false }
    await db.categories.put(validateRecord('categories', { ...old, ...input, updatedAt: Date.now() }))
  })

async function keepOneCategory(id: string) {
  const { kind } = await required<{ kind: CategoryKind }>('categories', id, 'Kategori')
  if ((await db.categories.filter((c) => c.kind === kind && !c.archived && c.id !== id).count()) === 0)
    throw new ValidationError('Sisakan minimal satu kategori aktif per jenis')
}

export const setCategoryArchived = (id: string, archived: boolean) =>
  mutate(async () => {
    if (archived) await keepOneCategory(id)
    await db.categories.update(id, { archived, updatedAt: Date.now() })
  })

export const categoryUsage = async (id: string) =>
  (await db.transactions.where('categoryId').equals(id).count()) +
  (await db.recurring.filter((r) => r.categoryId === id).count()) +
  (await db.templates.filter((t) => t.categoryId === id).count())

/** Deletes a category, moving its history to `moveTo` (of the same kind) first. */
export const deleteCategory = (id: string, moveTo?: string) =>
  mutate(async () => {
    await keepOneCategory(id)
    if (await categoryUsage(id)) {
      if (!moveTo || moveTo === id) throw new ValidationError('Pilih kategori pengganti')
      const source = await required<{ kind: CategoryKind }>('categories', id, 'Kategori')
      const target = await required<{ kind: CategoryKind }>('categories', moveTo, 'Kategori pengganti')
      if (source.kind !== target.kind) throw new ValidationError('Kategori pengganti harus sejenis')
      const changes = { categoryId: moveTo, updatedAt: Date.now() }
      await db.transactions.where('categoryId').equals(id).modify(changes)
      await db.recurring.filter((r) => r.categoryId === id).modify(changes)
      await db.templates.filter((t) => t.categoryId === id).modify(changes)
    }
    await db.budgets.filter((b) => b.categoryId === id).delete()
    await db.categories.delete(id)
  })

// Budgets and goals

export const setBudget = (categoryId: string, periodKey: string, amount: number) =>
  mutate(async () => {
    // Another tab may have deleted the category; an orphan budget would make backups unrestorable.
    if (categoryId !== OVERALL) await required('categories', categoryId, 'Kategori')
    await db.budgets.put(
      validateRecord('budgets', {
        id: `${categoryId}:${periodKey}`,
        categoryId,
        periodKey,
        amount,
        updatedAt: Date.now(),
      }),
    )
  })

export const saveGoal = (input: object, id?: string) =>
  mutate(async () => {
    const old = id ? await required<object>('goals', id, 'Target') : { ...stamp(), archived: false }
    await db.goals.put(validateRecord('goals', { ...old, ...input, updatedAt: Date.now() }))
  })

export const deleteGoal = (id: string) =>
  mutate(async () => {
    await db.goalEntries.where('goalId').equals(id).delete()
    await db.goals.delete(id)
  })

async function assertNotOverdrawn(goalId: string) {
  const entries = await db.goalEntries.where('goalId').equals(goalId).toArray()
  if (goalSaved(entries, goalId) < 0) throw new ValidationError('Penarikan melebihi dana yang tersimpan')
}

/** Positive amounts set money aside, negative amounts release it. Wallet balances do not change. */
export const addGoalEntry = (goalId: string, amount: number, date: ISODate, note = '') =>
  mutate(async () => {
    await required('goals', goalId, 'Target')
    await db.goalEntries.add(validateRecord('goalEntries', { ...stamp(), goalId, amount, date, note }))
    if (amount < 0) await assertNotOverdrawn(goalId)
  })

export const deleteGoalEntry = (id: string) =>
  mutate(async () => {
    const entry = await required<{ goalId: string; amount: number }>('goalEntries', id, 'Catatan target')
    await db.goalEntries.delete(id)
    if (entry.amount > 0) await assertNotOverdrawn(entry.goalId)
  })

// Favourites

export const saveTemplate = (input: TxFields & { name: string }, id?: string) =>
  mutate(async () => {
    // A transaction may be passed in whole; its own identity must not become the favourite's.
    const { id: key, createdAt } = id ? await required<Template>('templates', id, 'Favorit') : stamp()
    const template = validateRecord<Template>('templates', {
      ...input,
      id: key,
      createdAt,
      updatedAt: Date.now(),
    })
    await checkReferences(template)
    await db.templates.put(template)
  })

export const deleteTemplate = (id: string) => mutate(() => db.templates.delete(id))

// Recurring

/**
 * Creates every due occurrence, including ones missed while the app was closed. Safe to run any
 * number of times, also from two tabs: the transaction serialises them and the keys are unique.
 */
export async function runRecurring(today = todayISO()): Promise<number> {
  const rules = await db.recurring.toArray()
  if (!rules.some((r) => r.active && dueOccurrences(r, today, 1).length)) return 0
  return mutate(async () => {
    let created = 0
    for (const rule of await db.recurring.toArray()) {
      if (!rule.active) continue
      const wallets = await db.wallets.bulkGet([rule.walletId, rule.toWalletId ?? rule.walletId])
      if (wallets.some((w) => !w || w.archived)) {
        await db.recurring.update(rule.id, { active: false, updatedAt: Date.now() })
        continue
      }
      const due = dueOccurrences(rule, today)
      for (const { index, date } of due) {
        const occurrenceKey = `${rule.id}:${date}`
        // The key doubles as the id; an imported row may hold either one.
        const taken =
          (await db.transactions.get(occurrenceKey)) ||
          (await db.transactions.where('occurrenceKey').equals(occurrenceKey).count())
        if (!taken) {
          await db.transactions.add(
            validateRecord<Transaction>('transactions', {
              ...rule,
              ...stamp(occurrenceKey),
              date,
              time: '00:00',
              deletedAt: 0,
              recurringId: rule.id,
              occurrenceKey,
            }),
          )
          created++
        }
        rule.nextIndex = index + 1
      }
      if (due.length) await db.recurring.put(rule)
    }
    return created
  })
}

/** Resuming skips whatever fell due while the rule was paused. */
export const setRecurringActive = (id: string, active: boolean, today = todayISO()) =>
  mutate(async () => {
    const rule = await required<Recurring>('recurring', id, 'Jadwal')
    let { nextIndex } = rule
    if (active) {
      const wallets = await db.wallets.bulkGet([rule.walletId, rule.toWalletId ?? rule.walletId])
      if (wallets.some((w) => !w || w.archived))
        throw new ValidationError('Dompet jadwal ini diarsipkan. Aktifkan dompetnya atau ubah jadwal dulu.')
      while (occurrenceDate(rule, nextIndex) < today) nextIndex++
    }
    await db.recurring.put({ ...rule, active, nextIndex, updatedAt: Date.now() })
  })

export type ScheduleChanges = Pick<TxFields, 'amount' | 'walletId' | 'toWalletId' | 'categoryId' | 'note'> & {
  endDate: string | undefined
}

/** Affects future occurrences only; what is already recorded stays as it was. */
export const updateRecurring = (id: string, changes: ScheduleChanges) =>
  mutate(async () => {
    const rule = await required<Recurring>('recurring', id, 'Jadwal')
    const next = validateRecord<Recurring>('recurring', { ...rule, ...changes, updatedAt: Date.now() })
    await checkReferences(next)
    await db.recurring.put(next)
  })

export const deleteRecurring = (id: string) => mutate(() => db.recurring.delete(id))
