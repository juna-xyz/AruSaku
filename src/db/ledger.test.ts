import { beforeAll, describe, expect, it } from 'vitest'
import { byCategory, summarize, trend, walletBalances } from '../domain/finance'
import type { Transaction } from '../domain/types'
import { addDays } from '../lib/date'
import { db } from './db'
import { ledgerState, subscribeLedger } from './ledger'
import {
  addTransaction,
  deleteCategory,
  deleteTransaction,
  destroyTransactions,
  restoreTransaction,
  saveWallet,
  undoAdd,
  updateTransaction,
  type TxInput,
} from './ops'
import { findTransactions } from './search'

// A fixed sequence, so a failure can be repeated.
let seed = 7
const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n

const flows = () => [...ledgerState().ledger!.values()].flatMap((m) => m.flows)
const moves = () => [...ledgerState().ledger!.values()].flatMap((m) => m.moves)
const active = async () => (await db.transactions.toArray()).filter((t) => !t.deletedAt)
const settled = () => new Promise((resolve) => setTimeout(resolve, 60))

const input = (): TxInput => {
  const type = (['expense', 'expense', 'income', 'transfer'] as const)[random(4)]!
  return {
    type,
    amount: 1 + random(90_000),
    walletId: 'wallet-tunai',
    toWalletId: type === 'transfer' ? wallet : undefined,
    categoryId:
      type === 'transfer'
        ? undefined
        : type === 'income'
          ? 'cat-gaji'
          : ['cat-makanan', 'cat-belanja'][random(2)],
    note: `catatan ${random(50)}`,
    date: addDays('2025-01-15', random(500)),
    time: `0${random(10)}:00`,
  }
}
let wallet = ''

async function expectSameAsTransactions() {
  await settled()
  const txs = await active()
  const wallets = await db.wallets.toArray()
  expect(walletBalances(wallets, moves())).toEqual(walletBalances(wallets, txs))
  for (const range of [
    { start: '2025-01-01', end: '2026-12-31' },
    { start: '2025-03-25', end: '2025-04-24' },
  ]) {
    const inside = <T extends { date: string }>(rows: T[]) =>
      rows.filter((r) => r.date >= range.start && r.date <= range.end)
    expect(summarize(inside(flows()))).toEqual(summarize(inside(txs)))
    expect(trend(inside(flows()), range)).toEqual(trend(inside(txs), range))
    const byId = (rows: ReturnType<typeof byCategory>) =>
      rows.sort((a, b) => a.categoryId.localeCompare(b.categoryId))
    expect(byId(byCategory(inside(flows())))).toEqual(byId(byCategory(inside(txs))))
  }
}

describe('ledger', () => {
  beforeAll(async () => {
    await db.delete()
    await db.open()
    await saveWallet({ name: 'Bank', kind: 'bank', icon: 'bank', color: '#2f6b4f', openingBalance: 500 })
    wallet = (await db.wallets.toArray()).find((w) => w.name === 'Bank')!.id
    subscribeLedger(() => {})
  })

  it('always equals the transactions, whatever happened to them', async () => {
    await expectSameAsTransactions()
    const ids: string[] = []
    for (let round = 0; round < 12; round++) {
      for (let i = 0; i < 6; i++) {
        const id = ids[random(ids.length || 1)]
        const action = random(6)
        if (!id || action < 3) ids.push(await addTransaction(input()))
        else if (action === 3) await updateTransaction(id, input())
        else if (action === 4) await deleteTransaction(id)
        else await restoreTransaction(id)
      }
      await expectSameAsTransactions()
    }
    await undoAdd(ids.pop()!)
    await deleteTransaction(ids[0]!)
    await destroyTransactions([ids[0]!])
    await deleteCategory('cat-belanja', 'cat-makanan')
    await expectSameAsTransactions()
  })

  it('never shows a state between two months while a transaction moves', async () => {
    const id = await addTransaction({
      ...input(),
      type: 'expense',
      categoryId: 'cat-makanan',
      toWalletId: undefined,
      amount: 777,
      date: '2025-02-10',
    })
    await settled()
    const total = summarize(flows()).expense
    const seen = new Set<number>()
    const stop = subscribeLedger(() => seen.add(summarize(flows()).expense))
    const old = (await db.transactions.get(id))!
    // 2027 has no month in the ledger yet.
    await updateTransaction(id, { ...old, date: '2027-06-01' })
    await settled()
    stop()
    expect([...seen]).toEqual([total])
    expect([...ledgerState().ledger!.keys()]).toContain('2027-06')
  })

  it('finds the same transactions as a full scan, in every order', async () => {
    const months = [...ledgerState().ledger!.keys()]
    const all = await active()
    const matches = (t: Transaction) => !t.deletedAt && t.note.includes('1')
    const byDate = (a: Transaction, b: Transaction) =>
      a.date + a.time + a.id < b.date + b.time + b.id ? -1 : 1
    for (const [from, to] of [
      ['', ''],
      ['2025-02-10', '2025-06-20'],
      ['2025-04-05', ''],
    ] as const) {
      const expected = all
        .filter(matches)
        .filter((t) => (!from || t.date >= from) && (!to || t.date <= to))
        .sort(byDate)
      const find = (sort: 'newest' | 'oldest' | 'largest' | 'smallest', limit: number) =>
        findTransactions(months, { from, to, sort, limit }, matches)
      expect(await find('oldest', 9)).toEqual(expected.slice(0, 9))
      expect(await find('newest', 9)).toEqual([...expected].reverse().slice(0, 9))
      const amounts = expected.map((t) => t.amount).sort((a, b) => a - b)
      expect((await find('smallest', 9)).map((t) => t.amount)).toEqual(amounts.slice(0, 9))
      expect((await find('largest', 9)).map((t) => t.amount)).toEqual(amounts.reverse().slice(0, 9))
    }
  })
})
