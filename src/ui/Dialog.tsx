import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { dialogStore, toastStore } from './feedback'

/** Native modal dialog: focus trapping, Escape and the Android back gesture come for free. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const toast = toastStore.use()

  // Screen readers cannot hear the toast itself from in here. Only once it is clear that the dialog stays
  // open: most close on success, and the message would be read twice.
  const [status, setStatus] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setStatus(toast && !toast.error ? toast.message : ''), 500)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement as HTMLElement | null
    // An error still on screen belongs to whatever was open before.
    if (toastStore.get()?.error) toastStore.set(null)
    dialogStore.set(dialogStore.get() + 1)
    if (!dialog.open) dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      dialogStore.set(dialogStore.get() - 1)
      dialog.close()
      // The dialog is already detached here, so the browser cannot restore focus itself.
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <p role="status" className="sr-only">
        {status}
      </p>
      <div className="sticky top-0 z-10 bg-surface">
        <div className="flex items-center justify-between gap-2 py-2 pr-2 pl-4">
          <h2 id={heading} className="min-w-0 break-words">
            {title}
          </h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Tutup">
            <X size={20} aria-hidden />
          </button>
        </div>
        {toast?.error && (
          <p key={toast.id} role="alert" className="px-4 pb-2 text-sm font-semibold text-danger">
            {toast.message}
          </p>
        )}
      </div>
      <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  )
}
