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
    <div className="space-y-5">
      <header className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-accent">
              Manajemen
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-kasirna-text sm:text-3xl">
              Produk
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-kasirna-text-secondary">
              Pantau katalog, harga, dan ketersediaan stok produk.
            </p>
          </div>
          {isOwner && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90"
            >
              + Tambah Produk
            </button>
          )}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4">
          <p className="text-xs text-kasirna-text-muted">Produk Aktif</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-kasirna-success">{meta.active}</p>
        </div>
        <div className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4">
          <p className="text-xs text-kasirna-text-muted">Stok Menipis</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-kasirna-warning">{meta.low_stock}</p>
        </div>
        {isOwner && (
          <>
            <div className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4">
              <p className="text-xs text-kasirna-text-muted">Produk Arsip</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-kasirna-text-secondary">{meta.archived}</p>
            </div>
            <div className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4">
              <p className="text-xs text-kasirna-text-muted">Total Katalog</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-kasirna-text">{meta.total}</p>
            </div>
          </>
        )}
      </div>

      <section className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-kasirna-text sm:text-lg">Katalog Produk</h3>
            <p className="mt-1 text-xs text-kasirna-text-muted">
              {isOwner
                ? 'Kelola harga modal, harga jual, SKU, batas stok minimum, dan status arsip produk.'
                : 'Daftar produk aktif beserta harga jual dan ketersediaan stok terkini.'}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="block min-w-0">
            <span className="sr-only">Cari nama produk atau SKU</span>
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setLoading(true)
                setSearch(e.target.value)
              }}
              placeholder="Cari nama produk atau SKU..."
              className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent"
            />
          </label>

          <label className="block min-w-0">
            <span className="sr-only">Filter kategori</span>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setLoading(true)
                setCategoryFilter(e.target.value)
              }}
              className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
            >
              <option value="">Semua Kategori</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>

          {isOwner && (
            <label className="block min-w-0">
              <span className="sr-only">Filter status produk</span>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setLoading(true)
                  setStatusFilter(e.target.value)
                }}
                className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
              >
                <option value="all">Semua Status</option>
                <option value="active">Aktif Saja</option>
                <option value="archived">Diarsipkan</option>
              </select>
            </label>
          )}

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text-secondary">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => {
                setLoading(true)
                setLowStockOnly(e.target.checked)
              }}
              className="h-4 w-4 accent-kasirna-accent"
            />
            <span>Hanya stok menipis</span>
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

        <div className="mt-5 hidden overflow-x-auto lg:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-kasirna-border text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">
                <th className="pb-3 pr-4 font-semibold">SKU & Produk</th>
                <th className="pb-3 pr-4 font-semibold">Kategori</th>
                {isOwner && <th className="pb-3 pr-4 text-right font-semibold">Harga Modal</th>}
                <th className="pb-3 pr-4 text-right font-semibold">Harga Jual</th>
                <th className="pb-3 pr-4 text-center font-semibold">Stok</th>
                <th className="pb-3 pr-4 text-center font-semibold">Status</th>
                {isOwner && <th className="pb-3 text-right font-semibold">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-kasirna-border">
              {loading ? (
                <tr>
                  <td colSpan={isOwner ? 7 : 5} className="py-8 text-center text-sm text-kasirna-text-muted">
                    Memuat data produk...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={isOwner ? 7 : 5} className="py-8 text-center text-sm text-kasirna-text-muted">
                    Tidak ada produk yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                products.map((product) => {
                  const isLowStock =
                    product.is_active && product.stock_quantity <= product.minimum_stock

                  return (
                    <tr key={product.id} className="transition-colors hover:bg-kasirna-raised/50">
                      <td className="py-3.5 pr-4">
                        <div className="break-words font-semibold text-kasirna-text">{product.name}</div>
                        <div className="mt-0.5 font-kasirna-mono text-xs text-kasirna-text-muted">{product.sku}</div>
                      </td>
                      <td className="py-3.5 pr-4 text-kasirna-text-secondary">
                        {product.category?.name ?? '-'}
                      </td>
                      {isOwner && (
                        <td className="whitespace-nowrap py-3.5 pr-4 text-right tabular-nums text-kasirna-text-muted">
                          {formatRupiah(product.cost_price)}
                        </td>
                      )}
                      <td className="whitespace-nowrap py-3.5 pr-4 text-right font-semibold tabular-nums text-kasirna-text">
                        {formatRupiah(product.selling_price)}
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4 text-center">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums ${
                            isLowStock
                              ? 'border-kasirna-warning/40 bg-kasirna-warning/10 text-kasirna-warning'
                              : 'border-kasirna-border bg-kasirna-raised text-kasirna-text-secondary'
                          }`}
                        >
                          {product.stock_quantity} {product.unit}
                          {isLowStock ? ' • Menipis' : ''}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 text-center">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                            product.is_active
                              ? 'border-kasirna-success/40 bg-kasirna-success/10 text-kasirna-success'
                              : 'border-kasirna-border bg-kasirna-raised text-kasirna-text-muted'
                          }`}
                        >
                          {product.is_active ? 'Aktif' : 'Arsip'}
                        </span>
                      </td>
                      {isOwner && (
                        <td className="py-3.5 text-right">
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(product)}
                              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(product)}
                              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-warning/40 bg-kasirna-warning/10 px-3 py-2 text-xs font-medium text-kasirna-warning transition-colors hover:bg-kasirna-warning hover:text-kasirna-bg"
                            >
                              {product.is_active ? 'Arsipkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(product)}
                              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3 py-2 text-xs font-medium text-kasirna-danger transition-colors hover:bg-kasirna-danger hover:text-kasirna-bg"
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-5 space-y-3 lg:hidden">
          {loading ? (
            <p className="rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted">
              Memuat data produk...
            </p>
          ) : products.length === 0 ? (
            <p className="rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted">
              Tidak ada produk yang cocok dengan filter.
            </p>
          ) : (
            products.map((product) => {
              const isLowStock =
                product.is_active && product.stock_quantity <= product.minimum_stock

              return (
                <article
                  key={product.id}
                  className="min-w-0 rounded-kasirna-md border border-kasirna-border bg-kasirna-raised/60 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="break-words text-sm font-semibold leading-snug text-kasirna-text">
                        {product.name}
                      </h4>
                      <p className="mt-1 break-all font-kasirna-mono text-xs text-kasirna-text-muted">
                        {product.sku}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        product.is_active
                          ? 'border-kasirna-success/40 bg-kasirna-success/10 text-kasirna-success'
                          : 'border-kasirna-border bg-kasirna-panel text-kasirna-text-muted'
                      }`}
                    >
                      {product.is_active ? 'Aktif' : 'Arsip'}
                    </span>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                    <div className="min-w-0">
                      <dt className="text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">Kategori</dt>
                      <dd className="mt-0.5 break-words text-kasirna-text-secondary">
                        {product.category?.name ?? '-'}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">Stok</dt>
                      <dd className="mt-0.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums ${
                            isLowStock
                              ? 'border-kasirna-warning/40 bg-kasirna-warning/10 text-kasirna-warning'
                              : 'border-kasirna-border bg-kasirna-panel text-kasirna-text-secondary'
                          }`}
                        >
                          {product.stock_quantity} {product.unit}
                          {isLowStock ? ' • Menipis' : ''}
                        </span>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">Harga Jual</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-kasirna-text">
                        {formatRupiah(product.selling_price)}
                      </dd>
                    </div>
                    {isOwner && (
                      <div className="min-w-0">
                        <dt className="text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">Harga Modal</dt>
                        <dd className="mt-0.5 tabular-nums text-kasirna-text-muted">
                          {formatRupiah(product.cost_price)}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {isOwner && (
                    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-kasirna-border pt-3 sm:flex sm:flex-wrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-panel px-3 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(product)}
                        className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-warning/40 bg-kasirna-warning/10 px-3 py-2 text-xs font-medium text-kasirna-warning transition-colors hover:bg-kasirna-warning hover:text-kasirna-bg"
                      >
                        {product.is_active ? 'Arsipkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(product)}
                        className="col-span-2 inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3 py-2 text-xs font-medium text-kasirna-danger transition-colors hover:bg-kasirna-danger hover:text-kasirna-bg sm:col-span-1"
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </article>
              )
            })
          )}
        </div>
      </section>

      {modalOpen && isOwner && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center">
          <div className="my-auto max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-semibold text-kasirna-text">
                {editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
              </h3>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setModalOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-kasirna-md text-sm text-kasirna-text-muted transition-colors hover:bg-kasirna-raised hover:text-kasirna-text"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prod-sku" className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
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
                    className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 font-kasirna-mono text-sm uppercase text-kasirna-text transition-colors focus:border-kasirna-accent"
                  />
                </div>

                <div>
                  <label htmlFor="prod-category" className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
                    Kategori *
                  </label>
                  <select
                    id="prod-category"
                    required
                    value={form.category_id}
                    onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                    className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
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
                <label htmlFor="prod-name" className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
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
                  className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prod-cost" className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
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
                    className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
                  />
                </div>

                <div>
                  <label htmlFor="prod-sell" className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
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
                    className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="prod-unit" className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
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
                    className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
                  />
                </div>

                <div>
                  <label htmlFor="prod-min" className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
                    Stok Minimum *
                  </label>
                  <input
                    id="prod-min"
                    type="number"
                    min="0"
                    required
                    value={form.minimum_stock}
                    onChange={(e) => setForm({ ...form, minimum_stock: e.target.value })}
                    className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
                  />
                </div>

                <div>
                  <label htmlFor="prod-stock" className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
                    {editingProduct ? 'Stok Saat Ini' : 'Stok Awal'}
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    min="0"
                    disabled={Boolean(editingProduct)}
                    value={form.stock_quantity}
                    onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
                    className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </div>
              </div>

              {editingProduct && (
                <p className="text-xs leading-relaxed text-kasirna-text-muted">
                  Perubahan jumlah stok dilakukan melalui menu Manajemen Stok agar setiap mutasi tercatat di log.
                </p>
              )}

              {formError && (
                <p
                  role="alert"
                  className="rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3 py-2.5 text-sm text-kasirna-danger"
                >
                  {formError}
                </p>
              )}

              <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-4 py-2 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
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