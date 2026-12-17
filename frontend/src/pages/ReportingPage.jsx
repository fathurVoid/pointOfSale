import { useEffect, useState } from "react";
import api from "../lib/api";
import { formatCashierTimestamp } from "../lib/dateTime";

const money = (v) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(Number(v || 0));

const countFormatter = new Intl.NumberFormat("id-ID");
const percentFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});
const periodFormatter = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});

const labels = {
  total_sales: "Penjualan",
  total_transactions: "Jumlah transaksi",
  average_transaction: "Rata-rata transaksi",
  cogs: "HPP",
  gross_profit: "Laba / rugi kotor",
  profit_margin: "Margin laba (%)",
};

const statusStyles = {
  completed: {
    label: "Selesai",
    className:
      "border-kasirna-success/30 bg-kasirna-success/10 text-kasirna-success",
  },
  cancelled: {
    label: "Dibatalkan",
    className:
      "border-kasirna-danger/30 bg-kasirna-danger/10 text-kasirna-danger",
  },
  pending: {
    label: "Menunggu",
    className:
      "border-kasirna-warning/30 bg-kasirna-warning/10 text-kasirna-warning",
  },
};

const display = (k, v) =>
  ["total_sales", "average_transaction", "cogs", "gross_profit", "total_amount"].includes(k)
    ? money(v)
    : String(v ?? "—");

function hasValue(value) {
  return value !== undefined && value !== null;
}

function formatCount(value) {
  if (!hasValue(value)) {
    return "—";
  }

  const number = Number(value);
  return Number.isFinite(number) ? countFormatter.format(number) : String(value);
}

function formatPercent(value) {
  if (!hasValue(value)) {
    return "—";
  }

  const number = Number(value);
  return Number.isFinite(number) ? `${percentFormatter.format(number)}%` : String(value);
}

function formatPeriod(value) {
  const text = String(value ?? "").trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text || "—";
  }

  const date = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? text : periodFormatter.format(date);
}

function statusMeta(status) {
  return (
    statusStyles[status] || {
      label: status || "Tidak diketahui",
      className:
        "border-kasirna-border bg-kasirna-raised text-kasirna-text-secondary",
    }
  );
}

