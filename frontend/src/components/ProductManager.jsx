import { useEffect, useState } from 'react'
import api from '../lib/api'

const INITIAL_FORM = {
  category_id: '',
  name: '',
  sku: '',
  cost_price: '',
  selling_price: '',
  stock_quantity: '0',
  unit: 'pcs',
  minimum_stock: '5',
  is_active: true,
}

function formatRupiah(value) {
  const number = Number(value ?? 0)
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(number)
}

export default function ProductManager({ isOwner, categoriesRefreshKey }) {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [meta, setMeta] = useState({ total: 0, active: 0, archived: 0, low_stock: 0 })

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState(isOwner ? 'all' : 'active')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [form, setForm] = useState(INITIAL_FORM)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState({ type: '', text: '' })

  useEffect(() => {
    let ignore = false

    async function loadCategories() {
      try {
        const response = await api.get('/api/categories')
        if (!ignore) {
          setCategories(response.data.data ?? [])
        }
      } catch {
        // Diabaikan, error utama ditangani di daftar produk
      }
    }

    loadCategories()

    return () => {
      ignore = true
    }
  }, [categoriesRefreshKey])

  useEffect(() => {
    let ignore = false

    async function loadProducts() {
      try {
        const params = {}
        if (search.trim()) params.search = search.trim()
        if (categoryFilter) params.category_id = categoryFilter
        if (isOwner && statusFilter) params.status = statusFilter
        if (lowStockOnly) params.low_stock = 1

        const response = await api.get('/api/products', { params })
        if (!ignore) {
          setProducts(response.data.data ?? [])
          if (response.data.meta) {
            setMeta(response.data.meta)
          }
        }
      } catch {
        if (!ignore) {
          setFeedback({ type: 'error', text: 'Gagal memuat daftar produk.' })
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadProducts()

    return () => {
      ignore = true
    }
  }, [search, categoryFilter, statusFilter, lowStockOnly, isOwner, reloadKey])

  function openCreateModal() {
    setEditingProduct(null)
    setForm({
      ...INITIAL_FORM,
      category_id: categories[0]?.id ? String(categories[0].id) : '',
    })
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(product) {
    setEditingProduct(product)
    setForm({
      category_id: String(product.category_id),
      name: product.name,
      sku: product.sku,
      cost_price: String(Number(product.cost_price)),
      selling_price: String(Number(product.selling_price)),
      stock_quantity: String(product.stock_quantity),
      unit: product.unit,
      minimum_stock: String(product.minimum_stock),
      is_active: Boolean(product.is_active),
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSaveProduct(event) {
    event.preventDefault()
    if (!isOwner) return

    setSubmitting(true)
    setFormError('')
    setFeedback({ type: '', text: '' })

    try {
      if (editingProduct) {
        const res = await api.put(`/api/products/${editingProduct.id}`, {
          category_id: Number(form.category_id),
          name: form.name,
          sku: form.sku,
          cost_price: Number(form.cost_price),
          selling_price: Number(form.selling_price),
          unit: form.unit,
          minimum_stock: Number(form.minimum_stock),
          is_active: Boolean(form.is_active),
        })
        setFeedback({ type: 'success', text: res.data.message })
      } else {
        const res = await api.post('/api/products', {
          category_id: Number(form.category_id),
          name: form.name,
          sku: form.sku,
          cost_price: Number(form.cost_price),
          selling_price: Number(form.selling_price),
          stock_quantity: Number(form.stock_quantity || 0),
          unit: form.unit,
          minimum_stock: Number(form.minimum_stock || 0),
          is_active: Boolean(form.is_active),
        })
        setFeedback({ type: 'success', text: res.data.message })
      }

      setModalOpen(false)
      setLoading(true)
      setReloadKey((prev) => prev + 1)
    } catch (err) {
      const errors = err.response?.data?.errors
      const firstValidationError = errors ? Object.values(errors)[0]?.[0] : null
      setFormError(
        firstValidationError ??
          err.response?.data?.message ??
          'Gagal menyimpan data produk.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleToggleActive(product) {
    if (!isOwner) return
    setFeedback({ type: '', text: '' })

    try {
      const res = await api.patch(`/api/products/${product.id}/toggle-active`)
      setFeedback({ type: 'success', text: res.data.message })
      setLoading(true)
      setReloadKey((prev) => prev + 1)
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message ?? 'Gagal mengubah status produk.',
      })
    }
  }

  async function handleDelete(product) {
    if (!isOwner) return
    if (!window.confirm(`Hapus permanen produk "${product.name}" (${product.sku})?`)) return

    setFeedback({ type: '', text: '' })

    try {
      const res = await api.delete(`/api/products/${product.id}`)
      setFeedback({ type: 'success', text: res.data.message })
      setLoading(true)
      setReloadKey((prev) => prev + 1)
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message ?? 'Produk gagal dihapus.',
      })
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Produk Aktif</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-400">{meta.active}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Stok Menipis</p>
          <p className="mt-1 text-2xl font-semibold text-amber-400">{meta.low_stock}</p>
        </div>
        {isOwner && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <p className="text-xs text-slate-400">Produk Arsip</p>
              <p className="mt-1 text-2xl font-semibold text-slate-300">{meta.archived}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <p className="text-xs text-slate-400">Total Katalog</p>
              <p className="mt-1 text-2xl font-semibold text-blue-400">{meta.total}</p>
            </div>
          </>
        )}
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Katalog Produk</h2>
            <p className="text-xs text-slate-400">
              {isOwner
                ? 'Kelola harga modal, harga jual, SKU, batas stok minimum, dan status arsip produk.'
                : 'Daftar produk aktif beserta harga jual dan ketersediaan stok terkini.'}
            </p>
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500"
            >
              + Tambah Produk
            </button>
          )}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setLoading(true)
              setSearch(e.target.value)
            }}
            placeholder="Cari nama produk atau SKU..."
            className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
          />

          <select
            value={categoryFilter}
            onChange={(e) => {
              setLoading(true)
              setCategoryFilter(e.target.value)
            }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
          >
            <option value="">Semua Kategori</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          {isOwner && (
            <select
              value={statusFilter}
              onChange={(e) => {
                setLoading(true)
                setStatusFilter(e.target.value)
              }}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
            >
              <option value="all">Semua Status</option>
              <option value="active">Aktif Saja</option>
              <option value="archived">Diarsipkan</option>
            </select>
          )}

          <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => {
                setLoading(true)
                setLowStockOnly(e.target.checked)
              }}
              className="h-4 w-4 rounded border-slate-600 accent-amber-500"
            />
            <span>Hanya stok menipis</span>
          </label>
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
                <th className="pb-3 pr-4">SKU & Produk</th>
                <th className="pb-3 pr-4">Kategori</th>
                {isOwner && <th className="pb-3 pr-4 text-right">Harga Modal</th>}
                <th className="pb-3 pr-4 text-right">Harga Jual</th>
                <th className="pb-3 pr-4 text-center">Stok</th>
                <th className="pb-3 pr-4 text-center">Status</th>
                {isOwner && <th className="pb-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={isOwner ? 7 : 5} className="py-8 text-center text-slate-400">
                    Memuat data produk...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={isOwner ? 7 : 5} className="py-8 text-center text-slate-400">
                    Tidak ada produk yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                products.map((product) => {
                  const isLowStock =
                    product.is_active && product.stock_quantity <= product.minimum_stock

                  return (
                    <tr key={product.id} className="hover:bg-slate-800/30">
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-slate-100">{product.name}</div>
                        <div className="font-mono text-xs text-slate-400">{product.sku}</div>
                      </td>
                      <td className="py-3.5 pr-4 text-slate-300">
                        {product.category?.name ?? '-'}
                      </td>
                      {isOwner && (
                        <td className="py-3.5 pr-4 text-right text-slate-400">
                          {formatRupiah(product.cost_price)}
                        </td>
                      )}
                      <td className="py-3.5 pr-4 text-right font-medium text-slate-100">
                        {formatRupiah(product.selling_price)}
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4 text-center">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            isLowStock
                              ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40'
                              : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          {product.stock_quantity} {product.unit}
                          {isLowStock ? ' • Menipis' : ''}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 text-center">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            product.is_active
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {product.is_active ? 'Aktif' : 'Arsip'}
                        </span>
                      </td>
                      {isOwner && (
                        <td className="space-x-2 whitespace-nowrap py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openEditModal(product)}
                            className="rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(product)}
                            className="rounded-md border border-amber-700/70 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-950/60"
                          >
                            {product.is_active ? 'Arsipkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(product)}
                            className="rounded-md border border-red-800/70 px-2.5 py-1 text-xs font-medium text-red-300 hover:bg-red-950/60"
                          >
                            Hapus
                          </button>
                        </td>
                      )}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen && isOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-100">
                {editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg px-2 py-1 text-sm text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prod-sku" className="mb-1 block text-xs text-slate-300">
                    Kode SKU *
                  </label>
                  <input
                    id="prod-sku"
                    type="text"
                    required
                    maxLength={50}
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="MIN-001"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm uppercase text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="prod-category" className="mb-1 block text-xs text-slate-300">
                    Kategori *
                  </label>
                  <select
                    id="prod-category"
                    required
                    value={form.category_id}
                    onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  >
                    <option value="" disabled>
                      Pilih kategori
                    </option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="prod-name" className="mb-1 block text-xs text-slate-300">
                  Nama Produk *
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  maxLength={150}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Air Mineral Botol 600ml"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prod-cost" className="mb-1 block text-xs text-slate-300">
                    Harga Modal (Rp) *
                  </label>
                  <input
                    id="prod-cost"
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.cost_price}
                    onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="prod-sell" className="mb-1 block text-xs text-slate-300">
                    Harga Jual (Rp) *
                  </label>
                  <input
                    id="prod-sell"
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.selling_price}
                    onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="prod-unit" className="mb-1 block text-xs text-slate-300">
                    Satuan *
                  </label>
                  <input
                    id="prod-unit"
                    type="text"
                    required
                    maxLength={50}
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="pcs / botol"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="prod-min" className="mb-1 block text-xs text-slate-300">
                    Stok Minimum *
                  </label>
                  <input
                    id="prod-min"
                    type="number"
                    min="0"
                    required
                    value={form.minimum_stock}
                    onChange={(e) => setForm({ ...form, minimum_stock: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="prod-stock" className="mb-1 block text-xs text-slate-300">
                    {editingProduct ? 'Stok Saat Ini' : 'Stok Awal'}
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    min="0"
                    disabled={Boolean(editingProduct)}
                    value={form.stock_quantity}
                    onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500 disabled:opacity-50"
                  />
                </div>
              </div>

              {editingProduct && (
                <p className="text-xs text-slate-400">
                  Perubahan jumlah stok dilakukan melalui menu Manajemen Stok agar setiap mutasi tercatat di log.
                </p>
              )}

              {formError && (
                <p role="alert" className="text-sm text-red-400">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}