/**
 * Every figure on screen adds up transactions. Instead of reading all of them again after each
 * change, they are condensed per calendar month in memory, and Dexie re-reads only the months a
 * change touches (also when it comes from another tab). Nothing here is stored: transactions stay
 * the only source of truth (AGENTS.md, integrity rule 2).
 */
import { liveQuery, type Subscription } from 'dexie'
import { condense, type Condensed } from '../domain/condense'
import { addMonths } from '../lib/date'
import { db } from './db'

export type Ledger = ReadonlyMap<string, Condensed>
interface State {
  ledger?: Ledger
  error?: unknown
}

let state: State = {}
let started = false
const listeners = new Set<() => void>()
const months = new Map<string, { data?: Condensed; subscription?: Subscription }>()
/** Queries still running. Publishing only when none are left means a half-applied change is never shown. */
const busy = new Set<string>()

function publish(next: State) {
  state = next
  listeners.forEach((listener) => listener())
}

function settle(key: string) {
  busy.delete(key)
  if (busy.size) return
  const ledger = new Map<string, Condensed>()
  for (const [month, { data }] of months) if (data) ledger.set(month, data)
  publish({ ledger })
}

function watch<T>(key: string, query: () => Promise<T>, next: (value: T) => void) {
  busy.add(key)
  return liveQuery(() => {
    busy.add(key)
    // Dexie would swallow an aborted read, and this month would count as busy for good.
    return query().catch((error: Error) => (error.name === 'AbortError' ? query() : Promise.reject(error)))
  }).subscribe({
    next: (value) => {
      next(value)
      settle(key)
    },
    error: (error) => {
      busy.delete(key)
      publish({ ...state, error })
    },
  })
}

function watchMonth(month: string) {
  const entry: { data?: Condensed; subscription?: Subscription } = {}
  months.set(month, entry)
  entry.subscription = watch(
    month,
    async () =>
      condense(
        await db.transactions.where('date').between(`${month}-01`, `${month}-31`, true, true).toArray(),
      ),
    (data) => void (entry.data = data),
  )
}

/** Called at launch, so the figures are being read while the first screen is still loading. */
export function startLedger() {
  if (started) return
  started = true
  watch(
    'months',
    () =>
      Promise.all([db.transactions.orderBy('date').firstKey(), db.transactions.orderBy('date').lastKey()]),
    ([first, last]) => {
      const wanted = new Set<string>()
      if (first && last)
        for (let day = `${String(first).slice(0, 7)}-01`; day <= String(last); day = addMonths(day, 1))
          wanted.add(day.slice(0, 7))
      for (const [month, entry] of months)
        if (!wanted.has(month)) {
          entry.subscription?.unsubscribe()
          months.delete(month)
          busy.delete(month)
        }
      for (const month of wanted) if (!months.has(month)) watchMonth(month)
    },
  )
}

/** The subscriptions are kept once started, so going back to a page shows its figures at once. */
export function subscribeLedger(listener: () => void) {
  listeners.add(listener)
  startLedger()
  return () => void listeners.delete(listener)
}

export const ledgerState = () => state
