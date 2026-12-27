import { useRef } from 'react'
import { getSettings, setSettings, type Settings } from '../db/settings'
import { NATIVE } from '../lib/platform'
import { native } from '../native/bridge'
import { createStore } from './store'

export interface Toast {
  id: number
  message: string
  error?: boolean
  action?: { label: string; run: () => void }
}
export interface ConfirmRequest {
  title: string
  body: string
  confirmLabel: string
  danger?: boolean
  /** The user must type this word before confirming. */
  requireText?: string
  resolve: (ok: boolean) => void
}

export const toastStore = createStore<Toast | null>(null)
export const confirmStore = createStore<ConfirmRequest | null>(null)
/** How many modal dialogs are open. A modal makes the rest of the page inert, so errors move inside. */
export const dialogStore = createStore(0)

let timer = 0
export function toast(message: string, options: Omit<Toast, 'id' | 'message'> = {}) {
  clearTimeout(timer)
  toastStore.set({ id: Date.now(), message, ...options })
  timer = window.setTimeout(() => toastStore.set(null), options.action || options.error ? 8000 : 4000)
}

export const confirm = (request: Omit<ConfirmRequest, 'resolve'>) =>
  new Promise<boolean>((resolve) => confirmStore.set({ ...request, resolve }))

export function errorMessage(error: unknown): string {
  const e = error as { name?: string; message?: string; inner?: { name?: string } }
  if (e?.name === 'QuotaExceededError' || e?.inner?.name === 'QuotaExceededError')
    return 'Penyimpanan perangkat penuh. Kosongkan ruang lalu coba lagi.'
  if (e?.name === 'VersionError')
    return 'Data ini dibuat oleh AruSaku yang lebih baru. Tutup semua tab AruSaku, lalu buka lagi agar versi terbarunya dimuat.'
  if (e?.name === 'ConstraintError') return 'Data ini sudah tersimpan.'
  // Our own messages are Indonesian; database and platform errors are not meant for readers.
  if ((e?.name === 'Error' || e?.name === 'RangeError') && e.message) return e.message
  return 'Terjadi kesalahan. Data tidak diubah; coba muat ulang aplikasi.'
}

/** Runs a write; success is only reported after it has committed. */
export async function attempt(work: () => Promise<unknown>, success?: string) {
  try {
    await work()
    if (success) toast(success)
    if (NATIVE && success) void getSettings().then(({ haptics }) => (haptics ? native.haptic() : undefined))
    return true
  } catch (error) {
    toast(errorMessage(error), { error: true })
    return false
  }
}

export const saveSettings = (patch: Partial<Settings>) => attempt(() => setSettings(patch))

/** `attempt` for create forms: a second submit while the first is still writing is ignored. */
export function useAttemptOnce() {
  const busy = useRef(false)
  return async (work: () => Promise<unknown>, success?: string) => {
    if (busy.current) return false
    busy.current = true
    try {
      return await attempt(work, success)
    } finally {
      busy.current = false
    }
  }
}
