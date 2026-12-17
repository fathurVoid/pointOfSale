import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import CashierManagementPage from "../CashierManagementPage";
import { formatCashierTimestamp } from "../../lib/dateTime";
import api from "../../lib/api";

vi.mock("../../lib/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
  },
}));

const activeCashier = {
  id: 2,
  name: "Kasir Aktif",
  email: "kasir.aktif@example.test",
  role: "cashier",
  is_active: true,
  created_at: "2026-12-15 10:00:00",
  updated_at: "2026-12-15 10:00:00",
};

const inactiveCashier = {
  id: 3,
  name: "Kasir Nonaktif",
  email: "kasir.nonaktif@example.test",
  role: "cashier",
  is_active: false,
  created_at: "2026-12-15 11:00:00",
  updated_at: "2026-12-15 11:30:00",
};

function rowFor(name) {
  return screen.getByText(name).closest("tr");
}

async function openCreateForm() {
  fireEvent.click(screen.getByRole("button", { name: "Tambah Kasir" }));
  expect(
    screen.getByRole("heading", { name: "Buat akun kasir baru" }),
  ).toBeInTheDocument();
}

function fillCreateForm({
  name = "Kasir Baru",
  email = "kasir.baru@example.test",
  password = "Password12345",
  confirmation = "Password12345",
} = {}) {
  fireEvent.change(screen.getByLabelText("Nama"), {
    target: { value: name },
  });
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText("Konfirmasi password"), {
    target: { value: confirmation },
  });
}

async function openResetPassword(name = "Kasir Aktif") {
  const trigger = within(rowFor(name)).getByRole("button", {
    name: "Reset password",
  });
  trigger.focus();
  fireEvent.click(trigger);
  expect(
    screen.getByRole("heading", { name: "Reset password kasir" }),
  ).toBeInTheDocument();

  return trigger;
}

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue({
    data: { data: [activeCashier, inactiveCashier] },
  });
  api.post.mockResolvedValue({
    data: { message: "Akun kasir berhasil dibuat." },
  });
  api.patch.mockResolvedValue({
    data: { message: "Akun kasir berhasil dinonaktifkan." },
  });
  api.put.mockResolvedValue({
    data: { message: "Password kasir berhasil direset." },
  });
});

