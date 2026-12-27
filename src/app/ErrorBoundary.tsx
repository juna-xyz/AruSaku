import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="mx-auto max-w-md space-y-3 p-6">
        <h1>Ada yang tidak beres</h1>
        <p className="text-sm">
          AruSaku tidak bisa menampilkan halaman ini. Datamu tidak diubah. Jika kamu memakai mode privat atau
          memblokir penyimpanan situs, buka di jendela biasa.
        </p>
        <p className="text-xs break-words text-muted">{this.state.error.message}</p>
        <div className="flex gap-2">
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            Muat ulang
          </button>
          <a className="btn" href="/backup">
            Buka Backup
          </a>
        </div>
      </div>
    )
  }
}
