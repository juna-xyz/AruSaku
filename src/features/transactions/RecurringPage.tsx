import { useState } from 'react'
import { useAll, useLookup } from '../../db/hooks'
import { deleteRecurring, runRecurring, setRecurringActive } from '../../db/ops'
import { occurrenceDate } from '../../domain/planning'
import type { Recurring } from '../../domain/types'
import { formatDate } from '../../lib/date'
import { Empty, Money, PageHeader } from '../../ui/bits'
import { attempt, confirm } from '../../ui/feedback'
import { openTxForm } from './form-store'
import { RecurringForm } from './RecurringForm'
import { FREQUENCY_LABEL } from './TransactionForm'

export default function RecurringPage() {
  const rules = useAll<Recurring>('recurring')
  const { wallets, categories } = useLookup()
  const [editing, setEditing] = useState<Recurring | null>(null)

  const status = (rule: Recurring) => {
    const next = occurrenceDate(rule, rule.nextIndex)
    if (rule.endDate && next > rule.endDate) return 'selesai'
    return rule.active ? `berikutnya ${formatDate(next)}` : 'dijeda'
  }
  const toggle = async (rule: Recurring) => {
    await attempt(
      async () => {
        await setRecurringActive(rule.id, !rule.active)
        await runRecurring()
      },
      rule.active ? 'Jadwal dijeda' : 'Jadwal dilanjutkan',
    )
  }
  const remove = async (rule: Recurring) => {
    const ok = await confirm({
      title: 'Hapus jadwal?',
      body: 'Transaksi yang sudah tercatat tetap ada. Hanya pengulangan berikutnya yang dihentikan.',
      confirmLabel: 'Hapus jadwal',
      danger: true,
    })
    if (ok) await attempt(() => deleteRecurring(rule.id), 'Jadwal dihapus')
  }

  return (
    <>
      <PageHeader title="Transaksi berulang" back="/lainnya" />
      <p className="mb-2 text-sm text-muted">
        Jadwal dicatat saat AruSaku dibuka, termasuk yang terlewat. Tidak ada proses di latar belakang.
      </p>
      {rules?.length === 0 && (
        <Empty
          title="Belum ada jadwal"
          body="Saat menambah transaksi, pilih “Ulangi” untuk tagihan, gaji, atau uang saku rutin."
        >
          <button type="button" className="btn btn-primary" onClick={() => openTxForm()}>
            Tambah transaksi
          </button>
        </Empty>
      )}
      <ul className="rows">
        {rules?.map((rule) => (
          <li key={rule.id} className="flex flex-wrap items-center gap-2 py-3">
            <div className="min-w-0 flex-1 basis-48">
              <p className="truncate font-semibold">
                {categories.get(rule.categoryId ?? '')?.name ??
                  `Transfer ke ${wallets.get(rule.toWalletId ?? '')?.name ?? 'dompet'}`}
                {rule.note && ` · ${rule.note}`}
              </p>
              <p className="text-sm text-muted">
                {FREQUENCY_LABEL[rule.frequency]} · {wallets.get(rule.walletId)?.name} · {status(rule)}
              </p>
            </div>
            <Money value={rule.amount} />
            <button type="button" className="btn" onClick={() => setEditing(rule)}>
              Ubah
            </button>
            <button type="button" className="btn" onClick={() => toggle(rule)}>
              {rule.active ? 'Jeda' : 'Lanjutkan'}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => remove(rule)}>
              Hapus
            </button>
          </li>
        ))}
      </ul>
      {editing && <RecurringForm rule={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