describe("CashierManagementPage list states", () => {
  it("shows a loading state while the cashier list is fetched", async () => {
    let resolveList;
    api.get.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveList = resolve;
        }),
    );

    render(<CashierManagementPage />);

    expect(screen.getByText("Memuat akun kasir...")).toBeInTheDocument();

    await act(async () => {
      resolveList({ data: { data: [activeCashier] } });
    });

    expect(await screen.findByText("Kasir Aktif")).toBeInTheDocument();
  });

  it("loads and displays cashier account data from the API", async () => {
    render(<CashierManagementPage />);

    expect(await screen.findByText("Kasir Aktif")).toBeInTheDocument();
    expect(screen.getByText("kasir.aktif@example.test")).toBeInTheDocument();
    expect(
      within(rowFor("Kasir Aktif")).getByText("Aktif"),
    ).toBeInTheDocument();
    expect(
      within(rowFor("Kasir Nonaktif")).getByText("Nonaktif"),
    ).toBeInTheDocument();
    expect(screen.getByText("Total 2 akun kasir.")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/api/cashiers");
  });

  it("shows an empty state when there are no cashier accounts", async () => {
    api.get.mockResolvedValue({ data: { data: [] } });

    render(<CashierManagementPage />);

    expect(
      await screen.findByText(/Belum ada akun kasir/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Total 0 akun kasir.")).toBeInTheDocument();
  });

  it("shows the server error and retries the list request", async () => {
    api.get
      .mockRejectedValueOnce({
        response: {
          status: 500,
          data: { message: "Gagal memuat akun kasir." },
        },
      })
      .mockResolvedValueOnce({ data: { data: [activeCashier] } });

    render(<CashierManagementPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Gagal memuat akun kasir.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));

    expect(await screen.findByText("Kasir Aktif")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it("handles a forbidden response consistently without ending the session", async () => {
    const onUnauthorized = vi.fn();
    api.get.mockRejectedValue({
      response: {
        status: 403,
        data: { message: "Only owners are authorized to perform this action." },
      },
    });

    render(<CashierManagementPage onUnauthorized={onUnauthorized} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Akses ditolak/i,
    );
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("ends the session when loading the list returns the inactive-account 403 contract", async () => {
    const onUnauthorized = vi.fn();
    api.get.mockRejectedValue({
      response: {
        status: 403,
        data: { message: "Your account has been deactivated." },
      },
    });

    render(<CashierManagementPage onUnauthorized={onUnauthorized} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Akun Anda telah dinonaktifkan/i,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).toHaveBeenCalledWith(
      expect.stringMatching(/dinonaktifkan/i),
    );
  });

  it("handles an expired session consistently", async () => {
    const onUnauthorized = vi.fn();
    api.get.mockRejectedValue({
      response: { status: 401, data: { message: "Unauthenticated." } },
    });

    render(<CashierManagementPage onUnauthorized={onUnauthorized} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Sesi Anda telah berakhir/i,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});

describe("CashierManagementPage create flow", () => {
  it("creates a cashier, shows the confirmed success message, and refreshes", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openCreateForm();
    fillCreateForm({
      name: "  Kasir Baru  ",
      email: "kasir.baru@example.test",
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Kasir" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(1);
    });
    expect(api.post).toHaveBeenCalledWith("/api/cashiers", {
      name: "Kasir Baru",
      email: "kasir.baru@example.test",
      password: "Password12345",
      password_confirmation: "Password12345",
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Akun kasir berhasil dibuat.",
    );
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
  });

  it("clears password fields when the create form is cancelled", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openCreateForm();
    fillCreateForm();
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));

    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();

    await openCreateForm();
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByLabelText("Konfirmasi password")).toHaveValue("");
  });

  it("validates required fields before calling the API", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openCreateForm();
    fireEvent.click(screen.getByRole("button", { name: "Simpan Kasir" }));

    expect(screen.getByText("Nama wajib diisi.")).toBeInTheDocument();
    expect(screen.getByText("Email wajib diisi.")).toBeInTheDocument();
    expect(screen.getByText("Password wajib diisi.")).toBeInTheDocument();
    expect(
      screen.getByText("Konfirmasi password wajib diisi."),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it("displays field-level validation errors returned by the API", async () => {
    api.post.mockRejectedValue({
      response: {
        status: 422,
        data: {
          message: "The given data was invalid.",
          errors: {
            email: ["Email sudah digunakan."],
            password: [
              "The password field must be at least 12 characters.",
            ],
          },
        },
      },
    });

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openCreateForm();
    fillCreateForm();
    fireEvent.click(screen.getByRole("button", { name: "Simpan Kasir" }));

    expect(await screen.findByText("Email sudah digunakan.")).toBeInTheDocument();
    expect(
      screen.getByText("The password field must be at least 12 characters."),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Periksa kembali data yang Anda masukkan.",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Buat akun kasir baru" }),
    ).toBeInTheDocument();
  });

  it("prevents duplicate create submissions at the handler level while a request is pending", async () => {
    let resolveCreate;
    api.post.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        }),
    );

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openCreateForm();
    fillCreateForm();

    const submit = screen.getByRole("button", { name: "Simpan Kasir" });
    const form = submit.closest("form");
    fireEvent.click(submit);

    expect(api.post).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Menyimpan..." }),
    ).toBeDisabled();

    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(api.post).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveCreate({ data: { message: "Akun kasir berhasil dibuat." } });
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Akun kasir berhasil dibuat.",
    );
  });

  it("rejects an email longer than 255 characters before calling the API", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openCreateForm();
    fillCreateForm({
      email: `${"a".repeat(250)}@example.com`,
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Kasir" }));

    expect(
      screen.getByText("Email maksimal 255 karakter."),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it.each([
    "user@localhost",
    "user@example",
    "user+tag@example.com",
    '"quoted"@example.com',
    "user@éxample.com",
  ])(
    "accepts the backend-compatible email %s",
    async (email) => {
      render(<CashierManagementPage />);
      await screen.findByText("Kasir Aktif");

      await openCreateForm();
      fillCreateForm({ email });
      fireEvent.click(screen.getByRole("button", { name: "Simpan Kasir" }));

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledTimes(1);
      });
      expect(api.post.mock.calls[0][1].email).toBe(email);
      expect(
        screen.queryByText("Format email tidak valid."),
      ).not.toBeInTheDocument();
    },
  );

  it.each([
    "user@",
    "@example.com",
    "user@exa_mple.com",
    "user@example..com",
    "user@.example.com",
    "user@example.com.",
    "user name@example.com",
    "user@@example.com",
  ])("rejects the invalid email %s before calling the API", async (email) => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openCreateForm();
    fillCreateForm({ email });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Kasir" }));

    expect(screen.getByText("Format email tidak valid.")).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe("CashierManagementPage deactivate and reactivate flows", () => {
  it("requires confirmation before deactivating and refreshes after success", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(
      within(rowFor("Kasir Aktif")).getByRole("button", {
        name: "Nonaktifkan",
      }),
    );

    expect(
      screen.getByRole("heading", { name: "Nonaktifkan akun kasir?" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/tidak dapat login/i)).toBeInTheDocument();
    expect(api.patch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Ya, nonaktifkan" }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith("/api/cashiers/2/deactivate");
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Akun kasir berhasil dinonaktifkan.",
    );
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("moves focus to the reactivate control after a successful deactivation refresh", async () => {
    api.get
      .mockResolvedValueOnce({
        data: { data: [activeCashier, inactiveCashier] },
      })
      .mockResolvedValueOnce({
        data: {
          data: [{ ...activeCashier, is_active: false }, inactiveCashier],
        },
      });

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    const trigger = within(rowFor("Kasir Aktif")).getByRole("button", {
      name: "Nonaktifkan",
    });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Ya, nonaktifkan" }));

    const reactivateButton = await within(rowFor("Kasir Aktif")).findByRole(
      "button",
      { name: "Aktifkan" },
    );

    await waitFor(() => {
      expect(document.activeElement).toBe(reactivateButton);
    });
  });

  it("requires confirmation before reactivating and refreshes after success", async () => {
    api.patch.mockResolvedValue({
      data: { message: "Akun kasir berhasil diaktifkan." },
    });

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Nonaktif");

    fireEvent.click(
      within(rowFor("Kasir Nonaktif")).getByRole("button", {
        name: "Aktifkan",
      }),
    );

    expect(
      screen.getByRole("heading", { name: "Aktifkan kembali akun kasir?" }),
    ).toBeInTheDocument();
    expect(api.patch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Ya, aktifkan" }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith("/api/cashiers/3/reactivate");
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Akun kasir berhasil diaktifkan.",
    );
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
  });

  it("moves focus to the deactivate control after a successful reactivation refresh", async () => {
    api.patch.mockResolvedValue({
      data: { message: "Akun kasir berhasil diaktifkan." },
    });
    api.get
      .mockResolvedValueOnce({
        data: { data: [activeCashier, inactiveCashier] },
      })
      .mockResolvedValueOnce({
        data: {
          data: [activeCashier, { ...inactiveCashier, is_active: true }],
        },
      });

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Nonaktif");

    const trigger = within(rowFor("Kasir Nonaktif")).getByRole("button", {
      name: "Aktifkan",
    });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Ya, aktifkan" }));

    const deactivateButton = await within(rowFor("Kasir Nonaktif")).findByRole(
      "button",
      { name: "Nonaktifkan" },
    );

    await waitFor(() => {
      expect(document.activeElement).toBe(deactivateButton);
    });
  });

  it("falls back to the page heading when the mutated cashier row disappears", async () => {
    api.get
      .mockResolvedValueOnce({
        data: { data: [activeCashier, inactiveCashier] },
      })
      .mockResolvedValueOnce({
        data: { data: [inactiveCashier] },
      });

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    const trigger = within(rowFor("Kasir Aktif")).getByRole("button", {
      name: "Nonaktifkan",
    });
    trigger.focus();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Ya, nonaktifkan" }));

    await waitFor(() => {
      expect(screen.queryByText("Kasir Aktif")).not.toBeInTheDocument();
    });
    const heading = screen.getByRole("heading", {
      name: "Kelola Akun Kasir",
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });
  });

  it("keeps the confirmation open and shows the server reason on failure", async () => {
    api.patch.mockRejectedValue({
      response: {
        status: 422,
        data: { message: "Akun kasir sudah nonaktif." },
      },
    });

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(
      within(rowFor("Kasir Aktif")).getByRole("button", {
        name: "Nonaktifkan",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Ya, nonaktifkan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Akun kasir sudah nonaktif.",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(1);
  });
});

describe("CashierManagementPage password reset flow", () => {
  it("validates the reset form and submits the confirmed password", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openResetPassword();

    fireEvent.click(screen.getByRole("button", { name: "Simpan password" }));

    expect(screen.getByText("Password baru wajib diisi.")).toBeInTheDocument();
    expect(
      screen.getByText("Konfirmasi password baru wajib diisi."),
    ).toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Password baru"), {
      target: { value: "PasswordBaru123" },
    });
    fireEvent.change(screen.getByLabelText("Konfirmasi password baru"), {
      target: { value: "PasswordBerbeda123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan password" }));

    expect(
      screen.getByText("Konfirmasi password tidak cocok."),
    ).toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Konfirmasi password baru"), {
      target: { value: "PasswordBaru123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan password" }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith("/api/cashiers/2/password", {
        password: "PasswordBaru123",
        password_confirmation: "PasswordBaru123",
      });
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Password kasir berhasil direset.",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Password baru")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
  });

  it("clears reset password fields and restores focus when the reset dialog is cancelled", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    const trigger = await openResetPassword();
    fireEvent.change(screen.getByLabelText("Password baru"), {
      target: { value: "PasswordBaru123" },
    });
    fireEvent.change(screen.getByLabelText("Konfirmasi password baru"), {
      target: { value: "PasswordBaru123" },
    });

    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Batal",
      }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);

    await openResetPassword();
    expect(screen.getByLabelText("Password baru")).toHaveValue("");
    expect(screen.getByLabelText("Konfirmasi password baru")).toHaveValue("");
  });

  it("displays password validation errors returned by the API and stays open", async () => {
    api.put.mockRejectedValue({
      response: {
        status: 422,
        data: {
          message: "The given data was invalid.",
          errors: { password: ["Password terlalu lemah."] },
        },
      },
    });

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openResetPassword();

    fireEvent.change(screen.getByLabelText("Password baru"), {
      target: { value: "PasswordBaru123" },
    });
    fireEvent.change(screen.getByLabelText("Konfirmasi password baru"), {
      target: { value: "PasswordBaru123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan password" }));

    expect(await screen.findByText("Password terlalu lemah.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Periksa kembali data yang Anda masukkan.",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("CashierManagementPage request sequencing", () => {
  it("keeps the newest list response when an older request resolves later", async () => {
    const pendingLists = [];
    const newCashier = {
      id: 4,
      name: "Kasir Baru Urut",
      email: "kasir.baru.urut@example.test",
      role: "cashier",
      is_active: true,
      created_at: "2026-12-16 09:00:00",
      updated_at: "2026-12-16 09:00:00",
    };

    api.get.mockImplementation(
      () =>
        new Promise((resolve) => {
          pendingLists.push(resolve);
        }),
    );

    render(<CashierManagementPage />);

    expect(screen.getByText("Memuat akun kasir...")).toBeInTheDocument();

    await openCreateForm();
    fillCreateForm({
      name: "Kasir Baru Urut",
      email: "kasir.baru.urut@example.test",
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Kasir" }));

    await waitFor(() => {
      expect(pendingLists).toHaveLength(2);
    });

    await act(async () => {
      pendingLists[1]({
        data: { data: [activeCashier, inactiveCashier, newCashier] },
      });
    });

    expect(await screen.findByText("Kasir Baru Urut")).toBeInTheDocument();

    await act(async () => {
      pendingLists[0]({ data: { data: [activeCashier] } });
    });

    expect(screen.getByText("Kasir Baru Urut")).toBeInTheDocument();
    expect(screen.getByText("Total 3 akun kasir.")).toBeInTheDocument();
  });

  it("ignores a stale failing request after unmount without notifying the app", async () => {
    let rejectList;
    api.get.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectList = reject;
        }),
    );
    const onUnauthorized = vi.fn();

    const { unmount } = render(
      <CashierManagementPage onUnauthorized={onUnauthorized} />,
    );
    unmount();

    await act(async () => {
      rejectList({
        response: { status: 401, data: { message: "Unauthenticated." } },
      });
    });

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("ignores an older request failure after a newer refresh succeeds", async () => {
    const pendingLists = [];
    api.get.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          pendingLists.push({ resolve, reject });
        }),
    );

    render(<CashierManagementPage />);

    await openCreateForm();
    fillCreateForm({
      name: "Kasir Baru Urut",
      email: "kasir.baru.urut@example.test",
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Kasir" }));

    await waitFor(() => {
      expect(pendingLists).toHaveLength(2);
    });

    await act(async () => {
      pendingLists[1].resolve({ data: { data: [activeCashier] } });
    });

    expect(await screen.findByText("Kasir Aktif")).toBeInTheDocument();

    await act(async () => {
      pendingLists[0].reject({
        response: {
          status: 500,
          data: { message: "Gagal memuat akun kasir." },
        },
      });
    });

    expect(screen.getByText("Kasir Aktif")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("CashierManagementPage mutation guards", () => {
  it("prevents duplicate deactivate submissions at the handler level", async () => {
    let resolvePatch;
    api.patch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePatch = resolve;
        }),
    );

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(
      within(rowFor("Kasir Aktif")).getByRole("button", {
        name: "Nonaktifkan",
      }),
    );

    const confirmButton = screen.getByRole("button", {
      name: "Ya, nonaktifkan",
    });
    fireEvent.click(confirmButton);

    expect(api.patch).toHaveBeenCalledTimes(1);
    expect(confirmButton).toBeDisabled();

    confirmButton.disabled = false;
    fireEvent.click(confirmButton);
    expect(api.patch).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePatch({ data: { message: "Akun kasir berhasil dinonaktifkan." } });
    });
  });

  it("prevents duplicate reactivate submissions at the handler level", async () => {
    let resolvePatch;
    api.patch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePatch = resolve;
        }),
    );

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Nonaktif");

    fireEvent.click(
      within(rowFor("Kasir Nonaktif")).getByRole("button", {
        name: "Aktifkan",
      }),
    );

    const confirmButton = screen.getByRole("button", { name: "Ya, aktifkan" });
    fireEvent.click(confirmButton);

    expect(api.patch).toHaveBeenCalledTimes(1);
    expect(confirmButton).toBeDisabled();

    confirmButton.disabled = false;
    fireEvent.click(confirmButton);
    expect(api.patch).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePatch({ data: { message: "Akun kasir berhasil diaktifkan." } });
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Akun kasir berhasil diaktifkan.",
    );
  });

  it("prevents duplicate password reset submissions at the handler level", async () => {
    let resolvePut;
    api.put.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePut = resolve;
        }),
    );

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openResetPassword();
    fireEvent.change(screen.getByLabelText("Password baru"), {
      target: { value: "PasswordBaru123" },
    });
    fireEvent.change(screen.getByLabelText("Konfirmasi password baru"), {
      target: { value: "PasswordBaru123" },
    });

    const submit = screen.getByRole("button", { name: "Simpan password" });
    fireEvent.click(submit);

    expect(api.put).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Menyimpan..." }),
    ).toBeDisabled();

    const form = screen.getByRole("dialog");
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(api.put).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePut({ data: { message: "Password kasir berhasil direset." } });
    });
  });

  it("notifies the app once when a mutation expires the session", async () => {
    const onUnauthorized = vi.fn();
    api.patch.mockRejectedValue({
      response: { status: 401, data: { message: "Unauthenticated." } },
    });

    render(<CashierManagementPage onUnauthorized={onUnauthorized} />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(
      within(rowFor("Kasir Aktif")).getByRole("button", {
        name: "Nonaktifkan",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Ya, nonaktifkan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Sesi Anda telah berakhir/i,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("notifies the app for inactive-account 403 responses", async () => {
    const onUnauthorized = vi.fn();
    api.patch.mockRejectedValue({
      response: {
        status: 403,
        data: { message: "Your account has been deactivated." },
      },
    });

    render(<CashierManagementPage onUnauthorized={onUnauthorized} />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(
      within(rowFor("Kasir Aktif")).getByRole("button", {
        name: "Nonaktifkan",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Ya, nonaktifkan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Akun Anda telah dinonaktifkan/i,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).toHaveBeenCalledWith(
      expect.stringMatching(/dinonaktifkan/i),
    );
  });

  it("does not notify the app for role-based 403 responses", async () => {
    const onUnauthorized = vi.fn();
    api.patch.mockRejectedValue({
      response: {
        status: 403,
        data: { message: "Only owners are authorized to perform this action." },
      },
    });

    render(<CashierManagementPage onUnauthorized={onUnauthorized} />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(
      within(rowFor("Kasir Aktif")).getByRole("button", {
        name: "Nonaktifkan",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Ya, nonaktifkan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Akses ditolak/i,
    );
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe("CashierManagementPage refresh behavior", () => {
  it("refreshes the list when Muat ulang is pressed", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(screen.getByRole("button", { name: "Muat ulang" }));

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
  });

  it("shows a load error when the refresh after a successful mutation fails", async () => {
    api.get
      .mockResolvedValueOnce({
        data: { data: [activeCashier, inactiveCashier] },
      })
      .mockRejectedValueOnce({
        response: {
          status: 500,
          data: { message: "Gagal memuat akun kasir." },
        },
      });

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(
      within(rowFor("Kasir Aktif")).getByRole("button", {
        name: "Nonaktifkan",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Ya, nonaktifkan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Gagal memuat akun kasir.",
    );
    expect(screen.queryByText("Kasir Aktif")).not.toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(2);
  });
});

describe("CashierManagementPage dialog accessibility", () => {
  it("moves focus into the confirmation dialog and restores it on Escape", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    const trigger = within(rowFor("Kasir Aktif")).getByRole("button", {
      name: "Nonaktifkan",
    });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", {
      name: "Nonaktifkan akun kasir?",
    });
    const cancelButton = within(dialog).getByRole("button", { name: "Batal" });

    expect(document.activeElement).toBe(cancelButton);
    expect(dialog).toHaveAttribute(
      "aria-describedby",
      "cashier-confirm-description",
    );

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it("traps Tab inside the reset password dialog", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openResetPassword();

    const passwordInput = screen.getByLabelText("Password baru");
    const submitButton = screen.getByRole("button", {
      name: "Simpan password",
    });

    expect(document.activeElement).toBe(passwordInput);

    submitButton.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(passwordInput);

    passwordInput.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(submitButton);
  });

  it("annotates the reset password dialog with aria-describedby and restores focus on Escape", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    const trigger = await openResetPassword();
    const dialog = screen.getByRole("dialog", {
      name: "Reset password kasir",
    });

    expect(dialog).toHaveAttribute(
      "aria-describedby",
      "cashier-reset-description",
    );
    expect(document.getElementById("cashier-reset-description")).toHaveTextContent(
      "Kasir Aktif",
    );

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it("dismisses the reset password dialog via the backdrop and restores focus", async () => {
    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    const trigger = await openResetPassword();
    const dialog = screen.getByRole("dialog", {
      name: "Reset password kasir",
    });

    fireEvent.mouseDown(dialog.parentElement);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps the busy reset password dialog open on Escape and backdrop dismissal and restores focus after success", async () => {
    let resolvePut;
    api.put.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePut = resolve;
        }),
    );

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    await openResetPassword();
    fireEvent.change(screen.getByLabelText("Password baru"), {
      target: { value: "PasswordBaru123" },
    });
    fireEvent.change(screen.getByLabelText("Konfirmasi password baru"), {
      target: { value: "PasswordBaru123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan password" }));

    const dialog = screen.getByRole("dialog", {
      name: "Reset password kasir",
    });
    expect(
      within(dialog).getByRole("button", { name: "Menyimpan..." }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Batal" }),
    ).toBeDisabled();

    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.mouseDown(dialog.parentElement);

    expect(
      screen.getByRole("dialog", { name: "Reset password kasir" }),
    ).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePut({ data: { message: "Password kasir berhasil direset." } });
    });

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    const refreshedTrigger = within(rowFor("Kasir Aktif")).getByRole(
      "button",
      { name: "Reset password" },
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(refreshedTrigger);
    });
  });

  it("does not close a busy dialog on Escape", async () => {
    let resolvePatch;
    api.patch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePatch = resolve;
        }),
    );

    render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(
      within(rowFor("Kasir Aktif")).getByRole("button", {
        name: "Nonaktifkan",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Ya, nonaktifkan" }));

    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await act(async () => {
      resolvePatch({ data: { message: "Akun kasir berhasil dinonaktifkan." } });
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("makes the background inert while a dialog is open", async () => {
    const { container } = render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(
      within(rowFor("Kasir Aktif")).getByRole("button", {
        name: "Nonaktifkan",
      }),
    );

    expect(container).toHaveAttribute("inert");
    expect(container).toHaveAttribute("aria-hidden", "true");

    fireEvent.keyDown(document, { key: "Escape" });

    expect(container).not.toHaveAttribute("inert");
    expect(container).not.toHaveAttribute("aria-hidden");
  });

  it("does not open a second dialog while a confirmation is pending", async () => {
    const { container } = render(<CashierManagementPage />);
    await screen.findByText("Kasir Aktif");

    fireEvent.click(
      within(rowFor("Kasir Aktif")).getByRole("button", {
        name: "Nonaktifkan",
      }),
    );

    const resetButtons = Array.from(
      container.querySelectorAll("tbody button"),
    ).filter((button) => button.textContent === "Reset password");
    fireEvent.click(resetButtons[0]);

    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(
      screen.queryByRole("heading", { name: "Reset password kasir" }),
    ).not.toBeInTheDocument();
  });
});

describe("CashierManagementPage timestamp formatting", () => {
  it("interprets a timezone-less API timestamp as UTC", () => {
    const expected = new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    }).format(new Date("2026-12-15T10:00:00Z"));

    const formatted = formatCashierTimestamp(
      "2026-12-15 10:00:00",
      "Asia/Jakarta",
    );

    expect(formatted).toBe(expected);
    expect(formatted).toMatch(/17[.:]00/);
  });

  it("does not convert timestamps that already carry an offset", () => {
    const formatted = formatCashierTimestamp(
      "2026-12-15T10:00:00+07:00",
      "Asia/Jakarta",
    );

    expect(formatted).toMatch(/10[.:]00/);
  });

  it("falls back to the raw value for an invalid timestamp", () => {
    expect(formatCashierTimestamp("not-a-date", "Asia/Jakarta")).toBe(
      "not-a-date",
    );
    expect(formatCashierTimestamp("", "Asia/Jakarta")).toBe("-");
  });
});
