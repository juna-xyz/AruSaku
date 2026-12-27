/**
 * The app lock hides the screen; it does not encrypt the records (see SECURITY.md).
 * On Android the phone's own biometrics or screen lock decide. On the web it is a PIN (pin.ts).
 */
import { useEffect } from 'react'
import { createStore } from '../../ui/store'

/** `start`: opened just now, so nothing has been shown yet. Only matters while a lock is set. */
export const lockStore = createStore<'start' | 'locked' | 'open'>('start')

/** Locks after `minutes` without activity, or as soon as the app is left when that is 0. */
export function useAutoLock(enabled: boolean, minutes: number) {
  useEffect(() => {
    if (!enabled) return
    let active = Date.now()
    // Wall-clock time: a sleeping laptop or phone counts as inactive.
    const check = () => {
      if (minutes && Date.now() - active >= minutes * 60_000) lockStore.set('locked')
    }
    const touch = () => {
      check()
      active = Date.now()
    }
    const leave = () => {
      if (document.hidden && !minutes) lockStore.set('locked')
      else check()
      // Blank while away, so coming back never flashes the records before the lock appears.
      document.documentElement.toggleAttribute('data-away', document.hidden)
    }
    const timer = window.setInterval(check, 10_000)
    const events = ['pointerdown', 'keydown', 'scroll'] as const
    for (const event of events) window.addEventListener(event, touch, { capture: true, passive: true })
    document.addEventListener('visibilitychange', leave)
    return () => {
      window.clearInterval(timer)
      for (const event of events) window.removeEventListener(event, touch, { capture: true })
      document.removeEventListener('visibilitychange', leave)
      document.documentElement.removeAttribute('data-away')
    }
  }, [enabled, minutes])
}
