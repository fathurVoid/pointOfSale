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
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:items-center">
      <div className="my-auto flex max-h-[calc(100vh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel text-kasirna-text shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-kasirna-border px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-kasirna-text">
              Ajukan Pembatalan Transaksi
            </h3>
            <p className="mt-1 break-words font-kasirna-mono text-xs text-kasirna-text-muted">
              No. Transaksi: {transaction.transaction_number}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-kasirna-md px-3 py-2 text-xs font-medium text-kasirna-text-secondary transition-colors hover:bg-kasirna-raised hover:text-kasirna-text disabled:cursor-not-allowed disabled:opacity-50"
          >
            Tutup
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5"
        >
          <div className="rounded-kasirna-md border border-kasirna-warning/30 bg-kasirna-warning/10 p-3 text-xs leading-relaxed text-kasirna-warning">
            Pembatalan memerlukan persetujuan Owner. Stok baru akan dikembalikan
            setelah disetujui.
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
              Alasan Pembatalan <span className="text-kasirna-danger">*</span>
            </label>
            <textarea
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Salah input jumlah item atau pelanggan membatalkan pembelian..."
              className="min-h-28 w-full resize-y rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2.5 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSubmitting}
            />
            {displayedError && (
              <p role="alert" className="mt-2 break-words text-xs text-kasirna-danger">
                {displayedError}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-4 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-kasirna-md bg-kasirna-danger px-4 py-2 text-xs font-semibold text-kasirna-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {isSubmitting ? "Mengirim..." : "Kirim Pengajuan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
