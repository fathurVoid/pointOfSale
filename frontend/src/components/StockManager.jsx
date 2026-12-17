import { useEffect, useRef, useState } from 'react'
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

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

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
  const [productsError, setProductsError] = useState('')

  const [movements, setMovements] = useState([])
  const [movementMeta, setMovementMeta] = useState({
    current_page: 1,
    last_page: 1,
    total: 0,
  })
  const [movementPage, setMovementPage] = useState(1)
  const [typeFilter, setTypeFilter] = useState('')
  const [productFilter, setProductFilter] = useState(null)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [loadingMovements, setLoadingMovements] = useState(true)
  const [movementsError, setMovementsError] = useState('')

  const [reloadKey, setReloadKey] = useState(0)
  const [notice, setNotice] = useState('')

  const [modal, setModal] = useState(null)
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submittingRef = useRef(false)
  const triggerRef = useRef(null)
  const modalRef = useRef(null)

  const dateRangeInvalid =
    startDate !== '' && endDate !== '' && endDate < startDate
  const isModalOpen = modal !== null
  const isLoadingMovements = loadingMovements && !dateRangeInvalid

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
          setProductsError('')
        }
      } catch {
        if (!ignore) {
          setProductsError('Gagal memuat daftar stok.')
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
    if (dateRangeInvalid) {
      return undefined
    }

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
        if (startDate !== '') {
          params.start_date = startDate
        }
        if (endDate !== '') {
          params.end_date = endDate
        }

        const response = await api.get('/api/stock-movements', { params })

        if (!ignore) {
          setMovements(response.data.data ?? [])
          setMovementMeta(
            response.data.meta ?? { current_page: 1, last_page: 1, total: 0 },
          )
          setMovementsError('')
        }
      } catch {
        if (!ignore) {
          setMovementsError('Gagal memuat riwayat pergerakan stok.')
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
  }, [
    movementPage,
    typeFilter,
    productFilter,
    startDate,
    endDate,
    dateRangeInvalid,
    reloadKey,
  ])

  useEffect(() => {
    if (!isModalOpen) {
      return undefined
    }

    const trigger = triggerRef.current
    document.getElementById('stock-value')?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        if (!submittingRef.current) {
          setModal(null)
        }
        return
      }

      if (event.key !== 'Tab' || !modalRef.current) {
        return
      }

      const focusable = modalRef.current.querySelectorAll(FOCUSABLE_SELECTOR)

      if (focusable.length === 0) {
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      trigger?.focus?.()
    }
  }, [isModalOpen])

  function openModal(product, action, event) {
    triggerRef.current = event.currentTarget
    setModal({ product, action })
    setValue('')
    setReason('')
    setFormError('')
  }

  function closeModal() {
    if (!submittingRef.current) {
      setModal(null)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (submittingRef.current || !modal) {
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

    submittingRef.current = true
    setSubmitting(true)
    setFormError('')
    setNotice('')

    try {
      const response = await api.post(
        `/api/products/${modal.product.id}/${action.endpoint}`,
        {
          [action.field]: Number(value),
          reason: reason.trim(),
        },
      )

      const movement = response.data.data
      setNotice(
        `${response.data.message} ${modal.product.name}: ${movement.stock_before} → ${movement.stock_after}.`,
      )
      setModal(null)
      setMovementPage(1)
      setReloadKey((previous) => previous + 1)
    } catch (err) {
      setFormError(errorMessage(err))
    } finally {
      submittingRef.current = false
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

  function clearDates() {
    setStartDate('')
    setEndDate('')
    setMovementPage(1)
  }

  const activeAction = modal ? ACTIONS[modal.action] : null

  return (
    <div className="space-y-5">
      <header className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel px-4 py-4 sm:px-5 sm:py-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-accent">
          Inventaris
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-kasirna-text sm:text-3xl">
          Stok
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-kasirna-text-secondary">
          Pantau stok produk aktif, catat pergerakan barang, dan sesuaikan hasil hitung fisik.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4">
          <p className="text-xs text-kasirna-text-muted">Produk aktif</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-kasirna-text">
            {productMeta.active ?? 0}
          </p>
        </div>
        <div className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4">
          <p className="text-xs text-kasirna-text-muted">Stok menipis</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-kasirna-warning">
            {productMeta.low_stock ?? 0}
          </p>
        </div>
      </section>

      {notice && (
        <p
          role="status"
          className="rounded-kasirna-md border border-kasirna-success/40 bg-kasirna-success/10 px-4 py-3 text-sm text-kasirna-success"
        >
          {notice}
        </p>
      )}

      <section className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-kasirna-text sm:text-lg">Stok Produk</h3>
            <p className="mt-1 max-w-2xl text-xs text-kasirna-text-muted">
              Tambah, kurangi, atau sesuaikan stok. Setiap perubahan tercatat di
              riwayat. Produk yang diarsipkan tidak dapat diubah stoknya.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:w-auto">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama atau SKU"
              aria-label="Cari produk"
              className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent sm:w-64"
            />
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text-secondary">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(event) => setLowStockOnly(event.target.checked)}
                className="h-4 w-4 accent-kasirna-accent"
              />
              <span>Hanya stok menipis</span>
            </label>
          </div>
        </div>

        {productsError && (
          <p
            role="alert"
            className="mt-4 rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-4 py-3 text-sm text-kasirna-danger"
          >
            {productsError}
          </p>
        )}

        <div
          className={`mt-5 hidden overflow-x-auto transition-opacity lg:block ${
            loadingProducts ? 'opacity-60' : ''
          }`}
          aria-busy={loadingProducts}
        >
          <table className="w-full text-left text-sm">
            <thead className="border-b border-kasirna-border text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">Produk</th>
                <th className="px-3 py-2 font-semibold">SKU</th>
                <th className="px-3 py-2 text-right font-semibold">Stok</th>
                <th className="px-3 py-2 text-right font-semibold">Minimum</th>
                <th className="px-3 py-2 font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kasirna-border">
              {loadingProducts && products.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-sm text-kasirna-text-muted">
                    Memuat...
                  </td>
                </tr>
              )}

              {!loadingProducts && products.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-sm text-kasirna-text-muted">
                    Tidak ada produk.
                  </td>
                </tr>
              )}

              {products.map((product) => {
                const isLow =
                  Number(product.stock_quantity) <=
                  Number(product.minimum_stock)
                const isCritical = Number(product.stock_quantity) <= 0

                return (
                  <tr
                    key={product.id}
                    className="text-kasirna-text transition-colors hover:bg-kasirna-raised/50"
                  >
                    <td className="break-words px-3 py-3.5 font-medium text-kasirna-text">{product.name}</td>
                    <td className="whitespace-nowrap px-3 py-3.5 font-kasirna-mono text-xs text-kasirna-text-muted">{product.sku}</td>
                    <td className="px-3 py-3.5 text-right">
                      <div className="flex flex-col items-end gap-1">
                        <span
                          className={`rounded-kasirna-sm border px-2 py-0.5 text-sm font-semibold tabular-nums ${
                            isCritical
                              ? 'border-kasirna-danger/40 bg-kasirna-danger/10 text-kasirna-danger'
                              : isLow
                                ? 'border-kasirna-warning/40 bg-kasirna-warning/10 text-kasirna-warning'
                                : 'border-kasirna-border bg-kasirna-raised text-kasirna-text'
                          }`}
                        >
                          {product.stock_quantity} {product.unit}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            isCritical
                              ? 'text-kasirna-danger'
                              : isLow
                                ? 'text-kasirna-warning'
                                : 'text-kasirna-text-muted'
                          }`}
                        >
                          {isCritical ? 'Kritis' : isLow ? 'Menipis' : 'Normal'}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right tabular-nums text-kasirna-text-secondary">
                      {product.minimum_stock}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={(event) => openModal(product, 'in', event)}
                          className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-success/40 bg-kasirna-success/10 px-3 py-2 text-xs font-medium text-kasirna-success transition-colors hover:bg-kasirna-success hover:text-kasirna-bg"
                        >
                          Masuk
                        </button>
                        <button
                          type="button"
                          onClick={(event) => openModal(product, 'out', event)}
                          className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-warning/40 bg-kasirna-warning/10 px-3 py-2 text-xs font-medium text-kasirna-warning transition-colors hover:bg-kasirna-warning hover:text-kasirna-bg"
                        >
                          Keluar
                        </button>
                        <button
                          type="button"
                          onClick={(event) =>
                            openModal(product, 'adjust', event)
                          }
                          className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-accent/40 bg-kasirna-accent/10 px-3 py-2 text-xs font-medium text-kasirna-accent transition-colors hover:bg-kasirna-accent hover:text-kasirna-bg"
                        >
                          Sesuaikan
                        </button>
                        <button
                          type="button"
                          onClick={() => showHistoryOf(product)}
                          className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-xs font-medium text-kasirna-text-secondary transition-colors hover:border-kasirna-text-muted/60 hover:text-kasirna-text"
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

        <div
          className={`mt-5 space-y-3 transition-opacity lg:hidden ${
            loadingProducts ? 'opacity-60' : ''
          }`}
          aria-busy={loadingProducts}
        >
          {loadingProducts && products.length === 0 && (
            <p className="rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted">
              Memuat...
            </p>
          )}

          {!loadingProducts && products.length === 0 && (
            <p className="rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted">
              Tidak ada produk.
            </p>
          )}

          {products.map((product) => {
            const isLow =
              Number(product.stock_quantity) <=
              Number(product.minimum_stock)
            const isCritical = Number(product.stock_quantity) <= 0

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
                      isCritical
                        ? 'border-kasirna-danger/40 bg-kasirna-danger/10 text-kasirna-danger'
                        : isLow
                          ? 'border-kasirna-warning/40 bg-kasirna-warning/10 text-kasirna-warning'
                          : 'border-kasirna-success/40 bg-kasirna-success/10 text-kasirna-success'
                    }`}
                  >
                    {isCritical ? 'Kritis' : isLow ? 'Menipis' : 'Normal'}
                  </span>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div className="min-w-0">
                    <dt className="text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">Stok Saat Ini</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-kasirna-text">
                      {product.stock_quantity} {product.unit}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">Stok Minimum</dt>
                    <dd className="mt-0.5 tabular-nums text-kasirna-text-secondary">
                      {product.minimum_stock} {product.unit}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-kasirna-border pt-3">
                  <button
                    type="button"
                    onClick={(event) => openModal(product, 'in', event)}
                    className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-success/40 bg-kasirna-success/10 px-3 py-2 text-xs font-medium text-kasirna-success transition-colors hover:bg-kasirna-success hover:text-kasirna-bg"
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    onClick={(event) => openModal(product, 'out', event)}
                    className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-warning/40 bg-kasirna-warning/10 px-3 py-2 text-xs font-medium text-kasirna-warning transition-colors hover:bg-kasirna-warning hover:text-kasirna-bg"
                  >
                    Keluar
                  </button>
                  <button
                    type="button"
                    onClick={(event) => openModal(product, 'adjust', event)}
                    className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-accent/40 bg-kasirna-accent/10 px-3 py-2 text-xs font-medium text-kasirna-accent transition-colors hover:bg-kasirna-accent hover:text-kasirna-bg"
                  >
                    Sesuaikan
                  </button>
                  <button
                    type="button"
                    onClick={() => showHistoryOf(product)}
                    className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-panel px-3 py-2 text-xs font-medium text-kasirna-text-secondary transition-colors hover:border-kasirna-text-muted/60 hover:text-kasirna-text"
                  >
                    Riwayat
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-kasirna-text sm:text-lg">
              Riwayat Pergerakan Stok
            </h3>
            <p className="mt-1 text-xs text-kasirna-text-muted">
              Total {movementMeta.total ?? 0} catatan.
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end xl:w-auto xl:justify-end">
            {productFilter && (
              <button
                type="button"
                onClick={clearProductFilter}
                className="inline-flex min-h-11 max-w-full items-center justify-center self-start break-words rounded-kasirna-md border border-kasirna-accent/40 bg-kasirna-accent/10 px-3 py-2 text-left text-xs font-medium text-kasirna-accent transition-colors hover:bg-kasirna-accent hover:text-kasirna-bg sm:self-auto"
              >
                Produk: {productFilter.name} ✕
              </button>
            )}

            <label className="flex min-w-0 flex-col gap-1 text-xs text-kasirna-text-muted sm:flex-row sm:items-center sm:gap-2">
              Dari
              <input
                type="date"
                value={startDate}
                onChange={(event) => {
                  setStartDate(event.target.value)
                  setMovementPage(1)
                }}
                className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent sm:w-auto"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs text-kasirna-text-muted sm:flex-row sm:items-center sm:gap-2">
              Sampai
              <input
                type="date"
                value={endDate}
                onChange={(event) => {
                  setEndDate(event.target.value)
                  setMovementPage(1)
                }}
                className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent sm:w-auto"
              />
            </label>
            {(startDate !== '' || endDate !== '') && (
              <button
                type="button"
                onClick={clearDates}
                className="inline-flex min-h-11 items-center justify-center self-start rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-xs font-medium text-kasirna-text-secondary transition-colors hover:border-kasirna-text-muted/60 hover:text-kasirna-text sm:self-auto"
              >
                Reset tanggal
              </button>
            )}

            <select
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(event.target.value)
                setMovementPage(1)
              }}
              aria-label="Filter jenis pergerakan"
              className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent sm:w-auto"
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

        {dateRangeInvalid && (
          <p
            role="alert"
            className="mt-4 rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-4 py-3 text-sm text-kasirna-danger"
          >
            Tanggal akhir tidak boleh lebih awal dari tanggal mulai.
          </p>
        )}

        {movementsError && (
          <p
            role="alert"
            className="mt-4 rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-4 py-3 text-sm text-kasirna-danger"
          >
            {movementsError}
          </p>
        )}

        <div
          className={`mt-5 hidden overflow-x-auto transition-opacity lg:block ${
            isLoadingMovements ? 'opacity-60' : ''
          }`}
          aria-busy={isLoadingMovements}
        >
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-kasirna-border text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">Waktu</th>
                <th className="px-3 py-2 font-semibold">Produk</th>
                <th className="px-3 py-2 font-semibold">Jenis</th>
                <th className="px-3 py-2 text-right font-semibold">Jumlah</th>
                <th className="px-3 py-2 text-right font-semibold">Sebelum → Sesudah</th>
                <th className="px-3 py-2 font-semibold">Oleh</th>
                <th className="px-3 py-2 font-semibold">Alasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kasirna-border">
              {isLoadingMovements && movements.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-kasirna-text-muted">
                    Memuat...
                  </td>
                </tr>
              )}

              {!isLoadingMovements && movements.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-kasirna-text-muted">
                    Belum ada riwayat.
                  </td>
                </tr>
              )}

              {movements.map((movement) => (
                <tr
                  key={movement.id}
                  className="text-kasirna-text transition-colors hover:bg-kasirna-raised/50"
                >
                  <td className="whitespace-nowrap px-3 py-3.5 tabular-nums text-kasirna-text-muted">
                    {formatDateTime(movement.created_at)}
                  </td>
                  <td className="break-words px-3 py-3.5 font-medium text-kasirna-text">
                    {movement.product?.name ?? '-'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-kasirna-text-secondary">
                    {MOVEMENT_LABELS[movement.movement_type] ??
                      movement.movement_type}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold tabular-nums text-kasirna-text">
                    {movement.quantity}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right tabular-nums text-kasirna-text-secondary">
                    {movement.stock_before} → {movement.stock_after}
                  </td>
                  <td className="px-3 py-3.5 text-kasirna-text-secondary">
                    {movement.user?.name ?? '-'}
                  </td>
                  <td className="break-words px-3 py-3.5 text-kasirna-text-muted">
                    {movement.reason ?? '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div
          className={`mt-5 space-y-3 transition-opacity lg:hidden ${
            isLoadingMovements ? 'opacity-60' : ''
          }`}
          aria-busy={isLoadingMovements}
        >
          {isLoadingMovements && movements.length === 0 && (
            <p className="rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted">
              Memuat...
            </p>
          )}

          {!isLoadingMovements && movements.length === 0 && (
            <p className="rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted">
              Belum ada riwayat.
            </p>
          )}

          {movements.map((movement) => (
            <article
              key={movement.id}
              className="min-w-0 rounded-kasirna-md border border-kasirna-border bg-kasirna-raised/60 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h4 className="min-w-0 break-words text-sm font-semibold leading-snug text-kasirna-text">
                  {movement.product?.name ?? '-'}
                </h4>
                <span className="inline-flex shrink-0 rounded-full border border-kasirna-border bg-kasirna-panel px-2.5 py-0.5 text-xs font-medium text-kasirna-text-secondary">
                  {MOVEMENT_LABELS[movement.movement_type] ??
                    movement.movement_type}
                </span>
              </div>
              <p className="mt-1 text-xs tabular-nums text-kasirna-text-muted">
                {formatDateTime(movement.created_at)}
              </p>

              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div className="min-w-0">
                  <dt className="text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">Jumlah</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-kasirna-text">
                    {movement.quantity}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">Sebelum → Sesudah</dt>
                  <dd className="mt-0.5 tabular-nums text-kasirna-text-secondary">
                    {movement.stock_before} → {movement.stock_after}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">Oleh</dt>
                  <dd className="mt-0.5 break-words text-kasirna-text-secondary">
                    {movement.user?.name ?? '-'}
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">Alasan</dt>
                  <dd className="mt-0.5 break-words text-kasirna-text-muted">
                    {movement.reason ?? '-'}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-kasirna-border pt-4 text-sm text-kasirna-text-secondary sm:flex-row sm:items-center sm:justify-between">
          <span className="tabular-nums">
            Halaman {movementMeta.current_page} dari {movementMeta.last_page}
          </span>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button
              type="button"
              disabled={movementPage <= 1 || isLoadingMovements}
              onClick={() => setMovementPage((previous) => previous - 1)}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={
                movementPage >= movementMeta.last_page || isLoadingMovements
              }
              onClick={() => setMovementPage((previous) => previous + 1)}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </section>

      {modal && activeAction && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center">
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-modal-title"
            aria-describedby="stock-modal-description"
            className="my-auto max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 shadow-2xl sm:p-6"
          >
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <h3
                  id="stock-modal-title"
                  className="text-lg font-semibold text-kasirna-text"
                >
                  {activeAction.label}
                </h3>
                <p
                  id="stock-modal-description"
                  className="mt-1 break-words text-sm text-kasirna-text-secondary"
                >
                  {modal.product.name} (stok saat ini:{' '}
                  {modal.product.stock_quantity})
                </p>
              </div>

              <div>
                <label
                  htmlFor="stock-value"
                  className="mb-1.5 block text-sm font-medium text-kasirna-text-secondary"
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
                  className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2.5 text-sm tabular-nums text-kasirna-text transition-colors focus:border-kasirna-accent"
                />
              </div>

              <div>
                <label
                  htmlFor="stock-reason"
                  className="mb-1.5 block text-sm font-medium text-kasirna-text-secondary"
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
                  className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2.5 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
                  placeholder="Contoh: barang datang dari supplier"
                />
              </div>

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
                  onClick={closeModal}
                  disabled={submitting}
                  className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-4 py-2 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}