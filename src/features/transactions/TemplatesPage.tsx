import { ArrowRightLeft, Pencil } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAll } from '../../db/hooks'
import { deleteTemplate, saveTemplate } from '../../db/ops'
import type { Template } from '../../domain/types'
import { AmountInput, Empty, Field, PageHeader } from '../../ui/bits'
import { Dialog } from '../../ui/Dialog'
import { attempt } from '../../ui/feedback'
import { Badge } from '../../ui/icons'
import { openTxForm } from './form-store'
import { Amount, useDescribe } from './TransactionList'

function TemplateForm({ template, onClose }: { template: Template; onClose: () => void }) {
  const [name, setName] = useState(template.name)
  const [amount, setAmount] = useState(template.amount)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const changed = { ...template, name: name.trim(), amount }
    if (await attempt(() => saveTemplate(changed, template.id), 'Favorit disimpan')) onClose()
  }
  return (
    <Dialog title="Ubah favorit" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nama">
          <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </Field>
        <AmountInput value={amount} onChange={setAmount} />
        <button type="submit" className="btn btn-primary w-full" disabled={!name.trim() || !amount}>
          Simpan
        </button>
        <button
          type="button"
          className="btn btn-danger w-full"
          onClick={async () => {
            if (await attempt(() => deleteTemplate(template.id), 'Favorit dihapus')) onClose()
          }}
        >
          Hapus dari Favorit
        </button>
      </form>
    </Dialog>
  )
}

export default function TemplatesPage() {
  const templates = useAll<Template>('templates')
  const describe = useDescribe()
  const [editing, setEditing] = useState<Template | null>(null)
  if (!templates) return null
  return (
    <>
      <PageHeader title="Favorit" back="/lainnya" />
      <p className="mb-2 text-sm text-muted">
        Ketuk untuk mencatat lagi dengan isian yang sama. Tanggal dan jam mengikuti saat ini.
      </p>
      {templates.length === 0 && (
        <Empty
          title="Belum ada favorit"
          body="Buka sebuah transaksi, lalu pilih Favoritkan. Cocok untuk makan siang, ongkos, atau pulsa."
        />
      )}
      <ul className="rows">
        {templates.map((t) => {
          const { title, wallet, category } = describe(t)
          return (
            <li key={t.id} className="flex items-center gap-1">
              <button
                type="button"
                className="row min-w-0"
                onClick={() => openTxForm({ mode: 'copy', tx: t })}
              >
                {category ? (
                  <Badge icon={category.icon} color={category.color} />
                ) : (
                  <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-sunken">
                    <ArrowRightLeft size={19} aria-hidden />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{t.name}</span>
                  <span className="block truncate text-sm text-muted">
                    {title} · {wallet}
                  </span>
                </span>
                <Amount tx={t} />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label={`Ubah favorit ${t.name}`}
                onClick={() => setEditing(t)}
              >
                <Pencil size={16} aria-hidden />
              </button>
            </li>
          )
        })}
      </ul>
      {editing && <TemplateForm template={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
