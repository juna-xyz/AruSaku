import { useLiveQuery } from 'dexie-react-hooks'
import Dexie from 'dexie'
import { SlidersHorizontal } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { db } from '../../db/db'
import { useCategories, useLookup, useWallets } from '../../db/hooks'
import type { Transaction, TxType } from '../../domain/types'
import { Empty, Field, PageHeader, Segmented } from '../../ui/bits'
import { formatDigits } from '../../lib/money'
import { openTxForm } from './form-store'
import { GroupedTransactions, TransactionRow } from './TransactionList'

const PAGE = 50
type Sort = 'newest' | 'oldest' | 'largest' | 'smallest'

export default function TransactionsPage() {
  const wallets = useWallets()
  const categories = useCategories()
  const lookup = useLookup()
  const [search, setSearch] = useState('')
  const [type, setType] = useState<TxType | 'all'>('all')
  const [walletId, setWalletId] = useState(() => new URLSearchParams(location.search).get('dompet') ?? '')
  const [categoryId, setCategoryId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sort, setSort] = useState<Sort>('newest')
  const [limit, setLimit] = useState(PAGE)
  const query = useDeferredValue(search.trim().toLowerCase())
  const amountQuery = query.replace(/^rp\.?\s*/, '') || query

  const rows = useLiveQuery(async () => {
    const matches = (t: Transaction) =>
      !t.deletedAt &&
      (type === 'all' || t.type === type) &&
      (!walletId || t.walletId === walletId || t.toWalletId === walletId) &&
      (!categoryId || t.categoryId === categoryId) &&
      (!query ||
        [
          t.note,
          lookup.categories.get(t.categoryId ?? '')?.name,
          lookup.wallets.get(t.walletId)?.name,
          t.toWalletId && `transfer ke ${lookup.wallets.get(t.toWalletId)?.name}`,
        ].some((value) => value?.toLowerCase().includes(query)) ||
        // "25000", "25.000" and "Rp 25.000" all find the amount.
        [String(t.amount), formatDigits(t.amount)].some((value) => value.includes(amountQuery)))
    const dated = db.transactions
      .where('[date+time]')
      .between([from || Dexie.minKey, Dexie.minKey], [to || Dexie.maxKey, Dexie.maxKey], true, true)
    if (sort === 'newest' || sort === 'oldest') {
      // Walks the index and stops as soon as the page is full.
      if (sort === 'newest') dated.reverse()
      return dated
        .filter(matches)
        .limit(limit + 1)
        .toArray()
    }
    const all = await dated.filter(matches).toArray()
    const direction = sort === 'largest' ? -1 : 1
    return all.sort((a, b) => direction * (a.amount - b.amount)).slice(0, limit + 1)
  }, [type, walletId, categoryId, from, to, sort, limit, query, lookup])

  const filters = [type !== 'all', walletId, categoryId, from, to].filter(Boolean).length
  const reset = () => {
    setSearch('')
    setType('all')
    setWalletId('')
    setCategoryId('')
    setFrom('')
    setTo('')
  }
  const shown = rows?.slice(0, limit)

  return (
    <>
      <PageHeader title="Transaksi" />
      <div className="flex gap-2">
        <input
          type="search"
          className="input"
          placeholder="Cari catatan, kategori, nominal"
          aria-label="Cari transaksi"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="input !w-auto shrink-0"
          aria-label="Urutkan"
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
        >
          <option value="newest">Terbaru</option>
          <option value="oldest">Terlama</option>
          <option value="largest">Terbesar</option>
          <option value="smallest">Terkecil</option>
        </select>
      </div>

      <details className="my-2">
        <summary className="btn btn-ghost -ml-3 list-none">
          <SlidersHorizontal size={16} aria-hidden /> Filter{filters ? ` (${filters} aktif)` : ''}
        </summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Segmented
              label="Jenis"
              value={type}
              onChange={setType}
              options={[
                ['all', 'Semua'],
                ['income', 'Masuk'],
                ['expense', 'Keluar'],
                ['transfer', 'Transfer'],
              ]}
            />
          </div>
          <Field label="Dompet">
            <select className="input" value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              <option value="">Semua dompet</option>
              {wallets?.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Kategori">
            <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Semua kategori</option>
              {categories?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.kind === 'income' ? 'masuk' : 'keluar'})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Dari tanggal">
            <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="Sampai tanggal">
            <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
      </details>

      {!shown ? (
        <p className="py-8 text-center text-muted">Memuat…</p>
      ) : shown.length === 0 ? (
        search || filters ? (
          <Empty title="Tidak ada yang cocok" body="Coba kata kunci lain atau longgarkan filter.">
            <button type="button" className="btn" onClick={reset}>
              Hapus filter
            </button>
          </Empty>
        ) : (
          <Empty title="Belum ada transaksi" body="Catat pengeluaran atau pemasukan pertamamu.">
            <button type="button" className="btn btn-primary" onClick={() => openTxForm()}>
              Tambah transaksi
            </button>
          </Empty>
        )
      ) : sort === 'newest' || sort === 'oldest' ? (
        <GroupedTransactions rows={shown} />
      ) : (
        <ul className="rows">
          {shown.map((t) => (
            <TransactionRow key={t.id} tx={t} showDate />
          ))}
        </ul>
      )}
      {rows && rows.length > limit && (
        <button type="button" className="btn mt-3 w-full" onClick={() => setLimit(limit + PAGE)}>
          Muat lebih banyak
        </button>
      )}
    </>
  )
}
