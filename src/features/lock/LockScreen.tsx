import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSettings } from '../../db/hooks'
import { setSettings } from '../../db/settings'
import { NATIVE } from '../../lib/platform'
import { native } from '../../native/bridge'
import { errorMessage, toast } from '../../ui/feedback'
import { PinField } from './PinField'
import { lockStore } from './lock'
import { checkPin } from './pin'

const PHONE_ERROR = 'Ponsel tidak bisa memeriksa kunci. Coba lagi.'

/** Covers everything, including dialogs that were open. What was being typed stays underneath. */
export default function LockScreen() {
  const { lock } = useSettings()
  const ref = useRef<HTMLDialogElement>(null)
  const [pin, setPinText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const askPhone = useCallback(async () => {
    const { result } = await native.authenticate()
    if (result === 'unavailable') {
      // Removing the phone's screen lock needs that lock's own PIN, so this is still the owner.
      await setSettings({ lock: false })
      toast('Kunci layar ponsel tidak aktif lagi, jadi kunci AruSaku dimatikan.')
    }
    if (result !== 'cancelled') lockStore.set('open')
  }, [])

  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    const focus = () => dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    focus()
    // Work that was still running may open a dialog of its own. It stays hidden, but the browser
    // would hand it all input, so the lock goes back on top.
    const onTop = new MutationObserver((changes) => {
      if (
        !changes.some(({ target }) => target instanceof HTMLDialogElement && target !== dialog && target.open)
      )
        return
      dialog.close()
      dialog.showModal()
      focus()
    })
    onTop.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] })
    return () => {
      onTop.disconnect()
      dialog.close()
    }
  }, [])

  useEffect(() => {
    if (!NATIVE) return
    // Locking happens while leaving; the phone can only ask once the app is back in front. Once,
    // because its own PIN screen also hides the app, and cancelling must not ask again.
    const ask = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', ask)
      askPhone().catch(() => setError(PHONE_ERROR))
    }
    document.addEventListener('visibilitychange', ask)
    ask()
    return () => document.removeEventListener('visibilitychange', ask)
  }, [askPhone])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !lock || lock === 'device') return
    setBusy(true)
    setError('')
    try {
      await checkPin(pin, lock)
      lockStore.set('open')
    } catch (cause) {
      setPinText('')
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={ref}
      data-lock
      aria-labelledby="lock-title"
      className="m-0 size-full max-h-none max-w-none bg-bg text-ink"
      onCancel={(event) => event.preventDefault()}
      onKeyDown={(event) => event.key === 'Escape' && event.preventDefault()}
      // Browsers may still close a dialog on a second Escape.
      onClose={({ currentTarget: dialog }) => dialog.isConnected && !dialog.open && dialog.showModal()}
    >
      <div className="mx-auto flex min-h-full max-w-xs flex-col justify-center gap-4 px-4 py-10">
        <img src="/favicon.svg" alt="" width="56" height="56" />
        <h1 id="lock-title">AruSaku terkunci</h1>
        {NATIVE ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => askPhone().catch(() => setError(PHONE_ERROR))}
          >
            Buka kunci
          </button>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <PinField label="PIN" value={pin} onChange={setPinText} first />
            <button type="submit" className="btn btn-primary w-full" disabled={busy || pin.length < 6}>
              {busy ? 'Memeriksa…' : 'Buka kunci'}
            </button>
            <details className="text-sm text-muted">
              <summary className="flex min-h-11 items-center">Lupa PIN?</summary>
              <p>
                PIN tidak bisa dipulihkan. Hapus data situs AruSaku di pengaturan browser, lalu pulihkan
                catatanmu dari file backup.
              </p>
            </details>
          </form>
        )}
        <p role="alert" className="min-h-5 text-sm font-semibold text-danger">
          {error}
        </p>
      </div>
    </dialog>
  )
}
