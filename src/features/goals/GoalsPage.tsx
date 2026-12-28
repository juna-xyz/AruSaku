import { Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAll, useBalances } from '../../db/hooks'
import { addGoalEntry, deleteGoal, deleteGoalEntry, saveGoal } from '../../db/ops'
import { wholePercent } from '../../domain/finance'
import { goalSaved, requiredSaving } from '../../domain/planning'
import type { Goal, GoalEntry } from '../../domain/types'
import { formatDate, todayISO } from '../../lib/date'
import { sum } from '../../lib/money'
import { AmountInput, Appearance, Empty, Field, Money, PageHeader, Progress, Segmented } from '../../ui/bits'
import { Dialog } from '../../ui/Dialog'
import { attempt, confirm, useAttemptOnce } from '../../ui/feedback'
import { Badge } from '../../ui/icons'

function GoalForm({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal?.target ?? 0)
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? '')
  const [icon, setIcon] = useState(goal?.icon ?? 'save')
  const [color, setColor] = useState(goal?.color ?? '#2f6b4f')
  const once = useAttemptOnce()

  async function submit(event: FormEvent) {
    event.preventDefault()
    const input = { name: name.trim(), target, targetDate: targetDate || undefined, icon, color }
    if (await once(() => saveGoal(input, goal?.id), 'Target disimpan')) onClose()
  }

  return (
    <Dialog title={goal ? 'Ubah target' : 'Target baru'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nama target">
          <input
            className="input"
            data-autofocus
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <AmountInput label="Jumlah target" value={target} onChange={setTarget} />
        <Field label="Tanggal target (opsional)">
          <input
            type="date"
            className="input"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
        </Field>
        <Appearance icon={icon} color={color} onIcon={setIcon} onColor={setColor} />
        <button type="submit" className="btn btn-primary w-full" disabled={!target}>
          Simpan
        </button>
      </form>
    </Dialog>
  )
}

