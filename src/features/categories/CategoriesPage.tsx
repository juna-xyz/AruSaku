import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useCategories } from '../../db/hooks'
import { categoryUsage, deleteCategory, saveCategory, setCategoryArchived } from '../../db/ops'
import type { Category, CategoryKind } from '../../domain/types'
import { Appearance, Field, PageHeader, Segmented } from '../../ui/bits'
import { Dialog } from '../../ui/Dialog'
import { attempt, useAttemptOnce } from '../../ui/feedback'
import { Badge } from '../../ui/icons'

function CategoryForm({
  category,
  kind,
  all,
  onClose,
}: {
  category?: Category
  kind: CategoryKind
  all: Category[]
  onClose: () => void
}) {
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? 'more')
  const [color, setColor] = useState(category?.color ?? '#3f7f7a')
  const [moveTo, setMoveTo] = useState('')
  const [usage, setUsage] = useState<number | null>(null)
  const once = useAttemptOnce()

  async function submit(event: FormEvent) {
    event.preventDefault()
    const input = { name: name.trim(), kind, icon, color }
    if (await once(() => saveCategory(input, category?.id), 'Kategori disimpan')) onClose()
  }
  const run = async (work: () => Promise<unknown>, done: string) => {
    if (await attempt(work, done)) onClose()
  }

  return (
    <Dialog title={category ? 'Ubah kategori' : 'Kategori baru'} onClose={onClose}>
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
        <Appearance icon={icon} color={color} onIcon={setIcon} onColor={setColor} />
        <button type="submit" className="btn btn-primary w-full">
          Simpan
        </button>
      </form>
      {category && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <button
            type="button"
            className="btn w-full"
            onClick={() =>
              run(
                () => setCategoryArchived(category.id, !category.archived),
                category.archived ? 'Kategori diaktifkan' : 'Kategori diarsipkan',
              )
            }
          >
            {category.archived ? 'Aktifkan lagi' : 'Arsipkan'}
          </button>
          {usage === null ? (
            <button
              type="button"
              className="btn btn-danger w-full"
              onClick={async () => setUsage(await categoryUsage(category.id))}
            >
              Hapus kategori…
            </button>
          ) : (
            <>
              {usage > 0 && (
                <Field label={`${usage} catatan memakai kategori ini. Pindahkan ke:`}>
                  <select className="input" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                    <option value="">Pilih kategori</option>
                    {all
                      .filter((c) => c.kind === kind && c.id !== category.id && !c.archived)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </Field>
              )}
              <p className="text-sm text-muted">Anggaran khusus kategori ini ikut terhapus.</p>
              <button
                type="button"
                className="btn btn-danger w-full"
                disabled={usage > 0 && !moveTo}
                onClick={() =>
                  run(() => deleteCategory(category.id, moveTo || undefined), 'Kategori dihapus')
                }
              >
                Hapus permanen
              </button>
            </>
          )}
        </div>
      )}
    </Dialog>
  )
}

export default function CategoriesPage() {
  const categories = useCategories()
  const [kind, setKind] = useState<CategoryKind>('expense')
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  if (!categories) return null
  const items = categories
    .filter((c) => c.kind === kind)
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name, 'id'))

  return (
    <>
      <PageHeader title="Kategori" back="/lainnya">
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          <Plus size={16} aria-hidden /> Kategori
        </button>
      </PageHeader>
      <Segmented
        label="Jenis kategori"
        value={kind}
        onChange={setKind}
        options={[
          ['expense', 'Pengeluaran'],
          ['income', 'Pemasukan'],
        ]}
      />
      <ul className="rows mt-2">
        {items.map((c) => (
          <li key={c.id}>
            <button type="button" className="row" onClick={() => setEditing(c)}>
              <Badge icon={c.icon} color={c.color} />
              <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
              {c.archived && <span className="text-sm text-muted">Diarsipkan</span>}
            </button>
          </li>
        ))}
      </ul>
      {editing && (
        <CategoryForm
          category={editing === 'new' ? undefined : editing}
          kind={kind}
          all={categories}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
