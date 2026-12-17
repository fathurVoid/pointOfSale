import { useCallback, useEffect, useState } from "react";
import api from "../lib/api";

const STATUS_BADGE = {
  pending:
    "border-kasirna-warning/40 bg-kasirna-warning/10 text-kasirna-warning",
  approved:
    "border-kasirna-success/40 bg-kasirna-success/10 text-kasirna-success",
  rejected:
    "border-kasirna-danger/40 bg-kasirna-danger/10 text-kasirna-danger",
};

const STATUS_LABEL = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
};

const FILTER_OPTIONS = [
  { value: "pending", label: "Menunggu" },
  { value: "approved", label: "Disetujui" },
  { value: "rejected", label: "Ditolak" },
  { value: "all", label: "Semua" },
];

function formatRupiah(amount) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(amount || 0);
}

export default function OwnerCancellationApprovalPage({ onProcessed }) {
  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState("pending");
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", message: "" });
  const [confirmAction, setConfirmAction] = useState(null);

  const fetchRequests = useCallback(
    async (filter = statusFilter, targetPage = page) => {
      setLoading(true);
      try {
        const params = { page: targetPage };
        if (filter !== "all") {
          params.status = filter;
        }
        const res = await api.get("/api/cancellation-requests", { params });
        const payload = res.data ?? {};
        const rows = payload.data ?? [];

        setRequests(rows);
        setMeta({
          current_page: payload.current_page ?? targetPage,
          last_page: payload.last_page ?? 1,
          total: payload.total ?? rows.length,
        });

        if (
          rows.length === 0 &&
          targetPage > 1 &&
          (payload.last_page ?? 1) < targetPage
        ) {
          setPage(payload.last_page ?? 1);
        }
      } catch (err) {
        setFeedback({
          type: "error",
          message:
            err.response?.data?.message ||
            "Gagal memuat daftar permintaan pembatalan.",
        });
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, page],
  );

  useEffect(() => {
    fetchRequests(statusFilter, page);
  }, [fetchRequests, statusFilter, page]);

  const handleFilterChange = (nextFilter) => {
    setStatusFilter(nextFilter);
    setPage(1);
  };

  const handleConfirm = async () => {
    if (!confirmAction) return;
    const { type, item } = confirmAction;
    setProcessingId(item.id);
    setFeedback({ type: "", message: "" });

    try {
      const endpoint =
        type === "approve"
          ? `/api/cancellation-requests/${item.id}/approve`
          : `/api/cancellation-requests/${item.id}/reject`;

      const res = await api.post(endpoint);
      setFeedback({
        type: "success",
        message:
          res.data?.message ||
          (type === "approve"
            ? "Pembatalan disetujui dan stok dikembalikan."
            : "Permintaan pembatalan ditolak."),
      });
      setConfirmAction(null);
      await fetchRequests(statusFilter, page);
      if (onProcessed) {
        await onProcessed();
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err.response?.data?.message ||
          "Gagal memproses permintaan pembatalan.",
      });
      setConfirmAction(null);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <header className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-accent">
              Operasional
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-kasirna-text sm:text-3xl">
              Persetujuan Pembatalan Transaksi
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-kasirna-text-secondary">
              Tinjau alasan pembatalan dari kasir. Persetujuan akan mengembalikan
              stok produk secara otomatis satu kali. Total: {meta.total}{" "}
              permintaan.
            </p>
          </div>

          <div className="inline-flex flex-wrap gap-1 rounded-kasirna-md border border-kasirna-border bg-kasirna-raised p-1 lg:shrink-0">
            {FILTER_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => handleFilterChange(option.value)}
                className={`inline-flex min-h-11 items-center justify-center rounded-kasirna-md px-3.5 py-2 text-sm font-medium transition-colors ${
                  statusFilter === option.value
                    ? "bg-kasirna-accent text-kasirna-bg"
                    : "text-kasirna-text-secondary hover:bg-kasirna-elevated hover:text-kasirna-text"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {feedback.message && (
        <div
          role="alert"
          className={`rounded-kasirna-md border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-kasirna-danger/40 bg-kasirna-danger/10 text-kasirna-danger"
              : "border-kasirna-success/40 bg-kasirna-success/10 text-kasirna-success"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <section className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel">
        <div className="w-full min-w-0 overflow-x-auto p-4 sm:p-5">
          <table className="block w-full text-left text-sm lg:table lg:min-w-[860px]">
            <thead className="hidden lg:table-header-group">
              <tr className="border-b border-kasirna-border bg-kasirna-bg/60 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">
                <th className="px-4 py-3 font-semibold">No. Transaksi</th>
                <th className="px-4 py-3 font-semibold">Diajukan Oleh</th>
                <th className="px-4 py-3 font-semibold">Nominal</th>
                <th className="px-4 py-3 font-semibold">Alasan</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="block space-y-3 lg:table-row-group lg:space-y-0 lg:divide-y lg:divide-kasirna-border">
              {loading ? (
                <tr className="block lg:table-row">
                  <td
                    colSpan={6}
                    className="block rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted lg:table-cell lg:rounded-none lg:border-0 lg:bg-transparent"
                  >
                    Memuat permintaan pembatalan...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr className="block lg:table-row">
                  <td
                    colSpan={6}
                    className="block rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted lg:table-cell lg:rounded-none lg:border-0 lg:bg-transparent"
                  >
                    Belum ada data permintaan pembatalan pada filter ini.
                  </td>
                </tr>
              ) : (
                requests.map((req) => {
                  const isBusy = processingId === req.id;
                  return (
                    <tr
                      key={req.id}
                      className="block rounded-kasirna-md border border-kasirna-border bg-kasirna-raised/60 p-4 text-kasirna-text lg:table-row lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:transition-colors lg:hover:bg-kasirna-raised/50"
                    >
                      <td className="block min-w-0 lg:table-cell lg:px-4 lg:py-3.5">
                        <span className="mb-1 block text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                          No. Transaksi
                        </span>
                        <span className="break-all font-kasirna-mono text-xs font-medium text-kasirna-accent lg:break-normal lg:whitespace-nowrap">
                          {req.transaction?.transaction_number ||
                            `#${req.transaction_id}`}
                        </span>
                      </td>
                      <td className="mt-2 flex items-start justify-between gap-3 lg:table-cell lg:px-4 lg:py-3.5 lg:text-left">
                        <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                          Diajukan Oleh
                        </span>
                        <span className="min-w-0 break-words text-right text-kasirna-text-secondary lg:text-left lg:whitespace-nowrap">
                          {req.requester?.name || "-"}
                        </span>
                      </td>
                      <td className="mt-2 flex items-start justify-between gap-3 lg:table-cell lg:px-4 lg:py-3.5 lg:text-left">
                        <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                          Nominal
                        </span>
                        <span className="min-w-0 break-words text-right tabular-nums text-kasirna-text lg:text-left lg:whitespace-nowrap">
                          {formatRupiah(req.transaction?.total_amount)}
                        </span>
                      </td>
                      <td className="mt-2 flex items-start justify-between gap-3 lg:table-cell lg:max-w-xs lg:px-4 lg:py-3.5 lg:text-left">
                        <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                          Alasan
                        </span>
                        <span className="min-w-0 break-words text-right text-kasirna-text-secondary lg:text-left">
                          {req.reason}
                        </span>
                      </td>
                      <td className="mt-2 flex items-center justify-between gap-3 lg:table-cell lg:px-4 lg:py-3.5 lg:text-left">
                        <span className="shrink-0 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted lg:hidden">
                          Status
                        </span>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                            STATUS_BADGE[req.status] ||
                            "border-kasirna-border bg-kasirna-raised text-kasirna-text-secondary"
                          }`}
                        >
                          {STATUS_LABEL[req.status] || req.status}
                        </span>
                      </td>
                      <td className="mt-4 border-t border-kasirna-border pt-3 lg:table-cell lg:border-0 lg:px-4 lg:py-3.5 lg:text-right">
                        {req.status === "pending" ? (
                          <div className="flex flex-wrap gap-2 lg:justify-end">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setConfirmAction({ type: "approve", item: req })
                              }
                              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-success/40 bg-kasirna-success/10 px-3 py-2 text-xs font-medium text-kasirna-success transition-colors hover:bg-kasirna-success hover:text-kasirna-bg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-kasirna-success/10 disabled:hover:text-kasirna-success"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setConfirmAction({ type: "reject", item: req })
                              }
                              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3 py-2 text-xs font-medium text-kasirna-danger transition-colors hover:bg-kasirna-danger hover:text-kasirna-bg disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-kasirna-danger/10 disabled:hover:text-kasirna-danger"
                            >
                              Tolak
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-kasirna-text-muted">
                            Diproses{" "}
                            {req.approver?.name
                              ? `oleh ${req.approver.name}`
                              : ""}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {meta.last_page > 1 && (
        <div className="flex flex-col gap-3 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel px-4 py-3 text-xs text-kasirna-text-muted sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <span className="tabular-nums">
            Halaman {meta.current_page} dari {meta.last_page} ({meta.total}{" "}
            total)
          </span>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button
              type="button"
              disabled={meta.current_page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={meta.current_page >= meta.last_page || loading}
              onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
              className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[calc(100vh-2rem)] w-full max-w-sm space-y-4 overflow-y-auto rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-5 text-kasirna-text shadow-2xl sm:p-6">
            <h3 className="text-lg font-semibold text-kasirna-text">
              {confirmAction.type === "approve"
                ? "Setujui Pembatalan Transaksi?"
                : "Tolak Pembatalan Transaksi?"}
            </h3>
            <p className="text-sm leading-relaxed text-kasirna-text-secondary">
              {confirmAction.type === "approve"
                ? `Transaksi ${confirmAction.item.transaction?.transaction_number} akan diubah menjadi cancelled dan stok barang akan dikembalikan.`
                : `Permintaan pembatalan untuk transaksi ${confirmAction.item.transaction?.transaction_number} akan ditolak dan transaksi tetap completed.`}
            </p>
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={processingId !== null}
                onClick={() => setConfirmAction(null)}
                className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-4 py-2.5 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processingId !== null}
                onClick={handleConfirm}
                className={`inline-flex min-h-11 items-center justify-center rounded-kasirna-md px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 ${
                  confirmAction.type === "approve"
                    ? "bg-kasirna-success"
                    : "bg-kasirna-danger"
                }`}
              >
                {processingId !== null ? "Memproses..." : "Ya, Lanjutkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
