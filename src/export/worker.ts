/** Heavy formats are generated off the main thread; each library loads only when first used. */
import type { ReportData } from './report'

self.onmessage = async (event: MessageEvent<{ kind: 'pdf' | 'xlsx'; report: ReportData }>) => {
  const { kind, report } = event.data
  try {
    const blob =
      kind === 'pdf'
        ? await (await import('./pdf')).toPdf(report)
        : await (await import('./xlsx')).toXlsx(report)
    self.postMessage({ blob })
  } catch (error) {
    self.postMessage({ error: String(error) })
  }
}
