import { useState, type FormEvent } from 'react'
import { installStore } from '../../app/pwa'
import { Link, navigate } from '../../app/router'
import { resetAll } from '../../backup/restore'
import { useSettings } from '../../db/hooks'
import { Field, PageHeader, Segmented, Toggle } from '../../ui/bits'
import { Dialog } from '../../ui/Dialog'
import { attempt, saveSettings } from '../../ui/feedback'
import { NATIVE } from '../../lib/platform'
import { native } from '../../native/bridge'
import { release } from '../android/release'
import { LockSettings } from '../lock/LockSettings'

function ResetDialog({ onClose }: { onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const [removeSnapshots, setRemoveSnapshots] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    onClose()
    await attempt(async () => {
      await resetAll(removeSnapshots)
      if (NATIVE && removeSnapshots) await native.forget()
    }, 'Semua data keuangan dihapus')
  }

  return (
    <Dialog title="Hapus semua data keuangan?" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm">
          Semua transaksi, dompet, kategori, anggaran, target, dan jadwal dihapus dari perangkat ini.
          Pengaturan tampilan tetap.
        </p>
        <button
          type="button"
          className="btn w-full"
          onClick={() => {
            onClose()
            navigate('/backup')
          }}
        >
          Backup dulu
        </button>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={removeSnapshots}
            onChange={(e) => setRemoveSnapshots(e.target.checked)}
          />
          Hapus juga semua snapshot (tidak bisa dipulihkan sama sekali)
        </label>
        <Field label="Ketik HAPUS untuk melanjutkan">
          <input
            className="input"
            autoComplete="off"
            autoCapitalize="characters"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </Field>
        <button type="submit" className="btn btn-danger w-full" disabled={typed.trim() !== 'HAPUS'}>
          Hapus semua data
        </button>
      </form>
    </Dialog>
  )
}

function Install() {
  const prompt = installStore.use()
  const installed = matchMedia('(display-mode: standalone)').matches
  return (
    <section>
      <h2 className="mb-1">Pasang di perangkat</h2>
      {installed ? (
        <p className="text-sm">AruSaku sudah terpasang.</p>
      ) : (
        <>
          {prompt && (
            <button
              type="button"
              className="btn btn-primary mb-2"
              onClick={async () => {
                await prompt.prompt()
                installStore.set(null)
              }}
            >
              Pasang AruSaku
            </button>
          )}
          <p className="text-sm">
            <strong>Android (Chrome):</strong> menu ⋮ lalu “Instal aplikasi” atau “Tambahkan ke layar utama”.
          </p>
          <p className="text-sm">
            <strong>iPhone/iPad (Safari):</strong> tombol Bagikan lalu “Tambahkan ke Layar Utama”.
          </p>
          <p className="mt-1 text-sm text-muted">
            Di iOS, aplikasi terpasang punya penyimpanan terpisah dari Safari. Pindahkan data lewat backup.
          </p>
        </>
      )}
    </section>
  )
}

export default function SettingsPage() {
  const settings = useSettings()
  const [resetting, setResetting] = useState(false)

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Pengaturan" back="/lainnya" />
      <section>
        <h2 className="mb-2">Tampilan</h2>
        <Segmented
          label="Tema"
          value={settings.theme}
          onChange={(theme) => saveSettings({ theme })}
          options={[
            ['system', 'Ikuti sistem'],
            ['light', 'Terang'],
            ['dark', 'Gelap'],
          ]}
        />
        <div className="rows">
          <Toggle
            label="Kurangi gerakan"
            hint="Matikan animasi dan transisi"
            checked={settings.reducedMotion}
            onChange={(reducedMotion) => saveSettings({ reducedMotion })}
          />
          <Toggle
            label="Mode ringan"
            hint="Tanpa animasi dan efek blur, untuk perangkat lambat"
            checked={settings.liteMode}
            onChange={(liteMode) => saveSettings({ liteMode })}
          />
          <Toggle
            label="Sembunyikan saldo"
            hint="Nominal tidak ditampilkan di layar"
            checked={settings.hideBalance}
            onChange={(hideBalance) => saveSettings({ hideBalance })}
          />
          <Toggle
            label="Ringkas angka besar"
            hint="Contoh: Rp 1,5 jt di ringkasan Beranda"
            checked={settings.compactNumbers}
            onChange={(compactNumbers) => saveSettings({ compactNumbers })}
          />
          {NATIVE && (
            <Toggle
              label="Getaran halus"
              hint="Saat catatan berhasil disimpan"
              checked={settings.haptics}
              onChange={(haptics) => saveSettings({ haptics })}
            />
          )}
          {/* Only where there is likely to be a keyboard. */}
          <div className="hidden any-pointer-fine:block">
            <Toggle
              label="Pintasan keyboard"
              hint="Tekan ? untuk melihat daftarnya"
              checked={settings.shortcuts}
              onChange={(shortcuts) => saveSettings({ shortcuts })}
            />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2>Keuangan</h2>
        <Field label="Bulan dimulai pada tanggal" hint="Cocokkan dengan hari gajian atau kiriman uang saku.">
          <select
            className="input"
            value={settings.monthStartDay}
            onChange={(e) => saveSettings({ monthStartDay: Number(e.target.value) })}
          >
            {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
              <option key={day} value={day}>
                {day}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Peringatan anggaran" hint="Peringatan saat habis (100%) selalu aktif.">
          <select
            className="input"
            value={settings.warnAt}
            onChange={(e) => saveSettings({ warnAt: Number(e.target.value) })}
          >
            {[50, 60, 70, 75, 80, 85, 90, 95].map((n) => (
              <option key={n} value={n}>
                Saat terpakai {n}%
              </option>
            ))}
          </select>
        </Field>
        <Toggle
          label="Jatah harian"
          hint="Perkiraan sisa anggaran untuk hari ini, di Beranda"
          checked={settings.dailyBudget}
          onChange={(dailyBudget) => saveSettings({ dailyBudget })}
        />
      </section>

      <LockSettings />

      {!NATIVE && <Install />}

      <section>
        <h2 className="mb-1">Data</h2>
        <ul className="rows">
          {[
            ['/backup', 'Backup & pemulihan'],
            ['/sampah', 'Sampah'],
            ['/privasi', 'Privasi'],
            ['/tentang', 'Tentang AruSaku'],
            ...(release && !NATIVE ? [['/android', 'Aplikasi Android']] : []),
          ].map(([to, label]) => (
            <li key={to}>
              <Link to={to!} className="row font-semibold">
                {label}
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-danger mt-2" onClick={() => setResetting(true)}>
          Hapus semua data keuangan
        </button>
      </section>
      {resetting && <ResetDialog onClose={() => setResetting(false)} />}
    </div>
  )
}
