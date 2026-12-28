import { backupStatus, type BackupStatus } from '../../backup/status'
import { useSettings } from '../../db/hooks'
import { formatDate, toISO } from '../../lib/date'
import { Link } from '../../app/router'

export const LOOK: Record<BackupStatus, { dot: string; text: string }> = {
  fresh: { dot: 'bg-primary', text: 'Backup terbaru' },
  stale: { dot: 'bg-amber', text: 'Backup sudah lama' },
  never: { dot: 'bg-danger', text: 'Belum pernah backup' },
}

export function BackupStatusLine() {
  const settings = useSettings()
  const status = backupStatus(settings)
  return (
    <Link to="/backup" className="flex min-h-11 items-center gap-2 text-sm">
      <span className={`size-2.5 shrink-0 rounded-full ${LOOK[status].dot}`} aria-hidden />
      <span className="font-semibold">{LOOK[status].text}</span>
      {settings.lastBackupAt > 0 && (
        <span className="text-muted">· {formatDate(toISO(new Date(settings.lastBackupAt)))}</span>
      )}
    </Link>
  )
}
