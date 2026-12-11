import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ReceiptModal from "../ReceiptModal";

const sampleTransaction = {
  id: 101,
  transaction_number: "TRX-20261208-001",
  transaction_date: "2026-12-08T14:30:00Z",
  transaction_status: "completed",
  total_amount: 46000,
  amount_received: 50000,
  change_amount: 4000,
  cashier: { name: "Budi Kasir" },
  store: {
    name: "POS Store Pusat",
    address: "Jl. Merdeka No. 10",
    phone: "081234567890",
  },
  items: [
    {
      id: 1,
      product_name: "Kopi Susu Gula Aren",
      quantity: 2,
      selling_price: 23000,
      subtotal: 46000,
    },
  ],
};

describe("ReceiptIntegration", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders transaction details, cashier, store, items, payment summary, and reprint badge", () => {
    render(
      <ReceiptModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={sampleTransaction}
        isReprint={true}
        onDownloadPdf={vi.fn()}
      />,
    );

    expect(screen.getAllByText(/TRX-20261208-001/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Budi Kasir/i)).toBeInTheDocument();
    expect(screen.getByText(/POS Store Pusat/i)).toBeInTheDocument();
    expect(screen.getByText(/Kopi Susu Gula Aren/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Cetak Ulang/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/\*\*\* CETAK ULANG \*\*\*/i)).toBeInTheDocument();
  });

  it("renders cancelled status when transaction_status is cancelled", () => {
    render(
      <ReceiptModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={{ ...sampleTransaction, transaction_status: "cancelled" }}
        onDownloadPdf={vi.fn()}
      />,
    );

    expect(screen.getByText(/CANCELLED/i)).toBeInTheDocument();
  });

  it("switches paper size between 58mm and 80mm and triggers window.print", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { container } = render(
      <ReceiptModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={sampleTransaction}
        initialPaperSize="80mm"
        onDownloadPdf={vi.fn()}
      />,
    );

    const receiptArea = container.querySelector("#printable-receipt-area");
    expect(receiptArea).toHaveClass("receipt-paper-80");

    fireEvent.click(screen.getByRole("button", { name: /58 mm/i }));
    expect(receiptArea).toHaveClass("receipt-paper-58");
    expect(receiptArea).toHaveAttribute("data-paper-size", "58mm");

    fireEvent.click(screen.getByRole("button", { name: /Cetak Thermal/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("calls onDownloadPdf with transaction, paperSize, and isReprint, and shows error on failure", async () => {
    const onDownloadPdf = vi.fn().mockResolvedValueOnce(undefined);

    render(
      <ReceiptModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={sampleTransaction}
        initialPaperSize="58mm"
        isReprint={true}
        onDownloadPdf={onDownloadPdf}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Unduh PDF/i }));

    await waitFor(() => {
      expect(onDownloadPdf).toHaveBeenCalledWith(
        sampleTransaction,
        "58mm",
        true,
      );
    });

    const failingDownload = vi
      .fn()
      .mockRejectedValueOnce(new Error("Gagal mengunduh berkas PDF"));

    render(
      <ReceiptModal
        isOpen={true}
        onClose={vi.fn()}
        transaction={sampleTransaction}
        onDownloadPdf={failingDownload}
      />,
    );

    const pdfButtons = screen.getAllByRole("button", { name: /Unduh PDF/i });
    fireEvent.click(pdfButtons[pdfButtons.length - 1]);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Gagal mengunduh berkas PDF",
    );
  });
});
