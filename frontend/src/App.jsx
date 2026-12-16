import { useCallback, useEffect, useState } from "react";
import api from "./lib/api";
import CategoryManager from "./components/CategoryManager";
import ProductManager from "./components/ProductManager";
import StockManager from "./components/StockManager";
import ReportingPage from "./pages/ReportingPage";
import CashierPosPage from "./pages/CashierPosPage";
import TransactionHistoryPage from "./pages/TransactionHistoryPage";
import OwnerCancellationApprovalPage from "./pages/OwnerCancellationApprovalPage";
import CashierManagementPage from "./pages/CashierManagementPage";

/**
 * Owner-only render guard for the cashier management tab. Kept as a small
 * component so the guard can be verified independently of navigation state.
 */
export function CashierManagementRoute({
  activeTab,
  isOwner,
  onUnauthorized,
}) {
  if (activeTab !== "cashiers" || !isOwner) {
    return null;
  }

  return <CashierManagementPage onUnauthorized={onUnauthorized} />;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [categoriesRefreshKey, setCategoriesRefreshKey] = useState(0);

  const [products, setProducts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [cashiers, setCashiers] = useState([]);
  const [transactionFilters, setTransactionFilters] = useState({
    search: "",
    date: "",
    cashier_id: "",
  });
  const [transactionMeta, setTransactionMeta] = useState({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0,
  });
  const [loadingPosData, setLoadingPosData] = useState(false);

  const fetchTransactions = useCallback(
    async ({ page = 1, search = "", date = "", cashier_id = "" } = {}) => {
      const params = { page, per_page: 10 };
      if (search.trim() !== "") {
        params.search = search.trim();
      }
      if (date !== "") {
        params.date = date;
      }
      if (cashier_id !== "") {
        params.cashier_id = cashier_id;
      }

      const transactionsRes = await api.get("/api/transactions", { params });
      setTransactions(transactionsRes.data.transactions ?? []);
      setCashiers(transactionsRes.data.cashiers ?? []);
      if (transactionsRes.data.meta) {
        setTransactionMeta(transactionsRes.data.meta);
      }
    },
    [],
  );

  const fetchPosData = useCallback(async () => {
    setLoadingPosData(true);
    try {
      const [productsRes] = await Promise.all([
        api.get("/api/pos/products"),
        fetchTransactions({
          page: 1,
          search: transactionFilters.search,
          date: transactionFilters.date,
          cashier_id: transactionFilters.cashier_id,
        }),
      ]);
      setProducts(productsRes.data.products ?? []);
    } catch {
      setError("Gagal memuat data produk atau riwayat transaksi dari server.");
    } finally {
      setLoadingPosData(false);
    }
  }, [
    fetchTransactions,
    transactionFilters.search,
    transactionFilters.date,
    transactionFilters.cashier_id,
  ]);

  useEffect(() => {
    let mounted = true;

    async function checkSession() {
      try {
        const response = await api.get("/api/auth/me");
        if (mounted) {
          setUser(response.data.user);
        }
      } catch {
        if (mounted) {
          setUser(null);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    checkSession();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (user) {
      fetchPosData();
    } else {
      setProducts([]);
      setTransactions([]);
      setCashiers([]);
    }
  }, [user, fetchPosData]);

  async function handleLogin(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await api.get("/sanctum/csrf-cookie");

      const response = await api.post("/api/auth/login", {
        email,
        password,
      });

      setUser(response.data.user);
      setPassword("");
    } catch (err) {
      if (err.response?.status === 422) {
        setError(
          err.response.data.errors?.email?.[0] ??
            "Email atau password tidak valid.",
        );
      } else if (err.response?.status === 419) {
        setError("Sesi keamanan kedaluwarsa. Silakan coba kembali.");
      } else {
        setError("Login gagal. Periksa koneksi atau konfigurasi server.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setError("");

    try {
      await api.post("/api/auth/logout");
      setUser(null);
      setActiveTab("dashboard");
      setEmail("");
      setPassword("");
    } catch {
      setError("Logout gagal. Silakan coba kembali.");
    }
  }

  const handleSessionExpired = useCallback((message) => {
    setUser(null);
    setActiveTab("dashboard");
    setEmail("");
    setPassword("");
    setError(
      typeof message === "string" && message.trim() !== ""
        ? message
        : "Sesi Anda telah berakhir. Silakan login kembali.",
    );
  }, []);

  async function handleCheckoutSuccess({ items, amount_received }) {
    const response = await api.post("/api/transactions", {
      items,
      amount_received,
    });

    const createdTransaction = response.data.transaction;
    await fetchPosData();

    return createdTransaction;
  }

  const handleFilterChange = useCallback(
    async ({ search, date, cashier_id = "" }) => {
      setError("");
      setTransactionFilters({ search, date, cashier_id });
      setLoadingPosData(true);
      try {
        await fetchTransactions({ page: 1, search, date, cashier_id });
      } catch {
        setError("Gagal menerapkan filter riwayat transaksi.");
      } finally {
        setLoadingPosData(false);
      }
    },
    [fetchTransactions],
  );

  async function handlePageChange(newPage) {
    setError("");
    setLoadingPosData(true);
    try {
      await fetchTransactions({
        page: newPage,
        search: transactionFilters.search,
        date: transactionFilters.date,
        cashier_id: transactionFilters.cashier_id,
      });
    } catch {
      setError("Gagal memuat halaman riwayat transaksi.");
    } finally {
      setLoadingPosData(false);
    }
  }

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-950 text-slate-300">
        Memeriksa sesi...
      </main>
    );
  }

  if (user) {
    const isOwner = user.role === "owner";

    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 font-bold text-white">
                POS
              </div>
              <div>
                <h1 className="text-base font-semibold leading-tight text-slate-100">
                  Point of Sale System
                </h1>
                <p className="text-xs text-slate-400">
                  {user.name} •{" "}
                  <span className="uppercase text-blue-400">{user.role}</span>
                </p>
              </div>
            </div>

            <nav className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("dashboard")}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  activeTab === "dashboard"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                Dashboard
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setActiveTab("reports")}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    activeTab === "reports"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  Laporan
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("pos")}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  activeTab === "pos"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                Kasir / Transaksi
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  activeTab === "history"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                Riwayat Transaksi
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setActiveTab("cancellations")}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    activeTab === "cancellations"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  Pembatalan
                </button>
              )}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setActiveTab("cashiers")}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    activeTab === "cashiers"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  Kelola Kasir
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("products")}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  activeTab === "products"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                Produk
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setActiveTab("stock")}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    activeTab === "stock"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  Stok
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab("categories")}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  activeTab === "categories"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                Kategori
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="ml-2 rounded-lg border border-red-500/40 bg-red-600/20 px-4 py-2 text-sm font-medium text-red-300 hover:bg-red-600 hover:text-white"
              >
                Logout
              </button>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6">
          {error && (
            <p role="alert" className="mb-4 text-sm text-red-400">
              {error}
            </p>
          )}

          {activeTab === "dashboard" && (
            <ReportingPage
              user={user}
              mode="dashboard"
              onPos={() => setActiveTab("pos")}
            />
          )}

          {activeTab === "reports" && isOwner && (
            <ReportingPage
              user={user}
              mode="reports"
              onPos={() => setActiveTab("pos")}
            />
          )}

          {activeTab === "pos" && (
            <CashierPosPage
              products={products}
              loadingProducts={loadingPosData}
              onCheckoutSuccess={handleCheckoutSuccess}
            />
          )}

          {activeTab === "history" && (
            <TransactionHistoryPage
              transactions={transactions}
              cashiers={cashiers}
              filters={transactionFilters}
              meta={transactionMeta}
              loading={loadingPosData}
              onFilterChange={handleFilterChange}
              onPageChange={handlePageChange}
              currentUser={user}
              onCancellationRequested={fetchPosData}
            />
          )}

          {activeTab === "cancellations" && isOwner && (
            <OwnerCancellationApprovalPage onProcessed={fetchPosData} />
          )}

          {activeTab === "cashiers" && isOwner && (
            <CashierManagementRoute
              activeTab={activeTab}
              isOwner={isOwner}
              onUnauthorized={handleSessionExpired}
            />
          )}

          {activeTab === "products" && (
            <ProductManager
              isOwner={isOwner}
              categoriesRefreshKey={categoriesRefreshKey}
            />
          )}

          {activeTab === "stock" && isOwner && <StockManager />}

          {activeTab === "categories" && (
            <CategoryManager
              isOwner={isOwner}
              onCategoriesChanged={() =>
                setCategoriesRefreshKey((prev) => prev + 1)
              }
            />
          )}
        </main>
      </div>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
        <div className="mb-8">
          <p className="text-sm font-medium text-blue-400">
            Point of Sale Management System
          </p>
          <h1 className="mt-3 text-3xl font-semibold">Sign in</h1>
          <p className="mt-2 text-sm text-slate-400">
            Sign in to access your account.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm">
              Email address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-blue-500"
              placeholder="Enter your password"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-blue-600 px-4 py-3 font-medium hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
