import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../../db/db'
import { useLookup } from '../../db/hooks'
import { destroyTransactions, restoreTransaction, TRASH_DAYS } from '../../db/ops'
import { formatDate } from '../../lib/date'
import { Empty, Money, PageHeader } from '../../ui/bits'
import { attempt, confirm } from '../../ui/feedback'

export default function TrashPage() {
  const { categories } = useLookup()
  const [limit, setLimit] = useState(100)
  const rows = useLiveQuery(() => db.transactions.where('deletedAt').above(0).reverse().sortBy('deletedAt'))
  // Read once per render pass; days are coarse enough that this never looks stale.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now()

  const destroy = async (ids: string[]) => {
    const ok = await confirm({
      title: 'Hapus permanen?',
      body: `${ids.length} transaksi akan dihapus selamanya dan tidak bisa dikembalikan.`,
      confirmLabel: 'Hapus permanen',
      danger: true,
    })
    if (ok) await attempt(() => destroyTransactions(ids), 'Dihapus permanen')
  }

  return (
    <>
      <PageHeader title="Sampah" back="/lainnya">
        {!!rows?.length && (
          <button type="button" className="btn btn-danger" onClick={() => destroy(rows.map((t) => t.id))}>
            Kosongkan
          </button>
        )}
      </PageHeader>
      <p className="mb-2 text-sm text-muted">
        Transaksi terhapus disimpan {TRASH_DAYS} hari, lalu dibersihkan otomatis.
      </p>
      {rows?.length === 0 && <Empty title="Sampah kosong" body="Belum ada transaksi yang dihapus." />}
      <ul className="rows">
        {rows?.slice(0, limit).map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 py-3">
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate font-semibold">
                {categories.get(t.categoryId ?? '')?.name ?? 'Transfer'}
                {t.note && ` · ${t.note}`}
              </p>
              <p className="text-sm text-muted">
                {formatDate(t.date)} · sisa{' '}
                {Math.max(0, TRASH_DAYS - Math.floor((now - t.deletedAt) / 86_400_000))} hari
              </p>
            </div>
            <Money value={t.amount} />
            <button
              type="button"
              className="btn"
              onClick={() => attempt(() => restoreTransaction(t.id), 'Transaksi dikembalikan')}
            >
              Pulihkan
            </button>
            <button type="button" className="btn btn-danger" onClick={() => destroy([t.id])}>
              Hapus
            </button>
          </li>
        ))}
      </ul>
      {!!rows && rows.length > limit && (
        <button type="button" className="btn mt-3 w-full" onClick={() => setLimit(limit + 100)}>
          Muat lebih banyak
        </button>
      )}
    </>
  )
}
