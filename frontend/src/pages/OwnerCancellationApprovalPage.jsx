import { useCallback, useEffect, useState } from "react";
import api from "../lib/api";

const STATUS_BADGE = {
  pending: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
  approved: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
  rejected: "bg-rose-500/15 text-rose-300 border border-rose-500/30",
};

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Persetujuan Pembatalan Transaksi
          </h2>
          <p className="text-xs text-slate-400">
            Tinjau alasan pembatalan dari kasir. Persetujuan akan mengembalikan
            stok produk secara otomatis satu kali. Total: {meta.total}{" "}
            permintaan.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1">
          {["pending", "approved", "rejected", "all"].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => handleFilterChange(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition ${
                statusFilter === tab
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {feedback.message && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-xs ${
            feedback.type === "error"
              ? "border-rose-500/40 bg-rose-950/40 text-rose-300"
              : "border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">
        <table className="min-w-full divide-y divide-slate-800 text-sm">
          <thead className="bg-slate-950/60 text-left text-xs font-semibold uppercase text-slate-400">
            <tr>
              <th className="px-4 py-3">No. Transaksi</th>
              <th className="px-4 py-3">Diajukan Oleh</th>
              <th className="px-4 py-3">Nominal</th>
              <th className="px-4 py-3">Alasan</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {loading ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-slate-400"
                >
                  Memuat permintaan pembatalan...
                </td>
              </tr>
            ) : requests.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-slate-400"
                >
                  Belum ada data permintaan pembatalan pada filter ini.
                </td>
              </tr>
            ) : (
              requests.map((req) => {
                const isBusy = processingId === req.id;
                return (
                  <tr key={req.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-medium text-slate-100">
                      {req.transaction?.transaction_number ||
                        `#${req.transaction_id}`}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {req.requester?.name || "-"}
                    </td>
                    <td className="px-4 py-3 text-slate-100">
                      {formatRupiah(req.transaction?.total_amount)}
                    </td>
                    <td className="max-w-xs break-words px-4 py-3 text-slate-300">
                      {req.reason}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          STATUS_BADGE[req.status] ||
                          "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {req.status}
                      </span>
                    </td>
                    <td className="space-x-2 whitespace-nowrap px-4 py-3 text-right">
                      {req.status === "pending" ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({ type: "approve", item: req })
                            }
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({ type: "reject", item: req })
                            }
                            className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-900/50 disabled:opacity-50"
                          >
                            Tolak
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">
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

      {meta.last_page > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Halaman {meta.current_page} dari {meta.last_page} ({meta.total}{" "}
            total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={meta.current_page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={meta.current_page >= meta.last_page || loading}
              onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl">
            <h3 className="font-semibold text-slate-100">
              {confirmAction.type === "approve"
                ? "Setujui Pembatalan Transaksi?"
                : "Tolak Pembatalan Transaksi?"}
            </h3>
            <p className="text-xs leading-relaxed text-slate-300">
              {confirmAction.type === "approve"
                ? `Transaksi ${confirmAction.item.transaction?.transaction_number} akan diubah menjadi cancelled dan stok barang akan dikembalikan.`
                : `Permintaan pembatalan untuk transaksi ${confirmAction.item.transaction?.transaction_number} akan ditolak dan transaksi tetap completed.`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={processingId !== null}
                onClick={() => setConfirmAction(null)}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processingId !== null}
                onClick={handleConfirm}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                  confirmAction.type === "approve"
                    ? "bg-emerald-600 hover:bg-emerald-500"
                    : "bg-rose-600 hover:bg-rose-500"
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
