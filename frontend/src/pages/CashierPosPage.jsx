import { useMemo, useState } from "react";
import ReceiptModal from "../components/receipts/ReceiptModal";
import { downloadReceiptPdf } from "../utils/receiptPdf";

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
      const responseData = await onCheckoutSuccess({
        items: cart.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
        })),
        amount_received: numericReceived,
      });

      const createdTransaction =
        responseData?.transaction || responseData?.data || responseData;

      setLastCompletedTx(createdTransaction);
      setCart([]);
      setAmountReceived("");
      if (createdTransaction) {
        setIsReceiptOpen(true);
      }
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
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Kolom Kiri: Katalog Produk */}
      <section className="space-y-4 lg:col-span-7">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-semibold text-slate-100">
              Katalog Produk
            </h2>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama produk atau SKU..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-blue-500 sm:w-64"
            />
          </div>

          {/* Filter Kategori */}
          <div className="mt-4 flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  selectedCategory === cat
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Grid Produk */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {loadingProducts ? (
              <p className="col-span-full py-8 text-center text-sm text-slate-400">
                Memuat katalog produk dari server...
              </p>
            ) : filteredProducts.length === 0 ? (
              <p className="col-span-full py-8 text-center text-sm text-slate-400">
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
                    className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                      isOutOfStock
                        ? "border-slate-800/70 bg-slate-950/50 opacity-60"
                        : "border-slate-800 bg-slate-950 hover:border-slate-700"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                          {product.sku}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            isOutOfStock
                              ? "text-red-400"
                              : product.stock_quantity <= 5
                                ? "text-amber-400"
                                : "text-emerald-400"
                          }`}
                        >
                          {isOutOfStock
                            ? "Stok Habis"
                            : `Stok: ${product.stock_quantity} ${product.unit}`}
                        </span>
                      </div>

                      <h3 className="mt-2 font-medium text-slate-100">
                        {product.name}
                      </h3>
                      <p className="mt-1 text-base font-semibold text-blue-400">
                        {formatRupiah(product.selling_price)}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => handleAddToCart(product)}
                      className="mt-4 w-full rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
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
      <section className="space-y-4 lg:col-span-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-100">
              Keranjang Belanja
            </h2>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setCheckoutError("");
                }}
                className="text-xs text-red-400 hover:underline"
              >
                Kosongkan
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="my-8 rounded-xl border border-dashed border-slate-800 py-10 text-center text-sm text-slate-400">
              Belum ada produk di keranjang. Pilih produk dari katalog di
              sebelah kiri.
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-800">
              {cart.map((item) => (
                <div key={item.product_id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-slate-100">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {formatRupiah(item.selling_price)} / {item.unit}
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-slate-100">
                      {formatRupiah(item.selling_price * item.quantity)}
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateQuantity(
                            item.product_id,
                            item.quantity - 1,
                          )
                        }
                        className="flex h-7 w-7 items-center justify-center rounded border border-slate-700 bg-slate-950 text-sm hover:bg-slate-800"
                      >
                        -
                      </button>
                      <span className="w-8 text-center text-sm font-medium">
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
                        className="flex h-7 w-7 items-center justify-center rounded border border-slate-700 bg-slate-950 text-sm hover:bg-slate-800"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveFromCart(item.product_id)}
                      className="text-xs text-red-400 hover:text-red-300"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Ringkasan & Form Pembayaran Tunai */}
          <form
            onSubmit={handleProcessCheckout}
            className="mt-5 border-t border-slate-800 pt-4"
          >
            <div className="flex items-center justify-between text-base font-semibold">
              <span className="text-slate-300">Total Pembayaran</span>
              <span className="text-xl text-blue-400">
                {formatRupiah(totalAmount)}
              </span>
            </div>

            <div className="mt-4">
              <label
                htmlFor="amountReceived"
                className="mb-1.5 block text-xs font-medium text-slate-300"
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
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-blue-500"
              />

              {totalAmount > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setAmountReceived(String(totalAmount))}
                    className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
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
                        className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
                      >
                        {formatRupiah(nominal)}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between rounded-lg bg-slate-950 px-3.5 py-2.5 text-sm">
              <span className="text-slate-400">Kembalian</span>
              <span
                className={`font-semibold ${
                  totalAmount > 0 && numericReceived >= totalAmount
                    ? "text-emerald-400"
                    : "text-slate-400"
                }`}
              >
                {totalAmount > 0 && numericReceived >= totalAmount
                  ? formatRupiah(changeAmount)
                  : "Rp 0"}
              </span>
            </div>

            {checkoutError && (
              <p role="alert" className="mt-3 text-xs text-red-400">
                {checkoutError}
              </p>
            )}

            <button
              type="submit"
              disabled={cart.length === 0 || submittingCheckout}
              className="mt-4 w-full rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              {submittingCheckout
                ? "Memproses Pembayaran..."
                : "Proses Pembayaran Tunai"}
            </button>
          </form>

          {lastCompletedTx && (
            <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3.5 text-xs text-emerald-200">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-emerald-400">
                  Transaksi Tersimpan ke Database:{" "}
                  {lastCompletedTx.transaction_number}
                </p>
                <button
                  type="button"
                  onClick={() => setIsReceiptOpen(true)}
                  className="rounded border border-emerald-500/50 bg-emerald-900/50 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-800/60"
                >
                  Lihat Struk
                </button>
              </div>
              <p className="mt-1">
                Total: {formatRupiah(lastCompletedTx.total_amount)} | Bayar:{" "}
                {formatRupiah(lastCompletedTx.amount_received)} | Kembalian:{" "}
                <strong>{formatRupiah(lastCompletedTx.change_amount)}</strong>
              </p>
            </div>
          )}
        </div>
      </section>

      <ReceiptModal
        isOpen={isReceiptOpen}
        onClose={() => setIsReceiptOpen(false)}
        transaction={lastCompletedTx}
        isReprint={false}
        onDownloadPdf={downloadReceiptPdf}
      />
    </div>
  );
}
