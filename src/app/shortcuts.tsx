import { Fragment, useEffect, useState } from 'react'
import { useSettings } from '../db/hooks'
import { openTxForm } from '../features/transactions/form-store'
import { Toggle } from '../ui/bits'
import { Dialog } from '../ui/Dialog'
import { saveSettings } from '../ui/feedback'
import { navigate } from './router'

/** Second key of a "g" sequence. */
const PAGES: Record<string, [path: string, name: string]> = {
  b: ['/', 'Beranda'],
  t: ['/transaksi', 'Transaksi'],
  l: ['/laporan', 'Laporan'],
  a: ['/anggaran', 'Anggaran'],
  d: ['/dompet', 'Dompet'],
}

const LIST: [keys: string[], action: string][] = [
  [['n'], 'Transaksi baru'],
  [['/'], 'Cari transaksi'],
  ...Object.entries(PAGES).map(([key, [, name]]): [string[], string] => [['g', key], `Buka ${name}`]),
  [['?'], 'Tampilkan daftar ini'],
]

// Radios and checkboxes take no text, so a tapped chart or switch does not swallow the shortcuts.
const TYPING =
  'input:not([type="radio"], [type="checkbox"]), select, textarea, [contenteditable]:not([contenteditable="false"])'

/** The page may still be loading, and the shell focuses <main> right after a route change. */
function focusSearch(frames = 300) {
  requestAnimationFrame(() => {
    const input = document.querySelector<HTMLInputElement>('input[aria-label="Cari transaksi"]')
    if (input) input.focus()
    else if (frames) focusSearch(frames - 1)
  })
}

export function Shortcuts() {
  const { shortcuts } = useSettings()
  const [help, setHelp] = useState(false)

  useEffect(() => {
    if (!shortcuts) return
    let goAt = -Infinity
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if ((event.target as Element).closest?.(TYPING) || document.querySelector('dialog[open]')) return
      // Letters work with Caps Lock on; Shift+letter is left alone.
      const key = event.shiftKey ? event.key : event.key.toLowerCase()
      const page = event.timeStamp - goAt < 1500 ? PAGES[key] : undefined
      goAt = -Infinity
      if (page) navigate(page[0])
      else if (key === 'g') goAt = event.timeStamp
      else if (key === 'n') openTxForm()
      else if (key === '?') setHelp(true)
      else if (key === '/') {
        if (location.pathname !== '/transaksi') navigate('/transaksi')
        focusSearch()
      } else return
      // Otherwise the key is typed into whatever just took focus.
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shortcuts])

  if (!help) return null
  return (
    <Dialog title="Pintasan keyboard" onClose={() => setHelp(false)}>
      <dl className="rows">
        {LIST.map(([keys, action]) => (
          <div key={action} className="flex min-h-11 items-center justify-between gap-3 text-sm">
            <dt>{action}</dt>
            <dd className="flex items-center gap-1.5">
              {keys.map((key, i) => (
                <Fragment key={key}>
                  {i > 0 && <span className="text-xs text-muted">lalu</span>}
                  <kbd className="min-w-7 rounded-md border border-line bg-sunken px-1.5 py-0.5 text-center font-sans font-bold">
                    {key}
                  </kbd>
                </Fragment>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      {/* Also here: Pengaturan only lists it where there is a mouse, but a tablet may have a keyboard. */}
      <Toggle
        label="Pintasan keyboard"
        checked={shortcuts}
        onChange={(value) => saveSettings({ shortcuts: value })}
      />
    </Dialog>
  )
}
