import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import { walletBalances } from '../domain/finance'
import type { Category, Wallet } from '../domain/types'
import type { ISODate } from '../lib/date'
import { db } from './db'
import { ledgerState, subscribeLedger } from './ledger'
import { DEFAULT_SETTINGS } from './settings'

export const SettingsContext = createContext(DEFAULT_SETTINGS)
export const useSettings = () => useContext(SettingsContext)

// Creation order, so the default wallet stays first (primary keys are random).
export const useWallets = () =>
  useLiveQuery(async () => (await db.wallets.toArray()).sort((a, b) => a.createdAt - b.createdAt))
export const useCategories = () => useLiveQuery(() => db.categories.toArray())
export const useAll = <T>(table: 'budgets' | 'goals' | 'goalEntries' | 'recurring' | 'templates') =>
  useLiveQuery(() => db.table(table).toArray() as Promise<T[]>, [table])

/** Active transactions condensed per month, or undefined while they are first being read. */
export function useLedger() {
  const { ledger, error } = useSyncExternalStore(subscribeLedger, ledgerState)
  // Caught by the error boundary, like a failed `useLiveQuery`.
  if (error) throw error
  return ledger
}

/** Income and expenses between two dates, added up per day and category. */
export function useFlows(start: ISODate, end: ISODate) {
  const ledger = useLedger()
  return useMemo(
    () =>
      ledger &&
      [...ledger]
        .filter(([month]) => month >= start.slice(0, 7) && month <= end.slice(0, 7))
        .flatMap(([, { flows }]) => flows.filter((f) => f.date >= start && f.date <= end)),
    [ledger, start, end],
  )
}

export function useBalances() {
  const wallets = useWallets()
  const ledger = useLedger()
  return useMemo(
    () =>
      wallets &&
      ledger &&
      walletBalances(
        wallets,
        [...ledger.values()].flatMap((month) => month.moves),
      ),
    [wallets, ledger],
  )
}

export interface Lookup {
  wallets: Map<string, Wallet>
  categories: Map<string, Category>
}

export const LookupContext = createContext<Lookup>({ wallets: new Map(), categories: new Map() })
export const useLookup = () => useContext(LookupContext)

/** Loaded once at the root, so list rows neither query on their own nor flash placeholder names. */
export function useLoadLookup() {
  const wallets = useWallets()
  const categories = useCategories()
  return useMemo(
    () =>
      wallets &&
      categories && {
        wallets: new Map(wallets.map((w) => [w.id, w])),
        categories: new Map(categories.map((c) => [c.id, c])),
      },
    [wallets, categories],
  )
}
