import { Star } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useAll, useBalances, useCategories, useLedger, useSettings, useWallets } from '../../db/hooks'
import { addTransaction, runRecurring, undoAdd, updateTransaction, type TxInput } from '../../db/ops'
import type { Frequency, Template, Transaction, TxFields, TxType } from '../../domain/types'
import { nowTime, todayISO } from '../../lib/date'
import { formatIDR } from '../../lib/money'
import { AmountInput, Field, Segmented } from '../../ui/bits'
import { Dialog } from '../../ui/Dialog'
import { attempt, errorMessage, haptic, toast } from '../../ui/feedback'
import { KeyIcon } from '../../ui/icons'
import { budgetAlert } from '../budgets/alert'
import type { TxFormRequest } from './form-store'

const TYPES = [
  ['expense', 'Pengeluaran'],
  ['income', 'Pemasukan'],
  ['transfer', 'Transfer'],
] as const
export const FREQUENCY_LABEL: Record<Frequency, string> = {
  daily: 'Setiap hari',
  weekly: 'Setiap minggu',
  monthly: 'Setiap bulan',
  yearly: 'Setiap tahun',
}

/** How much an existing transaction currently changes a wallet. */
const effect = (tx: Transaction | undefined, walletId: string) => {
  if (!tx || tx.deletedAt) return 0
  if (tx.walletId === walletId) return tx.type === 'income' ? tx.amount : -tx.amount
  return tx.toWalletId === walletId ? tx.amount : 0
}

