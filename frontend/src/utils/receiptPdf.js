import api from "../lib/api";

const normalizePaperSize = (paperSize) =>
  String(paperSize || "80mm").startsWith("58") ? "58mm" : "80mm";

const getTransactionCode = (transaction) =>
  transaction?.transaction_code ||
  transaction?.transaction_number ||
  transaction?.invoice_number ||
  `TRX-${transaction?.id ?? "receipt"}`;

async function extractBlobErrorMessage(err) {
  const blobData = err?.response?.data;
  if (blobData instanceof Blob) {
    try {
      const rawText = await blobData.text();
      const parsed = JSON.parse(rawText);
      if (parsed?.message) return parsed.message;
    } catch {
      // abaikan jika bukan JSON valid
    }
  }
  return err?.message || "Gagal mengunduh PDF struk.";
}

export async function fetchStoreConfig() {
  const response = await api.get("/api/pos/store-config");
  return response?.data?.store ?? null;
}

export async function downloadReceiptPdf(
  transaction,
  paperSize = "80mm",
  isReprint = false,
) {
  if (!transaction?.id) {
    throw new Error("Data transaksi tidak valid untuk diunduh.");
  }

  const size = normalizePaperSize(paperSize);
  const code = getTransactionCode(transaction);

  try {
    const response = await api.get(
      `/api/transactions/${transaction.id}/receipt/pdf`,
      {
        params: {
          paper_size: size,
          reprint: isReprint ? 1 : 0,
        },
        responseType: "blob",
      },
    );

    const blob =
      response.data instanceof Blob
        ? response.data
        : new Blob([response.data], { type: "application/pdf" });

    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `struk-${code}-${size}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
  } catch (err) {
    throw new Error(await extractBlobErrorMessage(err));
  }
}
