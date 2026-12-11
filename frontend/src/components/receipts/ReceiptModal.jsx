import React, { useEffect, useState } from "react";
import ThermalReceipt from "./ThermalReceipt";

export default function ReceiptModal({
  isOpen,
  onClose,
  transaction,
  store = null,
  initialPaperSize = "80mm",
  isReprint = false,
  onDownloadPdf,
}) {
  const [paperSize, setPaperSize] = useState(initialPaperSize);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setPaperSize(initialPaperSize);
    setErrorMsg("");
  }, [initialPaperSize, transaction, isOpen]);

  if (!isOpen || !transaction) return null;

  const receiptCode =
    transaction.transaction_code ||
    transaction.transaction_number ||
    transaction.invoice_number ||
    `TRX-${transaction.id}`;

  const handlePrint = () => {
    window.print();
  };

  const handlePdfClick = async () => {
    if (!onDownloadPdf) return;
    try {
      setErrorMsg("");
      setDownloading(true);
      await onDownloadPdf(transaction, paperSize, isReprint);
    } catch (err) {
      setErrorMsg(err?.message || "Gagal mengunduh PDF struk.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isReprint ? "Cetak Ulang Struk" : "Struk Transaksi"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-4 shadow-xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-800">
                {isReprint ? "Cetak Ulang Struk" : "Struk Transaksi"}
              </h2>
              {isReprint && (
                <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  Cetak Ulang
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">{receiptCode}</p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaperSize("58mm")}
              className={`rounded px-2.5 py-1 text-xs font-medium border ${
                paperSize === "58mm"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-300"
              }`}
            >
              58 mm
            </button>
            <button
              type="button"
              onClick={() => setPaperSize("80mm")}
              className={`rounded px-2.5 py-1 text-xs font-medium border ${
                paperSize === "80mm"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-300"
              }`}
            >
              80 mm
            </button>
          </div>
        </div>

        <ThermalReceipt
          transaction={transaction}
          store={store}
          paperSize={paperSize}
          isReprint={isReprint}
        />

        {errorMsg && (
          <p className="mt-2 text-xs text-red-600" role="alert">
            {errorMsg}
          </p>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t pt-3">
          <button
            type="button"
            onClick={handlePrint}
            className="rounded bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
          >
            Cetak Thermal
          </button>
          <button
            type="button"
            onClick={handlePdfClick}
            disabled={downloading || !onDownloadPdf}
            className="rounded bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            {downloading ? "Mengunduh PDF..." : "Unduh PDF"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
