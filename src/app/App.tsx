import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { autoSnapshot } from '../backup/snapshots'
import { db } from '../db/db'
import { todayISO } from '../lib/date'
import { LookupContext, SettingsContext, useLoadLookup } from '../db/hooks'
import { purgeTrash, runRecurring } from '../db/ops'
import { getSettings, type Settings } from '../db/settings'
import Dashboard from '../features/dashboard/Dashboard'
import { openTxForm, txFormStore } from '../features/transactions/form-store'
import TransactionForm from '../features/transactions/TransactionForm'
import { TransactionActions } from '../features/transactions/TransactionList'
import { errorMessage, toast } from '../ui/feedback'
import { Overlays } from '../ui/Overlays'
import { ErrorBoundary } from './ErrorBoundary'
import { BottomNav, MorePage, Sidebar } from './nav'
import { updateStore } from './pwa'
import { Link, navigate, usePath, useQuery } from './router'
import { Shortcuts } from './shortcuts'

const Onboarding = lazy(() => import('../features/onboarding/Onboarding'))

const PAGES: Record<string, [title: string, page: React.ComponentType]> = {
  '/': ['Beranda', Dashboard],
  '/transaksi': ['Transaksi', lazy(() => import('../features/transactions/TransactionsPage'))],
  '/laporan': ['Laporan', lazy(() => import('../features/reports/ReportsPage'))],
  '/lainnya': ['Lainnya', MorePage],
  '/dompet': ['Dompet', lazy(() => import('../features/wallets/WalletsPage'))],
  '/kategori': ['Kategori', lazy(() => import('../features/categories/CategoriesPage'))],
  '/anggaran': ['Anggaran', lazy(() => import('../features/budgets/BudgetsPage'))],
  '/target': ['Target tabungan', lazy(() => import('../features/goals/GoalsPage'))],
  '/berulang': ['Transaksi berulang', lazy(() => import('../features/transactions/RecurringPage'))],
  '/favorit': ['Favorit', lazy(() => import('../features/transactions/TemplatesPage'))],
  '/sampah': ['Sampah', lazy(() => import('../features/transactions/TrashPage'))],
  '/backup': ['Backup', lazy(() => import('../features/backup/BackupPage'))],
  '/pengaturan': ['Pengaturan', lazy(() => import('../features/settings/SettingsPage'))],
  '/tentang': [
    'Tentang',
    lazy(() => import('../features/settings/InfoPages').then((m) => ({ default: m.AboutPage }))),
  ],
  '/privasi': [
    'Privasi',
    lazy(() => import('../features/settings/InfoPages').then((m) => ({ default: m.PrivacyPage }))),
  ],
}

function NotFound() {
  return (
    <div className="space-y-3">
      <h1>Halaman tidak ditemukan</h1>
      <Link to="/" className="btn btn-primary">
        Ke Beranda
      </Link>
    </div>
  )
}

/** Work that cannot rely on background execution, run when the app is opened or resumed. */
async function maintain() {
  const recurring = async () => {
    const created = await runRecurring()
    if (created) toast(`${created} transaksi berulang dicatat`)
  }
  // Copying every record can wait until the first screen has loaded.
  const pause = () => new Promise((resolve) => setTimeout(resolve, 3000))
  // One failing step must not stop the others.
  for (const step of [recurring, purgeTrash, pause, autoSnapshot]) {
    try {
      await step()
    } catch (error) {
      toast(errorMessage(error), { error: true })
    }
  }
}

function useAppearance(settings: Settings | undefined) {
  useEffect(() => {
    if (!settings) return
    const { theme, liteMode: lite, reducedMotion } = settings
    const root = document.documentElement
    if (theme === 'system') delete root.dataset.theme
    else root.dataset.theme = theme
    root.toggleAttribute('data-lite', lite)
    root.toggleAttribute('data-reduced-motion', reducedMotion)
    try {
      localStorage.setItem('arusaku-appearance', JSON.stringify({ theme, lite, reducedMotion }))
    } catch {
      // Only affects the colour of the first paint.
    }
  }, [settings])
}

function Shell() {
  const path = usePath()
  const query = useQuery()
  const form = txFormStore.use()
  const update = updateStore.use()
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  const [title, Page] = PAGES[path] ?? ['Tidak ditemukan', NotFound]

  useEffect(() => {
    // `/tambah` is the home-screen shortcut.
    if (path === '/tambah') {
      navigate('/', true)
      openTxForm()
      return
    }
    document.title = `${title} · AruSaku`
    // Move focus to the new page for keyboard and screen reader users.
    if (!first.current) main.current?.focus({ preventScroll: true })
    first.current = false
  }, [path, title])

  return (
    <div className="lg:flex">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-surface focus:p-3"
      >
        Lompat ke konten
      </a>
      <Sidebar path={path} />
      <main
        id="main"
        ref={main}
        tabIndex={-1}
        className="mx-auto w-full max-w-[1080px] min-w-0 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-28 outline-none lg:px-8 lg:pt-6 lg:pb-10"
      >
        {update && (
          <div role="status" className="panel mb-3 flex flex-wrap items-center gap-2">
            <p className="mr-auto text-sm font-semibold">Versi baru AruSaku tersedia.</p>
            <button type="button" className="btn btn-primary" onClick={update}>
              Muat ulang
            </button>
          </div>
        )}
        <ErrorBoundary key={path + query}>
          <Suspense fallback={<p className="py-8 text-center text-muted">Memuat…</p>}>
            <Page />
          </Suspense>
        </ErrorBoundary>
      </main>
      <BottomNav path={path} />
      {form && <TransactionForm request={form} onClose={() => txFormStore.set(null)} />}
      <TransactionActions />
    </div>
  )
}

export default function App() {
  const settings = useLiveQuery(getSettings)
  const lookup = useLoadLookup()
  useAppearance(settings)

  const [, setDay] = useState(todayISO)
  const [openError, setOpenError] = useState<Error>()

  useEffect(() => {
    db.open().catch(setOpenError)
    void maintain()
    let day = todayISO()
    const resume = () => {
      if (document.hidden) return
      day = todayISO()
      setDay(day)
      void maintain()
    }
    // A screen left visible across midnight gets no visibility event.
    const clock = window.setInterval(() => todayISO() !== day && resume(), 60_000)
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.clearInterval(clock)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [])

  if (openError) throw openError
  if (!settings || !lookup) return <p className="p-6 text-muted">Membuka AruSaku…</p>

  return (
    <SettingsContext.Provider value={settings}>
      <LookupContext.Provider value={lookup}>
        <Shell />
        {!settings.onboarded && (
          <Suspense>
            <Onboarding />
          </Suspense>
        )}
        <Overlays />
        <Shortcuts />
      </LookupContext.Provider>
    </SettingsContext.Provider>
  )
}
