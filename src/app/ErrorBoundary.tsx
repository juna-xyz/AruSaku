import { Component, type ReactNode } from 'react'
import { decryptEnvelope, type Envelope } from '../backup/crypto'
import { saveFile } from '../export/files'
import { checkPin } from '../features/lock/pin'
import { todayISO } from '../lib/date'
import { native } from '../native/bridge'
import { errorMessage } from '../ui/feedback'

interface State {
  error: Error | null
  rescue?: string
}

/** A full disk has an answer; anything else keeps its own message for a bug report. */
const advice = (error: Error) =>
  /quota/i.test(`${error.name} ${error.message}`)
    ? 'Penyimpanan perangkat penuh. Kosongkan ruang, lalu muat ulang.'
    : error.message

/** Saving everything to a file must not be a way around the lock. */
async function unlock(lock: 'device' | Envelope) {
  if (lock === 'device') return (await native.authenticate()).result !== 'cancelled'
  const pin = prompt('Masukkan PIN AruSaku')
  if (!pin) return false
  return checkPin(pin, lock).then(
    () => true,
    (error: Error) => {
      // Our own answer: a wrong PIN, or how long to wait.
      if (error.name === 'Error') throw error
      // Attempts are counted in the database, which may be the very thing that cannot be opened.
      return decryptEnvelope(lock, pin).then(
        () => true,
        () => false,
      )
    },
  )
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  rescue = async () => {
    this.setState({ rescue: 'Menyiapkan file…' })
    try {
      const { rescueBackup } = await import('../backup/rescue')
      const backup = await rescueBackup(unlock)
      if (!backup) return this.setState({ rescue: 'Kunci tidak terbuka, jadi tidak ada file yang dibuat.' })
      const file = new Blob([backup], { type: 'application/json' })
      const saved = await saveFile(file, `arusaku-backup-${todayISO()}-darurat.json`)
      this.setState({ rescue: saved ? 'File backup dibuat. Simpan di tempat aman.' : '' })
    } catch (error) {
      this.setState({ rescue: errorMessage(error) })
    }
  }

  render() {
    const { error, rescue } = this.state
    if (!error) return this.props.children
    return (
      <div role="alert" className="mx-auto max-w-md space-y-3 p-6">
        <h1>Ada yang tidak beres</h1>
        <p className="text-sm">
          AruSaku tidak bisa menampilkan halaman ini. Datamu tidak diubah. Jika kamu memakai mode privat atau
          memblokir penyimpanan situs, buka di jendela biasa.
        </p>
        <p className="text-sm break-words text-muted">{advice(error)}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            Muat ulang
          </button>
          <button type="button" className="btn" onClick={this.rescue}>
            Selamatkan data ke file
          </button>
        </div>
        <p className="text-sm font-semibold">{rescue}</p>
      </div>
    )
  }
}
