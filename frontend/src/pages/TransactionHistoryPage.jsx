import { useMemo, useState } from 'react'

function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(amount)
}

export default function TransactionHistoryPage({ transactions, currentUser }) {
  const [searchTrx, setSearchTrx] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [cashierFilter, setCashierFilter] = useState('Semua')
  const [selectedTransaction, setSelectedTransaction] = useState(null)

  const isOwner = currentUser?.role === 'owner'

  // Filter awal berdasarkan role (Cashier hanya melihat transaksi miliknya sendiri)
  const roleScopedTransactions = useMemo(() => {
    if (isOwner) return transactions
    return transactions.filter((tx) => tx.user_id === currentUser?.id)
  }, [transactions, currentUser, isOwner])

  // Daftar kasir unik untuk filter khusus Owner
  const cashierOptions = useMemo(() => {
    const names = new Set(roleScopedTransactions.map((tx) => tx.cashier_name))
    return ['Semua', ...Array.from(names)]
  }, [roleScopedTransactions])

  // Filter pencarian nomor transaksi, tanggal, dan kasir
  const filteredTransactions = useMemo(() => {
    return roleScopedTransactions.filter((tx) => {
      const matchesNumber =
        searchTrx.trim() === '' ||
        tx.transaction_number.toLowerCase().includes(searchTrx.trim().toLowerCase())

      const matchesDate =
        dateFilter === '' || tx.transaction_date.startsWith(dateFilter)

      const matchesCashier =
        !isOwner || cashierFilter === 'Semua' || tx.cashier_name === cashierFilter

      return matchesNumber && matchesDate && matchesCashier
    })
  }, [roleScopedTransactions, searchTrx, dateFilter, cashierFilter, isOwner])

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Riwayat Transaksi</h2>
          <p className="text-xs text-slate-400">
            {isOwner
              ? 'Menampilkan seluruh riwayat transaksi toko.'
              : `Menampilkan riwayat transaksi milik kasir: ${currentUser?.name}`}
          </p>
        </div>

        <span className="inline-flex w-fit items-center rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-300">
          Total: {filteredTransactions.length} transaksi
        </span>
      </div>

      {/* Baris Filter */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input
          type="text"
          value={searchTrx}
          onChange={(e) => setSearchTrx(e.target.value)}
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
                {name === 'Semua' ? 'Semua Kasir' : `Kasir: ${name}`}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Tabel Riwayat Transaksi */}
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
          <tbody className="divide-y divide-slate-800">
            {filteredTransactions.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-4 py-8 text-center text-slate-400">
                  Tidak ada data transaksi yang sesuai filter.
                </td>
              </tr>
            ) : (
              filteredTransactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-mono text-xs font-medium text-blue-400">
                    {tx.transaction_number}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-300">
                    {tx.transaction_date}
                  </td>
                  <td className="px-4 py-3 text-slate-200">{tx.cashier_name}</td>
                  <td className="px-4 py-3 font-semibold text-slate-100">
                    {formatRupiah(tx.total_amount)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        tx.transaction_status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-red-500/15 text-red-400'
                      }`}
                    >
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

      {/* Modal Detail Transaksi */}
      {selectedTransaction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-800 pb-4">
              <div>
                <p className="font-mono text-xs text-blue-400">
                  {selectedTransaction.transaction_number}
                </p>
                <h3 className="mt-1 text-lg font-semibold text-slate-100">
                  Detail Transaksi
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {selectedTransaction.transaction_date} • Kasir:{' '}
                  {selectedTransaction.cashier_name}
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
              {selectedTransaction.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-100">
                      {item.product_name_snapshot}
                    </p>
                    <p className="text-xs text-slate-400">
                      {item.quantity} x {formatRupiah(item.selling_price_at_sale)}
                    </p>
                  </div>
                  <p className="font-semibold text-slate-100">
                    {formatRupiah(item.subtotal)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-1.5 border-t border-slate-800 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">Total Pembayaran</span>
                <span className="font-semibold text-slate-100">
                  {formatRupiah(selectedTransaction.total_amount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Uang Diterima (Tunai)</span>
                <span className="text-slate-200">
                  {formatRupiah(selectedTransaction.amount_received)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Kembalian</span>
                <span className="font-semibold text-emerald-400">
                  {formatRupiah(selectedTransaction.change_amount)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}