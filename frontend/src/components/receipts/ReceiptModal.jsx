// frontend/src/components/receipts/ReceiptModal.jsx
import React, { useState } from "react";
import ThermalReceipt from "./ThermalReceipt";

export default function ReceiptModal({
  isOpen,
  onClose,
  transaction,
  isReprint = false,
  onDownloadPdf,
}) {
  const [paperSize, setPaperSize] = useState("80"); // "58" | "80"

  if (!isOpen || !transaction) return null;

  const handleBrowserPrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg flex flex-col max-h-[90vh]">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b">
          <div>
            <h3 className="font-semibold text-gray-900">
              {isReprint ? "Cetak Ulang Struk" : "Struk Transaksi"}
            </h3>
            <p className="text-xs text-gray-500">
              {transaction.transaction_number}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 px-2 py-1 rounded-md text-sm"
          >
            Tutup
          </button>
        </div>

        {/* Kontrol Ukuran Kertas */}
        <div className="px-5 py-2.5 bg-gray-50 border-b flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-gray-600">
            Ukuran Thermal:
          </span>
          <div className="inline-flex rounded-lg border border-gray-300 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setPaperSize("58")}
              className={`px-3 py-1 text-xs font-medium rounded-md transition ${
                paperSize === "58"
                  ? "bg-slate-900 text-white"
                  : "text-gray-700 hover:bg-gray-100"
              }`}
            >
              58 mm
            </button>
            <button
              type="button"
              onClick={() => setPaperSize("80")}
              className={`px-3 py-1 text-xs font-medium rounded-md transition ${
                paperSize === "80"
                  ? "bg-slate-900 text-white"
                  : "text-gray-700 hover:bg-gray-100"
              }`}
            >
              80 mm
            </button>
          </div>
        </div>

        {/* Area Preview Struk */}
        <div className="p-6 overflow-y-auto bg-gray-100 flex-1">
          <ThermalReceipt
            transaction={transaction}
            paperSize={paperSize}
            isReprint={isReprint}
          />
        </div>

        {/* Tombol Aksi */}
        <div className="px-5 py-3.5 border-t bg-white flex flex-wrap items-center justify-end gap-2.5">
          {onDownloadPdf && (
            <button
              type="button"
              onClick={() => onDownloadPdf(transaction)}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Unduh PDF
            </button>
          )}
          <button
            type="button"
            onClick={handleBrowserPrint}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
          >
            Cetak Thermal ({paperSize} mm)
          </button>
        </div>
      </div>
    </div>
  );
}
