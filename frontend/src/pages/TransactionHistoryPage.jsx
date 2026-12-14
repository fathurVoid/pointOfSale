import { useEffect, useRef, useState } from "react";
import ReceiptModal from "../components/receipts/ReceiptModal";
import { downloadReceiptPdf, fetchStoreConfig } from "../utils/receiptPdf";
import api from "../lib/api";
import RequestCancellationModal from "../components/cancellations/RequestCancellationModal";

function formatRupiah(amount) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(amount);
}

const CANCELLATION_SUCCESS_MESSAGE =
  "Permintaan pembatalan berhasil diajukan. Menunggu persetujuan Owner; transaksi belum dibatalkan.";

export default function TransactionHistoryPage({
  transactions,
  cashiers = [],
  filters = { search: "", date: "", cashier_id: "" },
  meta = { current_page: 1, last_page: 1, total: transactions.length },
  loading = false,
  onFilterChange,
  onPageChange,
  currentUser,
  onCancellationRequested,
}) {
  const [searchNumber, setSearchNumber] = useState(filters.search ?? "");
  const [dateFilter, setDateFilter] = useState(filters.date ?? "");
  const [cashierFilter, setCashierFilter] = useState(
    filters.cashier_id ? String(filters.cashier_id) : "",
  );
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [receiptTransaction, setReceiptTransaction] = useState(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [storeConfig, setStoreConfig] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [submittingCancel, setSubmittingCancel] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [cancelSuccess, setCancelSuccess] = useState("");
  const [cancellationByTx, setCancellationByTx] = useState({});

  const loadCancellationRequests = async () => {
    try {
      const res = await api.get("/api/cancellation-requests", {
        params: { per_page: 100 },
      });
      const rows = res.data?.data ?? [];
      const map = {};
      for (const req of rows) {
        if (req?.transaction_id && !map[req.transaction_id]) {
          map[req.transaction_id] = req;
        }
      }
      setCancellationByTx(map);
    } catch {
      // Abaikan jika gagal memuat status pembatalan
    }
  };

  useEffect(() => {
    fetchStoreConfig()
      .then(setStoreConfig)
      .catch(() => {});
    loadCancellationRequests();
  }, [transactions]);
  const isInitialMount = useRef(true);

  const isOwner = currentUser?.role === "owner";

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    if (!onFilterChange) {
      return;
    }

    const timer = setTimeout(() => {
      onFilterChange({
        search: searchNumber,
        date: dateFilter,
        cashier_id: isOwner ? cashierFilter : "",
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [searchNumber, dateFilter, cashierFilter, isOwner, onFilterChange]);

  function handleOpenReprint(tx) {
    setReceiptTransaction(tx);
    setIsReceiptOpen(true);
  }

  function handleCloseReceipt() {
    setIsReceiptOpen(false);
    setReceiptTransaction(null);
  }

  async function handleSubmitCancellation({ transactionId, reason }) {
    setSubmittingCancel(true);
    setCancelError("");
    setCancelSuccess("");
    try {
      await api.post(
        `/api/transactions/${transactionId}/cancellation-requests`,
        { reason },
      );
      setCancelSuccess(CANCELLATION_SUCCESS_MESSAGE);
      setCancelTarget(null);
      await loadCancellationRequests();
      if (onCancellationRequested) {
        await onCancellationRequested();
      }
    } catch (err) {
      const msg =
        err.response?.data?.errors?.transaction?.[0] ||
        err.response?.data?.errors?.reason?.[0] ||
        err.response?.data?.message ||
        "Gagal mengajukan pembatalan transaksi.";
      setCancelError(msg);
    } finally {
      setSubmittingCancel(false);
    }
  }

  function handleResetFilters() {
    setSearchNumber("");
    setDateFilter("");
    setCashierFilter("");
  }

  const hasActiveFilters =
    searchNumber !== "" ||
    dateFilter !== "" ||
    (isOwner && cashierFilter !== "");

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
                ? "Menampilkan seluruh riwayat transaksi toko."
                : "Menampilkan riwayat transaksi yang Anda proses."}
            </p>
          </div>

          <span className="self-start rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-300 sm:self-auto">
            Total: {meta.total ?? transactions.length} transaksi
          </span>
        </div>

        {cancelSuccess && (
          <div
            role="status"
            className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-300"
          >
            <p>{cancelSuccess}</p>
            <button
              type="button"
              onClick={() => setCancelSuccess("")}
              aria-label="Tutup notifikasi pembatalan"
              className="rounded px-2 text-xs font-medium text-emerald-300 hover:bg-emerald-900/60"
            >
              Tutup
            </button>
          </div>
        )}

        <div
          className={`mt-4 grid grid-cols-1 gap-3 ${
            isOwner ? "sm:grid-cols-4" : "sm:grid-cols-3"
          }`}
        >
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
              aria-label="Filter berdasarkan kasir"
              value={cashierFilter}
              onChange={(e) => setCashierFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
            >
              <option value="">Semua Kasir</option>
              {cashiers.map((cashier) => (
                <option key={cashier.id} value={String(cashier.id)}>
                  {cashier.name}
                </option>
              ))}
            </select>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700"
            >
              Reset Filter
            </button>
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
                <th className="px-4 py-3">Pembatalan</th>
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
              ) : transactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-sm text-slate-400"
                  >
                    Tidak ada transaksi yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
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
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          tx.transaction_status === "cancelled"
                            ? "bg-rose-500/15 text-rose-400"
                            : "bg-emerald-500/15 text-emerald-400"
                        }`}
                      >
                        {tx.transaction_status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {cancellationByTx[tx.id] ? (
                        <span
                          title={cancellationByTx[tx.id].reason}
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                            cancellationByTx[tx.id].status === "pending"
                              ? "bg-amber-500/15 text-amber-300"
                              : cancellationByTx[tx.id].status === "approved"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {cancellationByTx[tx.id].status}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenReprint(tx)}
                        className="rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-900/50"
                      >
                        Cetak Ulang
                      </button>
                      {tx.transaction_status !== "cancelled" &&
                        cancellationByTx[tx.id]?.status !== "pending" && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelError("");
                              setCancelSuccess("");
                              setCancelTarget(tx);
                            }}
                            className="rounded-lg border border-rose-700/60 bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/50"
                          >
                            Ajukan Batal
                          </button>
                        )}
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
                  Kasir: {selectedTransaction.cashier_name} •{" "}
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

      <RequestCancellationModal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        transaction={cancelTarget}
        onSubmit={handleSubmitCancellation}
        isSubmitting={submittingCancel}
        serverError={cancelError}
      />

      <ReceiptModal
        isOpen={isReceiptOpen}
        onClose={handleCloseReceipt}
        transaction={receiptTransaction}
        store={storeConfig}
        isReprint={true}
        onDownloadPdf={downloadReceiptPdf}
      />
    </div>
  );
}
