import type { Envelope } from '../backup/crypto'
import { db } from './db'

/** Choices the user makes; included in backups. */
export interface Preferences {
  theme: 'system' | 'light' | 'dark'
  reducedMotion: boolean
  liteMode: boolean
  hideBalance: boolean
  compactNumbers: boolean
  monthStartDay: number
  warnAt: number
  snapshotLimit: number
  /** Show how much of the budget is left for today. */
  dailyBudget: boolean
  /** Single-key shortcuts on desktop. */
  shortcuts: boolean
  haptics: boolean
}

/** State that only makes sense on this device. */
interface DeviceState {
  onboarded: boolean
  dataSince: number
  lastChangeAt: number
  lastBackupAt: number
  remindedAt: number
  lastSnapshotAt: number
  /** Android: when the recovery copy outside the WebView was last written. */
  lastKeptAt: number
  lastWalletId: string
  lastExpenseCategoryId: string
  lastIncomeCategoryId: string
  /** `device`: the phone's own lock. An envelope: a marker that only the right PIN decrypts. */
  lock: false | 'device' | Envelope
  /** Minutes without activity before locking; 0 locks as soon as the app is left. */
  lockAfter: number
  lockFails: number
  lockFailedAt: number
  hideInRecents: boolean
  /** When the Android banner may return: a moment, or -1 for never. */
  promoAfter: number
}

export type Settings = Preferences & DeviceState

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  reducedMotion: false,
  liteMode: false,
  hideBalance: false,
  compactNumbers: false,
  monthStartDay: 1,
  warnAt: 80,
  snapshotLimit: 5,
  dailyBudget: true,
  shortcuts: true,
  haptics: true,
}

export const DEFAULT_SETTINGS: Settings = {
  ...DEFAULT_PREFERENCES,
  onboarded: false,
  dataSince: 0,
  lastChangeAt: 0,
  lastBackupAt: 0,
  remindedAt: 0,
  lastSnapshotAt: 0,
  lastKeptAt: 0,
  lastWalletId: '',
  lastExpenseCategoryId: '',
  lastIncomeCategoryId: '',
  lock: false,
  lockAfter: 1,
  lockFails: 0,
  lockFailedAt: 0,
  hideInRecents: false,
  promoAfter: 0,
}

const between = (min: number, max: number) => (v: unknown) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max
const bool = (v: unknown) => typeof v === 'boolean'

const preferenceChecks: Record<keyof Preferences, (v: unknown) => boolean> = {
  theme: (v) => v === 'system' || v === 'light' || v === 'dark',
  reducedMotion: bool,
  liteMode: bool,
  hideBalance: bool,
  compactNumbers: bool,
  monthStartDay: between(1, 28),
  warnAt: between(50, 99),
  snapshotLimit: between(1, 20),
  dailyBudget: bool,
  shortcuts: bool,
  haptics: bool,
}

/** Keeps only known, valid preferences (used for stored and imported values). */
export function cleanPreferences(raw: unknown): Partial<Preferences> {
  const source = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return Object.fromEntries(
    Object.entries(preferenceChecks)
      .filter(([key, check]) => Object.hasOwn(source, key) && check(source[key]))
      .map(([key]) => [key, source[key]]),
  )
}

export async function getSettings(): Promise<Settings> {
  const rows = await db.settings.toArray()
  return { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) }
}

export const setSettings = (patch: Partial<Settings>) =>
  db.settings.bulkPut(Object.entries(patch).map(([key, value]) => ({ key, value })))
