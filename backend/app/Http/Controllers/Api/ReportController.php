<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ReportService;
use App\Services\ReportExport;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function __construct(private ReportService $reports) {}
    private function filters(Request $r): array
    {
        abort_unless($r->user()?->role === 'owner',403);
        return $r->validate(['start_date'=>['nullable','date_format:Y-m-d'],'end_date'=>['nullable','date_format:Y-m-d','after_or_equal:start_date'],'cashier_id'=>['nullable','integer','exists:users,id'],'product_id'=>['nullable','integer','exists:products,id']]);
    }
    public function dashboard(Request $r) { return response()->json(['data'=>$this->reports->dashboard($r->user())]); }
    public function summary(Request $r) { return response()->json(['data'=>$this->reports->summary($this->filters($r))]); }
    public function topProducts(Request $r) { $f=$this->filters($r); $v=$r->validate(['limit'=>'nullable|integer|min:1|max:100']); return response()->json(['data'=>$this->reports->topProducts($f,(int)($v['limit']??10))]); }
    public function salesByProduct(Request $r) { return response()->json(['data'=>$this->reports->topProducts($this->filters($r),null)]); }
    public function salesByPeriod(Request $r) { $f=$this->filters($r); $v=$r->validate(['period'=>'nullable|in:day,month,year']); return response()->json(['data'=>$this->reports->salesByPeriod($f,$v['period']??'day')]); }
    public function salesByCashier(Request $r) { return response()->json(['data'=>$this->reports->salesByCashier($this->filters($r))]); }
    public function stockSummary(Request $r) { return response()->json(['data'=>$this->reports->stockSummary($this->filters($r))]); }
    public function export(Request $r, string $format)
    {
        $f=$this->filters($r);
        $rows=[['Laporan penjualan POS'],['Periode',$f['start_date']??'Semua',$f['end_date']??'Semua'],['Produk ID',$f['product_id']??'Semua','Kasir ID',$f['cashier_id']??'Semua'],['Metrik','Nilai']];
        foreach($this->reports->summary($f) as $k=>$v) $rows[]=[$k,$v];
        $rows[]=['Produk','SKU','Qty','Penjualan','Laba kotor'];
        foreach($this->reports->topProducts($f,null) as $p) $rows[]=[$p->name,$p->sku,(int)$p->total_sold,(float)$p->total_sales,(float)$p->gross_profit];
        $rows[]=['Periode','Transaksi','Penjualan','Laba kotor'];
        foreach($this->reports->salesByPeriod($f) as $p) $rows[]=[$p->period,(int)$p->total_transactions,(float)$p->total_sales,(float)$p->gross_profit];
        $rows[]=['Kasir','Transaksi','Penjualan','Laba kotor'];
        foreach($this->reports->salesByCashier($f) as $p) $rows[]=[$p->cashier_name,(int)$p->total_transactions,(float)$p->total_sales,(float)$p->gross_profit];
        $rows[]=['Produk stok','SKU','Perubahan bersih','Terakhir'];
        foreach($this->reports->stockSummary($f) as $p) $rows[]=[$p->name,$p->sku,(int)$p->net_movement,$p->last_movement_at];
        return ReportExport::download($format,$rows);
    }
}