export default function TransactionForm({
  request,
  onClose,
}: {
  request: TxFormRequest
  onClose: () => void
}) {
  const settings = useSettings()
  const wallets = useWallets()
  const categories = useCategories()
  const balances = useBalances()
  const ledger = useLedger()
  const templates = useAll<Template>('templates')
  /** How often each category was used in the latest months, enough of them to be telling. */
  const usage = useMemo(() => {
    const counts = new Map<string, number>()
    let seen = 0
    for (const month of [...(ledger?.keys() ?? [])].sort().reverse()) {
      if (seen >= 300) break
      for (const { categoryId, count } of ledger!.get(month)!.flows) {
        counts.set(categoryId!, (counts.get(categoryId!) ?? 0) + count)
        seen += count
      }
    }
    return counts
  }, [ledger])

  const start = request.mode === 'new' ? request : undefined
  const source = request.mode === 'new' ? undefined : request.tx
  const editing = request.mode === 'edit' ? request.tx : undefined
  // One id per opened form, so a double submit cannot create two records.
  const [formId] = useState(() => crypto.randomUUID())
  const [type, setType] = useState<TxType>(source?.type ?? start?.type ?? 'expense')
  const [amount, setAmount] = useState(source?.amount ?? 0)
  const [walletId, setWalletId] = useState(source?.walletId ?? start?.walletId ?? '')
  const [toWalletId, setToWalletId] = useState(source?.toWalletId ?? '')
  const [categoryId, setCategoryId] = useState(source?.categoryId ?? '')
  const [date, setDate] = useState(editing?.date ?? todayISO())
  const [time, setTime] = useState(editing?.time ?? nowTime())
  const [note, setNote] = useState(source?.note ?? '')
  const [repeat, setRepeat] = useState<Frequency | ''>('')
  const [error, setError] = useState('')
  const saving = useRef(false)

  if (!wallets || !categories || !ledger || !templates) return null

  const choices = wallets.filter(
    (w) => !w.archived || w.id === editing?.walletId || w.id === editing?.toWalletId,
  )
  const wallet =
    choices.find((w) => w.id === walletId) ??
    choices.find((w) => w.id === settings.lastWalletId) ??
    choices[0]!
  const target =
    choices.find((w) => w.id === toWalletId && w.id !== wallet.id) ?? choices.find((w) => w.id !== wallet.id)
  const options = categories
    .filter((c) => c.kind === type && (!c.archived || c.id === editing?.categoryId))
    .sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0))
  const lastUsed = type === 'income' ? settings.lastIncomeCategoryId : settings.lastExpenseCategoryId
  const category =
    options.find((c) => c.id === categoryId) ?? options.find((c) => c.id === lastUsed) ?? options[0]

  const after = (balances?.get(wallet.id) ?? 0) - effect(editing, wallet.id) - amount
  const insufficient = type !== 'income' && amount > 0 && after < 0

  /** A copy or favourite of something archived records elsewhere, and says so. */
  const replaced =
    !!source &&
    !editing &&
    (wallets.some((w) => w.archived && (w.id === source.walletId || w.id === source.toWalletId)) ||
      categories.some((c) => c.archived && c.id === source.categoryId))

  // One that points at an archived wallet or category would quietly fall back to another.
  const usable = templates.filter(
    (t) =>
      [t.walletId, t.toWalletId].every((id) => !id || wallets.some((w) => w.id === id && !w.archived)) &&
      (!t.categoryId || categories.some((c) => c.id === t.categoryId && !c.archived)),
  )
  const prefill = (t: TxFields) => {
    setType(t.type)
    setAmount(t.amount)
    setWalletId(t.walletId)
    setToWalletId(t.toWalletId ?? '')
    setCategoryId(t.categoryId ?? '')
    setNote(t.note)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving.current) return
    if (!amount) return setError('Isi nominal terlebih dahulu')
    if (type === 'transfer' && !target) return setError('Transfer butuh minimal dua dompet')
    saving.current = true
    setError('')
    const input: TxInput = {
      type,
      amount,
      walletId: wallet.id,
      toWalletId: type === 'transfer' ? target?.id : undefined,
      categoryId: type === 'transfer' ? undefined : category?.id,
      note: note.trim(),
      date,
      time,
    }
    try {
      if (editing) {
        await updateTransaction(editing.id, input, editing.updatedAt)
        onClose()
        haptic()
        toast('Perubahan disimpan')
        return
      }
      const id = await addTransaction({ ...input, id: formId }, repeat ? { frequency: repeat } : undefined)
      // Close as soon as the commit succeeds; what follows must not delay the user.
      onClose()
      haptic()
      const label = TYPES.find(([key]) => key === type)![1]
      const value = settings.hideBalance ? '' : ` ${formatIDR(amount)}`
      const action = { label: 'Urungkan', run: () => attempt(() => undoAdd(id), 'Transaksi dibatalkan') }
      toast(`${label}${value} disimpan.`, { action })
      await attempt(async () => {
        if (repeat) await runRecurring()
        const alert = type === 'expense' ? await budgetAlert(input.categoryId!, date, amount) : ''
        if (alert) toast(`${label}${value} disimpan.${alert}`, { action })
      })
    } catch (cause) {
      saving.current = false
      setError(errorMessage(cause))
    }
  }

  const walletPicker = (
    label: string,
    selected: string,
    onSelect: (id: string) => void,
    exclude?: string,
  ) => (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {choices
          .filter((w) => w.id !== exclude)
          .map((w) => (
            <label key={w.id} className="chip max-w-full">
              <input
                type="radio"
                name={label}
                className="sr-only"
                checked={selected === w.id}
                onChange={() => onSelect(w.id)}
              />
              <span className="truncate">{w.name}</span>
            </label>
          ))}
      </div>
    </fieldset>
  )

  return (
    <Dialog title={editing ? 'Ubah transaksi' : 'Tambah transaksi'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3" noValidate>
        {!editing && usable.length > 0 && (
          <div role="group" aria-label="Isi dari favorit" className="-mx-4 flex gap-1.5 overflow-x-auto px-4">
            {usable.map((t) => (
              <button key={t.id} type="button" className="chip shrink-0" onClick={() => prefill(t)}>
                <Star size={15} className="text-primary" aria-hidden />
                <span className="max-w-40 truncate">{t.name}</span>
              </button>
            ))}
          </div>
        )}
        {replaced && (
          <p className="text-sm font-semibold text-amber">
            Dompet atau kategori aslinya sudah diarsipkan. Periksa penggantinya di bawah.
          </p>
        )}
        <Segmented label="Jenis transaksi" options={TYPES} value={type} onChange={setType} />
        <AmountInput value={amount} onChange={setAmount} large />

        {type !== 'transfer' && (
          <fieldset>
            <legend className="label">Kategori</legend>
            {/* Four a row, fewer when the phone's own text size asks for it: `ch` follows that, `rem` does not. */}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(max(calc(25%-0.3125rem),8ch),1fr))] gap-1.5 text-xs font-semibold">
              {options.map((c) => (
                <label key={c.id} className="chip min-w-0 flex-col justify-center !gap-1 !px-0.5 py-1.5">
                  <input
                    type="radio"
                    name="category"
                    className="sr-only"
                    checked={category?.id === c.id}
                    onChange={() => setCategoryId(c.id)}
                  />
                  <KeyIcon name={c.icon} size={18} />
                  <span className="w-full truncate text-center text-xs">{c.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {walletPicker(type === 'transfer' ? 'Dari dompet' : 'Dompet', wallet.id, setWalletId)}
        {type === 'transfer' &&
          (target ? (
            walletPicker('Ke dompet', target.id, setToWalletId, wallet.id)
          ) : (
            <p className="text-sm text-muted">Buat dompet kedua di menu Dompet untuk melakukan transfer.</p>
          ))}

        <div className="flex flex-wrap gap-2">
          <div className="min-w-[14ch] grow-3 basis-0">
            <Field label="Tanggal">
              <input
                type="date"
                className="input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </Field>
          </div>
          <div className="min-w-[9.5ch] grow-2 basis-0">
            <Field label="Jam">
              <input
                type="time"
                className="input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
            </Field>
          </div>
        </div>
        <Field label="Catatan (opsional)">
          <input className="input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {!editing && (
          <Field label="Ulangi">
            <select
              className="input"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as Frequency | '')}
            >
              <option value="">Tidak berulang</option>
              {Object.entries(FREQUENCY_LABEL).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        )}

        {/* Reaches to the edge itself, so the system's navigation bar never covers the button. */}
        <div className="sticky bottom-0 -mx-4 -mb-[max(1rem,env(safe-area-inset-bottom))] bg-surface px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div aria-live="polite">
            {insufficient && (
              <p className="mb-2 text-sm font-semibold text-amber">
                Saldo {wallet.name} tidak cukup
                {settings.hideBalance ? '.' : ` dan akan menjadi −${formatIDR(-after)}.`}
              </p>
            )}
            {error && <p className="mb-2 text-sm font-semibold text-danger">{error}</p>}
          </div>
          <button type="submit" className="btn btn-primary w-full">
            {insufficient ? 'Tetap simpan' : 'Simpan'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
