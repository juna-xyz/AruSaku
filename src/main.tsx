import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { ErrorBoundary } from './app/ErrorBoundary'
import { setupPwa } from './app/pwa'
import { db } from './db/db'
import { startLedger } from './db/ledger'
import { NATIVE } from './lib/platform'
import { reportRestoredSave, setupBackButton } from './native/setup'
import './styles.css'

// Another tab upgraded the database: reload so this one does not run against a stale schema.
db.on('versionchange', () => {
  db.close()
  location.reload()
})
startLedger()
if (NATIVE) {
  setupBackButton()
  reportRestoredSave()
} else setupPwa()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