function Table({ title, rows = [] }) {
  const cols = Object.keys(rows[0] || {}).filter(
    (k) => !["id", "cashier_id"].includes(k),
  );

  return (
    <section className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel">
      <div className="border-b border-kasirna-border px-4 py-3">
        <h3 className="text-sm font-semibold text-kasirna-text">{title}</h3>
      </div>
      {rows.length === 0 ? (
        <div className="p-4">
          <p className="rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-6 text-center text-sm text-kasirna-text-muted">
            Belum ada data.
          </p>
        </div>
      ) : (
        <>
          <div
            className="hidden overflow-x-auto lg:block"
            tabIndex={0}
            aria-label={`${title}, dapat digulir horizontal`}
          >
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-kasirna-border bg-kasirna-bg/60 text-[11px] uppercase tracking-[0.06em] text-kasirna-text-muted">
                  {cols.map((k) => (
                    <th
                      scope="col"
                      className="whitespace-nowrap px-4 py-3 font-semibold"
                      key={k}
                    >
                      {labels[k] || k.replaceAll("_", " ")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-kasirna-border">
                {rows.map((r, i) => (
                  <tr
                    className="transition-colors hover:bg-kasirna-raised/50"
                    key={i}
                  >
                    {cols.map((k) => (
                      <td
                        className="whitespace-nowrap px-4 py-3 text-kasirna-text-secondary"
                        key={k}
                      >
                        {display(k, r[k])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-kasirna-border lg:hidden">
            {rows.map((r, i) => (
              <div className="min-w-0 p-4" key={i}>
                <dl className="space-y-2">
                  {cols.map((k) => (
                    <div
                      className="flex items-start justify-between gap-3"
                      key={k}
                    >
                      <dt className="min-w-0 text-xs text-kasirna-text-muted">
                        {labels[k] || k.replaceAll("_", " ")}
                      </dt>
                      <dd className="min-w-0 break-words text-right text-sm font-medium tabular-nums text-kasirna-text">
                        {display(k, r[k])}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function DashboardHeader({ owner, onPos }) {
  return (
    <header className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel px-4 py-4 sm:px-5 sm:py-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-accent">
            Ringkasan operasional
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-kasirna-text sm:text-3xl">
            {owner ? "Dashboard Owner" : "Dashboard Kasir"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-kasirna-text-secondary">
            Pantau penjualan, transaksi, dan aktivitas operasional dari satu
            tampilan.
          </p>
        </div>
        <button
          type="button"
          onClick={onPos}
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90 sm:w-auto"
        >
          Buka transaksi
        </button>
      </div>
    </header>
  );
}

function MetricCard({ label, value, hint, accent = false }) {
  return (
    <div
      className={`min-w-0 rounded-kasirna-lg border bg-kasirna-panel p-4 ${
        accent ? "border-kasirna-accent/40" : "border-kasirna-border"
      }`}
    >
      <p className="text-xs font-medium text-kasirna-text-muted">{label}</p>
      <p
        className={`mt-2 break-words text-xl font-semibold leading-tight tabular-nums sm:text-2xl ${
          accent ? "text-kasirna-accent" : "text-kasirna-text"
        }`}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-1 text-xs text-kasirna-text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

function EmptyState({ children }) {
  return (
    <p className="rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-6 text-center text-sm text-kasirna-text-muted">
      {children}
    </p>
  );
}

function DashboardPanel({ title, description, children, className = "" }) {
  return (
    <section
      className={`min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel ${className}`}
    >
      <div className="border-b border-kasirna-border px-4 py-3">
        <h3 className="text-sm font-semibold text-kasirna-text">{title}</h3>
        {description ? (
          <p className="mt-0.5 text-xs text-kasirna-text-muted">{description}</p>
        ) : null}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function DashboardSummary({ summary, productCount, owner }) {
  const primaryMetrics = [
    {
      id: "total_sales",
      label: "Penjualan hari ini",
      value: money(summary.total_sales),
      hint: "Transaksi selesai",
      accent: true,
    },
    {
      id: "total_transactions",
      label: "Transaksi hari ini",
      value: formatCount(summary.total_transactions),
      hint: "Nota selesai",
    },
    {
      id: "average_transaction",
      label: "Rata-rata transaksi",
      value: money(summary.average_transaction),
      hint: "Per transaksi selesai",
    },
  ].filter(({ id }) => hasValue(summary[id]));

  if (hasValue(productCount)) {
    primaryMetrics.push({
      id: "product_count",
      label: "Produk aktif",
      value: formatCount(productCount),
      hint: "Produk tersedia",
    });
  }

  const financeMetrics = [
    {
      id: "cogs",
      label: "HPP",
      value: money(summary.cogs),
      hint: "Harga pokok penjualan",
    },
    {
      id: "gross_profit",
      label: "Laba kotor",
      value: money(summary.gross_profit),
      hint: "Sebelum biaya operasional",
    },
    {
      id: "profit_margin",
      label: "Margin laba",
      value: formatPercent(summary.profit_margin),
      hint: "Dari penjualan selesai",
    },
  ].filter(({ id }) => owner && hasValue(summary[id]));

  return (
    <section aria-labelledby="dashboard-summary-title" className="space-y-3">
      <div>
        <h3
          id="dashboard-summary-title"
          className="text-sm font-semibold text-kasirna-text"
        >
          Ringkasan hari ini
        </h3>
        <p className="mt-0.5 text-xs text-kasirna-text-muted">
          Transaksi selesai · mengikuti zona waktu server.
        </p>
      </div>

      {primaryMetrics.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {primaryMetrics.map((metric) => (
            <MetricCard key={metric.id} {...metric} />
          ))}
        </div>
      ) : (
        <EmptyState>Data ringkasan belum tersedia.</EmptyState>
      )}

      {financeMetrics.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {financeMetrics.map((metric) => (
            <MetricCard key={metric.id} {...metric} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function OperationalRow({ label, description, value, alert = false }) {
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-kasirna-md border px-3 py-3 ${
        alert
          ? "border-kasirna-warning/30 bg-kasirna-warning/10"
          : "border-kasirna-border bg-kasirna-raised"
      }`}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-kasirna-text">{label}</p>
        <p className="mt-0.5 text-xs text-kasirna-text-muted">{description}</p>
      </div>
      <p
        className={`shrink-0 text-lg font-semibold tabular-nums ${
          alert ? "text-kasirna-warning" : "text-kasirna-text"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function OperationsPanel({
  categoryCount,
  lowStockCount,
  pendingCancellations,
}) {
  const hasCategory = hasValue(categoryCount);
  const hasLowStock = hasValue(lowStockCount);
  const hasPending = hasValue(pendingCancellations);
  const lowStockAlert = hasLowStock && Number(lowStockCount) > 0;
  const pendingAlert = hasPending && Number(pendingCancellations) > 0;
  const hasAny = hasCategory || hasLowStock || hasPending;

  return (
    <DashboardPanel
      title="Operasional"
      description="Stok, pembatalan, dan katalog."
      className="h-full"
    >
      {!hasAny ? (
        <EmptyState>Belum ada data operasional.</EmptyState>
      ) : (
        <div className="space-y-2.5">
          {hasLowStock ? (
            <OperationalRow
              label="Stok menipis"
              description={
                lowStockAlert
                  ? "Produk aktif perlu restock."
                  : "Tidak ada produk di batas minimum."
              }
              value={formatCount(lowStockCount)}
              alert={lowStockAlert}
            />
          ) : null}
          {hasPending ? (
            <OperationalRow
              label="Pembatalan pending"
              description={
                pendingAlert
                  ? "Permintaan pembatalan menunggu."
                  : "Tidak ada permintaan menunggu."
              }
              value={formatCount(pendingCancellations)}
              alert={pendingAlert}
            />
          ) : null}
          {hasCategory ? (
            <OperationalRow
              label="Kategori"
              description="Total kategori terdaftar."
              value={formatCount(categoryCount)}
            />
          ) : null}
        </div>
      )}
    </DashboardPanel>
  );
}

function SalesOverview({ rows, className = "" }) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const maxSales = safeRows.reduce(
    (max, row) => Math.max(max, Number(row.total_sales) || 0),
    0,
  );

  return (
    <DashboardPanel
      title="Penjualan 7 hari"
      description="Transaksi selesai; hanya hari dengan data yang ditampilkan."
      className={`h-full ${className}`}
    >
      {safeRows.length === 0 ? (
        <EmptyState>Belum ada penjualan selesai dalam 7 hari terakhir.</EmptyState>
      ) : (
        <div className="space-y-4">
          {safeRows.map((row, index) => {
            const totalSales = Number(row.total_sales) || 0;
            const width =
              maxSales > 0
                ? Math.max((totalSales / maxSales) * 100, totalSales > 0 ? 4 : 0)
                : 0;

            return (
              <div key={row.period ?? index} className="min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <p className="text-sm font-medium text-kasirna-text">
                    {formatPeriod(row.period)}
                  </p>
                  <p className="text-sm font-semibold tabular-nums text-kasirna-text">
                    {money(row.total_sales)}
                  </p>
                </div>
                <div
                  className="mt-1.5 h-2 overflow-hidden rounded-full bg-kasirna-bg"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-kasirna-accent"
                    style={{ width: `${width}%` }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-kasirna-text-muted">
                  {hasValue(row.total_transactions) ? (
                    <span>{formatCount(row.total_transactions)} transaksi</span>
                  ) : null}
                  {hasValue(row.gross_profit) ? (
                    <span>Laba kotor {money(row.gross_profit)}</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardPanel>
  );
}

function RecentTransactionsPanel({ rows }) {
  const safeRows = Array.isArray(rows) ? rows : [];

  return (
    <DashboardPanel
      title="Transaksi terbaru"
      description="5 transaksi terakhir, termasuk transaksi yang dibatalkan."
    >
      {safeRows.length === 0 ? (
        <EmptyState>Belum ada transaksi.</EmptyState>
      ) : (
        <div
          className="overflow-x-auto"
          tabIndex={0}
          aria-label="Transaksi terbaru, dapat digulir horizontal"
        >
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="text-xs font-medium text-kasirna-text-muted">
                <th scope="col" className="pb-2 pr-4 font-medium">
                  No. transaksi
                </th>
                <th scope="col" className="pb-2 pr-4 font-medium">
                  Waktu
                </th>
                <th scope="col" className="pb-2 pr-4 text-right font-medium">
                  Total
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {safeRows.map((transaction, index) => {
                const status = statusMeta(transaction.transaction_status);

                return (
                  <tr
                    key={
                      transaction.id ??
                      transaction.transaction_number ??
                      index
                    }
                    className="border-t border-kasirna-border"
                  >
                    <td className="py-2.5 pr-4 font-kasirna-mono text-xs text-kasirna-text">
                      {transaction.transaction_number || "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-kasirna-text-secondary">
                      {transaction.transaction_date
                        ? formatCashierTimestamp(transaction.transaction_date)
                        : "—"}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-medium tabular-nums text-kasirna-text">
                      {money(transaction.total_amount)}
                    </td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${status.className}`}
                      >
                        {status.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </DashboardPanel>
  );
}

function LowStockPanel({ rows }) {
  const safeRows = Array.isArray(rows) ? rows : [];

  return (
    <DashboardPanel
      title="Stok menipis"
      description="Produk aktif dengan stok pada atau di bawah minimum."
      className="h-full"
    >
      {safeRows.length === 0 ? (
        <EmptyState>Tidak ada produk pada batas stok minimum.</EmptyState>
      ) : (
        <div
          className="overflow-x-auto"
          tabIndex={0}
          aria-label="Stok menipis, dapat digulir horizontal"
        >
          <table className="w-full min-w-[360px] text-left text-sm">
            <thead>
              <tr className="text-xs font-medium text-kasirna-text-muted">
                <th scope="col" className="pb-2 pr-4 font-medium">
                  Produk
                </th>
                <th scope="col" className="pb-2 pr-4 text-right font-medium">
                  Stok
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Minimum
                </th>
              </tr>
            </thead>
            <tbody>
              {safeRows.map((product, index) => (
                <tr
                  key={product.id ?? product.name ?? index}
                  className="border-t border-kasirna-border"
                >
                  <td className="py-2.5 pr-4 font-medium text-kasirna-text">
                    {product.name || "—"}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-semibold tabular-nums text-kasirna-warning">
                    {formatCount(product.stock_quantity)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-kasirna-text-secondary">
                    {formatCount(product.minimum_stock)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardPanel>
  );
}

function TopProductsPanel({ rows }) {
  const safeRows = Array.isArray(rows) ? rows : [];

  return (
    <DashboardPanel
      title="Produk terlaris hari ini"
      description="Transaksi selesai hari ini, 5 produk teratas berdasarkan jumlah terjual."
      className="h-full"
    >
      {safeRows.length === 0 ? (
        <EmptyState>Belum ada produk terjual hari ini.</EmptyState>
      ) : (
        <div
          className="overflow-x-auto"
          tabIndex={0}
          aria-label="Produk terlaris hari ini, dapat digulir horizontal"
        >
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="text-xs font-medium text-kasirna-text-muted">
                <th scope="col" className="pb-2 pr-4 font-medium">
                  Produk
                </th>
                <th scope="col" className="pb-2 pr-4 text-right font-medium">
                  Terjual
                </th>
                <th scope="col" className="pb-2 pr-4 text-right font-medium">
                  Penjualan
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Laba kotor
                </th>
              </tr>
            </thead>
            <tbody>
              {safeRows.map((product, index) => (
                <tr
                  key={product.id ?? product.name ?? index}
                  className="border-t border-kasirna-border"
                >
                  <td className="py-2.5 pr-4">
                    <p className="font-medium text-kasirna-text">
                      {product.name || "—"}
                    </p>
                    {product.sku ? (
                      <p className="mt-0.5 font-kasirna-mono text-xs text-kasirna-text-muted">
                        {product.sku}
                      </p>
                    ) : null}
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-kasirna-text">
                    {formatCount(product.total_sold)}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-medium tabular-nums text-kasirna-text">
                    {money(product.total_sales)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-kasirna-text-secondary">
                    {money(product.gross_profit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardPanel>
  );
}

function DashboardContent({ data, owner }) {
  const summary =
    data?.summary && typeof data.summary === "object" ? data.summary : {};
  const recentTransactions = Array.isArray(data?.recent_transactions)
    ? data.recent_transactions
    : [];
  const lowStock = owner && Array.isArray(data?.low_stock) ? data.low_stock : [];
  const topProducts =
    owner && Array.isArray(data?.top_products) ? data.top_products : [];
  const salesByPeriod =
    owner && Array.isArray(data?.sales_by_period) ? data.sales_by_period : [];
  const productCount = hasValue(data?.product_count)
    ? data.product_count
    : undefined;
  const categoryCount = hasValue(data?.category_count)
    ? data.category_count
    : undefined;
  const pendingCancellations = hasValue(data?.pending_cancellations)
    ? data.pending_cancellations
    : undefined;
  const lowStockCount =
    owner && Array.isArray(data?.low_stock) ? data.low_stock.length : undefined;

  return (
    <div className="space-y-5">
      <DashboardSummary
        summary={summary}
        productCount={productCount}
        owner={owner}
      />

      {owner ? (
        <div className="grid gap-4 xl:grid-cols-3">
          <SalesOverview rows={salesByPeriod} className="xl:col-span-2" />
          <OperationsPanel
            categoryCount={categoryCount}
            lowStockCount={lowStockCount}
            pendingCancellations={pendingCancellations}
          />
        </div>
      ) : null}

      <RecentTransactionsPanel rows={recentTransactions} />

      {owner ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <LowStockPanel rows={lowStock} />
          <TopProductsPanel rows={topProducts} />
        </div>
      ) : null}
    </div>
  );
}

export default function ReportingPage({ user, mode, onPos }) {
  const owner = user.role === "owner";
  const dashboard = mode === "dashboard";
  const [filters, setFilters] = useState({
    start_date: "",
    end_date: "",
    product_id: "",
    cashier_id: "",
  });
  const [applied, setApplied] = useState({});
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const params = Object.fromEntries(
    Object.entries(applied).filter(([, v]) => v !== ""),
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErr("");
    setData(null);

    const load = async () => {
      try {
        let result;

        if (dashboard) {
          result = (await api.get("/api/dashboard")).data.data;
        } else {
          const p = Object.fromEntries(
            Object.entries(applied).filter(([, v]) => v !== ""),
          );
          const keys = [
            "summary",
            "top-products",
            "sales-by-product",
            "sales-by-period",
            "sales-by-cashier",
            "stock-summary",
          ];
          const responses = await Promise.all(
            keys.map((k) => api.get("/api/reports/" + k, { params: p })),
          );
          result = Object.fromEntries(
            keys.map((k, i) => [k, responses[i].data.data]),
          );
        }

        if (active) {
          setData(result);
        }
      } catch (e) {
        if (active) {
          setErr(e.response?.data?.message || "Gagal memuat laporan.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [dashboard, applied]);

  async function download(format) {
    try {
      setErr("");
      const response = await api.get("/api/reports/export/" + format, {
        params,
        responseType: "blob",
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "laporan-penjualan." + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setErr("Ekspor gagal.");
    }
  }

  function preset(kind) {
    const now = new Date();
    const fmt = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate(),
      ).padStart(2, "0")}`;
    const start = new Date(now);
    if (kind === "week") {
      start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    }
    if (kind === "month") {
      start.setDate(1);
    }
    const f = { ...filters, start_date: fmt(start), end_date: fmt(now) };
    setFilters(f);
    setApplied(f);
  }

  if (dashboard) {
    return (
      <div className="space-y-5">
        <DashboardHeader owner={owner} onPos={onPos} />
        {err && (
          <div
            role="alert"
            className="rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-4 py-3 text-sm text-kasirna-danger"
          >
            {err}
          </div>
        )}
        {loading && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-kasirna-md border border-kasirna-border bg-kasirna-panel px-4 py-3 text-sm text-kasirna-text-secondary"
          >
            <span
              className="h-2 w-2 animate-pulse rounded-full bg-kasirna-accent"
              aria-hidden="true"
            />
            Memuat data...
          </div>
        )}
        {data ? <DashboardContent data={data} owner={owner} /> : null}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel px-4 py-4 sm:px-5 sm:py-5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-accent">
            Laporan
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-kasirna-text sm:text-3xl">
            Laporan Penjualan & Laba Kotor
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-kasirna-text-secondary">
            Tinjau ringkasan penjualan, performa produk, dan pergerakan stok
            berdasarkan filter yang dipilih.
          </p>
        </div>
      </header>
      {owner && (
        <div className="grid min-w-0 gap-4 xl:grid-cols-3 xl:items-start">
          <section className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 sm:p-5 xl:col-span-2">
            <div>
              <h3 className="text-sm font-semibold text-kasirna-text">
                Filter laporan
              </h3>
              <p className="mt-0.5 text-xs text-kasirna-text-muted">
                Gunakan periode cepat atau atur rentang dan filter khusus.
              </p>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-xs font-medium text-kasirna-text-secondary">
                Periode cepat
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  ["day", "Hari ini"],
                  ["week", "Minggu ini"],
                  ["month", "Bulan ini"],
                ].map(([k, v]) => (
                  <button
                    key={k}
                    onClick={() => preset(k)}
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60"
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <form
              className="mt-4 space-y-4 border-t border-kasirna-border pt-4"
              onSubmit={(e) => {
                e.preventDefault();
                setApplied({ ...filters });
              }}
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ["start_date", "Mulai", "date"],
                  ["end_date", "Sampai", "date"],
                  ["product_id", "ID produk", "number"],
                  ["cashier_id", "ID kasir", "number"],
                ].map(([key, label, type]) => (
                  <label key={key} className="block min-w-0">
                    <span className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary">
                      {label}
                    </span>
                    <input
                      className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text transition-colors focus:border-kasirna-accent"
                      type={type}
                      min={type === "number" ? 1 : undefined}
                      value={filters[key]}
                      onChange={(e) =>
                        setFilters({ ...filters, [key]: e.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button className="inline-flex min-h-11 w-full items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90 sm:w-auto">
                  Terapkan
                </button>
                <button
                  type="button"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-4 py-2.5 text-sm font-medium text-kasirna-text transition-colors hover:border-kasirna-text-muted/60 sm:w-auto"
                  onClick={() => {
                    const f = {
                      start_date: "",
                      end_date: "",
                      product_id: "",
                      cashier_id: "",
                    };
                    setFilters(f);
                    setApplied(f);
                  }}
                >
                  Reset
                </button>
              </div>
            </form>
          </section>

          <section className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 sm:p-5">
            <div>
              <h3 className="text-sm font-semibold text-kasirna-text">
                Ekspor laporan
              </h3>
              <p className="mt-0.5 text-xs text-kasirna-text-muted">
                Unduh laporan dengan filter yang sudah diterapkan.
              </p>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              {["pdf", "xlsx"].map((f) => (
                <button
                  key={f}
                  onClick={() => download(f)}
                  disabled={loading || !data}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-kasirna-md border border-kasirna-success/40 bg-kasirna-success/10 px-3.5 py-2 text-xs font-semibold text-kasirna-success transition-colors hover:bg-kasirna-success hover:text-kasirna-bg disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Export {f === "xlsx" ? "Excel" : "PDF"}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
      {err && (
        <p
          role="alert"
          className="break-words rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-4 py-3 text-sm text-kasirna-danger"
        >
          {err}
        </p>
      )}
      {loading && (
        <div className="flex items-center gap-3 rounded-kasirna-md border border-kasirna-border bg-kasirna-panel px-4 py-3 text-sm text-kasirna-text-secondary">
          <span
            className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-kasirna-accent"
            aria-hidden="true"
          />
          <p>Memuat data...</p>
        </div>
      )}
      {data && (
        <>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(data.summary || {}).map(([k, v]) => (
              <div
                key={k}
                className="min-w-0 rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4"
              >
                <p className="text-xs font-medium text-kasirna-text-muted">
                  {labels[k] || k}
                </p>
                <p className="mt-2 break-words text-xl font-semibold leading-tight tabular-nums text-kasirna-text sm:text-2xl">
                  {display(k, v)}
                </p>
              </div>
            ))}
          </div>
          <Table title="Produk terlaris" rows={data["top-products"]} />
          <Table title="Penjualan per produk" rows={data["sales-by-product"]} />
          <Table title="Penjualan per periode" rows={data["sales-by-period"]} />
          <Table title="Penjualan per kasir" rows={data["sales-by-cashier"]} />
          <Table title="Pergerakan stok" rows={data["stock-summary"]} />
          <p className="rounded-kasirna-md border border-kasirna-border bg-kasirna-panel px-4 py-3 text-xs leading-relaxed text-kasirna-text-muted">
            Laba kotor berdasarkan snapshot harga saat transaksi; biaya
            operasional tidak termasuk.
          </p>
        </>
      )}
    </div>
  );
}
