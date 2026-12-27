import { toCSV } from './csv'
import type { ReportData } from './report'

export type ExportKind = 'pdf' | 'xlsx' | 'csv'

export function runExport(kind: ExportKind, report: ReportData): Promise<Blob> {
  if (kind === 'csv')
    return Promise.resolve(new Blob([toCSV(report)], { type: 'text/csv;charset=utf-8' }))
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    const fail = () => {
      worker.terminate()
      reject(new Error('Ekspor gagal. Jika sedang offline, buka AruSaku sekali saat online lalu coba lagi.'))
    }
    worker.onerror = fail
    worker.onmessage = (event: MessageEvent<{ blob?: Blob }>) => {
      if (!event.data.blob) return fail()
      worker.terminate()
      resolve(event.data.blob)
    }
    worker.postMessage({ kind, report })
  })
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
