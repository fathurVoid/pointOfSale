import { useEffect, useMemo, useState } from "react";
import ReceiptModal from "../components/receipts/ReceiptModal";
import { downloadReceiptPdf, fetchStoreConfig } from "../utils/receiptPdf";

function formatRupiah(amount) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(amount);
}

export default function CashierPosPage({
  products,
  loadingProducts,
  onCheckoutSuccess,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Semua");
  const [cart, setCart] = useState([]);
  const [amountReceived, setAmountReceived] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [lastCompletedTx, setLastCompletedTx] = useState(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [storeConfig, setStoreConfig] = useState(null);

  useEffect(() => {
    fetchStoreConfig()
      .then(setStoreConfig)
      .catch(() => {});
  }, []);

  const categories = useMemo(() => {
    const unique = new Set(products.map((p) => p.category_name));
    return ["Semua", ...Array.from(unique)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      if (!product.is_active) return false;
      const matchesCategory =
        selectedCategory === "Semua" ||
        product.category_name === selectedCategory;
      const query = searchQuery.trim().toLowerCase();
      const matchesQuery =
        query === "" ||
        product.name.toLowerCase().includes(query) ||
        product.sku.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [products, searchQuery, selectedCategory]);

  function handleAddToCart(product) {
    setCheckoutError("");
    if (product.stock_quantity <= 0) return;

    setCart((prevCart) => {
      const existing = prevCart.find((item) => item.product_id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_quantity) {
          setCheckoutError(
            `Stok "${product.name}" hanya tersedia ${product.stock_quantity} ${product.unit}.`,
          );
          return prevCart;
        }
        return prevCart.map((item) =>
          item.product_id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }

      return [
        ...prevCart,
        {
          product_id: product.id,
          name: product.name,
          sku: product.sku,
          selling_price: product.selling_price,
          unit: product.unit,
          quantity: 1,
        },
      ];
    });
  }

  function handleUpdateQuantity(productId, newQuantity) {
    setCheckoutError("");
    const targetProduct = products.find((p) => p.id === productId);
    const maxStock = targetProduct ? targetProduct.stock_quantity : 0;

    if (newQuantity <= 0) {
      handleRemoveFromCart(productId);
      return;
    }

    if (newQuantity > maxStock) {
      setCheckoutError(`Jumlah melebihi stok tersedia (${maxStock}).`);
      return;
    }

    setCart((prevCart) =>
      prevCart.map((item) =>
        item.product_id === productId
          ? { ...item, quantity: newQuantity }
          : item,
      ),
    );
  }

  function handleRemoveFromCart(productId) {
    setCheckoutError("");
    setCart((prevCart) =>
      prevCart.filter((item) => item.product_id !== productId),
    );
  }

  const totalAmount = useMemo(() => {
    return cart.reduce(
      (sum, item) => sum + item.selling_price * item.quantity,
      0,
    );
  }, [cart]);

  const numericReceived = Number(amountReceived) || 0;
  const changeAmount = numericReceived - totalAmount;

  async function handleProcessCheckout(event) {
    event.preventDefault();
    setCheckoutError("");

    if (cart.length === 0) {
      setCheckoutError("Keranjang belanja masih kosong.");
      return;
    }

    if (numericReceived < totalAmount) {
      setCheckoutError(
        "Nominal uang yang diterima kurang dari total pembayaran.",
      );
      return;
    }

    setSubmittingCheckout(true);
    try {
      const createdTransaction = await onCheckoutSuccess({
        items: cart.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        })),
        amount_received: numericReceived,
      });

      setLastCompletedTx(createdTransaction);
      setIsReceiptOpen(true);
      setCart([]);
      setAmountReceived("");
    } catch (err) {
      const validationErrors = err.response?.data?.errors;
      if (validationErrors) {
        const firstMsg = Object.values(validationErrors).flat()[0];
        setCheckoutError(firstMsg || "Validasi transaksi gagal.");
      } else {
        setCheckoutError(
          err.response?.data?.message || "Gagal memproses transaksi ke server.",
        );
      }
    } finally {
      setSubmittingCheckout(false);
    }
  }

  return (
    <div
      className={`space-y-5 ${cart.length > 0 ? "pb-24 lg:pb-0" : ""}`}
    >
      <header className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel px-4 py-4 sm:px-5 sm:py-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-kasirna-accent">
          Operasional
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-kasirna-text sm:text-3xl">
          Kasir / Transaksi
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-kasirna-text-secondary">
          Pilih produk, atur jumlah di keranjang, lalu proses pembayaran tunai.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Kolom Kiri: Katalog Produk */}
        <section className="min-w-0 space-y-4 lg:col-span-7">
          <div className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-base font-semibold text-kasirna-text sm:text-lg">
                Katalog Produk
              </h3>
              <label className="block w-full sm:w-72">
                <span className="sr-only">
                  Cari nama produk atau SKU
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama produk atau SKU..."
                  className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2 text-sm text-kasirna-text placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent"
                />
              </label>
            </div>

            {/* Filter Kategori */}
            <div
              className="mt-4 flex flex-wrap gap-2"
              role="group"
              aria-label="Filter kategori"
            >
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  aria-pressed={selectedCategory === cat}
                  className={`inline-flex min-h-11 items-center justify-center rounded-kasirna-md border px-3 py-2 text-xs font-medium transition-colors ${
                    selectedCategory === cat
                      ? "border-kasirna-accent bg-kasirna-accent text-kasirna-bg"
                      : "border-kasirna-border bg-kasirna-raised text-kasirna-text-secondary hover:border-kasirna-text-muted/60 hover:text-kasirna-text"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Grid Produk */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {loadingProducts ? (
                <p className="col-span-full rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-10 text-center text-sm text-kasirna-text-muted">
                  Memuat katalog produk dari server...
                </p>
              ) : filteredProducts.length === 0 ? (
                <p className="col-span-full rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-10 text-center text-sm text-kasirna-text-muted">
                  Produk tidak ditemukan.
                </p>
              ) : (
                filteredProducts.map((product) => {
                  const isOutOfStock = product.stock_quantity <= 0;
                  const inCart = cart.find(
                    (item) => item.product_id === product.id,
                  );

                  return (
                    <div
                      key={product.id}
                      className={`flex min-w-0 flex-col justify-between rounded-kasirna-md border p-4 transition-colors ${
                        isOutOfStock
                          ? "border-kasirna-border/60 bg-kasirna-bg/40 opacity-60"
                          : "border-kasirna-border bg-kasirna-raised/60 hover:border-kasirna-text-muted/50"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <span className="rounded-kasirna-sm border border-kasirna-border bg-kasirna-panel px-2 py-0.5 font-kasirna-mono text-[11px] text-kasirna-text-secondary">
                            {product.sku}
                          </span>
                          <span
                            className={`shrink-0 text-xs font-medium ${
                              isOutOfStock
                                ? "text-kasirna-danger"
                                : product.stock_quantity <= 5
                                  ? "text-kasirna-warning"
                                  : "text-kasirna-success"
                            }`}
                          >
                            {isOutOfStock
                              ? "Stok Habis"
                              : `Stok: ${product.stock_quantity} ${product.unit}`}
                          </span>
                        </div>

                        <h4 className="mt-3 break-words text-sm font-semibold leading-snug text-kasirna-text">
                          {product.name}
                        </h4>
                        <p className="mt-1.5 text-base font-semibold tabular-nums text-kasirna-text">
                          {formatRupiah(product.selling_price)}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => handleAddToCart(product)}
                        className={`mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-kasirna-md border px-3 py-2 text-center text-xs font-semibold leading-snug transition-colors ${
                          isOutOfStock
                            ? "cursor-not-allowed border-kasirna-border bg-kasirna-panel text-kasirna-text-muted"
                            : "border-kasirna-accent/40 bg-kasirna-accent/10 text-kasirna-accent hover:bg-kasirna-accent hover:text-kasirna-bg"
                        }`}
                      >
                        {isOutOfStock
                          ? "Tidak Tersedia"
                          : inCart
                            ? `+ Tambah Lagi (${inCart.quantity} di keranjang)`
                            : "+ Tambah ke Keranjang"}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Kolom Kanan: Keranjang & Pembayaran Tunai */}
        <section
          id="keranjang"
          className="min-w-0 scroll-mt-24 space-y-4 lg:col-span-5"
        >
          <div className="rounded-kasirna-lg border border-kasirna-border bg-kasirna-panel lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100vh-6rem)] lg:flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-kasirna-border px-4 py-3 sm:px-5">
              <h3 className="text-base font-semibold text-kasirna-text sm:text-lg">
                Keranjang Belanja
              </h3>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCart([]);
                    setCheckoutError("");
                  }}
                  className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md px-3 py-2 text-xs font-medium text-kasirna-danger transition-colors hover:bg-kasirna-danger/10"
                >
                  Kosongkan
                </button>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-1 sm:px-5">
              {cart.length === 0 ? (
                <div className="my-4 rounded-kasirna-md border border-dashed border-kasirna-border bg-kasirna-bg/40 px-4 py-8 text-center text-sm text-kasirna-text-muted">
                  Belum ada produk di keranjang. Pilih produk dari katalog di
                  sebelah kiri.
                </div>
              ) : (
                <div className="divide-y divide-kasirna-border">
                  {cart.map((item) => (
                    <div key={item.product_id} className="py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-medium text-kasirna-text">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-xs text-kasirna-text-muted">
                            {formatRupiah(item.selling_price)} / {item.unit}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums text-kasirna-text">
                          {formatRupiah(item.selling_price * item.quantity)}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateQuantity(
                                item.product_id,
                                item.quantity - 1,
                              )
                            }
                            className="flex h-11 w-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-bg text-base font-medium text-kasirna-text transition-colors hover:bg-kasirna-raised"
                          >
                            -
                          </button>
                          <span className="w-9 text-center text-sm font-semibold tabular-nums text-kasirna-text">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateQuantity(
                                item.product_id,
                                item.quantity + 1,
                              )
                            }
                            className="flex h-11 w-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-bg text-base font-medium text-kasirna-text transition-colors hover:bg-kasirna-raised"
                          >
                            +
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveFromCart(item.product_id)
                          }
                          className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md px-3 py-2 text-xs font-medium text-kasirna-danger transition-colors hover:bg-kasirna-danger/10"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ringkasan & Form Pembayaran Tunai */}
            <div className="border-t border-kasirna-border px-4 py-4 sm:px-5 sm:py-5">
              <form onSubmit={handleProcessCheckout}>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-sm font-semibold text-kasirna-text-secondary">
                    Total Pembayaran
                  </span>
                  <span className="text-xl font-semibold tabular-nums text-kasirna-accent sm:text-2xl">
                    {formatRupiah(totalAmount)}
                  </span>
                </div>

                <div className="mt-4">
                  <label
                    htmlFor="amountReceived"
                    className="mb-1.5 block text-xs font-medium text-kasirna-text-secondary"
                  >
                    Uang Tunai Diterima (Rp)
                  </label>
                  <input
                    id="amountReceived"
                    type="number"
                    min="0"
                    step="500"
                    value={amountReceived}
                    onChange={(e) => {
                      setAmountReceived(e.target.value);
                      setCheckoutError("");
                    }}
                    placeholder="Masukkan nominal uang..."
                    className="min-h-11 w-full rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-2.5 text-base font-semibold tabular-nums text-kasirna-text placeholder:text-sm placeholder:font-normal placeholder:text-kasirna-text-muted transition-colors focus:border-kasirna-accent sm:text-sm"
                  />

                  {totalAmount > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setAmountReceived(String(totalAmount))}
                        className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-accent/40 hover:text-kasirna-accent"
                      >
                        Uang Pas
                      </button>
                      {[50000, 100000]
                        .filter((nominal) => nominal >= totalAmount)
                        .map((nominal) => (
                          <button
                            key={nominal}
                            type="button"
                            onClick={() => setAmountReceived(String(nominal))}
                            className="inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-border bg-kasirna-raised px-3 py-2 text-xs font-medium text-kasirna-text transition-colors hover:border-kasirna-accent/40 hover:text-kasirna-accent"
                          >
                            {formatRupiah(nominal)}
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 rounded-kasirna-md border border-kasirna-border bg-kasirna-bg px-3.5 py-3 text-sm">
                  <span className="text-kasirna-text-muted">Kembalian</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      totalAmount > 0 && numericReceived >= totalAmount
                        ? "text-kasirna-success"
                        : "text-kasirna-text-muted"
                    }`}
                  >
                    {totalAmount > 0 && numericReceived >= totalAmount
                      ? formatRupiah(changeAmount)
                      : "Rp 0"}
                  </span>
                </div>

                {checkoutError && (
                  <p
                    role="alert"
                    className="mt-3 rounded-kasirna-md border border-kasirna-danger/40 bg-kasirna-danger/10 px-3 py-2.5 text-xs text-kasirna-danger"
                  >
                    {checkoutError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={cart.length === 0 || submittingCheckout}
                  className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-3 text-sm font-semibold text-kasirna-bg transition-opacity enabled:hover:opacity-90 disabled:cursor-not-allowed disabled:bg-kasirna-elevated disabled:text-kasirna-text-muted"
                >
                  {submittingCheckout
                    ? "Memproses Pembayaran..."
                    : "Proses Pembayaran Tunai"}
                </button>
              </form>

              {lastCompletedTx && (
                <div className="mt-4 rounded-kasirna-md border border-kasirna-success/40 bg-kasirna-success/10 p-3.5 text-xs text-kasirna-text-secondary">
                  <p className="font-semibold text-kasirna-success">
                    Transaksi Tersimpan ke Database:{" "}
                    {lastCompletedTx.transaction_number}
                  </p>
                  <p className="mt-1.5 break-words leading-relaxed">
                    Total: {formatRupiah(lastCompletedTx.total_amount)} | Bayar:{" "}
                    {formatRupiah(lastCompletedTx.amount_received)} | Kembalian:{" "}
                    <strong className="text-kasirna-text">
                      {formatRupiah(lastCompletedTx.change_amount)}
                    </strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsReceiptOpen(true)}
                    className="mt-3 inline-flex min-h-11 items-center justify-center rounded-kasirna-md border border-kasirna-success/40 bg-kasirna-success/10 px-3 py-2 text-xs font-semibold text-kasirna-success transition-colors hover:bg-kasirna-success hover:text-kasirna-bg"
                  >
                    Lihat / Cetak Struk
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-kasirna-border bg-kasirna-panel/95 px-4 py-3 shadow-lg backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-kasirna-text-muted">
                {cart.length} produk di keranjang
              </p>
              <p className="truncate text-base font-semibold tabular-nums text-kasirna-accent">
                {formatRupiah(totalAmount)}
              </p>
            </div>
            <a
              href="#keranjang"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-kasirna-md bg-kasirna-accent px-4 py-2.5 text-sm font-semibold text-kasirna-bg transition-opacity hover:opacity-90"
            >
              Ke keranjang
            </a>
          </div>
        </div>
      )}

      <ReceiptModal
        isOpen={isReceiptOpen}
        onClose={() => setIsReceiptOpen(false)}
        transaction={lastCompletedTx}
        store={storeConfig}
        isReprint={false}
        onDownloadPdf={downloadReceiptPdf}
      />
    </div>
  );
}
