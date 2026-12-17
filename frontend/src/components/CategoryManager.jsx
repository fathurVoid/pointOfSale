import { useEffect, useState } from 'react'
import api from '../lib/api'

export default function CategoryManager({ isOwner, onCategoriesChanged }) {
  const [categories, setCategories] = useState([])
  const [search, setSearch] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [editingCategory, setEditingCategory] = useState(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [feedback, setFeedback] = useState({ type: '', text: '' })

  useEffect(() => {
    let ignore = false

    async function loadCategories() {
      try {
        const response = await api.get('/api/categories', {
          params: search.trim() ? { search: search.trim() } : {},
        })
        if (!ignore) {
          setCategories(response.data.data ?? [])
        }
      } catch {
        if (!ignore) {
          setFeedback({ type: 'error', text: 'Gagal memuat daftar kategori.' })
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadCategories()

    return () => {
      ignore = true
    }
  }, [search, reloadKey])

  function startEdit(category) {
    setEditingCategory(category)
    setName(category.name)
    setDescription(category.description ?? '')
    setFeedback({ type: '', text: '' })
  }

  function resetForm() {
    setEditingCategory(null)
    setName('')
    setDescription('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!isOwner) return

    setSubmitting(true)
    setFeedback({ type: '', text: '' })

    try {
      if (editingCategory) {
        const res = await api.put(`/api/categories/${editingCategory.id}`, {
          name,
          description: description || null,
        })
        setFeedback({ type: 'success', text: res.data.message })
      } else {
        const res = await api.post('/api/categories', {
          name,
          description: description || null,
        })
        setFeedback({ type: 'success', text: res.data.message })
      }

      resetForm()
      setLoading(true)
      setReloadKey((prev) => prev + 1)
      onCategoriesChanged?.()
    } catch (err) {
      const msg =
        err.response?.data?.errors?.name?.[0] ??
        err.response?.data?.message ??
        'Gagal menyimpan kategori.'
      setFeedback({ type: 'error', text: msg })
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(category) {
    if (!isOwner) return
    if (!window.confirm(`Hapus kategori "${category.name}"?`)) return

    setFeedback({ type: '', text: '' })

    try {
      const res = await api.delete(`/api/categories/${category.id}`)
      setFeedback({ type: 'success', text: res.data.message })
      if (editingCategory?.id === category.id) {
        resetForm()
      }
      setLoading(true)
      setReloadKey((prev) => prev + 1)
      onCategoriesChanged?.()
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message ?? 'Kategori gagal dihapus.',
      })
    }
  }

  return (
    <div className="space-y-5">
      <header className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel px-4 py-4 sm:px-5 sm:py-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-accent">
          Manajemen
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-kasirna-text sm:text-3xl">
          Kategori
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-kasirna-text-secondary">
          Kelola pengelompokan produk agar katalog dan pencarian di kasir lebih tertata.
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-12">
        {isOwner && (
          <section className="h-fit min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 sm:p-5 lg:col-span-4">
            <h3 className="text-base font-semibold text-kasirna-text sm:text-lg">
              {editingCategory ? 'Edit Kategori' : 'Tambah Kategori Baru'}
            </h3>
            <p className="mt-1 text-xs text-kasirna-text-muted">
              Kelola pengelompokan produk agar pencarian di kasir lebih cepat.
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="cat-name" className="mb-1.5 block text-sm font-medium text-kasirna-text-secondary">
                  Nama Kategori *
                </label>
                <input
                  id="cat-name"
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Minuman, Makanan Ringan"
                  className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2.5 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent"
                />
              </div>

              <div>
                <label htmlFor="cat-desc" className="mb-1.5 block text-sm font-medium text-kasirna-text-secondary">
                  Deskripsi
                </label>
                <textarea
                  id="cat-desc"
                  rows={3}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Keterangan singkat kategori (opsional)"
                  className="min-h-24 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2.5 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent"
                />
              </div>

              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting
                    ? 'Menyimpan...'
                    : editingCategory
                      ? 'Simpan Perubahan'
                      : 'Tambah Kategori'}
                </button>

                {editingCategory && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3.5 py-2.5 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </section>
        )}

        <section
          className={`min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 sm:p-5 ${
            isOwner ? 'lg:col-span-8' : 'lg:col-span-12'
          }`}
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-kasirna-text sm:text-lg">Daftar Kategori</h3>
              <p className="mt-1 text-xs text-kasirna-text-muted">
                Kategori yang masih memiliki produk tidak dapat dihapus.
              </p>
            </div>

            <label className="block w-full md:w-72">
              <span className="sr-only">Cari nama kategori</span>
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setLoading(true)
                  setSearch(e.target.value)
                }}
                placeholder="Cari nama kategori..."
                className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent"
              />
            </label>
          </div>

          {feedback.text && (
            <div
              role="alert"
              className={`mt-4 rounded-kasirna-md border px-4 py-3 text-sm ${
                feedback.type === 'error'
                  ? 'border-kasirna-danger/40 bg-kasirna-danger/10 text-kasirna-danger'
                  : 'border-kasirna-success/40 bg-kasirna-success/10 text-kasirna-success'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-kasirna-border text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">
                  <th className="pb-3 pr-4 font-semibold">Nama Kategori</th>
                  <th className="pb-3 pr-4 font-semibold">Deskripsi</th>
                  <th className="pb-3 pr-4 text-center font-semibold">Jumlah Produk</th>
                  {isOwner && <th className="pb-3 text-right font-semibold">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-kasirna-border">
                {loading ? (
                  <tr>
                    <td colSpan={isOwner ? 4 : 3} className="py-8 text-center text-sm text-kasirna-text-muted">
                      Memuat data kategori...
                    </td>
                  </tr>
                ) : categories.length === 0 ? (
                  <tr>
                    <td colSpan={isOwner ? 4 : 3} className="py-8 text-center text-sm text-kasirna-text-muted">
                      Tidak ada kategori yang sesuai.
                    </td>
                  </tr>
                ) : (
                  categories.map((category) => (
                    <tr key={category.id} className="transition-colors hover:bg-kasirna-raised/50">
                      <td className="break-words py-3.5 pr-4 font-semibold text-kasirna-text">
                        {category.name}
                      </td>
                      <td className="max-w-md break-words py-3.5 pr-4 text-kasirna-text-secondary">
                        {category.description || '-'}
                      </td>
                      <td className="py-3.5 pr-4 text-center">
                        <span className="inline-flex rounded-full border border-kasirna-border bg-kasirna-raised px-2.5 py-0.5 text-xs font-medium tabular-nums text-kasirna-text-secondary">
                          {category.products_count ?? 0} produk
                        </span>
                      </td>
                      {isOwner && (
                        <td className="py-3.5 text-right">
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(category)}
                              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={(category.products_count ?? 0) > 0}
                              title={
                                (category.products_count ?? 0) > 0
                                  ? 'Kategori masih memiliki produk'
                                  : 'Hapus kategori'
                              }
                              onClick={() => handleDelete(category)}
                              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3 py-2 text-xs font-medium text-kasirna-danger transition-colors hover:bg-kasirna-danger hover:text-kasirna-bg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-kasirna-danger/10 disabled:hover:text-kasirna-danger"
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-5 space-y-3 md:hidden">
            {loading ? (
              <p className="rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted">
                Memuat data kategori...
              </p>
            ) : categories.length === 0 ? (
              <p className="rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted">
                Tidak ada kategori yang sesuai.
              </p>
            ) : (
              categories.map((category) => (
                <article
                  key={category.id}
                  className="min-w-0 rounded-kasirna-md border border-kasirna-border bg-kasirna-raised/60 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h4 className="min-w-0 break-words text-sm font-semibold leading-snug text-kasirna-text">
                      {category.name}
                    </h4>
                    <span className="inline-flex shrink-0 rounded-full border border-kasirna-border bg-kasirna-panel px-2.5 py-0.5 text-xs font-medium tabular-nums text-kasirna-text-secondary">
                      {category.products_count ?? 0} produk
                    </span>
                  </div>
                  <p className="mt-2 break-words text-sm text-kasirna-text-secondary">
                    {category.description || '-'}
                  </p>

                  {isOwner && (
                    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-kasirna-border pt-3">
                      <button
                        type="button"
                        onClick={() => startEdit(category)}
                        className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-panel px-3 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={(category.products_count ?? 0) > 0}
                        title={
                          (category.products_count ?? 0) > 0
                            ? 'Kategori masih memiliki produk'
                            : 'Hapus kategori'
                        }
                        onClick={() => handleDelete(category)}
                        className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3 py-2 text-xs font-medium text-kasirna-danger transition-colors hover:bg-kasirna-danger hover:text-kasirna-bg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-kasirna-danger/10 disabled:hover:text-kasirna-danger"
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  )
}