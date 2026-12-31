/** Service worker registration, update prompt, and the install prompt. */
import { registerSW } from 'virtual:pwa-register'
import { toast, toastStore } from '../ui/feedback'
import { createStore } from '../ui/store'

export interface InstallPrompt extends Event {
  prompt: () => Promise<void>
}

export const installStore = createStore<InstallPrompt | null>(null)
/** Set when a new version is waiting; calling it activates the version and reloads. */
export const updateStore = createStore<(() => void) | null>(null)

export function setupPwa() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    installStore.set(event as InstallPrompt)
  })
  window.addEventListener('appinstalled', () => installStore.set(null))

  let accepted = false
  const update = registerSW({
    onNeedRefresh: () =>
      updateStore.set(() => {
        accepted = true
        void update(true)
        // A page that loaded without a service worker gets no word that the new one has taken over.
        if (!navigator.serviceWorker.controller) location.reload()
      }),
    onNeedReload: () => (accepted ? location.reload() : updateStore.set(() => location.reload())),
    // Never cover a dialog (e.g. onboarding) or the answer to something the user just did.
    onOfflineReady: () => {
      if (!toastStore.get() && !document.querySelector('dialog[open]')) toast('AruSaku siap dipakai offline')
    },
    onRegisteredSW: (_url, registration) => {
      // Check on return to the app instead of polling.
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && navigator.onLine) void registration?.update().catch(() => {})
      })
    },
  })
}
