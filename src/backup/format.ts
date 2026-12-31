/** The versioned JSON backup format, with integrity check and full validation on the way in. */
import type { Data } from '../db/data'
import { cleanPreferences } from '../db/settings'
import { OVERALL } from '../domain/planning'
import { TABLES, validateRecord } from '../domain/validate'
import { decryptEnvelope, encryptText, type Envelope } from './crypto'

const FORMAT_VERSION = 1
const SCHEMA_VERSION = 1
export const MAX_FILE_BYTES = 100 * 1024 * 1024
const MAX_RECORDS = 200_000
/** For what is set up by hand, such as wallets and goals. The app lists all of them, so more would stall it. */
const MAX_BY_HAND = 2_000
const GROWING: string[] = ['transactions', 'goalEntries', 'budgets']

class BackupError extends Error {}
export class PasswordRequired extends BackupError {
  constructor() {
    super('Backup ini dilindungi password')
  }
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function serializeBackup(data: Data, password?: string, now = new Date()): Promise<string> {
  const json = JSON.stringify({
    app: 'AruSaku',
    kind: 'backup',
    formatVersion: FORMAT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    checksum: await sha256(JSON.stringify(data)),
    data,
  })
  return password ? JSON.stringify(await encryptText(json, password)) : json
}

function parseJSON(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text)
    if (typeof value === 'object' && value !== null) return value as Record<string, unknown>
  } catch {
    // Reported below.
  }
  throw new BackupError('File bukan JSON yang valid')
}

export async function parseBackup(text: string, password?: string): Promise<Data> {
  if (text.length > MAX_FILE_BYTES) throw new BackupError('File terlalu besar')
  let file = parseJSON(text)
  if (file.app !== 'AruSaku') throw new BackupError('File ini bukan backup AruSaku')
  if (file.kind === 'encrypted-backup') {
    if (!password) throw new PasswordRequired()
    file = parseJSON(await decryptEnvelope(file as unknown as Envelope, password))
  }
  if (file.kind !== 'backup') throw new BackupError('Jenis file tidak dikenal')
  if (file.formatVersion !== FORMAT_VERSION || file.schemaVersion !== SCHEMA_VERSION)
    throw new BackupError('Versi backup tidak didukung. Perbarui AruSaku lalu coba lagi.')
  if (file.checksum !== (await sha256(JSON.stringify(file.data))))
    throw new BackupError('Pemeriksaan integritas gagal: isi backup berubah atau rusak')
  return validateData(file.data)
}

/** Validates every record and every reference between records. */
export function validateData(raw: unknown): Data {
  if (typeof raw !== 'object' || raw === null) throw new BackupError('Isi backup kosong')
  const source = raw as Record<string, unknown>
  const data = { settings: cleanPreferences(source.settings) } as Data

  for (const table of TABLES) {
    // Added in 1.1.0; older files do not have it.
    const rows = source[table] ?? (table === 'templates' ? [] : undefined)
    const most = GROWING.includes(table) ? MAX_RECORDS : MAX_BY_HAND
    if (!Array.isArray(rows) || rows.length > most) throw new BackupError(`Bagian ${table} rusak`)
    const ids = new Set<string>()
    data[table] = rows.map((row, index) => {
      try {
        const clean = validateRecord<{ id: string }>(table, row)
        if (ids.has(clean.id)) throw new Error('ID ganda')
        ids.add(clean.id)
        return clean
      } catch (error) {
        throw new BackupError(`Bagian ${table}, baris ${index + 1}: ${(error as Error).message}`)
      }
    }) as never
  }
  checkConsistency(data)
  return data
}

// Far beyond any real ledger, and low enough that every sum the app makes stays exact.
export const MAX_TOTAL = Number.MAX_SAFE_INTEGER / 4

/** Rules that span records; also applied to the result of a merge. */
export function checkConsistency(data: Data) {
  let total = 0
  for (const w of data.wallets) total += Math.abs(w.openingBalance)
  for (const r of [...data.transactions, ...data.goalEntries, ...data.budgets]) total += Math.abs(r.amount)
  if (total > MAX_TOTAL) throw new BackupError('Jumlah uang di file melebihi batas yang bisa dihitung')
  const keys = data.transactions.flatMap((t) => t.occurrenceKey ?? [])
  if (new Set(keys).size !== keys.length) throw new BackupError('Ada transaksi berulang yang tercatat ganda')
  const wallets = new Set(data.wallets.map((w) => w.id))
  const categories = new Map(data.categories.map((c) => [c.id, c.kind]))
  const goals = new Set(data.goals.map((g) => g.id))
  const fail = (what: string) => {
    throw new BackupError(`Referensi ${what} tidak ditemukan di backup`)
  }
  for (const t of [...data.transactions, ...data.recurring, ...data.templates]) {
    if (!wallets.has(t.walletId) || (t.toWalletId && !wallets.has(t.toWalletId))) fail('dompet')
    if (t.categoryId && categories.get(t.categoryId) !== t.type) fail('kategori')
  }
  if (data.goalEntries.some((e) => !goals.has(e.goalId))) fail('target tabungan')
  if (data.budgets.some((b) => b.categoryId !== OVERALL && !categories.has(b.categoryId))) fail('anggaran')
}
