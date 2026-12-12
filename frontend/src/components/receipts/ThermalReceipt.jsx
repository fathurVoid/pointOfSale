import React from "react";

const formatCurrency = (value) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(
    Number(value || 0),
  );

const normalizePaperSize = (paperSize) =>
  String(paperSize || "80mm").startsWith("58") ? "58mm" : "80mm";

export default function ThermalReceipt({
  transaction,
  store = null,
  paperSize = "80mm",
  isReprint = false,
}) {
  if (!transaction) return null;

  const normalizedSize = normalizePaperSize(paperSize);
  const isCompact = normalizedSize === "58mm";
  const paperClass = isCompact ? "receipt-paper-58" : "receipt-paper-80";

  const resolvedStore = store ||
    transaction.store || {
      name: import.meta.env.VITE_STORE_NAME || "",
      address: import.meta.env.VITE_STORE_ADDRESS || "",
      phone: import.meta.env.VITE_STORE_PHONE || "",
    };

  const code =
    transaction.transaction_code ||
    transaction.transaction_number ||
    transaction.invoice_number ||
    `TRX-${transaction.id}`;

  const dateLabel =
    transaction.created_at || transaction.transaction_date || "";

  const cashierName =
    transaction.cashier_name ||
    transaction.cashier?.name ||
    transaction.user?.name ||
    "-";

  const status = String(
    transaction.status || transaction.transaction_status || "completed",
  ).toLowerCase();

  const items = Array.isArray(transaction.items) ? transaction.items : [];

  const total = Number(
    transaction.total_amount ??
      transaction.total ??
      items.reduce(
        (acc, it) =>
          acc +
          Number(
            it.subtotal ??
              Number(it.quantity ?? it.qty ?? 1) *
                Number(it.unit_price ?? it.price ?? it.selling_price ?? 0),
          ),
        0,
      ),
  );

  const paid = Number(
    transaction.paid_amount ??
      transaction.cash_received ??
      transaction.amount_paid ??
      transaction.amount_received ??
      0,
  );

  const change = Number(
    transaction.change_amount ??
      transaction.change ??
      Math.max(0, paid - total),
  );

  return (
    <div
      id="printable-receipt-area"
      data-paper-size={normalizedSize}
      className={`mx-auto bg-white text-slate-900 font-mono border border-slate-200 p-3 ${paperClass} ${
        isCompact
          ? "w-[58mm] text-[10px] leading-tight"
          : "w-[80mm] text-[12px] leading-snug"
      }`}
    >
      <div className="text-center">
        {resolvedStore.name && (
          <div className="font-bold break-words">{resolvedStore.name}</div>
        )}
        {resolvedStore.address && (
          <div className="break-words text-slate-700">
            {resolvedStore.address}
          </div>
        )}
        {resolvedStore.phone && (
          <div className="text-slate-700">Telp: {resolvedStore.phone}</div>
        )}
        {isReprint && (
          <div className="mt-1 font-bold tracking-wide">
            *** CETAK ULANG ***
          </div>
        )}
        {status === "cancelled" && (
          <div className="mt-1 inline-block border border-red-600 px-1.5 py-0.5 font-bold text-red-700">
            CANCELLED
          </div>
        )}
      </div>

      <hr className="my-2 border-dashed border-slate-400" />

      <div className="space-y-0.5 break-words">
        <div>No: {code}</div>
        {dateLabel && <div>Waktu: {dateLabel}</div>}
        <div>Kasir: {cashierName}</div>
      </div>

      <hr className="my-2 border-dashed border-slate-400" />

      <div className="space-y-1.5">
        {items.map((item, idx) => {
          const name =
            item.product_name || item.product?.name || item.name || "Item";
          const qty = Number(item.quantity ?? item.qty ?? 1);
          const price = Number(
            item.unit_price ?? item.price ?? item.selling_price ?? 0,
          );
          const subtotal = Number(item.subtotal ?? qty * price);

          return (
            <div
              key={item.id ?? `${name}-${idx}`}
              className="border-b border-dotted border-slate-200 pb-1"
            >
              <div className="font-semibold break-words">{name}</div>
              <div
                className={`flex ${
                  isCompact
                    ? "flex-col items-start gap-0.5"
                    : "justify-between items-center"
                }`}
              >
                <span>
                  {qty} x {formatCurrency(price)}
                </span>
                <span className="font-medium self-end">
                  {formatCurrency(subtotal)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <hr className="my-2 border-dashed border-slate-400" />

      <div className="space-y-1">
        <div className="flex justify-between font-bold">
          <span>Total</span>
          <span>Rp {formatCurrency(total)}</span>
        </div>
        <div className="flex justify-between">
          <span>Bayar</span>
          <span>Rp {formatCurrency(paid)}</span>
        </div>
        <div className="flex justify-between">
          <span>Kembalian</span>
          <span>Rp {formatCurrency(change)}</span>
        </div>
      </div>

      <hr className="my-2 border-dashed border-slate-400" />
      <div className="text-center text-slate-600">Terima kasih</div>
    </div>
  );
}
