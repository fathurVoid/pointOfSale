import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import App, { CashierManagementRoute } from "../App";
import api from "../lib/api";

vi.mock("../lib/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
  },
}));

function mockSession(user) {
  api.get.mockImplementation((url) => {
    if (url === "/api/auth/me") {
      return Promise.resolve({ data: { user } });
    }

    if (url === "/api/dashboard") {
      return Promise.resolve({ data: { data: { summary: {} } } });
    }

    if (url === "/api/pos/products") {
      return Promise.resolve({ data: { products: [] } });
    }

    if (url === "/api/transactions") {
      return Promise.resolve({
        data: {
          transactions: [],
          cashiers: [],
          meta: {
            current_page: 1,
            last_page: 1,
            per_page: 10,
            total: 0,
          },
        },
      });
    }

    return Promise.resolve({ data: {} });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("App cashier management navigation", () => {
  it("shows the cashier management entry for owners and opens the page", async () => {
    mockSession({
      id: 1,
      name: "Owner",
      email: "owner@example.test",
      role: "owner",
      is_active: true,
    });

    render(<App />);

    const navButton = await screen.findByRole("button", {
      name: "Kelola Kasir",
    });
    fireEvent.click(navButton);

    expect(
      await screen.findByRole("heading", { name: "Kelola Akun Kasir" }),
    ).toBeInTheDocument();
  });

  it("does not show the cashier management entry for cashiers", async () => {
    mockSession({
      id: 2,
      name: "Kasir",
      email: "kasir@example.test",
      role: "cashier",
      is_active: true,
    });

    render(<App />);

    expect(
      await screen.findByRole("button", { name: "Kasir / Transaksi" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Kelola Kasir" }),
    ).not.toBeInTheDocument();
  });
});

describe("CashierManagementRoute render guard", () => {
  it("renders nothing for a non-owner even when the tab is active", () => {
    render(
      <CashierManagementRoute activeTab="cashiers" isOwner={false} />,
    );

    expect(
      screen.queryByRole("heading", { name: "Kelola Akun Kasir" }),
    ).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalledWith("/api/cashiers");
  });

  it("renders nothing when the cashier tab is not active", () => {
    render(<CashierManagementRoute activeTab="dashboard" isOwner />);

    expect(
      screen.queryByRole("heading", { name: "Kelola Akun Kasir" }),
    ).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalledWith("/api/cashiers");
  });
});

describe("App expired session handling", () => {
  it("returns an owner to the login screen when a cashier request expires the session", async () => {
    mockSession({
      id: 1,
      name: "Owner",
      email: "owner@example.test",
      role: "owner",
      is_active: true,
    });

    const baseGet = api.get.getMockImplementation();
    api.get.mockImplementation((url, config) => {
      if (url === "/api/cashiers") {
        return Promise.reject({
          response: { status: 401, data: { message: "Unauthenticated." } },
        });
      }

      return baseGet(url, config);
    });

    render(<App />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Kelola Kasir" }),
    );

    expect(
      await screen.findByRole("heading", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Sesi Anda telah berakhir/i,
    );
    expect(
      api.get.mock.calls.filter(([url]) => url === "/api/auth/me"),
    ).toHaveLength(1);
  });

  it("returns the user to login with an inactive-account message on the deactivated 403 contract", async () => {
    mockSession({
      id: 1,
      name: "Owner",
      email: "owner@example.test",
      role: "owner",
      is_active: true,
    });

    const baseGet = api.get.getMockImplementation();
    api.get.mockImplementation((url, config) => {
      if (url === "/api/cashiers") {
        return Promise.reject({
          response: {
            status: 403,
            data: { message: "Your account has been deactivated." },
          },
        });
      }

      return baseGet(url, config);
    });

    render(<App />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Kelola Kasir" }),
    );

    expect(
      await screen.findByRole("heading", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Akun Anda telah dinonaktifkan/i,
    );
    expect(
      api.get.mock.calls.filter(([url]) => url === "/api/auth/me"),
    ).toHaveLength(1);
  });

  it("keeps the authenticated session and shows an access-denied error for a role-based 403", async () => {
    mockSession({
      id: 1,
      name: "Owner",
      email: "owner@example.test",
      role: "owner",
      is_active: true,
    });

    const baseGet = api.get.getMockImplementation();
    api.get.mockImplementation((url, config) => {
      if (url === "/api/cashiers") {
        return Promise.reject({
          response: {
            status: 403,
            data: {
              message: "Only owners are authorized to perform this action.",
            },
          },
        });
      }

      return baseGet(url, config);
    });

    render(<App />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Kelola Kasir" }),
    );

    expect(
      await screen.findByRole("heading", { name: "Kelola Akun Kasir" }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Akses ditolak/i,
    );
    expect(
      screen.queryByRole("heading", { name: "Sign in" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Kelola Kasir" }),
    ).toBeInTheDocument();
    expect(
      api.get.mock.calls.filter(([url]) => url === "/api/auth/me"),
    ).toHaveLength(1);
  });
});
