import { useState, type FormEvent } from 'react'
import { useCategories, useWallets } from '../../db/hooks'
import { updateRecurring } from '../../db/ops'
import type { Recurring } from '../../domain/types'
import { AmountInput, Field } from '../../ui/bits'
import { Dialog } from '../../ui/Dialog'
import { attempt } from '../../ui/feedback'

/** Edits what future occurrences will contain. Frequency and start date stay, so none is repeated. */
export function RecurringForm({ rule, onClose }: { rule: Recurring; onClose: () => void }) {
  const wallets = useWallets()
  const categories = useCategories()
  const [amount, setAmount] = useState(rule.amount)
  const [walletId, setWalletId] = useState(rule.walletId)
  const [toWalletId, setToWalletId] = useState(rule.toWalletId)
  const [categoryId, setCategoryId] = useState(rule.categoryId)
  const [note, setNote] = useState(rule.note)
  const [endDate, setEndDate] = useState(rule.endDate ?? '')

  if (!wallets || !categories) return null

  async function submit(event: FormEvent) {
    event.preventDefault()
    const changes = { amount, walletId, toWalletId, categoryId, note, endDate: endDate || undefined }
    if (await attempt(() => updateRecurring(rule.id, changes), 'Jadwal diperbarui')) onClose()
  }

  const walletSelect = (label: string, value: string, onChange: (id: string) => void) => (
    <Field label={label}>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {wallets
          .filter((w) => !w.archived || w.id === value)
          .map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
              {w.archived ? ' (diarsipkan)' : ''}
            </option>
          ))}
      </select>
    </Field>
  )

  return (
    <Dialog title="Ubah jadwal" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <p className="text-sm text-muted">Transaksi yang sudah tercatat tidak ikut berubah.</p>
        <AmountInput value={amount} onChange={setAmount} />
        {rule.type !== 'transfer' && (
          <Field label="Kategori">
            <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories
                .filter((c) => c.kind === rule.type && (!c.archived || c.id === categoryId))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </Field>
        )}
        {walletSelect(rule.type === 'transfer' ? 'Dari dompet' : 'Dompet', walletId, setWalletId)}
        {rule.type === 'transfer' && walletSelect('Ke dompet', toWalletId!, setToWalletId)}
        <Field label="Catatan (opsional)">
          <input className="input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Field label="Berakhir (opsional)">
          <input type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        <button type="submit" className="btn btn-primary w-full" disabled={!amount}>
          Simpan jadwal
        </button>
      </form>
    </Dialog>
  )
}
