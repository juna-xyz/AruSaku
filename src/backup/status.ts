import type { Settings } from '../db/settings'

const WEEK = 7 * 86_400_000

export type BackupStatus = 'fresh' | 'stale' | 'never'

export function backupStatus(s: Pick<Settings, 'lastBackupAt' | 'lastChangeAt'>, now = Date.now()) {
  if (!s.lastBackupAt) return 'never' satisfies BackupStatus
  // Made while the clock was ahead: there is no telling what came after it.
  if (s.lastBackupAt > now) return 'stale' satisfies BackupStatus
  return s.lastChangeAt > s.lastBackupAt && now - s.lastBackupAt > WEEK
    ? ('stale' satisfies BackupStatus)
    : ('fresh' satisfies BackupStatus)
}

/** A reminder at most every 7 days, and only while there are unsaved changes. */
export function shouldRemind(
  s: Pick<Settings, 'lastBackupAt' | 'lastChangeAt' | 'dataSince' | 'remindedAt'>,
  now = Date.now(),
) {
  if (s.lastChangeAt <= s.lastBackupAt) return false
  const last = Math.max(s.lastBackupAt || s.dataSince, s.remindedAt)
  return last > now || now - last > WEEK
}
