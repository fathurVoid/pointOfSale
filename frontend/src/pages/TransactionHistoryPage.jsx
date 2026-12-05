import { useMemo, useState } from 'react'

function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(amount)
}

export default function TransactionHistoryPage({
  transactions,
  meta = { current_page: 1, last_page: 1, total: transactions.length },
  loading = false,
  onPageChange,
  currentUser,
}) {
  const [searchNumber, setSearchNumber] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [cashierFilter, setCashierFilter] = useState('Semua')
  const [selectedTransaction, setSelectedTransaction] = useState(null)

  const isOwner = currentUser?.role === 'owner'

  const cashierOptions = useMemo(() => {
    const names = new Set(transactions.map((t) => t.cashier_name))
    return ['Semua', ...Array.from(names)]
  }, [transactions])

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (!isOwner && tx.user_id !== currentUser?.id) {
        return false
      }

      const matchesSearch =
        searchNumber.trim() === '' ||
        tx.transaction_number
          .toLowerCase()
          .includes(searchNumber.trim().toLowerCase())

      const matchesDate =
        dateFilter === '' || tx.transaction_date?.startsWith(dateFilter)

      const matchesCashier =
        !isOwner ||
        cashierFilter === 'Semua' ||
        tx.cashier_name === cashierFilter

      return matchesSearch && matchesDate && matchesCashier
    })
  }, [transactions, searchNumber, dateFilter, cashierFilter, isOwner, currentUser])

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Riwayat Transaksi
            </h2>
            <p className="text-xs text-slate-400">
              {isOwner
                ? 'Menampilkan seluruh riwayat transaksi toko.'
                : 'Menampilkan riwayat transaksi yang Anda proses.'}
            </p>
          </div>

          <span className="self-start rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-300 sm:self-auto">
            Total: {meta.total ?? filteredTransactions.length} transaksi
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={searchNumber}
            onChange={(e) => setSearchNumber(e.target.value)}
            placeholder="Cari nomor transaksi (TRX-...)..."
            className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
          />

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
          />

          {isOwner && (
            <select
              value={cashierFilter}
              onChange={(e) => setCashierFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
            >
              {cashierOptions.map((name) => (
                <option key={name} value={name}>
                  {name === 'Semua' ? 'Semua Kasir' : name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">No. Transaksi</th>
                <th className="px-4 py-3">Tanggal & Waktu</th>
                <th className="px-4 py-3">Kasir</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 bg-slate-900">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-sm text-slate-400"
                  >
                    Memuat riwayat transaksi...
                  </td>
                </tr>
              ) : filteredTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-sm text-slate-400"
                  >
                    Tidak ada transaksi yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono text-xs font-medium text-blue-400">
                      {tx.transaction_number}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {tx.transaction_date}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {tx.cashier_name}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-100">
                      {formatRupiah(tx.total_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
                        {tx.transaction_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedTransaction(tx)}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                      >
                        Detail Item
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Navigasi Pagination */}
        {meta.last_page > 1 && onPageChange && (
          <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
            <span>
              Halaman {meta.current_page} dari {meta.last_page}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={meta.current_page <= 1 || loading}
                onClick={() => onPageChange(meta.current_page - 1)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={meta.current_page >= meta.last_page || loading}
                onClick={() => onPageChange(meta.current_page + 1)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Detail Item Transaksi */}
      {selectedTransaction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
              <div>
                <p className="font-mono text-xs text-blue-400">
                  {selectedTransaction.transaction_number}
                </p>
                <h3 className="mt-0.5 text-base font-semibold text-slate-100">
                  Detail Transaksi
                </h3>
                <p className="text-xs text-slate-400">
                  Kasir: {selectedTransaction.cashier_name} •{' '}
                  {selectedTransaction.transaction_date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTransaction(null)}
                className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
              >
                Tutup
              </button>
            </div>

            <div className="mt-4 divide-y divide-slate-800">
              {selectedTransaction.items?.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-100">
                      {item.product_name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {item.quantity} x {formatRupiah(item.selling_price)}
                    </p>
                  </div>
                  <p className="font-semibold text-slate-100">
                    {formatRupiah(item.subtotal)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-1.5 border-t border-slate-800 pt-3 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Total Belanja</span>
                <span className="font-semibold text-slate-100">
                  {formatRupiah(selectedTransaction.total_amount)}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Tunai Diterima</span>
                <span>{formatRupiah(selectedTransaction.amount_received)}</span>
              </div>
              <div className="flex justify-between text-emerald-400">
                <span>Kembalian</span>
                <span className="font-semibold">
                  {formatRupiah(selectedTransaction.change_amount)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}