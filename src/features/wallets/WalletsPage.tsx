import { ArrowRightLeft, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from '../../app/router'
import { useBalances, useWallets } from '../../db/hooks'
import { deleteWallet, saveWallet, setWalletArchived } from '../../db/ops'
import type { Wallet, WalletKind } from '../../domain/types'
import { WALLET_KIND_LABEL } from '../../export/report'
import { sum } from '../../lib/money'
import { AmountInput, Appearance, Field, Money, PageHeader } from '../../ui/bits'
import { Dialog } from '../../ui/Dialog'
import { attempt, confirm, toast, useAttemptOnce } from '../../ui/feedback'
import { Badge } from '../../ui/icons'
import { openTxForm } from '../transactions/form-store'

const DEFAULT_ICON: Record<WalletKind, string> = {
  cash: 'cash',
  bank: 'bank',
  ewallet: 'phone',
  savings: 'save',
  custom: 'card',
}

function WalletForm({ wallet, onClose }: { wallet?: Wallet; onClose: () => void }) {
  const [name, setName] = useState(wallet?.name ?? '')
  const [kind, setKind] = useState<WalletKind>(wallet?.kind ?? 'bank')
  const [opening, setOpening] = useState(Math.abs(wallet?.openingBalance ?? 0))
  const [negative, setNegative] = useState((wallet?.openingBalance ?? 0) < 0)
  const [icon, setIcon] = useState(wallet?.icon ?? 'bank')
  const [color, setColor] = useState(wallet?.color ?? '#56708a')
  const once = useAttemptOnce()

  async function submit(event: FormEvent) {
    event.preventDefault()
    const openingBalance = negative && opening ? -opening : opening
    const input = { name: name.trim(), kind, icon, color, openingBalance }
    if (await once(() => saveWallet(input, wallet?.id), 'Dompet disimpan')) onClose()
  }

  return (
    <Dialog title={wallet ? 'Ubah dompet' : 'Dompet baru'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nama">
          <input
            className="input"
            data-autofocus
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Jenis">
          <select
            className="input"
            value={kind}
            onChange={(e) => {
              const next = e.target.value as WalletKind
              setKind(next)
              setIcon(DEFAULT_ICON[next])
            }}
          >
            {Object.entries(WALLET_KIND_LABEL).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <AmountInput label="Saldo awal" value={opening} onChange={setOpening} />
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={negative}
            onChange={(e) => setNegative(e.target.checked)}
          />
          Saldo awal minus (mis. utang)
        </label>
        <Appearance icon={icon} color={color} onIcon={setIcon} onColor={setColor} />
        <button type="submit" className="btn btn-primary w-full">
          Simpan
        </button>
      </form>
    </Dialog>
  )
}

export default function WalletsPage() {
  const wallets = useWallets()
  const balances = useBalances()
  const [editing, setEditing] = useState<Wallet | 'new' | null>(null)
  const [selected, setSelected] = useState<Wallet | null>(null)
  if (!wallets || !balances) return null

  const balance = (w: Wallet) => balances.get(w.id) ?? 0
  const archived = wallets.filter((w) => w.archived)

  const remove = async (wallet: Wallet) => {
    setSelected(null)
    const ok = await confirm({
      title: `Hapus ${wallet.name}?`,
      body: 'Hanya dompet tanpa riwayat yang bisa dihapus.',
      confirmLabel: 'Hapus',
      danger: true,
    })
    if (ok) await attempt(() => deleteWallet(wallet.id), 'Dompet dihapus')
  }

  const list = (items: Wallet[]) => (
    <ul className="rows">
      {items.map((w) => (
        <li key={w.id}>
          <button type="button" className="row" onClick={() => setSelected(w)}>
            <Badge icon={w.icon} color={w.color} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{w.name}</span>
              <span className="block text-sm text-muted">
                {WALLET_KIND_LABEL[w.kind]}
                {w.archived && ' · diarsipkan'}
              </span>
            </span>
            <Money value={balance(w)} className={balance(w) < 0 ? 'text-danger' : ''} />
          </button>
        </li>
      ))}
    </ul>
  )

  return (
    <>
      <PageHeader title="Dompet" back="/lainnya">
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden /> Dompet
        </button>
      </PageHeader>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm text-muted">Total semua dompet</p>
          <Money value={sum(balances.values())} className="block text-2xl" />
        </div>
        <button type="button" className="btn" onClick={() => openTxForm({ mode: 'new', type: 'transfer' })}>
          <ArrowRightLeft size={16} aria-hidden /> Transfer
        </button>
      </div>
      {list(wallets.filter((w) => !w.archived))}
      {archived.length > 0 && (
        <details className="mt-4">
          <summary className="min-h-11 text-sm font-semibold text-muted">
            Diarsipkan ({archived.length}) — saldonya tetap dihitung di total
          </summary>
          {list(archived)}
        </details>
      )}

      {editing && (
        <WalletForm wallet={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
      )}
      {selected && (
        <Dialog title={selected.name} onClose={() => setSelected(null)}>
          <Money value={balance(selected)} className="block text-2xl" />
          <p className="mb-3 text-sm text-muted">
            Saldo awal <Money value={selected.openingBalance} />
          </p>
          <div className="pair">
            <Link to={`/transaksi?dompet=${encodeURIComponent(selected.id)}`} className="btn btn-primary">
              Riwayat
            </Link>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setEditing(selected)
                setSelected(null)
              }}
            >
              Ubah
            </button>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                setSelected(null)
                await attempt(async () => {
                  const paused = await setWalletArchived(selected.id, !selected.archived)
                  toast(
                    selected.archived
                      ? 'Dompet diaktifkan'
                      : `Dompet diarsipkan.${paused ? ` ${paused} jadwal berulang dijeda.` : ''}`,
                  )
                })
              }}
            >
              {selected.archived ? 'Aktifkan' : 'Arsipkan'}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => remove(selected)}>
              Hapus
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
