import { useState, type FormEvent } from 'react'
import { useSettings } from '../../db/hooks'
import { setSettings } from '../../db/settings'
import { NATIVE } from '../../lib/platform'
import { native } from '../../native/bridge'
import { Field, Toggle } from '../../ui/bits'
import { Dialog } from '../../ui/Dialog'
import { attempt, errorMessage, saveSettings, toast } from '../../ui/feedback'
import { PinField } from './PinField'
import { lockStore } from './lock'
import { checkPin, isPin, setPin } from './pin'

function NewPin({ onClose }: { onClose: () => void }) {
  const [pin, setPinText] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const problem = !isPin(pin) ? 'PIN 6 sampai 12 angka' : pin !== repeat ? 'PIN belum sama' : ''
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    // Unlocked first: turning the lock on must not lock out the person doing it.
    lockStore.set('open')
    if (await attempt(() => setPin(pin), 'Kunci aplikasi aktif')) onClose()
    setBusy(false)
  }
  return (
    <Dialog title="Buat PIN" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <PinField label="PIN baru" value={pin} onChange={setPinText} first />
        <PinField label="Ulangi PIN" value={repeat} onChange={setRepeat} />
        <p className="text-sm text-muted" aria-live="polite">
          {pin ? problem : ''}
        </p>
        <p className="text-sm font-semibold text-amber">
          PIN yang terlupa tidak bisa dipulihkan. Pastikan kamu punya file backup.
        </p>
        <button type="submit" className="btn btn-primary w-full" disabled={busy || !!problem}>
          {busy ? 'Menyimpan…' : 'Aktifkan kunci'}
        </button>
      </form>
    </Dialog>
  )
}

function ConfirmPin({ onClose }: { onClose: () => void }) {
  const { lock } = useSettings()
  const [pin, setPinText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!lock || lock === 'device') return
    setBusy(true)
    try {
      await checkPin(pin, lock)
      await setSettings({ lock: false })
      toast('Kunci aplikasi dimatikan')
      onClose()
    } catch (cause) {
      setPinText('')
      setError(errorMessage(cause))
      setBusy(false)
    }
  }
  return (
    <Dialog title="Matikan kunci aplikasi" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <PinField label="PIN saat ini" value={pin} onChange={setPinText} first />
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
        <button type="submit" className="btn btn-primary w-full" disabled={busy || pin.length < 6}>
          Matikan
        </button>
      </form>
    </Dialog>
  )
}

/** The phone confirms both turning the lock on and off. */
async function togglePhoneLock(on: boolean) {
  const { result } = await native.authenticate()
  if (result === 'unavailable')
    throw new Error('Aktifkan dulu kunci layar (PIN, pola, atau sidik jari) di pengaturan ponselmu.')
  if (result !== 'ok') return
  lockStore.set('open')
  await setSettings({ lock: on ? 'device' : false })
  toast(on ? 'Kunci aplikasi aktif' : 'Kunci aplikasi dimatikan')
}

export function LockSettings() {
  const { lock, lockAfter, hideInRecents } = useSettings()
  const [dialog, setDialog] = useState<'new' | 'off' | null>(null)
  return (
    <section>
      <h2 className="mb-1">Privasi</h2>
      <Toggle
        label="Kunci aplikasi"
        hint={NATIVE ? 'Buka dengan sidik jari, wajah, atau kunci layar ponsel' : 'Minta PIN saat dibuka'}
        checked={!!lock}
        onChange={(on) => (NATIVE ? void attempt(() => togglePhoneLock(on)) : setDialog(on ? 'new' : 'off'))}
      />
      {lock && (
        <Field label="Kunci otomatis">
          <select
            className="input"
            value={lockAfter}
            onChange={(e) => saveSettings({ lockAfter: Number(e.target.value) })}
          >
            <option value={0}>Begitu aplikasi ditinggalkan</option>
            {[1, 5, 15].map((n) => (
              <option key={n} value={n}>
                Setelah {n} menit tanpa aktivitas
              </option>
            ))}
          </select>
        </Field>
      )}
      {NATIVE && (
        <Toggle
          label="Samarkan di daftar aplikasi terbaru"
          hint={
            lock
              ? 'Selalu aktif selama kunci aplikasi menyala'
              : 'Isi layar tidak terlihat saat berpindah aplikasi'
          }
          checked={hideInRecents || !!lock}
          disabled={!!lock}
          onChange={(value) => saveSettings({ hideInRecents: value })}
        />
      )}
      <p className="mt-1 text-sm text-muted">
        Kunci ini menutup tampilan, bukan mengenkripsi catatan.{' '}
        {NATIVE
          ? 'Penyimpanan aplikasi sendiri sudah dipisahkan dan dienkripsi oleh Android.'
          : 'Orang yang paham teknis dan memegang perangkatmu tetap bisa membaca penyimpanan browser.'}
      </p>
      {dialog === 'new' && <NewPin onClose={() => setDialog(null)} />}
      {dialog === 'off' && <ConfirmPin onClose={() => setDialog(null)} />}
    </section>
  )
}
