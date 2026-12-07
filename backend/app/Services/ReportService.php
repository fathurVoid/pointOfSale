<?php
namespace App\Services;

use Illuminate\Support\Facades\DB;

class ReportService
{
    private function items(array $f = [])
    {
        $q = DB::table('transaction_items as i')->join('transactions as t', 'i.transaction_id', '=', 't.id')->where('t.transaction_status', 'completed');
        foreach (['start_date' => '>=', 'end_date' => '<='] as $key => $op) {
            if (!empty($f[$key])) $q->whereDate('t.transaction_date', $op, $f[$key]);
        }
        if (!empty($f['cashier_id'])) $q->where('t.user_id', $f['cashier_id']);
        if (!empty($f['product_id'])) $q->where('i.product_id', $f['product_id']);
        return $q;
    }

    public function summary(array $f = []): array
    {
        $r = $this->items($f)->selectRaw('COUNT(DISTINCT t.id) AS total_transactions, COALESCE(SUM(i.subtotal),0) AS total_sales, COALESCE(SUM(i.cost_price*i.quantity),0) AS cogs, COALESCE(SUM((i.selling_price-i.cost_price)*i.quantity),0) AS gross_profit')->first();
        $sales = (float) $r->total_sales;
        $count = (int) $r->total_transactions;
        return ['total_sales'=>$sales, 'total_transactions'=>$count, 'average_transaction'=>$count ? round($sales/$count,2) : 0.0, 'cogs'=>(float)$r->cogs, 'gross_profit'=>(float)$r->gross_profit, 'profit_margin'=>$sales ? round((float)$r->gross_profit/$sales*100,2) : 0.0];
    }

    public function topProducts(array $f = [], ?int $limit = 10)
    {
        $q = $this->items($f)->join('products as p','i.product_id','=','p.id')->select('p.id','p.name','p.sku')->selectRaw('SUM(i.quantity) AS total_sold, SUM(i.subtotal) AS total_sales, SUM((i.selling_price-i.cost_price)*i.quantity) AS gross_profit')->groupBy('p.id','p.name','p.sku')->orderByDesc('total_sold')->orderBy('p.id');
        return ($limit === null ? $q : $q->limit($limit))->get();
    }

    public function salesByPeriod(array $f = [], string $period = 'day')
    {
        $pg = DB::getDriverName() === 'pgsql';
        $fmt = match($period) {'month'=>$pg?'YYYY-MM':'%Y-%m', 'year'=>$pg?'YYYY':'%Y', default=>$pg?'YYYY-MM-DD':'%Y-%m-%d'};
        $expr = $pg ? "TO_CHAR(t.transaction_date, '$fmt')" : "strftime('$fmt', t.transaction_date)";
        return $this->items($f)->selectRaw("$expr AS period, COUNT(DISTINCT t.id) AS total_transactions, SUM(i.subtotal) AS total_sales, SUM((i.selling_price-i.cost_price)*i.quantity) AS gross_profit")->groupByRaw($expr)->orderBy('period')->get();
    }

    public function salesByCashier(array $f = [])
    {
        return $this->items($f)->join('users as u','t.user_id','=','u.id')->select('u.id as cashier_id','u.name as cashier_name')->selectRaw('COUNT(DISTINCT t.id) AS total_transactions, SUM(i.subtotal) AS total_sales, SUM((i.selling_price-i.cost_price)*i.quantity) AS gross_profit')->groupBy('u.id','u.name')->orderByDesc('total_sales')->get();
    }

    public function stockSummary(array $f = [])
    {
        $q=DB::table('stock_movements as sm')->join('products as p','sm.product_id','=','p.id');
        foreach (['start_date'=>'>=', 'end_date'=>'<='] as $k=>$op) if (!empty($f[$k])) $q->whereDate('sm.created_at',$op,$f[$k]);
        if (!empty($f['product_id'])) $q->where('sm.product_id',$f['product_id']);
        if (!empty($f['cashier_id'])) $q->where('sm.user_id',$f['cashier_id']);
        return $q->select('p.id','p.name','p.sku')->selectRaw('SUM(sm.stock_after-sm.stock_before) AS net_movement, MAX(sm.created_at) AS last_movement_at')->groupBy('p.id','p.name','p.sku')->orderBy('p.name')->get();
    }

    public function dashboard($user): array
    {
        $owner=$user->role==='owner';
        $f=['start_date'=>now()->toDateString(),'end_date'=>now()->toDateString()];
        if (!$owner) $f['cashier_id']=$user->id;
        $summary=$this->summary($f);
        if (!$owner) unset($summary['gross_profit'],$summary['cogs'],$summary['profit_margin']);
        $recent=DB::table('transactions')->select('id','transaction_number','transaction_date','total_amount','transaction_status')->when(!$owner,fn($q)=>$q->where('user_id',$user->id))->orderByDesc('transaction_date')->limit(5)->get();
        $data=['summary'=>$summary,'recent_transactions'=>$recent,'product_count'=>DB::table('products')->where('is_active',true)->count()];
        if ($owner) $data += ['category_count'=>DB::table('categories')->count(),'low_stock'=>DB::table('products')->where('is_active',true)->whereColumn('stock_quantity','<=','minimum_stock')->get(['id','name','stock_quantity','minimum_stock']),'pending_cancellations'=>DB::table('cancellation_requests')->where('status','pending')->count(),'top_products'=>$this->topProducts($f,5),'sales_by_period'=>$this->salesByPeriod(['start_date'=>now()->subDays(6)->toDateString(),'end_date'=>now()->toDateString()])];
        return $data;
    }
}
