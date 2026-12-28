import { SlidersHorizontal } from 'lucide-react'
import { useDeferredValue, useEffect, useState } from 'react'
import { useCategories, useLedger, useLookup, useWallets } from '../../db/hooks'
import { findTransactions, type Sort } from '../../db/search'
import type { Transaction, TxType } from '../../domain/types'
import { Empty, Field, PageHeader, Segmented } from '../../ui/bits'
import { isISODate } from '../../lib/date'
import { formatDigits } from '../../lib/money'
import { openTxForm } from './form-store'
import { GroupedTransactions, TransactionRow } from './TransactionList'

const PAGE = 50

export default function TransactionsPage() {
  const wallets = useWallets()
  const categories = useCategories()
  const lookup = useLookup()
  const ledger = useLedger()
  const [search, setSearch] = useState('')
  const [type, setType] = useState<TxType | 'all'>('all')
  const [params] = useState(() => new URLSearchParams(location.search))
  const dateParam = (key: string) => {
    const value = params.get(key)
    return isISODate(value) ? value : ''
  }
  const [walletId, setWalletId] = useState(() => params.get('dompet') ?? '')
  const [categoryId, setCategoryId] = useState(() => params.get('kategori') ?? '')
  const [from, setFrom] = useState(() => dateParam('dari'))
  const [to, setTo] = useState(() => dateParam('sampai'))
  // Arriving through a filtered link shows the filters, so a shortened list is not mistaken for all.
  const [linked] = useState(() => !!(walletId || categoryId || from || to))
  const [sort, setSort] = useState<Sort>('newest')
  const [limit, setLimit] = useState(PAGE)
  const query = useDeferredValue(search.trim().toLowerCase())
  const amountQuery = query.replace(/^rp\.?\s*/, '') || query

  const [rows, setRows] = useState<Transaction[]>()
  const [failure, setFailure] = useState<Error>()

  // The ledger is replaced whenever a transaction changes, so it also tells when to look again.
  useEffect(() => {
    if (!ledger) return
    const named = (records: Iterable<{ id: string; name: string }>, prefix = '') =>
      new Set([...records].filter((r) => (prefix + r.name).toLowerCase().includes(query)).map((r) => r.id))
    const categoryHits = named(lookup.categories.values())
    const walletHits = named(lookup.wallets.values())
    const targetHits = named(lookup.wallets.values(), 'transfer ke ')
    const numeric = /^[\d.,]+$/.test(amountQuery)
    const matches = (t: Transaction) =>
      !t.deletedAt &&
      (type === 'all' || t.type === type) &&
      (!walletId || t.walletId === walletId || t.toWalletId === walletId) &&
      (!categoryId || t.categoryId === categoryId) &&
      (!query ||
        t.note.toLowerCase().includes(query) ||
        categoryHits.has(t.categoryId ?? '') ||
        walletHits.has(t.walletId) ||
        targetHits.has(t.toWalletId ?? '') ||
        // "25000", "25.000" and "Rp 25.000" all find the amount.
        (numeric && (String(t.amount).includes(amountQuery) || formatDigits(t.amount).includes(amountQuery))))
    let current = true
    findTransactions([...ledger.keys()], { from, to, sort, limit: limit + 1 }, matches, () => current).then(
      (found) => current && setRows(found),
      (error: Error) => current && setFailure(error),
    )
    return () => void (current = false)
  }, [ledger, type, walletId, categoryId, from, to, sort, limit, query, amountQuery, lookup])
  // Handled by the error boundary, like any other failed read.
  if (failure) throw failure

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
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          className="input flex-[1_1_11ch]"
          placeholder="Cari catatan, kategori, nominal"
          aria-label="Cari transaksi"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="input !w-auto"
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

      <details className="my-2" open={linked}>
        <summary className="btn btn-ghost -ml-3 list-none">
          <SlidersHorizontal size={16} aria-hidden /> Filter{filters ? ` (${filters} aktif)` : ''}
        </summary>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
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
          {filters > 0 && (
            <button type="button" className="btn sm:col-span-2" onClick={reset}>
              Hapus filter
            </button>
          )}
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
        <GroupedTransactions rows={shown} cut={rows?.[limit]?.date} />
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
