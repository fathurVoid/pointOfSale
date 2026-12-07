{{-- backend/resources/views/receipts/pdf.blade.php --}}
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Struk {{ $transaction->transaction_number }}</title>
    <style>
        body {
            font-family: DejaVu Sans, sans-serif;
            font-size: 11px;
            color: #111827;
            margin: 0;
            padding: 16px;
        }
        .receipt-box {
            max-width: 360px;
            margin: 0 auto;
            border: 1px solid #d1d5db;
            padding: 16px;
        }
        .header {
            text-align: center;
            border-bottom: 1px dashed #6b7280;
            padding-bottom: 10px;
            margin-bottom: 10px;
        }
        .store-name {
            font-size: 15px;
            font-weight: bold;
            margin: 0 0 4px 0;
        }
        .muted {
            color: #4b5563;
            font-size: 10px;
            margin: 2px 0;
        }
        .badge-cancelled {
            display: inline-block;
            margin-top: 6px;
            padding: 2px 8px;
            background: #111827;
            color: #ffffff;
            font-weight: bold;
            font-size: 10px;
        }
        table {
            width: 100%;
            border-collapse: collapse;
        }
        .meta-table td {
            padding: 2px 0;
            font-size: 10.5px;
        }
        .items-table {
            margin-top: 10px;
            border-top: 1px dashed #6b7280;
            border-bottom: 1px dashed #6b7280;
        }
        .items-table th {
            text-align: left;
            font-size: 10px;
            padding: 6px 0;
            border-bottom: 1px solid #e5e7eb;
        }
        .items-table td {
            padding: 5px 0;
            vertical-align: top;
        }
        .text-right {
            text-align: right;
        }
        .summary-table {
            margin-top: 10px;
        }
        .summary-table td {
            padding: 3px 0;
        }
        .total-row td {
            font-weight: bold;
            font-size: 12px;
            padding-top: 6px;
            border-top: 1px solid #e5e7eb;
        }
        .footer {
            margin-top: 14px;
            padding-top: 10px;
            border-top: 1px dashed #6b7280;
            text-align: center;
            font-size: 10px;
            color: #4b5563;
        }
    </style>
</head>
<body>
    <div class="receipt-box">
        <div class="header">
            <p class="store-name">{{ config('app.store_name', 'POS MANAGEMENT SYSTEM') }}</p>
            <p class="muted">{{ config('app.store_address', 'Alamat Toko') }}</p>
            <p class="muted">Telp: {{ config('app.store_phone', '-') }}</p>

            @if($transaction->transaction_status === 'cancelled')
                <div class="badge-cancelled">TRANSAKSI DIBATALKAN</div>
            @endif
        </div>

        <table class="meta-table">
            <tr>
                <td>No. Transaksi</td>
                <td class="text-right"><strong>{{ $transaction->transaction_number }}</strong></td>
            </tr>
            <tr>
                <td>Tanggal & Waktu</td>
                <td class="text-right">{{ \Carbon\Carbon::parse($transaction->transaction_date)->format('d/m/Y H:i') }}</td>
            </tr>
            <tr>
                <td>Kasir</td>
                <td class="text-right">{{ $transaction->user->name ?? '-' }}</td>
            </tr>
        </table>

        <table class="items-table">
            <thead>
                <tr>
                    <th>Produk</th>
                    <th class="text-right">Qty</th>
                    <th class="text-right">Harga</th>
                    <th class="text-right">Subtotal</th>
                </tr>
            </thead>
            <tbody>
                @foreach($transaction->items as $item)
                    <tr>
                        <td>{{ $item->product_name }}</td>
                        <td class="text-right">{{ $item->quantity }}</td>
                        <td class="text-right">Rp {{ number_format($item->selling_price, 0, ',', '.') }}</td>
                        <td class="text-right">Rp {{ number_format($item->subtotal, 0, ',', '.') }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>

        <table class="summary-table">
            <tr class="total-row">
                <td>Total Pembayaran</td>
                <td class="text-right">Rp {{ number_format($transaction->total_amount, 0, ',', '.') }}</td>
            </tr>
            <tr>
                <td>Uang Diterima ({{ strtoupper($transaction->payment_method) }})</td>
                <td class="text-right">Rp {{ number_format($transaction->amount_received, 0, ',', '.') }}</td>
            </tr>
            <tr>
                <td>Kembalian</td>
                <td class="text-right">Rp {{ number_format($transaction->change_amount, 0, ',', '.') }}</td>
            </tr>
        </table>

        <div class="footer">
            <strong>Terima kasih telah berbelanja!</strong>
            <p style="margin: 4px 0 0 0;">Simpan struk ini sebagai bukti transaksi yang sah.</p>
        </div>
    </div>
</body>
</html>