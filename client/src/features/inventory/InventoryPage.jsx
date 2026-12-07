import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Boxes,
  ArrowRightLeft,
  SlidersHorizontal,
  History,
  AlertTriangle,
  Wallet,
  PackageCheck,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import {
  PageHeader,
  SearchInput,
  StatusBadge,
  KpiCard,
  ModalDialog,
  Pagination,
  EmptyState,
  TableSkeleton,
} from '../../components/common';
import { formatCurrency, formatCompactCurrency, formatDate } from '../../utils/formatters';

export default function InventoryPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { user } = useSelector((state) => state.auth);
  const { selectedWarehouseId } = useSelector((state) => state.ui);
  const canAdjust = user?.role === 'admin' || user?.role === 'manager';

  const [activeTab, setActiveTab] = useState('stock'); // 'stock' | 'movements' | 'transfers'
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [stockStatus, setStockStatus] = useState(searchParams.get('stockStatus') || '');
  const [movementTypeFilter, setMovementTypeFilter] = useState('');

  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);

  const [adjustForm, setAdjustForm] = useState({
    productId: '',
    warehouseId: '',
    adjustmentType: 'ADJUSTMENT_IN',
    quantity: 5,
    reason: 'Physical cycle count reconciliation',
  });

  const [transferForm, setTransferForm] = useState({
    sourceWarehouseId: '',
    destinationWarehouseId: '',
    reason: 'Inter-warehouse stock balancing',
    items: [{ productId: '', quantity: 5 }],
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => {
      const res = await api.get('/warehouses');
      return res.data.data || [];
    },
  });

  const { data: allProducts = [] } = useQuery({
    queryKey: ['products-dropdown'],
    queryFn: async () => {
      const res = await api.get('/products?limit=150');
      return res.data.data || [];
    },
  });

  const { data: invRes, isLoading: invLoading } = useQuery({
    queryKey: ['inventory', page, search, stockStatus, selectedWarehouseId],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        search,
        stockStatus,
      });
      if (selectedWarehouseId) params.set('warehouseId', selectedWarehouseId);
      const res = await api.get(`/inventory?${params.toString()}`);
      return res.data;
    },
    enabled: activeTab === 'stock',
  });

  const { data: movRes, isLoading: movLoading } = useQuery({
    queryKey: ['inventory-movements', page, search, movementTypeFilter, selectedWarehouseId],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '25',
        search,
        movementType: movementTypeFilter,
      });
      if (selectedWarehouseId) params.set('warehouseId', selectedWarehouseId);
      const res = await api.get(`/inventory/movements?${params.toString()}`);
      return res.data;
    },
    enabled: activeTab === 'movements',
  });

  const { data: trfRes, isLoading: trfLoading } = useQuery({
    queryKey: ['stock-transfers', page, selectedWarehouseId],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (selectedWarehouseId) params.set('warehouseId', selectedWarehouseId);
      const res = await api.get(`/stock-transfers?${params.toString()}`);
      return res.data;
    },
    enabled: activeTab === 'transfers',
  });

  const adjustMutation = useMutation({
    mutationFn: (payload) => api.post('/inventory/adjustments', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] });
      toast.success(res.data.message);
      setAdjustModalOpen(false);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Stock adjustment failed'),
  });

  const transferMutation = useMutation({
    mutationFn: (payload) => api.post('/stock-transfers', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
      queryClient.invalidateQueries({ queryKey: ['stock-transfers'] });
      queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      toast.success(res.data.message);
      setTransferModalOpen(false);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Stock transfer failed'),
  });

  const summary = invRes?.summary || {};
  const stockRows = invRes?.data || [];
  const movementRows = movRes?.data || [];
  const transferRows = trfRes?.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory & Stock Movement Ledger"
        subtitle="Real-time multi-warehouse stock tracking, atomic conditional adjustments, damage logs, and inter-warehouse transfers."
        badge="Zero-Negative Guard"
        actions={
          canAdjust && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAdjustForm({
                    productId: allProducts[0]?._id || '',
                    warehouseId: selectedWarehouseId || warehouses[0]?._id || '',
                    adjustmentType: 'ADJUSTMENT_IN',
                    quantity: 5,
                    reason: 'Physical cycle count reconciliation',
                  });
                  setAdjustModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                Stock Adjustment
              </button>
              <button
                type="button"
                onClick={() => {
                  setTransferForm({
                    sourceWarehouseId: warehouses[0]?._id || '',
                    destinationWarehouseId: warehouses[1]?._id || '',
                    reason: 'Inter-warehouse stock balancing',
                    items: [{ productId: allProducts[0]?._id || '', quantity: 5 }],
                  });
                  setTransferModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Transfer Stock
              </button>
            </div>
          )
        }
      />

      {/* Summary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Stock Units"
          value={(summary.totalUnits || 0).toLocaleString('en-IN')}
          subtitle={`${summary.totalSkus || 0} active inventory records`}
          icon={Boxes}
          tone="indigo"
        />
        <KpiCard
          title="Stock Valuation (WAC)"
          value={formatCompactCurrency(summary.totalValuation || 0)}
          subtitle="Weighted-average cost basis"
          icon={Wallet}
          tone="emerald"
        />
        <KpiCard
          title="Low-Stock Alerts"
          value={summary.lowStockCount || 0}
          subtitle="At or below reorder threshold"
          icon={AlertTriangle}
          tone="amber"
          onClick={() => {
            setActiveTab('stock');
            setStockStatus('LOW_STOCK');
          }}
        />
        <KpiCard
          title="Out-of-Stock SKUs"
          value={summary.outOfStockCount || 0}
          subtitle="Requires immediate PO receipt"
          icon={PackageCheck}
          tone="rose"
          onClick={() => {
            setActiveTab('stock');
            setStockStatus('OUT_OF_STOCK');
          }}
        />
      </div>

      {/* Sub-navigation Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800 flex items-center gap-6">
        {[
          { key: 'stock', label: 'Current Warehouse Stock', icon: Boxes },
          { key: 'movements', label: 'Immutable Movement Audit Ledger', icon: History },
          { key: 'transfers', label: 'Warehouse Stock Transfers', icon: ArrowRightLeft },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key);
                setPage(1);
              }}
              className={`pb-3 text-xs font-bold flex items-center gap-2 border-b-2 transition-all ${
                activeTab === tab.key
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Current Stock Table */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Filter by product name, SKU, barcode, or warehouse..."
              className="w-full sm:w-96"
            />
            <select
              value={stockStatus}
              onChange={(e) => {
                setStockStatus(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-48 px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="">All Stock Statuses</option>
              <option value="IN_STOCK">In Stock</option>
              <option value="LOW_STOCK">Low Stock</option>
              <option value="OUT_OF_STOCK">Out of Stock</option>
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
            {invLoading ? (
              <TableSkeleton rows={8} cols={7} />
            ) : stockRows.length === 0 ? (
              <EmptyState title="No inventory records found" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                      <th className="py-3 px-3">Product & SKU</th>
                      <th className="py-3 px-2.5">Warehouse & Bin</th>
                      <th className="py-3 px-2.5 text-right hidden 2xl:table-cell">Opening</th>
                      <th className="py-3 px-2.5 text-right">Current Stock</th>
                      <th className="py-3 px-2.5 text-right hidden 2xl:table-cell">Damaged</th>
                      <th className="py-3 px-2.5 text-right hidden xl:table-cell">WAC Cost</th>
                      <th className="py-3 px-2.5 text-right hidden md:table-cell">Valuation</th>
                      <th className="py-3 px-2.5 text-center">Status</th>
                      {canAdjust && <th className="py-3 px-3 text-right">Adjust</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {stockRows.map((row) => (
                      <tr key={row._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3">
                          <span className="font-semibold text-slate-900 dark:text-white block truncate max-w-[165px] xl:max-w-[220px]">
                            {row.product.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {row.product.sku} • Min ≤ {row.reorderLevel}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5">
                          <span className="font-medium text-slate-800 dark:text-slate-200 block truncate max-w-[140px]">
                            {row.warehouse?.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {row.warehouse?.code} • Bin {row.binLocation}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono text-slate-500 hidden 2xl:table-cell">{row.openingStock}</td>
                        <td className="py-2.5 px-2.5 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {row.quantity} {row.product.unit}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono text-rose-500 hidden 2xl:table-cell">{row.damagedQuantity || 0}</td>
                        <td className="py-2.5 px-2.5 text-right font-mono hidden xl:table-cell whitespace-nowrap">{formatCurrency(row.product.weightedAvgCost)}</td>
                        <td className="py-2.5 px-2.5 text-right font-mono font-semibold text-slate-900 dark:text-white hidden md:table-cell whitespace-nowrap">
                          {formatCurrency(row.stockValuation)}
                        </td>
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                          <StatusBadge status={row.stockStatus} />
                        </td>
                        {canAdjust && (
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setAdjustForm({
                                  productId: row.product._id,
                                  warehouseId: row.warehouse?._id,
                                  adjustmentType: 'ADJUSTMENT_IN',
                                  quantity: 10,
                                  reason: 'Restock / Cycle count adjustment',
                                });
                                setAdjustModalOpen(true);
                              }}
                              className="px-2.5 py-1 text-xs font-semibold rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 hover:bg-indigo-100"
                            >
                              Adjust
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination
              page={invRes?.pagination?.page || 1}
              totalPages={invRes?.pagination?.totalPages || 1}
              total={invRes?.pagination?.total || 0}
              limit={invRes?.pagination?.limit || 20}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      {/* Tab 2: Stock Movement History */}
      {activeTab === 'movements' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search reference number (PO, Sale, Transfer, Adjustment) or reason..."
              className="w-full sm:w-96"
            />
            <select
              value={movementTypeFilter}
              onChange={(e) => {
                setMovementTypeFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-56 px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="">All Movement Types</option>
              <option value="OPENING">OPENING</option>
              <option value="PURCHASE_RECEIVE">PURCHASE_RECEIVE</option>
              <option value="SALE_DEDUCT">SALE_DEDUCT</option>
              <option value="ADJUSTMENT_IN">ADJUSTMENT_IN</option>
              <option value="ADJUSTMENT_OUT">ADJUSTMENT_OUT</option>
              <option value="DAMAGE">DAMAGE</option>
              <option value="TRANSFER_OUT">TRANSFER_OUT</option>
              <option value="TRANSFER_IN">TRANSFER_IN</option>
              <option value="SALES_RETURN">SALES_RETURN</option>
              <option value="PURCHASE_RETURN">PURCHASE_RETURN</option>
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
            {movLoading ? (
              <TableSkeleton rows={8} cols={7} />
            ) : movementRows.length === 0 ? (
              <EmptyState title="No stock movement records found" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                      <th className="py-3.5 px-4">Date & Time</th>
                      <th className="py-3.5 px-4">Product</th>
                      <th className="py-3.5 px-4">Warehouse</th>
                      <th className="py-3.5 px-4">Movement Type</th>
                      <th className="py-3.5 px-4 text-right">Prev Qty</th>
                      <th className="py-3.5 px-4 text-right">Movement</th>
                      <th className="py-3.5 px-4 text-right">Updated Qty</th>
                      <th className="py-3.5 px-4">Reference & Reason</th>
                      <th className="py-3.5 px-4">Performed By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {movementRows.map((m) => (
                      <tr key={m._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {formatDate(m.createdAt, true)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-900 dark:text-white block">
                            {m.product?.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">{m.product?.sku}</span>
                        </td>
                        <td className="py-3 px-4 font-mono">{m.warehouse?.code}</td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-slate-100 dark:bg-slate-800">
                            {m.movementType}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono">{m.previousQuantity}</td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-bold ${
                            m.movementQuantity > 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {m.movementQuantity > 0 ? `+${m.movementQuantity}` : m.movementQuantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {m.updatedQuantity}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono font-semibold text-indigo-600 block">{m.referenceNumber}</span>
                          <span className="text-[11px] text-slate-500">{m.reason}</span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                          {m.performedBy?.name || 'System'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination
              page={movRes?.pagination?.page || 1}
              totalPages={movRes?.pagination?.totalPages || 1}
              total={movRes?.pagination?.total || 0}
              limit={movRes?.pagination?.limit || 25}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      {/* Tab 3: Stock Transfers */}
      {activeTab === 'transfers' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
          {trfLoading ? (
            <TableSkeleton rows={6} cols={6} />
          ) : transferRows.length === 0 ? (
            <EmptyState title="No warehouse transfers recorded yet" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                    <th className="py-3.5 px-4">Transfer #</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Source Warehouse</th>
                    <th className="py-3.5 px-4">Destination Warehouse</th>
                    <th className="py-3.5 px-4">Items Transferred</th>
                    <th className="py-3.5 px-4 text-right">Total Value</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {transferRows.map((trf) => (
                    <tr key={trf._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono font-bold text-indigo-600">{trf.transferNumber}</td>
                      <td className="py-3 px-4 text-slate-500">{formatDate(trf.transferDate)}</td>
                      <td className="py-3 px-4 font-medium">{trf.sourceWarehouse?.name}</td>
                      <td className="py-3 px-4 font-medium">{trf.destinationWarehouse?.name}</td>
                      <td className="py-3 px-4">
                        {trf.items.map((item, i) => (
                          <div key={i} className="text-[11px]">
                            <span className="font-semibold">{item.name}</span> ({item.quantity} {item.unit})
                          </div>
                        ))}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold">{formatCurrency(trf.totalValue)}</td>
                      <td className="py-3 px-4 text-center">
                        <StatusBadge status={trf.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Stock Adjustment Modal */}
      <ModalDialog
        isOpen={adjustModalOpen}
        onClose={() => setAdjustModalOpen(false)}
        title="Record Atomic Stock Adjustment"
        subtitle="Creates a compensating stock movement record for auditing without altering historical entries."
        maxWidth="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            adjustMutation.mutate(adjustForm);
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Product *</label>
            <select
              required
              value={adjustForm.productId}
              onChange={(e) => setAdjustForm({ ...adjustForm, productId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">Select Product</option>
              {allProducts.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.sku} — {p.name} (Total: {p.totalStock})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Warehouse *</label>
            <select
              required
              value={adjustForm.warehouseId}
              onChange={(e) => setAdjustForm({ ...adjustForm, warehouseId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">Select Warehouse</option>
              {warehouses.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Adjustment Type *</label>
              <select
                value={adjustForm.adjustmentType}
                onChange={(e) => setAdjustForm({ ...adjustForm, adjustmentType: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="ADJUSTMENT_IN">Stock-In (+ Addition)</option>
                <option value="ADJUSTMENT_OUT">Stock-Out (- Deduction)</option>
                <option value="DAMAGE">Damaged Stock (- Write-off)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Quantity *</label>
              <input
                type="number"
                required
                min="1"
                value={adjustForm.quantity}
                onChange={(e) => setAdjustForm({ ...adjustForm, quantity: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Audit Reason *</label>
            <input
              type="text"
              required
              minLength={3}
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
              placeholder="e.g. Q4 physical audit surplus / transit damage"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdjustModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={adjustMutation.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              {adjustMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Commit Adjustment
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Inter-Warehouse Stock Transfer Modal */}
      <ModalDialog
        isOpen={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title="Inter-Warehouse Stock Transfer"
        subtitle="Source deduction, destination addition, and movement logs execute inside a single ACID transaction."
        maxWidth="max-w-xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            transferMutation.mutate(transferForm);
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Source Warehouse *</label>
              <select
                required
                value={transferForm.sourceWarehouseId}
                onChange={(e) => setTransferForm({ ...transferForm, sourceWarehouseId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">Select Source</option>
                {warehouses.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Destination Warehouse *
              </label>
              <select
                required
                value={transferForm.destinationWarehouseId}
                onChange={(e) => setTransferForm({ ...transferForm, destinationWarehouseId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">Select Destination</option>
                {warehouses.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-slate-700 dark:text-slate-300">Products to Transfer</label>
              <button
                type="button"
                onClick={() =>
                  setTransferForm({
                    ...transferForm,
                    items: [...transferForm.items, { productId: allProducts[0]?._id || '', quantity: 1 }],
                  })
                }
                className="text-indigo-600 font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
            </div>

            {transferForm.items.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  required
                  value={item.productId}
                  onChange={(e) => {
                    const updated = [...transferForm.items];
                    updated[idx].productId = e.target.value;
                    setTransferForm({ ...transferForm, items: updated });
                  }}
                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="">Select Product</option>
                  {allProducts.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.sku} — {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  min="1"
                  value={item.quantity}
                  onChange={(e) => {
                    const updated = [...transferForm.items];
                    updated[idx].quantity = Number(e.target.value);
                    setTransferForm({ ...transferForm, items: updated });
                  }}
                  className="w-24 px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                {transferForm.items.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setTransferForm({
                        ...transferForm,
                        items: transferForm.items.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Transfer Reason</label>
            <input
              type="text"
              required
              value={transferForm.reason}
              onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTransferModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={transferMutation.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              {transferMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Execute Transfer
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
