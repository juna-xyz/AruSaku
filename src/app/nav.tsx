import {
  ChartColumn,
  Database,
  House,
  Info,
  Menu,
  PiggyBank,
  Plus,
  ReceiptText,
  Repeat,
  Settings,
  Shapes,
  Star,
  Target,
  Trash2,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { Fragment } from 'react'
import { useSettings } from '../db/hooks'
import { openTxForm } from '../features/transactions/form-store'
import { PageHeader } from '../ui/bits'
import { Link } from './router'

const home = ['/', 'Beranda', House] as const
const transactions = ['/transaksi', 'Transaksi', ReceiptText] as const
const reports = ['/laporan', 'Laporan', ChartColumn] as const
const more = ['/lainnya', 'Lainnya', Menu] as const

type Item = readonly [to: string, label: string, Icon: LucideIcon]

const GROUPS: [title: string, items: Item[]][] = [
  [
    'Kelola',
    [
      ['/dompet', 'Dompet', Wallet],
      ['/anggaran', 'Anggaran', Target],
      ['/target', 'Target tabungan', PiggyBank],
      ['/kategori', 'Kategori', Shapes],
      ['/berulang', 'Transaksi berulang', Repeat],
      ['/favorit', 'Favorit', Star],
    ],
  ],
  [
    'Data',
    [
      ['/backup', 'Backup & pemulihan', Database],
      ['/sampah', 'Sampah', Trash2],
    ],
  ],
  [
    'Aplikasi',
    [
      ['/pengaturan', 'Pengaturan', Settings],
      ['/tentang', 'Tentang', Info],
    ],
  ],
]
const SECONDARY = GROUPS.flatMap(([, items]) => items)

export function Sidebar({ path }: { path: string }) {
  const { shortcuts } = useSettings()
  const link = ([to, label, Icon]: Item) => (
    <li key={to}>
      <Link
        to={to}
        aria-current={path === to ? 'page' : undefined}
        className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-sm font-semibold text-muted aria-[current=page]:bg-sunken aria-[current=page]:text-ink"
      >
        <Icon size={18} aria-hidden /> {label}
      </Link>
    </li>
  )
  return (
    <nav
      aria-label="Utama"
      className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-line p-3 lg:flex"
    >
      <div className="mb-2 flex items-center gap-2 px-2">
        <img src="/favicon.svg" alt="" width="32" height="32" />
        <span className="text-lg font-extrabold tracking-tight">AruSaku</span>
      </div>
      <button
        type="button"
        className="btn btn-primary mb-2"
        aria-keyshortcuts={shortcuts ? 'n' : undefined}
        onClick={() => openTxForm()}
      >
        <Plus size={18} aria-hidden /> Tambah transaksi
        {shortcuts && (
          <kbd
            aria-hidden
            className="hidden rounded border border-current px-1.5 font-sans text-xs any-pointer-fine:inline"
          >
            n
          </kbd>
        )}
      </button>
      <ul>{[home, transactions, reports].map(link)}</ul>
      {GROUPS.map(([title, items]) => (
        <Fragment key={title}>
          <h2 className="px-3 pt-1.5 pb-1 text-xs font-semibold text-muted">{title}</h2>
          <ul>{items.map(link)}</ul>
        </Fragment>
      ))}
    </nav>
  )
}

export function BottomNav({ path }: { path: string }) {
  const item = ([to, label, Icon]: typeof home | typeof transactions | typeof reports | typeof more) => {
    const active = path === to || (to === '/lainnya' && SECONDARY.some(([sub]) => sub === path))
    return (
      <Link
        to={to}
        aria-current={active ? 'page' : undefined}
        className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted aria-[current=page]:text-primary"
      >
        <Icon size={21} aria-hidden strokeWidth={active ? 2.4 : 2} />
        <span className="max-w-full truncate">{label}</span>
      </Link>
    )
  }
  return (
    <nav
      aria-label="Utama"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:hidden"
    >
      {item(home)}
      {item(transactions)}
      <button
        type="button"
        onClick={() => openTxForm()}
        className="flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center text-[11px] font-bold"
      >
        <span className="grid size-9 place-items-center rounded-full bg-primary text-on-primary">
          <Plus size={22} aria-hidden />
        </span>
        <span className="max-w-full truncate">Tambah</span>
      </button>
      {item(reports)}
      {item(more)}
    </nav>
  )
}

export function MorePage() {
  const privacy: Item = ['/privasi', 'Privasi', Info]
  return (
    <>
      <PageHeader title="Lainnya" />
      {GROUPS.map(([title, items]) => (
        <section key={title} className="mb-5">
          <h2 className="text-xs font-semibold text-muted">{title}</h2>
          <ul className="rows">
            {(title === 'Aplikasi' ? [...items, privacy] : items).map(([to, label, Icon]) => (
              <li key={to}>
                <Link to={to} className="row font-semibold">
                  <Icon size={20} className="text-muted" aria-hidden /> {label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
