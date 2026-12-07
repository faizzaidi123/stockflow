import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery } from '@tanstack/react-query';
import {
  IndianRupee,
  ShoppingCart,
  ShoppingBag,
  TrendingUp,
  Package,
  Boxes,
  AlertTriangle,
  XCircle,
  Wallet,
  Users,
  Truck,
  ScanBarcode,
  Plus,
  ArrowRight,
  Calendar,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import api from '../../services/api';
import { KpiCard, PageHeader, StatusBadge, TableSkeleton } from '../../components/common';
import { formatCurrency, formatCompactCurrency, formatDate } from '../../utils/formatters';

const CHART_COLORS = ['#4F46E5', '#0284C7', '#10B981', '#F59E0B', '#7C3AED', '#E11D48', '#0D9488', '#64748B'];

const PERIOD_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 Days' },
  { key: 'this_month', label: 'This Month' },
  { key: 'this_year', label: 'This Year' },
];

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const { selectedWarehouseId } = useSelector((state) => state.ui);

  const [period, setPeriod] = useState('this_year');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-overview', period, customStart, customEnd, selectedWarehouseId],
    queryFn: async () => {
      const params = new URLSearchParams({ period });
      if (selectedWarehouseId) params.set('warehouseId', selectedWarehouseId);
      if (customStart && customEnd) {
        params.set('startDate', customStart);
        params.set('endDate', customEnd);
      }
      const res = await api.get(`/dashboard/overview?${params.toString()}`);
      return res.data.data;
    },
  });

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};
  const lowStockAlerts = data?.lowStockAlerts || [];
  const recentTransactions = data?.recentTransactions || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Operations Overview"
        subtitle="Real-time financial performance, inventory valuation, and multi-warehouse health calculated via MongoDB aggregations."
        badge="Live Analytics"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Period Filter Pills */}
            <div className="inline-flex items-center bg-white dark:bg-slate-900 p-1 rounded-lg border border-slate-200 dark:border-slate-800">
              {PERIOD_PRESETS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => {
                    setPeriod(p.key);
                    setCustomStart('');
                    setCustomEnd('');
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                    period === p.key && !customStart
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Custom Date Range */}
            <div className="hidden xl:flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="bg-transparent text-slate-700 dark:text-slate-300 focus:outline-none"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="bg-transparent text-slate-700 dark:text-slate-300 focus:outline-none"
              />
            </div>

            {/* Quick Actions */}
            <button
              type="button"
              onClick={() => navigate('/admin/orders')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Online Orders ({kpis.totalOnlineOrders || 0})
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/pos')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs"
            >
              <ScanBarcode className="w-3.5 h-3.5" />
              Launch POS Billing
            </button>
          </div>
        }
      />

      {isLoading ? (
        <TableSkeleton rows={8} cols={4} />
      ) : (
        <>
          {/* Primary Financial KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              title="Total Revenue"
              value={formatCompactCurrency(kpis.totalRevenue)}
              changePct={kpis.revenueChangePct}
              subtitle={`${kpis.totalSalesCount || 0} completed invoices`}
              icon={IndianRupee}
              tone="indigo"
              onClick={() => navigate('/sales')}
            />
            <KpiCard
              title="Total Purchases"
              value={formatCompactCurrency(kpis.totalPurchases)}
              changePct={kpis.purchasesChangePct}
              subtitle={`${kpis.totalPurchasesCount || 0} purchase orders`}
              icon={ShoppingBag}
              tone="sky"
              onClick={() => navigate('/purchases')}
            />
            {user?.role !== 'staff' ? (
              <KpiCard
                title="Gross Profit (WAC)"
                value={formatCompactCurrency(kpis.grossProfit)}
                changePct={kpis.grossProfitChangePct}
                subtitle={`Net Margin: ${kpis.grossMarginPct || 0}%`}
                icon={TrendingUp}
                tone="emerald"
                onClick={() => navigate('/reports')}
              />
            ) : (
              <KpiCard
                title="Total Sales Orders"
                value={kpis.totalSalesCount || 0}
                changePct={kpis.salesCountChangePct}
                subtitle="POS & B2B transactions"
                icon={ShoppingCart}
                tone="emerald"
                onClick={() => navigate('/sales')}
              />
            )}
            <KpiCard
              title="Inventory Valuation"
              value={formatCompactCurrency(kpis.inventoryValuation)}
              subtitle={`${(kpis.availableStock || 0).toLocaleString('en-IN')} total units`}
              icon={Wallet}
              tone="amber"
              onClick={() => navigate('/inventory')}
            />
          </div>

          {/* Omni-Channel Online Orders & Storefront KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            <div
              onClick={() => navigate('/admin/orders')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 cursor-pointer hover:border-indigo-500"
            >
              <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase">
                Online Store Orders
              </p>
              <p className="mt-1 text-xl font-bold font-mono text-slate-900 dark:text-white">
                {kpis.totalOnlineOrders || 0}
              </p>
              <p className="text-[11px] text-slate-400">{formatCompactCurrency(kpis.onlineRevenue || 0)} rev</p>
            </div>
            <div
              onClick={() => navigate('/admin/sales')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 cursor-pointer hover:border-indigo-400"
            >
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Offline POS Sales</p>
              <p className="mt-1 text-xl font-bold font-mono text-slate-900 dark:text-white">
                {kpis.totalOfflinePosSales || kpis.totalSalesCount || 0}
              </p>
              <p className="text-[11px] text-slate-400">{formatCompactCurrency(kpis.posRevenue || 0)} rev</p>
            </div>
            <div
              onClick={() => navigate('/admin/orders')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-amber-200/80 dark:border-amber-900/60 cursor-pointer hover:border-amber-500"
            >
              <p className="text-[11px] font-semibold text-amber-600 uppercase">Pending Fulfillment</p>
              <p className="mt-1 text-xl font-bold font-mono text-amber-600">
                {kpis.pendingOrders || 0}
              </p>
              <p className="text-[11px] text-slate-400">Confirmed / Packed / In Transit</p>
            </div>
            <div
              onClick={() => navigate('/admin/orders')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 cursor-pointer hover:border-emerald-500"
            >
              <p className="text-[11px] font-semibold text-emerald-600 uppercase">Delivered Orders</p>
              <p className="mt-1 text-xl font-bold font-mono text-emerald-600">
                {kpis.deliveredOrders || 0}
              </p>
              <p className="text-[11px] text-slate-400">Completed customer deliveries</p>
            </div>
            <div
              onClick={() => navigate('/admin/orders')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-rose-200/80 dark:border-rose-900/60 cursor-pointer hover:border-rose-500"
            >
              <p className="text-[11px] font-semibold text-rose-600 uppercase">Cancelled / Returned</p>
              <p className="mt-1 text-xl font-bold font-mono text-rose-600">
                {kpis.cancelledOrders || 0}
              </p>
              <p className="text-[11px] text-slate-400">Auto-restored to stock</p>
            </div>
            <div
              onClick={() => navigate('/admin/products/create')}
              className="p-3.5 bg-indigo-600 text-white rounded-xl cursor-pointer hover:bg-indigo-700 flex flex-col justify-between"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-200">
                Storefront Catalog
              </p>
              <p className="text-sm font-extrabold mt-1 flex items-center gap-1">
                <Plus className="w-4 h-4" /> Publish New Product
              </p>
              <p className="text-[11px] text-indigo-200">Instant live storefront sync</p>
            </div>
          </div>

          {/* Secondary Operational & Balance KPI Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            <div
              onClick={() => navigate('/products')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 cursor-pointer hover:border-indigo-400"
            >
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Total Products</p>
              <p className="mt-1 text-xl font-bold font-mono text-slate-900 dark:text-white">{kpis.totalProducts}</p>
            </div>
            <div
              onClick={() => navigate('/inventory')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 cursor-pointer hover:border-indigo-400"
            >
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Available Stock</p>
              <p className="mt-1 text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {(kpis.availableStock || 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div
              onClick={() => navigate('/inventory?stockStatus=LOW_STOCK')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-amber-200 dark:border-amber-900/50 cursor-pointer hover:border-amber-400"
            >
              <p className="text-[11px] font-semibold text-amber-600 uppercase">Low-Stock SKUs</p>
              <p className="mt-1 text-xl font-bold font-mono text-amber-600">{kpis.lowStockProducts}</p>
            </div>
            <div
              onClick={() => navigate('/inventory?stockStatus=OUT_OF_STOCK')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-rose-200 dark:border-rose-900/50 cursor-pointer hover:border-rose-400"
            >
              <p className="text-[11px] font-semibold text-rose-600 uppercase">Out of Stock</p>
              <p className="mt-1 text-xl font-bold font-mono text-rose-600">{kpis.outOfStockProducts}</p>
            </div>
            <div
              onClick={() => navigate('/customers')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 cursor-pointer hover:border-indigo-400 col-span-2"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-slate-500 uppercase">Customer Receivables</p>
                <span className="text-[11px] text-slate-400">{kpis.totalCustomers} Customers</span>
              </div>
              <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                {formatCurrency(kpis.outstandingCustomerPayments)}
              </p>
            </div>
            <div
              onClick={() => navigate('/suppliers')}
              className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 cursor-pointer hover:border-indigo-400 col-span-2"
            >
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold text-slate-500 uppercase">Supplier Payables</p>
                <span className="text-[11px] text-slate-400">{kpis.totalSuppliers} Suppliers</span>
              </div>
              <p className="mt-1 text-lg font-bold font-mono text-slate-900 dark:text-white">
                {formatCurrency(kpis.pendingSupplierPayments)}
              </p>
            </div>
          </div>

          {/* Primary Analytics Charts Row: Revenue & Profit Over Time + Sales vs Purchases */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Revenue & Gross Profit Trend (INR)
                  </h3>
                  <p className="text-xs text-slate-500">Monthly revenue trajectory and realized gross profit</p>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={charts.revenueOverTime || []}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.5} />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      formatter={(value) => formatCurrency(value)}
                      contentStyle={{ borderRadius: '10px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      name="Revenue"
                      stroke="#4F46E5"
                      strokeWidth={2.5}
                      fill="url(#revGrad)"
                    />
                    {user?.role !== 'staff' && (
                      <Area
                        type="monotone"
                        dataKey="grossProfit"
                        name="Gross Profit"
                        stroke="#10B981"
                        strokeWidth={2}
                        fill="url(#profGrad)"
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
              <div className="mb-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Sales vs Purchases Comparison</h3>
                <p className="text-xs text-slate-500">Monthly cash inflow vs procurement outflow</p>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.revenueOverTime || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.5} />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                    <Tooltip
                      formatter={(value) => formatCurrency(value)}
                      contentStyle={{ borderRadius: '10px', border: '1px solid #E2E8F0', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="sales" name="Sales" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="purchases" name="Purchases" fill="#0284C7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Second Charts Row: Category Sales, Warehouse Stock Distribution, Payment Methods */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Category-wise Sales */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Category-Wise Revenue</h3>
              <p className="text-xs text-slate-500 mb-3">Sales distribution across product categories</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts.categoryWiseSales || []}
                      dataKey="revenue"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {(charts.categoryWiseSales || []).map((entry, idx) => (
                        <Cell key={idx} fill={entry.color || CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => formatCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-2 max-h-28 overflow-y-auto text-xs">
                {(charts.categoryWiseSales || []).slice(0, 5).map((cat, idx) => (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color || CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      {cat.name}
                    </span>
                    <span className="font-mono font-semibold">{formatCompactCurrency(cat.revenue)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Warehouse Stock Distribution */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Warehouse Stock Distribution</h3>
              <p className="text-xs text-slate-500 mb-3">Available units & cost valuation by hub</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.warehouseStockDistribution || []} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" opacity={0.4} />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="code" type="category" tick={{ fontSize: 11 }} width={75} />
                    <Tooltip formatter={(val) => `${val.toLocaleString('en-IN')} units`} />
                    <Bar dataKey="units" name="Stock Units" fill="#059669" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-2 text-xs">
                {(charts.warehouseStockDistribution || []).map((wh) => (
                  <div key={wh.code} className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-300 truncate">{wh.name}</span>
                    <span className="font-mono font-semibold text-emerald-600">
                      {formatCompactCurrency(wh.valuation)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Payment Method Distribution */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Payment Method Mix</h3>
              <p className="text-xs text-slate-500 mb-3">Revenue split by settlement channel</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts.paymentMethodDistribution || []}
                      dataKey="amount"
                      nameKey="method"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={76}
                    >
                      {(charts.paymentMethodDistribution || []).map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => formatCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-2 text-xs">
                {(charts.paymentMethodDistribution || []).map((pm, idx) => (
                  <div key={pm.method} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      {pm.method} ({pm.count} bills)
                    </span>
                    <span className="font-mono font-semibold">{formatCompactCurrency(pm.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Lists Row: Top-Selling Products, Critical Low-Stock Alerts, Recent Transactions */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Top-Selling Products */}
            <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Top-Performing Products</h3>
                  <p className="text-xs text-slate-500">Ranked by revenue generation</p>
                </div>
                <Link to="/products" className="text-xs font-semibold text-indigo-600 hover:underline">
                  Catalog →
                </Link>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(charts.topSellingProducts || []).slice(0, 6).map((prod, idx) => (
                  <div key={idx} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">{prod.name}</p>
                      <p className="text-slate-400 font-mono text-[11px]">
                        {prod.sku} • {prod.unitsSold} units sold
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono font-bold text-slate-900 dark:text-white">
                        {formatCompactCurrency(prod.revenue)}
                      </p>
                      {prod.profit !== null && (
                        <p className="text-[11px] font-mono text-emerald-600">
                          +{formatCompactCurrency(prod.profit)} GP
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Critical Stock Alerts */}
            <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Low & Out-of-Stock Alerts</h3>
                  <p className="text-xs text-slate-500">SKUs at or below reorder threshold</p>
                </div>
                <Link to="/inventory" className="text-xs font-semibold text-indigo-600 hover:underline">
                  Replenish →
                </Link>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {lowStockAlerts.slice(0, 6).map((alert) => (
                  <div key={alert._id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">{alert.name}</p>
                      <p className="text-slate-400 text-[11px]">
                        {alert.sku} • {alert.warehouseName}
                      </p>
                    </div>
                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                      <StatusBadge status={alert.status} />
                      <span className="text-[11px] font-mono text-slate-500">
                        {alert.quantity} / {alert.reorderLevel} {alert.unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Sales Transactions */}
            <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Recent Sales Transactions</h3>
                  <p className="text-xs text-slate-500">Latest POS & B2B invoices</p>
                </div>
                <Link to="/sales" className="text-xs font-semibold text-indigo-600 hover:underline">
                  View All →
                </Link>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentTransactions.slice(0, 6).map((sale) => (
                  <div key={sale._id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        {sale.saleNumber}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 truncate">{sale.customerName}</p>
                      <p className="text-[11px] text-slate-400">{formatDate(sale.saleDate)}</p>
                    </div>
                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(sale.grandTotal)}
                      </span>
                      <StatusBadge status={sale.paymentStatus} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
