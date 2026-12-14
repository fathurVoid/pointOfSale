import { useEffect, useState } from "react";

export default function RequestCancellationModal({
  isOpen,
  onClose,
  transaction,
  onSubmit,
  isSubmitting = false,
  serverError = "",
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setReason("");
      setError("");
    }
  }, [isOpen, transaction?.id]);

  if (!isOpen || !transaction) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = reason.trim();

    if (trimmed.length < 5) {
      setError("Alasan pembatalan minimal 5 karakter.");
      return;
    }

    setError("");
    await onSubmit({ transactionId: transaction.id, reason: trimmed });
  };

  const displayedError = error || serverError;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h3 className="font-semibold text-slate-100">
              Ajukan Pembatalan Transaksi
            </h3>
            <p className="text-xs text-slate-400">
              No. Transaksi: {transaction.transaction_number}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            Tutup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-3 text-xs text-amber-200">
            Pembatalan memerlukan persetujuan Owner. Stok baru akan dikembalikan
            setelah disetujui.
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Alasan Pembatalan <span className="text-rose-400">*</span>
            </label>
            <textarea
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Salah input jumlah item atau pelanggan membatalkan pembelian..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              disabled={isSubmitting}
            />
            {displayedError && (
              <p role="alert" className="mt-1.5 text-xs text-rose-400">
                {displayedError}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
            >
              {isSubmitting ? "Mengirim..." : "Kirim Pengajuan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
