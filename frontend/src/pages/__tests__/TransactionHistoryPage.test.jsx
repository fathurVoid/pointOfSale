import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import TransactionHistoryPage from "../TransactionHistoryPage";
import api from "../../lib/api";
import { fetchStoreConfig } from "../../utils/receiptPdf";

vi.mock("../../lib/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock("../../utils/receiptPdf", () => ({
  fetchStoreConfig: vi.fn(),
  downloadReceiptPdf: vi.fn(),
}));

const transactions = [
  {
    id: 1,
    transaction_number: "TRX-20261214-001",
    transaction_date: "2026-12-14 10:00",
    cashier_name: "Budi Kasir",
    total_amount: 50000,
    transaction_status: "completed",
  },
  {
    id: 2,
    transaction_number: "TRX-20261214-002",
    transaction_date: "2026-12-14 10:15",
    cashier_name: "Budi Kasir",
    total_amount: 75000,
    transaction_status: "completed",
  },
];

const successMessage =
  "Permintaan pembatalan berhasil diajukan. Menunggu persetujuan Owner; transaksi belum dibatalkan.";

function renderPage(pageTransactions = [transactions[0]]) {
  const onCancellationRequested = vi.fn().mockResolvedValue(undefined);

  render(
    <TransactionHistoryPage
      transactions={pageTransactions}
      filters={{ search: "", date: "", cashier_id: "" }}
      meta={{
        current_page: 1,
        last_page: 1,
        total: pageTransactions.length,
      }}
      currentUser={{ id: 10, role: "cashier" }}
      onCancellationRequested={onCancellationRequested}
    />,
  );

  return { onCancellationRequested };
}

async function openCancellationModal(buttonIndex = 0) {
  const buttons = await screen.findAllByRole("button", {
    name: "Ajukan Batal",
  });
  fireEvent.click(buttons[buttonIndex]);
  expect(
    screen.getByRole("heading", { name: "Ajukan Pembatalan Transaksi" }),
  ).toBeInTheDocument();
}

function fillAndSubmitReason(reason = "Salah input jumlah item") {
  fireEvent.change(
    screen.getByPlaceholderText(/Salah input jumlah item atau pelanggan/i),
    { target: { value: reason } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Kirim Pengajuan" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchStoreConfig.mockResolvedValue(null);
  api.get.mockResolvedValue({ data: { data: [] } });
  api.post.mockResolvedValue({ data: {} });
});

describe("TransactionHistoryPage cancellation feedback", () => {
  it("shows exactly one success notification and refreshes pending state after submission", async () => {
    api.get
      .mockResolvedValueOnce({ data: { data: [] } })
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              id: 51,
              transaction_id: 1,
              status: "pending",
              reason: "Salah input jumlah item",
            },
          ],
        },
      });

    const { onCancellationRequested } = renderPage();

    await openCancellationModal();
    fillAndSubmitReason();

    const notice = await screen.findByRole("status");
    expect(notice).toHaveTextContent(successMessage);
    expect(notice).toHaveTextContent(/Menunggu persetujuan Owner/i);
    expect(notice).toHaveTextContent(/transaksi belum dibatalkan/i);
    expect(screen.getAllByRole("status")).toHaveLength(1);

    expect(
      screen.queryByRole("heading", { name: "Ajukan Pembatalan Transaksi" }),
    ).not.toBeInTheDocument();

    expect(api.post).toHaveBeenCalledWith(
      "/api/transactions/1/cancellation-requests",
      { reason: "Salah input jumlah item" },
    );

    await waitFor(() => {
      expect(onCancellationRequested).toHaveBeenCalledTimes(1);
    });

    const cancellationCalls = api.get.mock.calls.filter(
      ([url]) => url === "/api/cancellation-requests",
    );
    expect(cancellationCalls).toHaveLength(2);
    expect(cancellationCalls[0][1]).toEqual({ params: { per_page: 100 } });

    expect(await screen.findByText("pending")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Ajukan Batal" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the modal open and displays the server error after a failed submission", async () => {
    api.post.mockRejectedValue({
      response: {
        data: {
          errors: {
            reason: [
              "Masih terdapat permintaan pembatalan berstatus pending untuk transaksi ini.",
            ],
          },
        },
      },
    });

    const { onCancellationRequested } = renderPage();

    await openCancellationModal();
    fillAndSubmitReason();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Masih terdapat permintaan pembatalan berstatus pending untuk transaksi ini.",
    );
    expect(
      screen.getByRole("heading", { name: "Ajukan Pembatalan Transaksi" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(onCancellationRequested).not.toHaveBeenCalled();
  });

  it("removes the success notification when the dismiss button is clicked", async () => {
    renderPage();

    await openCancellationModal();
    fillAndSubmitReason();

    expect(await screen.findByRole("status")).toHaveTextContent(successMessage);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Tutup notifikasi pembatalan",
      }),
    );

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("clears the previous success notification when another cancellation request is opened", async () => {
    renderPage(transactions);

    await openCancellationModal();
    fillAndSubmitReason();

    expect(await screen.findByRole("status")).toHaveTextContent(successMessage);

    await openCancellationModal(1);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(
      screen.getByText("No. Transaksi: TRX-20261214-002"),
    ).toBeInTheDocument();
  });
});
