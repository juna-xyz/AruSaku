import { ArrowRightLeft, Copy, Pencil, Star, Trash2 } from 'lucide-react'
import { navigate } from '../../app/router'
import { useLookup } from '../../db/hooks'
import { deleteTransaction, restoreTransaction, saveTemplate } from '../../db/ops'
import { sum } from '../../lib/money'
import type { Transaction, TxFields } from '../../domain/types'
import { formatDate } from '../../lib/date'
import { Money } from '../../ui/bits'
import { Dialog } from '../../ui/Dialog'
import { attempt, toast } from '../../ui/feedback'
import { Badge } from '../../ui/icons'
import { actionStore, openTxForm } from './form-store'

export function useDescribe() {
  const { wallets, categories } = useLookup()
  return (t: TxFields) => {
    const category = categories.get(t.categoryId ?? '')
    const wallet = wallets.get(t.walletId)?.name ?? 'Dompet'
    const to = wallets.get(t.toWalletId ?? '')?.name
    return {
      title: t.type === 'transfer' ? `Transfer ke ${to ?? 'dompet'}` : (category?.name ?? 'Tanpa kategori'),
      detail: [t.note, wallet].filter(Boolean).join(' · '),
      category,
      wallet,
    }
  }
}

export function Amount({ tx }: { tx: TxFields }) {
  if (tx.type === 'transfer') return <Money value={tx.amount} className="text-muted" />
  return (
    <Money
      value={tx.type === 'income' ? tx.amount : -tx.amount}
      sign
      className={tx.type === 'income' ? 'text-primary' : ''}
    />
  )
}

export function TransactionRow({ tx, showDate }: { tx: Transaction; showDate?: boolean }) {
  const describe = useDescribe()
  const { title, detail, category } = describe(tx)
  return (
    <li>
      <button type="button" className="row" onClick={() => actionStore.set(tx)}>
        {category ? (
          <Badge icon={category.icon} color={category.color} />
        ) : (
          <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-sunken">
            <ArrowRightLeft size={19} aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block truncate text-sm text-muted">
            {showDate ? `${formatDate(tx.date, 'short')} · ` : ''}
            {detail}
          </span>
        </span>
        <Amount tx={tx} />
      </button>
    </li>
  )
}

/** Rows grouped by day with each day's net, like a ledger. `cut` is a day of which more rows follow. */
export function GroupedTransactions({ rows, cut }: { rows: Transaction[]; cut?: string }) {
  const days = new Map<string, Transaction[]>()
  for (const t of rows) {
    const day = days.get(t.date)
    if (day) day.push(t)
    else days.set(t.date, [t])
  }
  return (
    <div className="space-y-4">
      {[...days].map(([date, items]) => (
        <section key={date}>
          <div className="flex flex-wrap justify-between gap-x-2 border-b border-line pb-1 text-sm text-muted">
            <h2 className="!text-sm">{formatDate(date, 'long')}</h2>
            {date !== cut && (
              <Money
                sign
                value={sum(
                  items.map((t) => (t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0)),
                )}
                className="!font-semibold"
              />
            )}
          </div>
          <ul className="rows">
            {items.map((t) => (
              <TransactionRow key={t.id} tx={t} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export function TransactionActions() {
  const tx = actionStore.use()
  const describe = useDescribe()
  if (!tx) return null
  const { title, wallet } = describe(tx)
  const close = () => actionStore.set(null)
  const open = (mode: 'edit' | 'copy') => {
    close()
    openTxForm({ mode, tx })
  }
  const favourite = async () => {
    close()
    const name = (tx.note || title).trim().slice(0, 60)
    if (await attempt(() => saveTemplate({ ...tx, name })))
      toast('Ditambahkan ke Favorit', { action: { label: 'Lihat', run: () => navigate('/favorit') } })
  }
  const remove = async () => {
    close()
    if (await attempt(() => deleteTransaction(tx.id)))
      toast('Dipindahkan ke Sampah', {
        action: { label: 'Urungkan', run: () => attempt(() => restoreTransaction(tx.id), 'Dikembalikan') },
      })
  }
  return (
    <Dialog title={title} onClose={close}>
      <dl className="rows text-sm">
        {[
          ['Nominal', <Amount key="a" tx={tx} />],
          ['Tanggal', `${formatDate(tx.date, 'long')}, ${tx.time}`],
          ['Dompet', wallet],
          ['Catatan', tx.note || '-'],
          ...(tx.recurringId ? [['Jadwal', 'Dibuat dari transaksi berulang']] : []),
        ].map(([label, value]) => (
          <div key={label as string} className="flex justify-between gap-4 py-2">
            <dt className="text-muted">{label}</dt>
            <dd className="min-w-0 text-right break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 pair">
        <button type="button" className="btn btn-primary" onClick={() => open('edit')}>
          <Pencil size={16} aria-hidden /> Ubah
        </button>
        <button type="button" className="btn" onClick={() => open('copy')}>
          <Copy size={16} aria-hidden /> Duplikat
        </button>
        <button type="button" className="btn" onClick={favourite}>
          <Star size={16} aria-hidden /> Favoritkan
        </button>
        <button type="button" className="btn btn-danger" onClick={remove}>
          <Trash2 size={16} aria-hidden /> Hapus
        </button>
      </div>
    </Dialog>
  )
}
