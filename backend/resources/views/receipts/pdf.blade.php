<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Receipt {{ $receipt['transaction_code'] }}</title>
    <style>
        @page {
            margin: 6pt;
        }
        body {
            font-family: DejaVu Sans Mono, monospace;
            font-size: {{ $receipt['paper_size'] === '58mm' ? '7.5pt' : '9pt' }};
            line-height: 1.35;
            color: #111;
            margin: 0;
            padding: 0;
        }
        .center { text-align: center; }
        .right { text-align: right; }
        .bold { font-weight: bold; }
        .divider {
            border-top: 1px dashed #333;
            margin: 6pt 0;
        }
        .status-badge {
            display: inline-block;
            border: 1px solid #b91c1c;
            color: #b91c1c;
            padding: 1pt 4pt;
            font-weight: bold;
            margin-top: 4pt;
        }
        table {
            width: 100%;
            border-collapse: collapse;
        }
        td {
            vertical-align: top;
            padding: 1.5pt 0;
        }
        .summary-row td {
            padding: 2pt 0;
        }
    </style>
</head>
<body>
    <div class="center">
        <div class="bold">{{ $receipt['store']['name'] }}</div>
        @if(!empty($receipt['store']['address']))
            <div>{{ $receipt['store']['address'] }}</div>
        @endif
        @if(!empty($receipt['store']['phone']))
            <div>Telp: {{ $receipt['store']['phone'] }}</div>
        @endif
        @if(!empty($receipt['is_reprint']))
            <div class="bold" style="margin-top: 4pt;">*** CETAK ULANG ***</div>
        @endif
        @if(($receipt['status'] ?? '') === 'cancelled')
            <div class="status-badge">STATUS: CANCELLED</div>
        @endif
    </div>

    <div class="divider"></div>

    <div>
        <div>No: {{ $receipt['transaction_code'] }}</div>
        <div>Tanggal: {{ $receipt['created_at'] }}</div>
        <div>Kasir: {{ $receipt['cashier_name'] }}</div>
    </div>

    <div class="divider"></div>

    <table>
        <tbody>
            @foreach($receipt['items'] as $item)
                <tr>
                    <td colspan="2" class="bold">{{ $item['product_name'] }}</td>
                </tr>
                <tr>
                    <td>{{ $item['quantity'] }} x {{ number_format($item['unit_price'], 0, ',', '.') }}</td>
                    <td class="right">{{ number_format($item['subtotal'], 0, ',', '.') }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <div class="divider"></div>

    <table>
        <tr class="summary-row bold">
            <td>Total</td>
            <td class="right">Rp {{ number_format($receipt['total'], 0, ',', '.') }}</td>
        </tr>
        <tr class="summary-row">
            <td>Bayar</td>
            <td class="right">Rp {{ number_format($receipt['paid'], 0, ',', '.') }}</td>
        </tr>
        <tr class="summary-row">
            <td>Kembali</td>
            <td class="right">Rp {{ number_format($receipt['change'], 0, ',', '.') }}</td>
        </tr>
    </table>

    <div class="divider"></div>
    <div class="center">Terima kasih atas kunjungan Anda</div>
</body>
</html>