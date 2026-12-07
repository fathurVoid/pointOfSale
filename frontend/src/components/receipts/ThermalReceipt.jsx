// frontend/src/components/receipts/ThermalReceipt.jsx
import React from "react";

const formatRupiah = (amount) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(amount || 0);

const formatDateTime = (isoString) => {
  if (!isoString) return "-";
  return new Date(isoString).toLocaleString("id-ID", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function ThermalReceipt({
  transaction,
  paperSize = "80", // "58" | "80"
  isReprint = false,
}) {
  if (!transaction) return null;

  const is58 = paperSize === "58";
  const isCancelled = transaction.transaction_status === "cancelled";

  return (
    <div
      id="printable-receipt-area"
      className={`mx-auto bg-white text-black font-mono leading-snug border border-gray-300 shadow-sm ${
        is58
          ? "w-[220px] p-3 text-[10px] receipt-paper-58"
          : "w-[302px] p-4 text-[11.5px] receipt-paper-80"
      }`}
    >
      {/* Header Toko */}
      <div className="text-center border-b border-dashed border-black pb-2 mb-2">
        <h2
          className={`font-bold uppercase tracking-wide ${is58 ? "text-xs" : "text-sm"}`}
        >
          {transaction.store?.name || "POS STORE"}
        </h2>
        <p className="mt-0.5 break-words">{transaction.store?.address}</p>
        {transaction.store?.phone && <p>Telp: {transaction.store.phone}</p>}

        {isReprint && (
          <div className="mt-1.5 inline-block border border-black px-1.5 py-0.5 text-[9px] font-bold uppercase">
            *** CETAK ULANG ***
          </div>
        )}
        {isCancelled && (
          <div className="mt-1.5 block bg-black text-white py-0.5 text-[10px] font-bold uppercase">
            TRANSAKSI DIBATALKAN
          </div>
        )}
      </div>

      {/* Metadata Transaksi */}
      <div className="border-b border-dashed border-black pb-2 mb-2 space-y-0.5">
        <div className="flex justify-between gap-2">
          <span>No. TRX</span>
          <span className="font-semibold text-right">
            {transaction.transaction_number}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Waktu</span>
          <span className="text-right">
            {formatDateTime(transaction.transaction_date)}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Kasir</span>
          <span className="text-right truncate max-w-[140px]">
            {transaction.cashier?.name || "-"}
          </span>
        </div>
      </div>

      {/* Daftar Item */}
      <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1.5">
        {transaction.items?.map((item, idx) => (
          <div key={item.id || idx}>
            <div className="font-semibold break-words">{item.product_name}</div>
            <div className="flex justify-between text-gray-800">
              <span>
                {item.quantity} x {formatRupiah(item.selling_price)}
              </span>
              <span className="font-medium text-black">
                {formatRupiah(item.subtotal)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Ringkasan Pembayaran */}
      <div className="border-b border-dashed border-black pb-2 mb-2 space-y-1">
        <div className="flex justify-between font-bold text-xs">
          <span>TOTAL</span>
          <span>{formatRupiah(transaction.total_amount)}</span>
        </div>
        <div className="flex justify-between">
          <span>TUNAI</span>
          <span>{formatRupiah(transaction.amount_received)}</span>
        </div>
        <div className="flex justify-between">
          <span>KEMBALIAN</span>
          <span>{formatRupiah(transaction.change_amount)}</span>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center space-y-1 pt-0.5">
        <p className="font-semibold">Terima Kasih Atas Kunjungan Anda</p>
        {transaction.store?.footer_note && (
          <p className="text-[9px] text-gray-700 leading-tight">
            {transaction.store.footer_note}
          </p>
        )}
      </div>
    </div>
  );
}
