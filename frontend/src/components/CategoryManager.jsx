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
    <div className="grid gap-6 lg:grid-cols-12">
      {isOwner && (
        <section className="h-fit rounded-2xl border border-slate-800 bg-slate-900 p-6 lg:col-span-4">
          <h2 className="text-lg font-semibold text-slate-100">
            {editingCategory ? 'Edit Kategori' : 'Tambah Kategori Baru'}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Kelola pengelompokan produk agar pencarian di kasir lebih cepat.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="cat-name" className="mb-1.5 block text-sm text-slate-300">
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
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="cat-desc" className="mb-1.5 block text-sm text-slate-300">
                Deskripsi
              </label>
              <textarea
                id="cat-desc"
                rows={3}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Keterangan singkat kategori (opsional)"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-60"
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
                  className="rounded-lg border border-slate-700 px-3.5 py-2.5 text-sm text-slate-300 hover:bg-slate-800"
                >
                  Batal
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      <section
        className={`rounded-2xl border border-slate-800 bg-slate-900 p-6 ${
          isOwner ? 'lg:col-span-8' : 'lg:col-span-12'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Daftar Kategori</h2>
            <p className="text-xs text-slate-400">
              Kategori yang masih memiliki produk tidak dapat dihapus.
            </p>
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => {
              setLoading(true)
              setSearch(e.target.value)
            }}
            placeholder="Cari nama kategori..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500 sm:w-64"
          />
        </div>

        {feedback.text && (
          <div
            role="alert"
            className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
              feedback.type === 'error'
                ? 'border-red-800/70 bg-red-950/60 text-red-300'
                : 'border-emerald-800/70 bg-emerald-950/60 text-emerald-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <th className="pb-3 pr-4">Nama Kategori</th>
                <th className="pb-3 pr-4">Deskripsi</th>
                <th className="pb-3 pr-4 text-center">Jumlah Produk</th>
                {isOwner && <th className="pb-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={isOwner ? 4 : 3} className="py-8 text-center text-slate-400">
                    Memuat data kategori...
                  </td>
                </tr>
              ) : categories.length === 0 ? (
                <tr>
                  <td colSpan={isOwner ? 4 : 3} className="py-8 text-center text-slate-400">
                    Tidak ada kategori yang sesuai.
                  </td>
                </tr>
              ) : (
                categories.map((category) => (
                  <tr key={category.id} className="hover:bg-slate-800/30">
                    <td className="py-3.5 pr-4 font-medium text-slate-100">
                      {category.name}
                    </td>
                    <td className="py-3.5 pr-4 text-slate-400">
                      {category.description || '-'}
                    </td>
                    <td className="py-3.5 pr-4 text-center">
                      <span className="inline-flex rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300">
                        {category.products_count ?? 0} produk
                      </span>
                    </td>
                    {isOwner && (
                      <td className="space-x-2 whitespace-nowrap py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => startEdit(category)}
                          className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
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
                          className="rounded-md border border-red-800/70 px-2.5 py-1 text-xs font-medium text-red-300 hover:bg-red-950/60 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Hapus
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}