function GoalDetail({
  goal,
  entries,
  available,
  onEdit,
  onClose,
}: {
  goal: Goal
  entries: GoalEntry[]
  /** Money in wallets not yet marked for any goal. */
  available: number
  onEdit: () => void
  onClose: () => void
}) {
  const [direction, setDirection] = useState<'in' | 'out'>('in')
  const [amount, setAmount] = useState(0)
  const [note, setNote] = useState('')
  const once = useAttemptOnce()
  const own = entries.filter((e) => e.goalId === goal.id).sort((a, b) => b.createdAt - a.createdAt)
  const saved = goalSaved(entries, goal.id)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const value = direction === 'in' ? amount : -amount
    const done = direction === 'in' ? 'Dana ditandai' : 'Dana dilepas'
    if (await once(() => addGoalEntry(goal.id, value, todayISO(), note.trim()), done)) {
      setAmount(0)
      setNote('')
    }
  }
  const removeEntry = async (id: string) => {
    const ok = await confirm({
      title: 'Hapus catatan ini?',
      body: 'Catatan tabungan ini tidak bisa dikembalikan. Saldo dompet tidak berubah.',
      confirmLabel: 'Hapus',
      danger: true,
    })
    if (ok) await attempt(() => deleteGoalEntry(id), 'Catatan dihapus')
  }
  const remove = async () => {
    onClose()
    const ok = await confirm({
      title: `Hapus ${goal.name}?`,
      body: 'Riwayat setoran target ini ikut terhapus. Saldo dompet tidak berubah.',
      confirmLabel: 'Hapus target',
      danger: true,
    })
    if (ok) await attempt(() => deleteGoal(goal.id), 'Target dihapus')
  }

  return (
    <Dialog title={goal.name} onClose={onClose}>
      <Money value={saved} className="block text-2xl" />
      <p className="mb-2 text-sm text-muted">
        dari <Money value={goal.target} />
      </p>
      <Progress ratio={saved / goal.target} label="Progres target" />
      {saved < 0 && (
        <p className="mt-2 text-sm font-semibold text-danger">
          Penarikan melebihi setoran, biasanya karena penggabungan backup. Hapus catatan yang ganda.
        </p>
      )}
      <form onSubmit={submit} className="mt-3 space-y-3">
        <Segmented
          label="Aksi"
          value={direction}
          onChange={setDirection}
          options={[
            ['in', 'Setor'],
            ['out', 'Tarik'],
          ]}
        />
        <AmountInput label="Jumlah" value={amount} onChange={setAmount} />
        {direction === 'in' && amount > available && (
          <p className="text-sm font-semibold text-amber">
            Melebihi uang di dompet yang belum ditandai untuk target lain.
          </p>
        )}
        <Field label="Catatan (opsional)">
          <input className="input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <button type="submit" className="btn btn-primary w-full" disabled={!amount}>
          {direction === 'in' ? 'Setor ke target' : 'Tarik dari target'}
        </button>
      </form>
      {own.length > 0 && (
        <ul className="rows mt-3 text-sm">
          {own.map((e) => (
            <li key={e.id} className="flex items-center gap-2 py-1">
              <span className="min-w-0 flex-1 truncate">
                {formatDate(e.date)}
                {e.note && ` · ${e.note}`}
              </span>
              <Money value={e.amount} sign />
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label="Hapus catatan ini"
                onClick={() => removeEntry(e.id)}
              >
                <Trash2 size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button type="button" className="btn" onClick={onEdit}>
          Ubah
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            onClose()
            void attempt(
              () => saveGoal({ archived: !goal.archived }, goal.id),
              goal.archived ? 'Target diaktifkan' : 'Target diarsipkan',
            )
          }}
        >
          {goal.archived ? 'Aktifkan' : 'Arsipkan'}
        </button>
        <button type="button" className="btn btn-danger" onClick={remove}>
          Hapus
        </button>
      </div>
    </Dialog>
  )
}

export default function GoalsPage() {
  const goals = useAll<Goal>('goals')
  const entries = useAll<GoalEntry>('goalEntries')
  const balances = useBalances()
  const [editing, setEditing] = useState<Goal | 'new' | null>(null)
  const [openId, setOpenId] = useState('')
  if (!goals || !entries || !balances) return null

  const today = todayISO()
  const allocated = sum(goals.filter((g) => !g.archived).map((g) => goalSaved(entries, g.id)))
  const open = goals.find((g) => g.id === openId)

  return (
    <>
      <PageHeader title="Target tabungan" back="/lainnya">
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden /> Target
        </button>
      </PageHeader>
      <p className="mb-3 text-sm text-muted">
        Setor berarti <strong>menandai</strong> uang yang sudah ada di dompetmu. Saldo total tidak berubah,
        sehingga tabungan tidak pernah terhitung dua kali.
      </p>
      {goals.length === 0 && (
        <Empty title="Belum ada target" body="Buat target untuk hal yang ingin kamu beli atau capai." />
      )}
      <ul className="rows">
        {[...goals]
          .sort((a, b) => Number(a.archived) - Number(b.archived))
          .map((g) => {
            const saved = goalSaved(entries, g.id)
            const plan = g.targetDate ? requiredSaving(g.target - saved, today, g.targetDate) : null
            return (
              <li key={g.id}>
                <button type="button" className="row" onClick={() => setOpenId(g.id)}>
                  <Badge icon={g.icon} color={g.color} />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex justify-between gap-2">
                      <span className="truncate font-semibold">{g.name}</span>
                      <span className="text-sm text-muted">{wholePercent(saved / g.target)}%</span>
                    </span>
                    <span className="block">
                      <Progress ratio={saved / g.target} label={`Progres ${g.name}`} />
                    </span>
                    <span className="block text-sm text-muted">
                      <Money value={saved} /> / <Money value={g.target} />
                      {g.archived && ' · diarsipkan'}
                      {g.targetDate && ` · ${formatDate(g.targetDate)}`}
                    </span>
                    {plan && (
                      <span className="block text-sm">
                        Perlu <Money value={plan.perWeek} /> per minggu atau <Money value={plan.perMonth} />{' '}
                        per bulan
                      </span>
                    )}
                    {g.targetDate && g.targetDate < today && saved < g.target && (
                      <span className="block text-sm font-semibold text-amber">Tanggal target terlewat</span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
      </ul>
      {editing && (
        <GoalForm goal={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
      )}
      {open && (
        <GoalDetail
          goal={open}
          entries={entries}
          available={sum(balances.values()) - allocated}
          onClose={() => setOpenId('')}
          onEdit={() => {
            setOpenId('')
            setEditing(open)
          }}
        />
      )}
    </>
  )
}
