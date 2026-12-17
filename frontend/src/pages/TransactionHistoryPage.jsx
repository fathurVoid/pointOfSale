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
    <div className="space-y-5">
      <header className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-accent">
              Catatan
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-kasirna-text sm:text-3xl">
              Riwayat Transaksi
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-kasirna-text-secondary">
              {isOwner
                ? "Menampilkan seluruh riwayat transaksi toko."
                : "Menampilkan riwayat transaksi yang Anda proses."}
            </p>
          </div>

          <span className="inline-flex min-h-9 shrink-0 items-center self-start rounded-full border border-kasirna-border bg-kasirna-bg px-3 py-1.5 text-xs font-medium tabular-nums text-kasirna-text-secondary sm:self-auto">
            Total: {meta.total ?? transactions.length} transaksi
          </span>
        </div>

        {cancelSuccess && (
          <div
            role="status"
            className="mt-4 flex flex-col gap-3 rounded-kasirna-md border border-kasirna-success/40 bg-kasirna-success/10 px-4 py-3 text-sm text-kasirna-success sm:flex-row sm:items-start sm:justify-between"
          >
            <p className="min-w-0 break-words">{cancelSuccess}</p>
            <button
              type="button"
              onClick={() => setCancelSuccess("")}
              aria-label="Tutup notifikasi pembatalan"
              className="inline-flex min-h-11 shrink-0 items-center justify-center self-start rounded-kasirna-md px-2.5 text-xs font-medium text-kasirna-success transition-colors hover:bg-kasirna-success/15 sm:self-auto"
            >
              Tutup
            </button>
          </div>
        )}
      </header>

      <section className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 sm:p-5">
        <div
          className={`grid grid-cols-1 gap-3 ${
            isOwner
              ? "sm:grid-cols-2 xl:grid-cols-4"
              : "sm:grid-cols-2 xl:grid-cols-3"
          }`}
        >
          <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
              Cari nomor transaksi
            </span>
            <input
              type="text"
              value={searchNumber}
              onChange={(e) => setSearchNumber(e.target.value)}
              placeholder="Cari nomor transaksi (TRX-...)..."
              className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent"
            />
          </label>

          <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
              Tanggal transaksi
            </span>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
            />
          </label>

          {isOwner && (
            <label className="block min-w-0">
              <span className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
                Kasir
              </span>
              <select
                aria-label="Filter berdasarkan kasir"
                value={cashierFilter}
                onChange={(e) => setCashierFilter(e.target.value)}
                className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
              >
                <option value="">Semua Kasir</option>
                {cashiers.map((cashier) => (
                  <option key={cashier.id} value={String(cashier.id)}>
                    {cashier.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {hasActiveFilters && (
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3.5 py-2 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 sm:w-auto"
              >
                Reset Filter
              </button>
            </div>
          )}
        </div>

        <div className="mt-5 w-full min-w-0 overflow-x-auto">
          <table className="block w-full text-left text-sm lg:table lg:min-w-[980px]">
            <thead className="hidden lg:table-header-group">
              <tr className="border-b border-kasirna-border bg-kasirna-bg/60 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">
                <th className="px-4 py-3 font-semibold">No. Transaksi</th>
                <th className="px-4 py-3 font-semibold">Tanggal &amp; Waktu</th>
                <th className="px-4 py-3 font-semibold">Kasir</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
                <th className="px-4 py-3 text-center font-semibold">Status</th>
                <th className="px-4 py-3 text-center font-semibold">Pembatalan</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="block space-y-3 lg:table-row-group lg:space-y-0 lg:divide-y lg:divide-kasirna-border">
              {loading ? (
                <tr className="block lg:table-row">
                  <td
                    colSpan={7}
                    className="block rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted lg:table-cell lg:rounded-none lg:border-0 lg:bg-transparent"
                  >
                    Memuat riwayat transaksi...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr className="block lg:table-row">
                  <td
                    colSpan={7}
                    className="block rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted lg:table-cell lg:rounded-none lg:border-0 lg:bg-transparent"
                  >
                    Tidak ada transaksi yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr
                    key={tx.id}
                    className="block rounded-kasirna-md border border-kasirna-border bg-kasirna-raised/60 p-4 text-kasirna-text lg:table-row lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:transition-colors lg:hover:bg-kasirna-raised/50"
                  >
                    <td className="block min-w-0 lg:table-cell lg:px-4 lg:py-3.5">
                      <p className="break-all font-kasirna-mono text-xs font-medium text-kasirna-accent lg:break-normal lg:whitespace-nowrap">
                        {tx.transaction_number}
                      </p>
                    </td>
                    <td className="mt-3 flex items-start justify-between gap-3 lg:table-cell lg:px-4 lg:py-3.5 lg:text-left">
                      <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                        Tanggal &amp; Waktu
                      </span>
                      <span className="min-w-0 break-words text-right text-kasirna-text-secondary lg:text-left lg:whitespace-nowrap">
                        {tx.transaction_date}
                      </span>
                    </td>
                    <td className="mt-2 flex items-start justify-between gap-3 lg:table-cell lg:px-4 lg:py-3.5 lg:text-left">
                      <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                        Kasir
                      </span>
                      <span className="min-w-0 break-words text-right text-kasirna-text-secondary lg:text-left">
                        {tx.cashier_name}
                      </span>
                    </td>
                    <td className="mt-2 flex items-center justify-between gap-3 lg:table-cell lg:px-4 lg:py-3.5 lg:text-right">
                      <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                        Total
                      </span>
                      <span className="min-w-0 break-words text-right font-semibold tabular-nums text-kasirna-text lg:whitespace-nowrap">
                        {formatRupiah(tx.total_amount)}
                      </span>
                    </td>
                    <td className="mt-2 flex items-center justify-between gap-3 lg:table-cell lg:px-4 lg:py-3.5 lg:text-center">
                      <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                        Status
                      </span>
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          tx.transaction_status === "cancelled"
                            ? "border-kasirna-danger/40 bg-kasirna-danger/10 text-kasirna-danger"
                            : "border-kasirna-success/40 bg-kasirna-success/10 text-kasirna-success"
                        }`}
                      >
                        {tx.transaction_status}
                      </span>
                    </td>
                    <td className="mt-2 flex items-center justify-between gap-3 lg:table-cell lg:px-4 lg:py-3.5 lg:text-center">
                      <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                        Pembatalan
                      </span>
                      {cancellationByTx[tx.id] ? (
                        <span
                          title={cancellationByTx[tx.id].reason}
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                            cancellationByTx[tx.id].status === "pending"
                              ? "border-kasirna-warning/40 bg-kasirna-warning/10 text-kasirna-warning"
                              : cancellationByTx[tx.id].status === "approved"
                                ? "border-kasirna-success/40 bg-kasirna-success/10 text-kasirna-success"
                                : "border-kasirna-danger/40 bg-kasirna-danger/10 text-kasirna-danger"
                          }`}
                        >
                          {cancellationByTx[tx.id].status}
                        </span>
                      ) : (
                        <span className="text-xs text-kasirna-text-muted">-</span>
                      )}
                    </td>
                    <td className="mt-4 border-t border-kasirna-border pt-3 lg:table-cell lg:border-0 lg:px-4 lg:py-3.5 lg:text-right">
                      <div className="flex flex-wrap gap-2 lg:justify-end">
                        <button
                          type="button"
                          onClick={() => handleOpenReprint(tx)}
                          className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-success/40 bg-kasirna-success/10 px-3 py-2 text-xs font-medium text-kasirna-success transition-colors hover:bg-kasirna-success hover:text-kasirna-bg"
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
                              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3 py-2 text-xs font-medium text-kasirna-danger transition-colors hover:bg-kasirna-danger hover:text-kasirna-bg"
                            >
                              Ajukan Batal
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => setSelectedTransaction(tx)}
                          className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
                        >
                          Detail Item
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Navigasi Pagination */}
        {meta.last_page > 1 && onPageChange && (
          <div className="mt-4 flex flex-col gap-3 border-t border-kasirna-border pt-4 text-xs text-kasirna-text-muted sm:flex-row sm:items-center sm:justify-between">
            <span className="tabular-nums">
              Halaman {meta.current_page} dari {meta.last_page}
            </span>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button
                type="button"
                disabled={meta.current_page <= 1 || loading}
                onClick={() => onPageChange(meta.current_page - 1)}
                className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={meta.current_page >= meta.last_page || loading}
                onClick={() => onPageChange(meta.current_page + 1)}
                className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Modal Detail Item Transaksi */}
      {selectedTransaction && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center">
          <div className="my-auto max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3 border-b border-kasirna-border pb-3">
              <div className="min-w-0">
                <p className="break-all font-kasirna-mono text-xs text-kasirna-accent">
                  {selectedTransaction.transaction_number}
                </p>
                <h3 className="mt-0.5 text-base font-semibold text-kasirna-text">
                  Detail Transaksi
                </h3>
                <p className="mt-0.5 break-words text-xs text-kasirna-text-muted">
                  Kasir: {selectedTransaction.cashier_name} •{" "}
                  {selectedTransaction.transaction_date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTransaction(null)}
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
              >
                Tutup
              </button>
            </div>

            <div className="mt-4 divide-y divide-kasirna-border">
              {selectedTransaction.items?.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="break-words font-medium text-kasirna-text">
                      {item.product_name}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-kasirna-text-muted">
                      {item.quantity} x {formatRupiah(item.selling_price)}
                    </p>
                  </div>
                  <p className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-kasirna-text">
                    {formatRupiah(item.subtotal)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-2 border-t border-kasirna-border pt-3 text-sm">
              <div className="flex items-center justify-between gap-3 text-kasirna-text-secondary">
                <span>Total Belanja</span>
                <span className="shrink-0 font-semibold tabular-nums text-kasirna-text">
                  {formatRupiah(selectedTransaction.total_amount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 text-kasirna-text-secondary">
                <span>Tunai Diterima</span>
                <span className="shrink-0 tabular-nums text-kasirna-text">
                  {formatRupiah(selectedTransaction.amount_received)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 text-kasirna-success">
                <span>Kembalian</span>
                <span className="shrink-0 font-semibold tabular-nums">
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
