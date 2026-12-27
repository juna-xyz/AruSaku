import { Component, type ReactNode } from 'react'
import { saveFile } from '../export/files'
import { todayISO } from '../lib/date'

interface State {
  error: Error | null
  rescue?: string
}

/** Quota and version problems have an answer; anything else keeps its own message for a bug report. */
const advice = (error: Error) => {
  const text = `${error.name} ${error.message}`
  if (/quota/i.test(text)) return 'Penyimpanan perangkat penuh. Kosongkan ruang, lalu muat ulang.'
  if (/VersionError/.test(text))
    return 'Data ini dibuat oleh AruSaku yang lebih baru. Tutup semua tab AruSaku, lalu buka lagi.'
  return error.message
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
      const file = new Blob([await rescueBackup()], { type: 'application/json' })
      const saved = await saveFile(file, `arusaku-backup-${todayISO()}-darurat.json`)
      this.setState({ rescue: saved ? 'File backup dibuat. Simpan di tempat aman.' : '' })
    } catch {
      this.setState({ rescue: 'Data tidak bisa dibaca dari sini. Muat ulang, lalu coba lagi.' })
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
