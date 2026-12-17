export const mockTransaction = {
  id: 104,
  transaction_number: "TRX-20261207-0001",
  transaction_date: "2026-12-07T17:15:00+07:00",
  transaction_status: "completed", // "completed" | "cancelled"
  payment_method: "cash",
  payment_status: "paid",
  total_amount: 47000,
  amount_received: 50000,
  change_amount: 3000,
  cashier: {
    id: 2,
    name: "Kasir Demo",
  },
  store: {
    name: "POS STORE",
    address: "Jl. Raya Cibiru No. 123, Bandung",
    phone: "0812-3456-7890",
    footer_note:
      "Barang yang sudah dibeli tidak dapat ditukar kecuali cacat produksi.",
  },
  items: [
    {
      id: 1,
      product_name: "Kopi Arabika Gayo 250g",
      sku: "KOP-001",
      quantity: 1,
      selling_price: 35000,
      subtotal: 35000,
    },
    {
      id: 2,
      product_name: "Roti Sobek Cokelat",
      sku: "ROT-014",
      quantity: 2,
      selling_price: 6000,
      subtotal: 12000,
    },
  ],
};
