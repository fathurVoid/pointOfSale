import { useEffect, useState } from 'react'
import api from '../lib/api'

const MOVEMENT_LABELS = {
  stock_in: 'Stok masuk',
  stock_out: 'Stok keluar',
  stock_adjustment: 'Penyesuaian',
  sale: 'Penjualan',
  cancellation_return: 'Pembatalan',
}

const ACTIONS = {
  in: {
    label: 'Stok masuk',
    endpoint: 'stock-in',
    field: 'quantity',
    fieldLabel: 'Jumlah masuk',
  },
  out: {
    label: 'Stok keluar',
    endpoint: 'stock-out',
    field: 'quantity',
    fieldLabel: 'Jumlah keluar',
  },
  adjust: {
    label: 'Penyesuaian stok',
    endpoint: 'stock-adjustment',
    field: 'new_stock',
    fieldLabel: 'Stok hasil hitung fisik',
  },
}

function formatDateTime(value) {
  if (!value) {
    return '-'
  }

  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function errorMessage(err) {
  const errors = err.response?.data?.errors

  if (errors) {
    const first = Object.values(errors)[0]
    if (Array.isArray(first) && first.length > 0) {
      return first[0]
    }
  }

  return err.response?.data?.message ?? 'Terjadi kesalahan. Coba lagi.'
}

export default function StockManager() {
  const [products, setProducts] = useState([])
  const [productMeta, setProductMeta] = useState({ active: 0, low_stock: 0 })
  const [search, setSearch] = useState('')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [loadingProducts, setLoadingProducts] = useState(true)

  const [movements, setMovements] = useState([])
  const [movementMeta, setMovementMeta] = useState({
    current_page: 1,
    last_page: 1,
    total: 0,
  })
  const [movementPage, setMovementPage] = useState(1)
  const [typeFilter, setTypeFilter] = useState('')
  const [productFilter, setProductFilter] = useState(null)
  const [loadingMovements, setLoadingMovements] = useState(true)

  const [reloadKey, setReloadKey] = useState(0)
  const [feedback, setFeedback] = useState({ type: '', text: '' })

  const [modal, setModal] = useState(null)
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let ignore = false

    async function loadProducts() {
      setLoadingProducts(true)

      try {
        const params = { status: 'active' }
        if (search.trim() !== '') {
          params.search = search.trim()
        }
        if (lowStockOnly) {
          params.low_stock = 1
        }

        const response = await api.get('/api/products', { params })

        if (!ignore) {
          setProducts(response.data.data ?? [])
          setProductMeta(response.data.meta ?? { active: 0, low_stock: 0 })
        }
      } catch {
        if (!ignore) {
          setFeedback({ type: 'error', text: 'Gagal memuat daftar stok.' })
        }
      } finally {
        if (!ignore) {
          setLoadingProducts(false)
        }
      }
    }

    loadProducts()

    return () => {
      ignore = true
    }
  }, [search, lowStockOnly, reloadKey])

  useEffect(() => {
    let ignore = false

    async function loadMovements() {
      setLoadingMovements(true)

      try {
        const params = { page: movementPage, per_page: 10 }
        if (typeFilter !== '') {
          params.movement_type = typeFilter
        }
        if (productFilter) {
          params.product_id = productFilter.id
        }

        const response = await api.get('/api/stock-movements', { params })

        if (!ignore) {
          setMovements(response.data.data ?? [])
          setMovementMeta(
            response.data.meta ?? { current_page: 1, last_page: 1, total: 0 },
          )
        }
      } catch {
        if (!ignore) {
          setFeedback({
            type: 'error',
            text: 'Gagal memuat riwayat pergerakan stok.',
          })
        }
      } finally {
        if (!ignore) {
          setLoadingMovements(false)
        }
      }
    }

    loadMovements()

    return () => {
      ignore = true
    }
  }, [movementPage, typeFilter, productFilter, reloadKey])

  function openModal(product, action) {
    setModal({ product, action })
    setValue('')
    setReason('')
    setFormError('')
  }

  function closeModal() {
    if (!submitting) {
      setModal(null)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (!modal) {
      return
    }

    if (value === '') {
      setFormError('Isi jumlah terlebih dahulu.')
      return
    }

    if (reason.trim() === '') {
      setFormError('Alasan wajib diisi.')
      return
    }

    const action = ACTIONS[modal.action]
    setSubmitting(true)
    setFormError('')

    try {
      const response = await api.post(
        `/api/products/${modal.product.id}/${action.endpoint}`,
        {
          [action.field]: Number(value),
          reason: reason.trim(),
        },
      )

      const movement = response.data.data
      setFeedback({
        type: 'success',
        text: `${response.data.message} ${modal.product.name}: ${movement.stock_before} → ${movement.stock_after}.`,
      })
      setModal(null)
      setMovementPage(1)
      setReloadKey((previous) => previous + 1)
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  function showHistoryOf(product) {
    setProductFilter({ id: product.id, name: product.name })
    setMovementPage(1)
  }

  function clearProductFilter() {
    setProductFilter(null)
    setMovementPage(1)
  }

  const activeAction = modal ? ACTIONS[modal.action] : null

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <p className="text-xs text-slate-400">Produk aktif</p>
          <p className="mt-1 text-2xl font-semibold text-slate-100">
            {productMeta.active ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <p className="text-xs text-slate-400">Stok menipis</p>
          <p className="mt-1 text-2xl font-semibold text-red-400">
            {productMeta.low_stock ?? 0}
          </p>
        </div>
      </section>

      {feedback.text && (
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-500/40 bg-red-600/10 text-red-300'
              : 'border-emerald-500/40 bg-emerald-600/10 text-emerald-300'
          }`}
        >
          {feedback.text}
        </p>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Stok Produk</h2>
            <p className="mt-1 text-xs text-slate-400">
              Tambah, kurangi, atau sesuaikan stok. Setiap perubahan tercatat di
              riwayat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama atau SKU"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
            />
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(event) => setLowStockOnly(event.target.checked)}
              />
              Hanya stok menipis
            </label>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-3 py-2">Produk</th>
                <th className="px-3 py-2">SKU</th>
                <th className="px-3 py-2 text-right">Stok</th>
                <th className="px-3 py-2 text-right">Minimum</th>
                <th className="px-3 py-2">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loadingProducts && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                    Memuat...
                  </td>
                </tr>
              )}

              {!loadingProducts && products.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                    Tidak ada produk.
                  </td>
                </tr>
              )}

              {!loadingProducts &&
                products.map((product) => {
                  const isLow =
                    Number(product.stock_quantity) <=
                    Number(product.minimum_stock)

                  return (
                    <tr
                      key={product.id}
                      className="border-b border-slate-800/60 text-slate-200"
                    >
                      <td className="px-3 py-3">{product.name}</td>
                      <td className="px-3 py-3 text-slate-400">{product.sku}</td>
                      <td className="px-3 py-3 text-right">
                        <span
                          className={`rounded-md px-2 py-0.5 font-medium ${
                            isLow
                              ? 'bg-red-600/20 text-red-300'
                              : 'text-slate-100'
                          }`}
                        >
                          {product.stock_quantity}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right text-slate-400">
                        {product.minimum_stock}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openModal(product, 'in')}
                            className="rounded-md bg-emerald-600/20 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-600 hover:text-white"
                          >
                            Masuk
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal(product, 'out')}
                            className="rounded-md bg-amber-600/20 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-600 hover:text-white"
                          >
                            Keluar
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal(product, 'adjust')}
                            className="rounded-md bg-blue-600/20 px-2.5 py-1 text-xs font-medium text-blue-300 hover:bg-blue-600 hover:text-white"
                          >
                            Sesuaikan
                          </button>
                          <button
                            type="button"
                            onClick={() => showHistoryOf(product)}
                            className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700"
                          >
                            Riwayat
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Riwayat Pergerakan Stok
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Total {movementMeta.total ?? 0} catatan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {productFilter && (
              <button
                type="button"
                onClick={clearProductFilter}
                className="rounded-lg border border-blue-500/40 bg-blue-600/10 px-3 py-1.5 text-xs text-blue-300 hover:bg-blue-600 hover:text-white"
              >
                Produk: {productFilter.name} ✕
              </button>
            )}
            <select
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(event.target.value)
                setMovementPage(1)
              }}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
            >
              <option value="">Semua jenis</option>
              {Object.entries(MOVEMENT_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-3 py-2">Waktu</th>
                <th className="px-3 py-2">Produk</th>
                <th className="px-3 py-2">Jenis</th>
                <th className="px-3 py-2 text-right">Jumlah</th>
                <th className="px-3 py-2 text-right">Sebelum → Sesudah</th>
                <th className="px-3 py-2">Oleh</th>
                <th className="px-3 py-2">Alasan</th>
              </tr>
            </thead>
            <tbody>
              {loadingMovements && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                    Memuat...
                  </td>
                </tr>
              )}

              {!loadingMovements && movements.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                    Belum ada riwayat.
                  </td>
                </tr>
              )}

              {!loadingMovements &&
                movements.map((movement) => (
                  <tr
                    key={movement.id}
                    className="border-b border-slate-800/60 text-slate-200"
                  >
                    <td className="px-3 py-3 text-slate-400">
                      {formatDateTime(movement.created_at)}
                    </td>
                    <td className="px-3 py-3">
                      {movement.product?.name ?? '-'}
                    </td>
                    <td className="px-3 py-3">
                      {MOVEMENT_LABELS[movement.movement_type] ??
                        movement.movement_type}
                    </td>
                    <td className="px-3 py-3 text-right">{movement.quantity}</td>
                    <td className="px-3 py-3 text-right">
                      {movement.stock_before} → {movement.stock_after}
                    </td>
                    <td className="px-3 py-3 text-slate-400">
                      {movement.user?.name ?? '-'}
                    </td>
                    <td className="px-3 py-3 text-slate-400">
                      {movement.reason ?? '-'}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-sm text-slate-400">
          <span>
            Halaman {movementMeta.current_page} dari {movementMeta.last_page}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={movementPage <= 1 || loadingMovements}
              onClick={() => setMovementPage((previous) => previous - 1)}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={
                movementPage >= movementMeta.last_page || loadingMovements
              }
              onClick={() => setMovementPage((previous) => previous + 1)}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </section>

      {modal && activeAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl"
          >
            <div>
              <h3 className="text-lg font-semibold text-slate-100">
                {activeAction.label}
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                {modal.product.name} (stok saat ini:{' '}
                {modal.product.stock_quantity})
              </p>
            </div>

            <div>
              <label
                htmlFor="stock-value"
                className="mb-1.5 block text-sm text-slate-300"
              >
                {activeAction.fieldLabel}
              </label>
              <input
                id="stock-value"
                type="number"
                min={modal.action === 'adjust' ? 0 : 1}
                step="1"
                required
                value={value}
                onChange={(event) => setValue(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="stock-reason"
                className="mb-1.5 block text-sm text-slate-300"
              >
                Alasan
              </label>
              <input
                id="stock-reason"
                type="text"
                maxLength={255}
                required
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-blue-500"
                placeholder="Contoh: barang datang dari supplier"
              />
            </div>

            {formError && (
              <p role="alert" className="text-sm text-red-400">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}