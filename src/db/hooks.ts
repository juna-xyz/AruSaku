import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useMemo } from 'react'
import { walletBalances } from '../domain/finance'
import type { ISODate } from '../lib/date'
import { db } from './db'
import { DEFAULT_SETTINGS } from './settings'

export const SettingsContext = createContext(DEFAULT_SETTINGS)
export const useSettings = () => useContext(SettingsContext)

// Creation order, so the default wallet stays first (primary keys are random).
export const useWallets = () =>
  useLiveQuery(async () => (await db.wallets.toArray()).sort((a, b) => a.createdAt - b.createdAt))
export const useCategories = () => useLiveQuery(() => db.categories.toArray())
export const useAll = <T>(table: 'budgets' | 'goals' | 'goalEntries' | 'recurring') =>
  useLiveQuery(() => db.table(table).toArray() as Promise<T[]>, [table])

/** Active transactions between two dates, read through the date index. */
export const useRange = (start: ISODate, end: ISODate) =>
  useLiveQuery(
    () =>
      db.transactions
        .where('date')
        .between(start, end, true, true)
        .filter((t) => !t.deletedAt)
        .toArray(),
    [start, end],
  )

export function useBalances() {
  const wallets = useWallets()
  const txs = useLiveQuery(() => db.transactions.where('deletedAt').equals(0).toArray())
  return useMemo(() => wallets && txs && walletBalances(wallets, txs), [wallets, txs])
}

/** Name lookups used by every transaction list. */
export function useLookup() {
  const wallets = useWallets()
  const categories = useCategories()
  return useMemo(
    () => ({
      wallets: new Map(wallets?.map((w) => [w.id, w])),
      categories: new Map(categories?.map((c) => [c.id, c])),
    }),
    [wallets, categories],
  )
}
