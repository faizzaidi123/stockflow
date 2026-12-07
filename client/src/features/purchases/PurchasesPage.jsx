import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  PackageCheck,
  RotateCcw,
  Eye,
  Trash2,
  Loader2,
  ShoppingBag,
  CreditCard,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import {
  PageHeader,
  SearchInput,
  StatusBadge,
  ModalDialog,
  Pagination,
  EmptyState,
  TableSkeleton,
} from '../../components/common';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function PurchasesPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { selectedWarehouseId } = useSelector((state) => state.ui);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [returnModalPurchase, setReturnModalPurchase] = useState(null);
  const [returnReason, setReturnReason] = useState('Damaged or excess units returned to supplier');

  const [poForm, setPoForm] = useState({
    supplierId: '',
    warehouseId: '',
    status: 'Ordered',
    shippingCharges: 500,
    paidAmount: 0,
    paymentMethod: 'BANK_TRANSFER',
    supplierInvoiceNumber: '',
    notes: '',
    items: [{ productId: '', quantity: 10, unitPrice: 1000, discount: 0, taxRate: 18 }],
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers-list'],
    queryFn: async () => {
      const res = await api.get('/suppliers?limit=100');
      return res.data.data || [];
    },
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => {
      const res = await api.get('/warehouses');
      return res.data.data || [];
    },
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-dropdown'],
    queryFn: async () => {
      const res = await api.get('/products?limit=150');
      return res.data.data || [];
    },
  });

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      setPoForm({
        supplierId: suppliers[0]?._id || '',
        warehouseId: selectedWarehouseId || warehouses[0]?._id || '',
        status: 'Ordered',
        shippingCharges: 500,
        paidAmount: 0,
        paymentMethod: 'BANK_TRANSFER',
        supplierInvoiceNumber: `SUP-INV-${Math.floor(1000 + Math.random() * 9000)}`,
        notes: '',
        items: [
          {
            productId: products[0]?._id || '',
            quantity: 10,
            unitPrice: products[0]?.purchasePrice || 1000,
            discount: 0,
            taxRate: products[0]?.taxRate ?? 18,
          },
        ],
      });
      setCreateOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams);
    }
  }, [searchParams, suppliers, warehouses, products, selectedWarehouseId, setSearchParams]);

  const { data: purchasesRes, isLoading } = useQuery({
    queryKey: ['purchases', page, search, statusFilter, paymentStatusFilter, selectedWarehouseId],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        search,
        status: statusFilter,
        paymentStatus: paymentStatusFilter,
      });
      if (selectedWarehouseId) params.set('warehouseId', selectedWarehouseId);
      const res = await api.get(`/purchases?${params.toString()}`);
      return res.data;
    },
  });

  const createPoMutation = useMutation({
    mutationFn: (payload) => api.post('/purchases', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] });
      toast.success(res.data.message);
      setCreateOpen(false);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to create purchase order'),
  });

  const receivePoMutation = useMutation({
    mutationFn: (id) => api.post(`/purchases/${id}/receive`),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] });
      toast.success(res.data.message);
      if (selectedPurchase) setSelectedPurchase(res.data.data);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to receive purchase order'),
  });

  const returnPoMutation = useMutation({
    mutationFn: ({ id, items, reason }) => api.post(`/purchases/${id}/return`, { items, reason }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success(res.data.message);
      setReturnModalPurchase(null);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Purchase return failed'),
  });

  // Calculate live PO form total
  const poFormGrandTotal = poForm.items.reduce((acc, item) => {
    const gross = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
    const taxable = Math.max(0, gross - (Number(item.discount) || 0));
    const tax = (taxable * (Number(item.taxRate) || 0)) / 100;
    return acc + taxable + tax;
  }, Number(poForm.shippingCharges) || 0);

  const purchases = purchasesRes?.data || [];
  const pagination = purchasesRes?.pagination || { page: 1, totalPages: 1, total: 0, limit: 20 };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase Order & Procurement Management"
        subtitle="Create purchase drafts, confirm supplier orders, receive stock atomically (updating Weighted-Average Cost), and record returns."
        badge={`${pagination.total || 0} Purchase Orders`}
        actions={
          <button
            type="button"
            onClick={() => {
              setPoForm({
                supplierId: suppliers[0]?._id || '',
                warehouseId: selectedWarehouseId || warehouses[0]?._id || '',
                status: 'Ordered',
                shippingCharges: 500,
                paidAmount: 0,
                paymentMethod: 'BANK_TRANSFER',
                supplierInvoiceNumber: `SUP-INV-${Math.floor(1000 + Math.random() * 9000)}`,
                notes: '',
                items: [
                  {
                    productId: products[0]?._id || '',
                    quantity: 10,
                    unitPrice: products[0]?.purchasePrice || 1000,
                    discount: 0,
                    taxRate: products[0]?.taxRate ?? 18,
                  },
                ],
              });
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Create Purchase Order
          </button>
        }
      />

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search PO number or supplier invoice #..."
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Order Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Ordered">Ordered (Pending Receipt)</option>
          <option value="Received">Received (Stock In)</option>
          <option value="Returned">Returned</option>
        </select>
        <select
          value={paymentStatusFilter}
          onChange={(e) => {
            setPaymentStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Payment Statuses</option>
          <option value="Paid">Paid</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Unpaid">Unpaid</option>
        </select>
      </div>

      {/* Purchases Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        {isLoading ? (
          <TableSkeleton rows={8} cols={7} />
        ) : purchases.length === 0 ? (
          <EmptyState title="No purchase orders found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-3">PO Number</th>
                  <th className="py-3 px-2.5 hidden lg:table-cell">Date</th>
                  <th className="py-3 px-2.5">Supplier</th>
                  <th className="py-3 px-2.5 hidden 2xl:table-cell">Warehouse</th>
                  <th className="py-3 px-2.5 text-right">Grand Total</th>
                  <th className="py-3 px-2.5 text-right hidden xl:table-cell">Balance Due</th>
                  <th className="py-3 px-2.5 text-center">PO Status</th>
                  <th className="py-3 px-2.5 text-center hidden 2xl:table-cell">Payment</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {purchases.map((po) => (
                  <tr key={po._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                      {po.purchaseNumber}
                      {po.supplierInvoiceNumber && (
                        <span className="block text-[10px] text-slate-400 font-normal">
                          Ref: {po.supplierInvoiceNumber}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-500 hidden lg:table-cell whitespace-nowrap">
                      {formatDate(po.purchaseDate)}
                    </td>
                    <td className="py-2.5 px-2.5">
                      <span className="font-semibold text-slate-900 dark:text-white block truncate max-w-[145px] xl:max-w-[200px]">
                        {po.supplier?.companyName}
                      </span>
                      <span className="text-[11px] text-slate-400 block truncate max-w-[145px]">
                        {po.warehouse?.code} • {po.paymentStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 font-mono hidden 2xl:table-cell whitespace-nowrap">{po.warehouse?.code}</td>
                    <td className="py-2.5 px-2.5 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatCurrency(po.grandTotal)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono text-rose-600 font-semibold hidden xl:table-cell whitespace-nowrap">
                      {po.balanceDue > 0 ? formatCurrency(po.balanceDue) : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                      <StatusBadge status={po.status} />
                    </td>
                    <td className="py-2.5 px-2.5 text-center hidden 2xl:table-cell whitespace-nowrap">
                      <StatusBadge status={po.paymentStatus} />
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {(po.status === 'Ordered' || po.status === 'Draft') && (
                          <button
                            type="button"
                            disabled={receivePoMutation.isPending}
                            onClick={() => receivePoMutation.mutate(po._id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px]"
                            title="Receive Goods & Increase Stock"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            Receive
                          </button>
                        )}
                        {po.status === 'Received' && (
                          <button
                            type="button"
                            onClick={() => setReturnModalPurchase(po)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 text-[11px]"
                            title="Record Purchase Return"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Return
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedPurchase(po)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="View PO Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={pagination.limit}
          onPageChange={setPage}
        />
      </div>

      {/* Create Purchase Order Modal */}
      <ModalDialog
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Purchase Order (PO)"
        subtitle="Note: Inventory increases ONLY when status is 'Received', never on 'Draft' or 'Ordered'."
        maxWidth="max-w-4xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createPoMutation.mutate(poForm);
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Supplier *</label>
              <select
                required
                value={poForm.supplierId}
                onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">Select Supplier</option>
                {suppliers.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.companyName} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Receiving Warehouse *</label>
              <select
                required
                value={poForm.warehouseId}
                onChange={(e) => setPoForm({ ...poForm, warehouseId: e.target.value })}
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

            <div>
              <label className="block font-semibold mb-1">Initial Order Workflow Stage *</label>
              <select
                value={poForm.status}
                onChange={(e) => setPoForm({ ...poForm, status: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="Draft">Save as Draft (No Stock/Balance Impact)</option>
                <option value="Ordered">Confirm Ordered (Awaiting Stock Delivery)</option>
                <option value="Received">Immediate Receipt (Receive Stock Now)</option>
              </select>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800 dark:text-slate-200">Purchase Line Items</label>
              <button
                type="button"
                onClick={() =>
                  setPoForm({
                    ...poForm,
                    items: [
                      ...poForm.items,
                      {
                        productId: products[0]?._id || '',
                        quantity: 5,
                        unitPrice: products[0]?.purchasePrice || 1000,
                        discount: 0,
                        taxRate: products[0]?.taxRate ?? 18,
                      },
                    ],
                  })
                }
                className="text-indigo-600 font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Product Row
              </button>
            </div>

            <div className="space-y-2">
              {poForm.items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700"
                >
                  <div className="col-span-5">
                    <select
                      required
                      value={item.productId}
                      onChange={(e) => {
                        const prod = products.find((p) => p._id === e.target.value);
                        const updated = [...poForm.items];
                        updated[idx] = {
                          ...updated[idx],
                          productId: e.target.value,
                          unitPrice: prod?.purchasePrice || 1000,
                          taxRate: prod?.taxRate ?? 18,
                        };
                        setPoForm({ ...poForm, items: updated });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="">Select Product</option>
                      {products.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.sku} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <input
                      type="number"
                      min="1"
                      required
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => {
                        const updated = [...poForm.items];
                        updated[idx].quantity = Number(e.target.value);
                        setPoForm({ ...poForm, items: updated });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      placeholder="Cost ₹"
                      value={item.unitPrice}
                      onChange={(e) => {
                        const updated = [...poForm.items];
                        updated[idx].unitPrice = Number(e.target.value);
                        setPoForm({ ...poForm, items: updated });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div className="col-span-2">
                    <span className="font-mono font-semibold block text-right">
                      {formatCurrency(item.quantity * item.unitPrice * (1 + (item.taxRate || 18) / 100))}
                    </span>
                  </div>
                  <div className="col-span-1 text-right">
                    {poForm.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPoForm({
                            ...poForm,
                            items: poForm.items.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-rose-500 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div>
              <label className="block font-semibold mb-1">Shipping / Freight Charges (INR)</label>
              <input
                type="number"
                min="0"
                value={poForm.shippingCharges}
                onChange={(e) => setPoForm({ ...poForm, shippingCharges: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Initial Amount Paid (INR)</label>
              <input
                type="number"
                min="0"
                value={poForm.paidAmount}
                onChange={(e) => setPoForm({ ...poForm, paidAmount: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Supplier Invoice Ref #</label>
              <input
                type="text"
                value={poForm.supplierInvoiceNumber}
                onChange={(e) => setPoForm({ ...poForm, supplierInvoiceNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-slate-500">Estimated PO Grand Total (incl. GST & Freight):</span>
              <span className="ml-2 text-base font-extrabold font-mono text-indigo-600">
                {formatCurrency(poFormGrandTotal)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createPoMutation.isPending}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
              >
                {createPoMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Purchase Order
              </button>
            </div>
          </div>
        </form>
      </ModalDialog>

      {/* View PO Details Modal */}
      <ModalDialog
        isOpen={Boolean(selectedPurchase)}
        onClose={() => setSelectedPurchase(null)}
        title={`Purchase Order — ${selectedPurchase?.purchaseNumber}`}
        maxWidth="max-w-2xl"
      >
        {selectedPurchase && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div>
                <p className="text-slate-400">Supplier</p>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {selectedPurchase.supplier?.companyName}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Warehouse</p>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {selectedPurchase.warehouse?.name}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Order Status</p>
                <div className="mt-1">
                  <StatusBadge status={selectedPurchase.status} />
                </div>
              </div>
              <div>
                <p className="text-slate-400">Payment Status</p>
                <div className="mt-1">
                  <StatusBadge status={selectedPurchase.paymentStatus} />
                </div>
              </div>
            </div>

            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-[11px] uppercase text-slate-400">
                  <th className="py-2">Product</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Unit Cost</th>
                  <th className="py-2 text-right">GST</th>
                  <th className="py-2 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {selectedPurchase.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5">
                      <span className="font-semibold block">{item.name}</span>
                      <span className="font-mono text-[10px] text-slate-400">{item.sku}</span>
                    </td>
                    <td className="py-2.5 text-right font-mono">{item.quantity}</td>
                    <td className="py-2.5 text-right font-mono">{formatCurrency(item.unitPrice)}</td>
                    <td className="py-2.5 text-right font-mono">{item.taxRate}%</td>
                    <td className="py-2.5 text-right font-mono font-bold">{formatCurrency(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
              <div>
                <span className="text-slate-500">Balance Payable: </span>
                <span className="font-mono font-bold text-rose-600">
                  {formatCurrency(selectedPurchase.balanceDue)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-slate-500">Grand Total: </span>
                <span className="font-mono font-extrabold text-base text-slate-900 dark:text-white">
                  {formatCurrency(selectedPurchase.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Purchase Return Modal */}
      <ModalDialog
        isOpen={Boolean(returnModalPurchase)}
        onClose={() => setReturnModalPurchase(null)}
        title={`Record Purchase Return — ${returnModalPurchase?.purchaseNumber}`}
        subtitle="Deducts returned units from warehouse stock and reduces supplier payable balance."
        maxWidth="max-w-lg"
      >
        {returnModalPurchase && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const firstItem = returnModalPurchase.items[0];
              returnPoMutation.mutate({
                id: returnModalPurchase._id,
                items: [{ productId: firstItem.product, quantity: 1 }],
                reason: returnReason,
              });
            }}
            className="space-y-4 text-xs"
          >
            <p className="text-slate-600 dark:text-slate-300">
              Returning 1 unit of <span className="font-bold">{returnModalPurchase.items[0]?.name}</span> to{' '}
              <span className="font-bold">{returnModalPurchase.supplier?.companyName}</span>.
            </p>
            <div>
              <label className="block font-semibold mb-1">Return Reason *</label>
              <input
                type="text"
                required
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReturnModalPurchase(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={returnPoMutation.isPending}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold"
              >
                Confirm Purchase Return
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
