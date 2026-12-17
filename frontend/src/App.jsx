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

const navButtonBase =
  "flex w-full items-center rounded-kasirna-sm border px-3 py-2 text-left text-sm font-medium transition-colors";
const navButtonActive =
  "border-kasirna-border bg-kasirna-elevated text-kasirna-text shadow-[inset_2px_0_0_0_var(--color-kasirna-accent)]";
const navButtonInactive =
  "border-transparent text-kasirna-text-secondary hover:border-kasirna-border hover:bg-kasirna-raised hover:text-kasirna-text";
const navGroupLabel =
  "mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-text-muted";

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
      <main className="grid min-h-screen place-items-center bg-kasirna-bg text-kasirna-text-secondary">
        Memeriksa sesi...
      </main>
    );
  }

  if (user) {
    const isOwner = user.role === "owner";

    return (
      <div className="min-h-screen bg-kasirna-bg text-kasirna-text">
        <header className="sticky top-0 z-30 border-b border-kasirna-border bg-kasirna-panel lg:pl-64">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5 lg:hidden">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-text p-1">
                <img
                  src="/kasirna-logo.png"
                  alt=""
                  width="64"
                  height="64"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold leading-tight text-kasirna-text">
                  Kasirna
                </h1>
                <p className="truncate text-[10px] leading-tight text-kasirna-text-muted">
                  Point of Sale Application
                </p>
              </div>
            </div>

            <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-3">
              <div className="min-w-0 text-right">
                <p className="truncate text-sm font-medium leading-tight text-kasirna-text">
                  {user.name} <span className="text-kasirna-text-muted">•</span>{" "}
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-text-secondary">
                    {user.role}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-kasirna-sm border border-kasirna-danger/40 px-3 py-1.5 text-sm font-medium text-kasirna-danger transition-colors hover:border-kasirna-danger hover:bg-kasirna-danger/10"
              >
                Logout
              </button>
            </div>
          </div>
        </header>

        <aside className="border-b border-kasirna-border bg-kasirna-panel lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-b-0">
          <div className="hidden items-center gap-3 border-b border-kasirna-border px-5 py-4 lg:flex">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-text p-1">
              <img
                src="/kasirna-logo.png"
                alt=""
                width="64"
                height="64"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold leading-tight text-kasirna-text">
                Kasirna
              </h1>
              <p className="truncate text-[11px] leading-tight text-kasirna-text-muted">
                Point of Sale Application
              </p>
            </div>
          </div>

          <nav
            aria-label="Navigasi utama"
            className="grid gap-4 px-3 py-4 sm:grid-cols-2 lg:flex-1 lg:block lg:space-y-5 lg:overflow-y-auto"
          >
            <div role="group" aria-labelledby="nav-group-operasional">
              <p id="nav-group-operasional" className={navGroupLabel}>
                Operasional
              </p>
              <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1 lg:gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("dashboard")}
                  aria-current={activeTab === "dashboard" ? "page" : undefined}
                  className={`${navButtonBase} ${
                    activeTab === "dashboard"
                      ? navButtonActive
                      : navButtonInactive
                  }`}
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("pos")}
                  aria-current={activeTab === "pos" ? "page" : undefined}
                  className={`${navButtonBase} ${
                    activeTab === "pos" ? navButtonActive : navButtonInactive
                  }`}
                >
                  Kasir / Transaksi
                </button>
              </div>
            </div>

            <div role="group" aria-labelledby="nav-group-catatan">
              <p id="nav-group-catatan" className={navGroupLabel}>
                Catatan
              </p>
              <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1 lg:gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  aria-current={activeTab === "history" ? "page" : undefined}
                  className={`${navButtonBase} ${
                    activeTab === "history"
                      ? navButtonActive
                      : navButtonInactive
                  }`}
                >
                  Riwayat Transaksi
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("reports")}
                    aria-current={activeTab === "reports" ? "page" : undefined}
                    className={`${navButtonBase} ${
                      activeTab === "reports"
                        ? navButtonActive
                        : navButtonInactive
                    }`}
                  >
                    Laporan
                  </button>
                )}
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("cancellations")}
                    aria-current={
                      activeTab === "cancellations" ? "page" : undefined
                    }
                    className={`${navButtonBase} ${
                      activeTab === "cancellations"
                        ? navButtonActive
                        : navButtonInactive
                    }`}
                  >
                    Pembatalan
                  </button>
                )}
              </div>
            </div>

            <div role="group" aria-labelledby="nav-group-manajemen">
              <p id="nav-group-manajemen" className={navGroupLabel}>
                Manajemen
              </p>
              <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1 lg:gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("products")}
                  aria-current={activeTab === "products" ? "page" : undefined}
                  className={`${navButtonBase} ${
                    activeTab === "products"
                      ? navButtonActive
                      : navButtonInactive
                  }`}
                >
                  Produk
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("stock")}
                    aria-current={activeTab === "stock" ? "page" : undefined}
                    className={`${navButtonBase} ${
                      activeTab === "stock"
                        ? navButtonActive
                        : navButtonInactive
                    }`}
                  >
                    Stok
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab("categories")}
                  aria-current={
                    activeTab === "categories" ? "page" : undefined
                  }
                  className={`${navButtonBase} ${
                    activeTab === "categories"
                      ? navButtonActive
                      : navButtonInactive
                  }`}
                >
                  Kategori
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("cashiers")}
                    aria-current={activeTab === "cashiers" ? "page" : undefined}
                    className={`${navButtonBase} ${
                      activeTab === "cashiers"
                        ? navButtonActive
                        : navButtonInactive
                    }`}
                  >
                    Kelola Kasir
                  </button>
                )}
              </div>
            </div>
          </nav>
        </aside>

        <div className="lg:pl-64">
          <main className="mx-auto w-full max-w-[1480px] px-4 py-6 lg:px-8 lg:py-8">
            {error && (
              <p
                role="alert"
                className="mb-4 rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-4 py-3 text-sm text-kasirna-danger"
              >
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
      </div>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-kasirna-bg px-4 py-8 text-kasirna-text">
      <section className="w-full max-w-md rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-6 shadow-2xl sm:p-8">
        <div className="mb-7">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-text p-1">
              <img
                src="/kasirna-logo.png"
                alt="Kasirna"
                width="64"
                height="64"
                className="h-full w-full object-contain"
              />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-accent">
              SISTEM KASIR
            </p>
          </div>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-kasirna-text">
            Masuk
          </h1>
          <p className="mt-2 text-sm text-kasirna-text-secondary">
            Masuk untuk mengakses akun Anda.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-sm font-medium text-kasirna-text-secondary"
            >
              Alamat email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2.5 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent"
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-sm font-medium text-kasirna-text-secondary"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2.5 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent"
              placeholder="Masukkan password"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-4 py-3 text-sm text-kasirna-danger"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Sedang masuk..." : "Masuk"}
          </button>
        </form>
      </section>
    </main>
  );
}
