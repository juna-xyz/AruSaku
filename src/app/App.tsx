import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { autoSnapshot, dailyCopy } from '../backup/snapshots'
import { db } from '../db/db'
import { todayISO } from '../lib/date'
import { LookupContext, SettingsContext, useLoadLookup, useSettings } from '../db/hooks'
import { purgeTrash, runRecurring } from '../db/ops'
import { getSettings, type Settings } from '../db/settings'
import Dashboard from '../features/dashboard/Dashboard'
import { openTxForm, txFormStore } from '../features/transactions/form-store'
import TransactionForm from '../features/transactions/TransactionForm'
import { TransactionActions } from '../features/transactions/TransactionList'
import { errorMessage, toast } from '../ui/feedback'
import { Overlays } from '../ui/Overlays'
import { NATIVE } from '../lib/platform'
import { native } from '../native/bridge'
import { styleSystem } from '../native/setup'
import { lockStore, useAutoLock } from '../features/lock/lock'
import { ErrorBoundary } from './ErrorBoundary'
import { BottomNav, MorePage, Sidebar } from './nav'
import { updateStore } from './pwa'
import { Link, navigate, usePath, useQuery } from './router'
import { Shortcuts } from './shortcuts'

const LockScreen = lazy(() => import('../features/lock/LockScreen'))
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
  '/pindah': ['Pindah ke Android', lazy(() => import('../features/android/MovePage'))],
}
if (!NATIVE) PAGES['/android'] = ['Aplikasi Android', lazy(() => import('../features/android/AndroidPage'))]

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

let maintaining = false

/** Work that cannot rely on background execution, run when the app is opened or resumed. */
async function maintain() {
  // Leaving and returning within seconds would otherwise make two daily snapshots.
  if (maintaining) return
  maintaining = true
  const recurring = async () => {
    const created = await runRecurring()
    if (created) toast(`${created} transaksi berulang dicatat`)
  }
  const snapshot = async () => {
    // Taken before reading, so a record saved meanwhile counts as not copied yet.
    const now = Date.now()
    const data = await autoSnapshot(now)
    // Outside the WebView's storage, in case that is ever damaged.
    if (NATIVE) await dailyCopy((backup) => native.keep({ data: backup }), data, now)
  }
  // Copying every record can wait until the first screen has loaded.
  const pause = () => new Promise((resolve) => setTimeout(resolve, 3000))
  // One failing step must not stop the others.
  for (const step of [recurring, purgeTrash, pause, snapshot]) {
    try {
      await step()
    } catch (error) {
      toast(errorMessage(error), { error: true })
    }
  }
  maintaining = false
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

  const theme = settings?.theme
  useEffect(() => {
    if (!theme) return
    // The browser's own bars follow the chosen theme as well, not only the system's.
    for (const scheme of ['light', 'dark'])
      document
        .querySelector(`meta[name="theme-color"][data-scheme="${scheme}"]`)
        ?.setAttribute(
          'media',
          theme === 'system' ? `(prefers-color-scheme: ${scheme})` : theme === scheme ? 'all' : 'not all',
        )
  }, [theme])
  useEffect(() => {
    if (!NATIVE || !theme) return
    const apply = () => styleSystem(theme)
    const system = matchMedia('(prefers-color-scheme: dark)')
    apply()
    system.addEventListener('change', apply)
    return () => system.removeEventListener('change', apply)
  }, [theme])

  const isPrivate = !!settings && (settings.hideInRecents || !!settings.lock)
  const known = !!settings
  useEffect(() => {
    // Until the setting is known, the app starts out hidden.
    if (NATIVE && known) void native.setPrivate({ on: isPrivate })
  }, [known, isPrivate])
}

function Shell() {
  const path = usePath()
  const query = useQuery()
  const form = txFormStore.use()
  const update = updateStore.use()
  const { onboarded } = useSettings()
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
      {/* Opened by link on a first visit, it waits for the welcome instead of covering it. */}
      {form && onboarded && <TransactionForm request={form} onClose={() => txFormStore.set(null)} />}
      <TransactionActions />
    </div>
  )
}

export default function App() {
  const settings = useLiveQuery(getSettings)
  const lookup = useLoadLookup()
  useAppearance(settings)
  const drawn = !!settings && !!lookup
  useEffect(() => {
    if (NATIVE && drawn) void native.ready()
  }, [drawn])

  const [, setDay] = useState(todayISO)
  const [openError, setOpenError] = useState<Error>()
  const [blocked, setBlocked] = useState(false)
  const lock = lockStore.use()
  const hasLock = !!settings?.lock
  const locked = hasLock && lock !== 'open'
  useAutoLock(hasLock && !locked, settings?.lockAfter ?? 1)
  // Shown before there was a lock: one set in another tab then hides this tab at once, but as it is, so
  // nothing being typed is lost. The tab that sets it stays open (see LockSettings).
  const shown = !!settings && !hasLock
  useEffect(() => {
    if (shown) lockStore.set('locked')
  }, [shown])

  useEffect(() => {
    // Another tab still holds the previous version open; the upgrade continues once it is closed.
    db.on('blocked', () => setBlocked(true))
    db.open()
      .catch(setOpenError)
      .finally(() => setBlocked(false))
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
  if (blocked)
    return (
      <p role="alert" className="mx-auto max-w-md p-6">
        AruSaku sedang diperbarui, tetapi masih terbuka di tab lain. Tutup tab AruSaku yang lain untuk
        melanjutkan.
      </p>
    )
  if (!settings || !lookup) return <p className="p-6 text-muted">Membuka AruSaku…</p>

  return (
    <SettingsContext.Provider value={settings}>
      <LookupContext.Provider value={lookup}>
        {/* Locked again later: kept as it was, unseen, so nothing being typed is lost. */}
        {(!locked || lock === 'locked') && (
          <div className={locked ? 'invisible' : undefined} inert={locked}>
            <Shell />
            {!settings.onboarded && (
              <Suspense>
                <Onboarding />
              </Suspense>
            )}
            <Overlays />
          </div>
        )}
        {locked ? (
          <Suspense>
            <LockScreen />
          </Suspense>
        ) : (
          <Shortcuts />
        )}
      </LookupContext.Provider>
    </SettingsContext.Provider>
  )
}
