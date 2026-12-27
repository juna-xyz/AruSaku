import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Dialog } from './Dialog'
import { confirmStore, toastStore, type ConfirmRequest } from './feedback'

function Confirm({ request }: { request: ConfirmRequest }) {
  const [typed, setTyped] = useState('')
  const close = (ok: boolean) => {
    confirmStore.set(null)
    request.resolve(ok)
  }
  const locked = !!request.requireText && typed.trim().toUpperCase() !== request.requireText
  return (
    <Dialog title={request.title} onClose={() => close(false)}>
      <p className="text-muted whitespace-pre-line">{request.body}</p>
      {request.requireText && (
        <label className="mt-3 block">
          <span className="label">Ketik {request.requireText} untuk melanjutkan</span>
          <input
            className="input"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
          />
        </label>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" className="btn" onClick={() => close(false)}>
          Batal
        </button>
        <button
          type="button"
          className={`btn ${request.danger ? 'btn-danger' : 'btn-primary'}`}
          disabled={locked}
          onClick={() => close(true)}
        >
          {request.confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}

/** A modal makes everything outside it inert (and, without popover, covers it): errors go inside. */
function Host({ error, children }: { error?: boolean; children: ReactNode }) {
  // With stacked dialogs the last one is on top.
  const modal = error && [...document.querySelectorAll('dialog[open]')].at(-1)
  const region = <div role={modal ? 'alert' : 'status'}>{children}</div>
  return modal ? createPortal(region, modal) : region
}

export function Overlays() {
  const request = confirmStore.use()
  const toast = toastStore.use()
  return (
    <>
      {request && <Confirm key={request.title} request={request} />}
      {/* The live region stays mounted so screen readers announce what appears inside it. */}
      <Host error={toast?.error}>
        {toast && (
          // `popover` puts the toast in the top layer; older browsers just render it in place.
          <div
            key={toast.id}
            ref={(node) => {
              if (node && 'showPopover' in node && !node.matches(':popover-open')) node.showPopover()
            }}
            popover="manual"
            className="rise toast"
          >
            <span className={toast.error ? 'font-semibold text-danger' : ''}>{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                className="btn btn-ghost shrink-0 text-primary"
                onClick={() => {
                  toastStore.set(null)
                  toast.action!.run()
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </Host>
    </>
  )
}
