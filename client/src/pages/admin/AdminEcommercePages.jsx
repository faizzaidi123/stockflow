import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ShoppingBag,
  Package,
  Award,
  Ticket,
  Image as ImageIcon,
  Star,
  Plus,
  Edit,
  Trash2,
  Eye,
  Download,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Truck,
  ArrowLeft,
  Save,
  Search,
  Sparkles,
} from 'lucide-react';
import api from '../../api/axios';
import { formatPaiseToINR, formatDate, formatDateTime, cn } from '../../utils/formatters';
import { Button, Badge, Card, Modal } from '../../components/ui/primitives';

const STATUS_BADGE_MAP = {
  'Pending Payment': 'warning',
  Confirmed: 'info',
  Processing: 'info',
  Packed: 'purple',
  Shipped: 'info',
  'Out for Delivery': 'warning',
  Delivered: 'success',
  Cancelled: 'danger',
  'Return Requested': 'warning',
  Returned: 'danger',
  Refunded: 'default',
};

const VALID_NEXT_TRANSITIONS = {
  'Pending Payment': ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Packed', 'Cancelled'],
  Processing: ['Packed', 'Cancelled'],
  Packed: ['Shipped', 'Cancelled'],
  Shipped: ['Out for Delivery', 'Delivered'],
  'Out for Delivery': ['Delivered'],
  Delivered: ['Return Requested', 'Returned'],
  'Return Requested': ['Returned', 'Delivered'],
  Returned: ['Refunded'],
  Cancelled: ['Refunded'],
  Refunded: [],
};

// ============================================================================
// 1. ADMIN ONLINE ORDERS LIST (/admin/orders)
// ============================================================================
export function AdminOrdersPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['admin-orders', search, status, paymentStatus],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '100' });
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      if (paymentStatus) params.set('paymentStatus', paymentStatus);
      return (await api.get(`/orders?${params.toString()}`)).data;
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ orderId, nextStatus }) =>
      api.patch(`/orders/${orderId}/status`, {
        status: nextStatus,
        note: `Updated to ${nextStatus} from Admin Orders table`,
      }),
    onSuccess: () => {
      toast.success('Order fulfillment status updated');
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Status transition failed'),
  });

  const orders = Array.isArray(data?.data) ? data.data : data?.data?.orders || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <ShoppingBag className="h-6 w-6 text-indigo-600" /> Online Customer Orders
          </h1>
          <p className="text-sm text-slate-500">
            Manage storefront customer orders, fulfillment workflow, and GST invoices ({orders.length} orders)
          </p>
        </div>
        <Link to="/" target="_blank">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ExternalLink className="h-4 w-4" /> Open Storefront
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order # (ORD-2026-...), Customer Name, Phone, or City..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 pl-10 pr-4 py-2 text-sm"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
        >
          <option value="">All Order Statuses</option>
          <option value="Pending Payment">Pending Payment</option>
          <option value="Confirmed">Confirmed</option>
          <option value="Packed">Packed</option>
          <option value="Shipped">Shipped</option>
          <option value="Out for Delivery">Out for Delivery</option>
          <option value="Delivered">Delivered</option>
          <option value="Cancelled">Cancelled</option>
          <option value="Returned">Returned</option>
        </select>
        <select
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
        >
          <option value="">All Payments</option>
          <option value="Paid">Paid</option>
          <option value="Pending">Pending</option>
          <option value="Failed">Failed</option>
          <option value="Refunded">Refunded</option>
        </select>
      </Card>

      {/* Orders Table (Desktop/Tablet md+) & Responsive Order Cards (Mobile < md) */}
      <Card className="overflow-hidden">
        {/* Mobile Card Stack (< md) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {isLoading ? (
            [1, 2, 3].map((i) => (
              <div key={i} className="p-4">
                <div className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              </div>
            ))
          ) : orders.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No customer orders match the selected filters.
            </div>
          ) : (
            orders.map((order) => {
              const nextOptions = VALID_NEXT_TRANSITIONS[order.orderStatus] || [];
              return (
                <div key={order._id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/admin/orders/${order._id}`}
                        className="font-mono text-sm font-extrabold text-indigo-600 dark:text-indigo-400"
                      >
                        {order.orderNumber}
                      </Link>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white mt-0.5">
                        {order.shippingAddress?.fullName || order.user?.name || 'Customer'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {order.shippingAddress?.city}, {order.shippingAddress?.state} • {formatDate(order.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {formatPaiseToINR(order.grandTotalPaise)}
                      </p>
                      <span className="text-[11px] text-slate-500">{order.items?.length || 0} items</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={STATUS_BADGE_MAP[order.orderStatus] || 'default'}>
                      {order.orderStatus}
                    </Badge>
                    <Badge variant={order.paymentStatus === 'Paid' ? 'success' : 'warning'}>
                      {order.paymentMethod} • {order.paymentStatus}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {nextOptions.length > 0 ? (
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) {
                            statusMutation.mutate({
                              orderId: order._id,
                              nextStatus: e.target.value,
                            });
                          }
                        }}
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold"
                      >
                        <option value="">Advance Status...</option>
                        {nextOptions.map((st) => (
                          <option key={st} value={st}>
                            → {st}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-[11px] text-slate-400">Terminal status</span>
                    )}
                    <Link to={`/admin/orders/${order._id}`}>
                      <Button variant="outline" size="sm">
                        Manage
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop & Tablet Data Table (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-2.5">Order #</th>
                <th className="py-2.5 px-2.5">Customer & City</th>
                <th className="py-2.5 px-2 hidden 2xl:table-cell">Items</th>
                <th className="py-2.5 px-2">Total</th>
                <th className="py-2.5 px-2">Payment</th>
                <th className="py-2.5 px-2">Status</th>
                <th className="py-2.5 px-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {isLoading ? (
                [1, 2, 3, 4, 5].map((i) => (
                  <tr key={i}>
                    <td colSpan={7} className="p-4">
                      <div className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No customer orders match the selected filters.
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const nextOptions = VALID_NEXT_TRANSITIONS[order.orderStatus] || [];
                  return (
                    <tr
                      key={order._id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <Link
                          to={`/admin/orders/${order._id}`}
                          className="font-mono font-bold text-indigo-600 dark:text-indigo-400 hover:underline text-xs"
                        >
                          {order.orderNumber}
                        </Link>
                        <p className="text-[10px] text-slate-400">{formatDate(order.createdAt)}</p>
                      </td>
                      <td className="py-2.5 px-2.5">
                        <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[125px] xl:max-w-[160px]">
                          {order.shippingAddress?.fullName || order.user?.name || 'Customer'}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate max-w-[125px] xl:max-w-[160px]">
                          {order.shippingAddress?.city}, {order.shippingAddress?.state}
                        </p>
                      </td>
                      <td className="py-2.5 px-2 hidden 2xl:table-cell">
                        <span className="font-semibold">{order.items?.length || 0} items</span>
                        <p className="text-[11px] text-slate-500 truncate max-w-[150px]">
                          {order.items?.map((i) => i.productName).join(', ')}
                        </p>
                      </td>
                      <td className="py-2.5 px-2 font-extrabold font-mono text-slate-900 dark:text-white whitespace-nowrap">
                        {formatPaiseToINR(order.grandTotalPaise)}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <Badge variant={order.paymentStatus === 'Paid' ? 'success' : 'warning'} className="text-[10px] px-2 py-0.5">
                          {order.paymentMethod} • {order.paymentStatus}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <Badge variant={STATUS_BADGE_MAP[order.orderStatus] || 'default'} className="text-[10px] px-2 py-0.5">
                          {order.orderStatus}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {nextOptions.length > 0 && (
                            <select
                              value=""
                              onChange={(e) => {
                                if (e.target.value) {
                                  statusMutation.mutate({
                                    orderId: order._id,
                                    nextStatus: e.target.value,
                                  });
                                }
                              }}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px] font-semibold max-w-[105px]"
                            >
                              <option value="">Status...</option>
                              {nextOptions.map((st) => (
                                <option key={st} value={st}>
                                  → {st}
                                </option>
                              ))}
                            </select>
                          )}
                          <Link to={`/admin/orders/${order._id}`}>
                            <Button variant="outline" size="sm" className="px-2.5 py-1 text-[11px]">
                              Manage
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ============================================================================
// 2. ADMIN ORDER DETAIL & FULFILLMENT PAGE (/admin/orders/:id)
// ============================================================================
export function AdminOrderDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [nextStatus, setNextStatus] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [courierPartner, setCourierPartner] = useState('BlueDart Express');
  const [note, setNote] = useState('');

  const { data: order, isLoading } = useQuery({
    queryKey: ['admin-order-detail', id],
    queryFn: async () => (await api.get(`/orders/${id}`)).data.data,
  });

  const updateMutation = useMutation({
    mutationFn: async () =>
      api.patch(`/orders/${id}/status`, {
        status: nextStatus,
        trackingNumber: trackingNumber || undefined,
        courierPartner: courierPartner || undefined,
        note: note || `Order updated to ${nextStatus}`,
      }),
    onSuccess: () => {
      toast.success(`Order moved to ${nextStatus}`);
      setNextStatus('');
      setNote('');
      queryClient.invalidateQueries({ queryKey: ['admin-order-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to update status'),
  });

  const handleDownloadInvoice = async () => {
    const invoiceId = order?.invoice?._id || order?.invoice;
    if (!invoiceId) {
      toast.error('No invoice linked');
      return;
    }
    try {
      const res = await api.get(`/invoices/${invoiceId}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${order.orderNumber}-Invoice.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (e) {
      toast.error('Invoice download failed');
    }
  };

  if (isLoading || !order) {
    return (
      <div className="space-y-4">
        <div className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        <div className="h-64 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  const allowedTransitions = VALID_NEXT_TRANSITIONS[order.orderStatus] || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/orders"
            className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
                {order.orderNumber}
              </h1>
              <Badge variant={STATUS_BADGE_MAP[order.orderStatus] || 'default'}>
                {order.orderStatus}
              </Badge>
              <Badge variant={order.paymentStatus === 'Paid' ? 'success' : 'warning'}>
                {order.paymentMethod} • {order.paymentStatus}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Placed {formatDateTime(order.createdAt)} • Fulfillment Warehouse:{' '}
              <span className="font-semibold">{order.warehouse?.name || 'Primary Hub'}</span>
            </p>
          </div>
        </div>

        {order.invoice && (
          <Button variant="outline" size="sm" onClick={handleDownloadInvoice} className="gap-1.5">
            <Download className="h-4 w-4" /> Download GST Tax Invoice
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Fulfillment Workflow Controller */}
          <Card className="p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Truck className="h-4 w-4 text-indigo-600" /> Fulfillment Workflow State Machine
            </h2>

            {allowedTransitions.length === 0 ? (
              <p className="text-sm text-slate-500">
                This order is in terminal state <strong>{order.orderStatus}</strong>. No further transitions are available.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Next Status *
                    </label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-semibold"
                    >
                      <option value="">Select next stage...</option>
                      {allowedTransitions.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Courier Partner
                    </label>
                    <input
                      value={courierPartner}
                      onChange={(e) => setCourierPartner(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      AWB / Tracking #
                    </label>
                    <input
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="BD-994182736"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Dispatch note or warehouse audit comment..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
                  />
                  <Button
                    disabled={!nextStatus || updateMutation.isPending}
                    onClick={() => updateMutation.mutate()}
                  >
                    {updateMutation.isPending ? 'Updating...' : 'Apply Status Transition'}
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* Line Items */}
          <Card className="p-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Order Items ({order.items?.length || 0})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {order.items?.map((item, idx) => (
                <div key={idx} className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{item.productName}</p>
                    <p className="text-xs text-slate-500">
                      SKU: <span className="font-mono">{item.sku}</span> • Qty: {item.quantity} ×{' '}
                      {formatPaiseToINR(item.unitPricePaise)} • GST ({item.taxRatePct}%):{' '}
                      {formatPaiseToINR(item.taxAmountPaise)}
                    </p>
                  </div>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {formatPaiseToINR(item.lineTotalPaise)}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Right Info Column */}
        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              Customer & Shipping Address
            </h3>
            <p className="font-bold text-slate-900 dark:text-white">
              {order.shippingAddress?.fullName}
            </p>
            <p className="text-xs text-slate-500">{order.user?.email}</p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">
              {order.shippingAddress?.line1}
              {order.shippingAddress?.line2 ? `, ${order.shippingAddress.line2}` : ''}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {order.shippingAddress?.city}, {order.shippingAddress?.state} -{' '}
              <span className="font-mono font-bold">{order.shippingAddress?.postalCode}</span>
            </p>
            <p className="text-xs text-slate-500 mt-1">Phone: {order.shippingAddress?.phone}</p>
          </Card>

          <Card className="p-5 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Financial Summary
            </h3>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Taxable Subtotal</span>
              <span>{formatPaiseToINR(order.subtotalPaise)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>GST Total</span>
              <span>{formatPaiseToINR(order.taxTotalPaise)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Shipping</span>
              <span>{formatPaiseToINR(order.shippingPaise)}</span>
            </div>
            {order.discountPaise > 0 && (
              <div className="flex justify-between text-xs text-emerald-600 font-semibold">
                <span>Discount ({order.couponCode})</span>
                <span>-{formatPaiseToINR(order.discountPaise)}</span>
              </div>
            )}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-base font-extrabold">
              <span>Grand Total</span>
              <span>{formatPaiseToINR(order.grandTotalPaise)}</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. ADMIN PRODUCT PUBLISHER PAGE (/admin/products/create & /admin/products/:id/edit)
// ============================================================================
export function AdminProductEditorPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const activeWarehouseId = useSelector((s) => s.ui.activeWarehouseId);

  const [form, setForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    category: '',
    brand: '',
    unit: 'pcs',
    shortDescription: '',
    description: '',
    thumbnailUrl: '',
    imagesText: '',
    highlightsText: '',
    purchasePriceRupees: '45000',
    sellingPriceRupees: '54999',
    mrpRupees: '64999',
    taxRatePct: '18',
    reorderLevel: '10',
    openingStock: '25',
    warrantyInfo: '1 Year Official Manufacturer Warranty',
    returnPolicy: '7 Days Easy Replacement Policy',
    publicationStatus: 'Published',
    isFeatured: true,
    isTrending: true,
    isBestDeal: false,
    specifications: [
      { key: 'Processor', value: 'Flagship Octa-Core Chipset' },
      { key: 'RAM & Storage', value: '16 GB RAM / 512 GB NVMe SSD' },
      { key: 'Display', value: '120Hz ProMotion AMOLED / Retina Display' },
      { key: 'Warranty', value: '1 Year Brand Service Center Warranty' },
    ],
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get('/categories')).data.data,
  });

  const { data: brands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: async () => (await api.get('/brands')).data.data,
  });

  const { data: existingProduct } = useQuery({
    queryKey: ['product-edit', id],
    enabled: isEditing,
    queryFn: async () => (await api.get(`/products/${id}`)).data.data,
  });

  useEffect(() => {
    if (existingProduct) {
      setForm({
        name: existingProduct.name || '',
        sku: existingProduct.sku || '',
        barcode: existingProduct.barcode || '',
        category: existingProduct.category?._id || existingProduct.category || '',
        brand: existingProduct.brand || '',
        unit: existingProduct.unit || 'pcs',
        shortDescription: existingProduct.shortDescription || '',
        description: existingProduct.description || '',
        thumbnailUrl: existingProduct.thumbnailUrl || existingProduct.imageUrl || '',
        imagesText: (existingProduct.images || []).join('\n'),
        highlightsText: (existingProduct.highlights || []).join('\n'),
        purchasePriceRupees: String((existingProduct.purchasePricePaise || 0) / 100),
        sellingPriceRupees: String((existingProduct.sellingPricePaise || 0) / 100),
        mrpRupees: String((existingProduct.mrpPaise || existingProduct.sellingPricePaise || 0) / 100),
        taxRatePct: String(existingProduct.taxRatePct ?? 18),
        reorderLevel: String(existingProduct.reorderLevel ?? 10),
        openingStock: '0',
        warrantyInfo: existingProduct.warrantyInfo || '1 Year Official Manufacturer Warranty',
        returnPolicy: existingProduct.returnPolicy || '7 Days Easy Replacement Policy',
        publicationStatus: existingProduct.publicationStatus || 'Published',
        isFeatured: Boolean(existingProduct.isFeatured),
        isTrending: Boolean(existingProduct.isTrending),
        isBestDeal: Boolean(existingProduct.isBestDeal),
        specifications:
          existingProduct.specifications?.length > 0
            ? existingProduct.specifications
            : [{ key: 'Brand', value: existingProduct.brand || 'Official' }],
      });
    } else if (categories.length > 0 && !form.category) {
      setForm((prev) => ({
        ...prev,
        category: categories[0]._id,
        brand: brands[0]?.name || 'Apple',
      }));
    }
  }, [existingProduct, categories, brands]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const images = form.imagesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const highlights = form.highlightsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        name: form.name,
        sku: form.sku,
        barcode: form.barcode || undefined,
        category: form.category,
        brand: form.brand,
        unit: form.unit,
        shortDescription: form.shortDescription,
        description: form.description,
        thumbnailUrl:
          form.thumbnailUrl ||
          images[0] ||
          'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
        images:
          images.length > 0
            ? images
            : [
                form.thumbnailUrl ||
                  'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
              ],
        highlights,
        specifications: form.specifications.filter((s) => s.key.trim() && s.value.trim()),
        purchasePricePaise: Math.round(Number(form.purchasePriceRupees || 0) * 100),
        sellingPricePaise: Math.round(Number(form.sellingPriceRupees || 0) * 100),
        mrpPaise: Math.round(Number(form.mrpRupees || form.sellingPriceRupees || 0) * 100),
        taxRatePct: Number(form.taxRatePct || 18),
        reorderLevel: Number(form.reorderLevel || 5),
        openingStock: isEditing ? undefined : Number(form.openingStock || 0),
        warehouseId: activeWarehouseId || undefined,
        warrantyInfo: form.warrantyInfo,
        returnPolicy: form.returnPolicy,
        publicationStatus: form.publicationStatus,
        isFeatured: form.isFeatured,
        isTrending: form.isTrending,
        isBestDeal: form.isBestDeal,
      };

      if (isEditing) {
        return api.put(`/products/${id}`, payload);
      }
      return api.post('/products', payload);
    },
    onSuccess: (res) => {
      const saved = res.data.data;
      toast.success(
        saved.publicationStatus === 'Published'
          ? 'Product saved & published live on Customer Storefront!'
          : `Product saved as ${saved.publicationStatus}`
      );
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['storefront-homepage'] });
      navigate('/admin/products');
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to save product'),
  });

  const addSpecRow = () => {
    setForm((prev) => ({
      ...prev,
      specifications: [...prev.specifications, { key: '', value: '' }],
    }));
  };

  const updateSpecRow = (idx, field, val) => {
    setForm((prev) => {
      const next = [...prev.specifications];
      next[idx] = { ...next[idx], [field]: val };
      return { ...prev, specifications: next };
    });
  };

  const removeSpecRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      specifications: prev.specifications.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/products"
            className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {isEditing ? 'Edit & Publish Storefront Product' : 'Create & Publish New Product'}
            </h1>
            <p className="text-sm text-slate-500">
              Products marked as <strong>Published</strong> immediately appear on the customer shopping website
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {existingProduct?.slug && (
            <Link to={`/products/${existingProduct.slug}`} target="_blank">
              <Button variant="outline" size="sm" className="gap-1.5">
                <ExternalLink className="h-4 w-4" /> View on Storefront
              </Button>
            </Link>
          )}
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="gap-1.5">
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? 'Saving...' : isEditing ? 'Save Changes' : 'Publish Product'}
          </Button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="grid grid-cols-1 lg:grid-cols-3 gap-6"
      >
        <div className="lg:col-span-2 space-y-6">
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Core Product Identity
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Product Title *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Apple MacBook Pro 16-inch (M3 Max, 36GB RAM, 1TB SSD)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  SKU Code *
                </label>
                <input
                  required
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                  placeholder="LAP-MBP16-M3MAX"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  EAN / Barcode
                </label>
                <input
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  placeholder="8901030895512"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Category *
                </label>
                <select
                  required
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
                >
                  <option value="">Select Category</option>
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Brand *
                </label>
                <input
                  required
                  list="brand-suggestions"
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="Apple, Samsung, Sony, Dell..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
                />
                <datalist id="brand-suggestions">
                  {brands.map((b) => (
                    <option key={b._id} value={b.name} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Short Summary (Displayed on Product Cards & PDP Header)
              </label>
              <input
                value={form.shortDescription}
                onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                placeholder="Flagship laptop with Liquid Retina XDR display and 22-hour battery life"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Full Product Description
              </label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
              />
            </div>
          </Card>

          {/* Technical Specifications Builder */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Technical Specifications Table
                </h2>
                <p className="text-xs text-slate-500">
                  Displayed on the Customer Product Details specification grid
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addSpecRow} className="gap-1">
                <Plus className="h-3.5 w-3.5" /> Add Spec Row
              </Button>
            </div>

            <div className="space-y-2.5">
              {form.specifications.map((spec, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 sm:p-0 rounded-xl bg-slate-50 sm:bg-transparent dark:bg-slate-800/50 sm:dark:bg-transparent">
                  <input
                    value={spec.key}
                    onChange={(e) => updateSpecRow(idx, 'key', e.target.value)}
                    placeholder="Specification Name (e.g. Processor)"
                    className="w-full sm:w-1/3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                  />
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      value={spec.value}
                      onChange={(e) => updateSpecRow(idx, 'value', e.target.value)}
                      placeholder="Specification Value (e.g. Apple M3 Max 16-Core)"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => removeSpecRow(idx)}
                      className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Media & Highlights */}
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Images & Key Highlights
            </h2>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Primary Thumbnail Image URL
              </label>
              <input
                value={form.thumbnailUrl}
                onChange={(e) => setForm({ ...form, thumbnailUrl: e.target.value })}
                placeholder="https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=900&q=80"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Gallery Image URLs (One URL per line)
              </label>
              <textarea
                rows={3}
                value={form.imagesText}
                onChange={(e) => setForm({ ...form, imagesText: e.target.value })}
                placeholder="https://images.unsplash.com/photo-..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Bullet Highlights (One feature per line)
              </label>
              <textarea
                rows={3}
                value={form.highlightsText}
                onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
                placeholder={'120Hz ProMotion XDR Display\nAll-day 22 Hour Battery Life\n1 Year Official Brand Warranty'}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs"
              />
            </div>
          </Card>
        </div>

        {/* Right Column: Pricing, Stock & Storefront Visibility */}
        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" /> Storefront Publication
            </h2>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Publication Status
              </label>
              <select
                value={form.publicationStatus}
                onChange={(e) => setForm({ ...form, publicationStatus: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-bold"
              >
                <option value="Published">Published (Live on Website)</option>
                <option value="Draft">Draft (Hidden from Customers)</option>
                <option value="Archived">Archived</option>
              </select>
            </div>

            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-2.5 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                />
                Feature in "Editor's Flagships" on Homepage
              </label>
              <label className="flex items-center gap-2.5 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={form.isTrending}
                  onChange={(e) => setForm({ ...form, isTrending: e.target.checked })}
                />
                Show in "Trending Electronics" Carousel
              </label>
              <label className="flex items-center gap-2.5 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={form.isBestDeal}
                  onChange={(e) => setForm({ ...form, isBestDeal: e.target.checked })}
                />
                Include in "Flash Deals" Section
              </label>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Pricing & GST Configuration
            </h2>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                MRP (₹) *
              </label>
              <input
                type="number"
                required
                value={form.mrpRupees}
                onChange={(e) => setForm({ ...form, mrpRupees: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Storefront Selling Price (₹) *
              </label>
              <input
                type="number"
                required
                value={form.sellingPriceRupees}
                onChange={(e) => setForm({ ...form, sellingPriceRupees: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-extrabold text-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Supplier Cost / Purchase Price (₹) *
              </label>
              <input
                type="number"
                required
                value={form.purchasePriceRupees}
                onChange={(e) => setForm({ ...form, purchasePriceRupees: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
              <p className="text-[11px] text-slate-400 mt-0.5">
                Confidential ERP metric — never exposed on public storefront APIs
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                GST Slab (%)
              </label>
              <select
                value={form.taxRatePct}
                onChange={(e) => setForm({ ...form, taxRatePct: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              >
                <option value="0">0% Exempt</option>
                <option value="5">5% GST</option>
                <option value="12">12% GST</option>
                <option value="18">18% Standard Electronics GST</option>
                <option value="28">28% Luxury Slab</option>
              </select>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Warehouse Inventory & Warranty
            </h2>
            {!isEditing && (
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Initial Opening Stock (Units)
                </label>
                <input
                  type="number"
                  min="0"
                  value={form.openingStock}
                  onChange={(e) => setForm({ ...form, openingStock: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-bold"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Low-Stock Alert Threshold
              </label>
              <input
                type="number"
                min="0"
                value={form.reorderLevel}
                onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Warranty Information
              </label>
              <input
                value={form.warrantyInfo}
                onChange={(e) => setForm({ ...form, warrantyInfo: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs"
              />
            </div>
          </Card>
        </div>
      </form>
    </div>
  );
}

// ============================================================================
// 4. ADMIN BRANDS PAGE (/admin/brands)
// ============================================================================
export function AdminBrandsPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', logoUrl: '', isFeatured: true });

  const { data: brands = [], isLoading } = useQuery({
    queryKey: ['brands'],
    queryFn: async () => (await api.get('/brands')).data.data,
  });

  const saveMutation = useMutation({
    mutationFn: async () =>
      editing ? api.put(`/brands/${editing._id}`, form) : api.post('/brands', form),
    onSuccess: () => {
      toast.success(editing ? 'Brand updated' : 'Brand created');
      setModalOpen(false);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['brands'] });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Could not save brand'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => api.delete(`/brands/${id}`),
    onSuccess: () => {
      toast.success('Brand deleted');
      queryClient.invalidateQueries({ queryKey: ['brands'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="h-6 w-6 text-indigo-600" /> Official Brands
          </h1>
          <p className="text-sm text-slate-500">Manage partner electronics brands displayed on the storefront</p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setForm({ name: '', description: '', logoUrl: '', isFeatured: true });
            setModalOpen(true);
          }}
          className="gap-1.5"
        >
          <Plus className="h-4 w-4" /> Add Brand
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {isLoading
          ? [1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))
          : brands.map((b) => (
              <Card key={b._id} className="p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-slate-900 dark:text-white text-base">{b.name}</h3>
                    {b.isFeatured && <Badge variant="info">Featured</Badge>}
                  </div>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                    {b.description || `Official ${b.name} electronics distributor`}
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditing(b);
                      setForm({
                        name: b.name,
                        description: b.description || '',
                        logoUrl: b.logoUrl || '',
                        isFeatured: Boolean(b.isFeatured),
                      });
                      setModalOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-rose-600"
                    onClick={() => deleteMutation.mutate(b._id)}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Brand' : 'Create Brand'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Brand Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={form.isFeatured}
              onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
            />
            Feature on Storefront Homepage
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              Save Brand
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 5. ADMIN COUPONS PAGE (/admin/coupons)
// ============================================================================
export function AdminCouponsPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    code: '',
    description: '',
    discountType: 'PERCENTAGE',
    discountValue: '10',
    minOrderRupees: '5000',
    maxDiscountRupees: '3000',
    usageLimit: '500',
  });

  const { data: coupons = [], isLoading } = useQuery({
    queryKey: ['coupons'],
    queryFn: async () => (await api.get('/coupons')).data.data,
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post('/coupons', {
        code: form.code.toUpperCase(),
        description: form.description,
        discountType: form.discountType,
        discountValue:
          form.discountType === 'FLAT'
            ? Math.round(Number(form.discountValue) * 100)
            : Number(form.discountValue),
        minOrderPaise: Math.round(Number(form.minOrderRupees || 0) * 100),
        maxDiscountPaise: Math.round(Number(form.maxDiscountRupees || 0) * 100),
        usageLimit: Number(form.usageLimit || 100),
        expiresAt: new Date(Date.now() + 90 * 86400000).toISOString(),
      }),
    onSuccess: () => {
      toast.success('Promotional coupon created');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['coupons'] });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to create coupon'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => api.delete(`/coupons/${id}`),
    onSuccess: () => {
      toast.success('Coupon removed');
      queryClient.invalidateQueries({ queryKey: ['coupons'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Ticket className="h-6 w-6 text-indigo-600" /> Promotional Coupons
          </h1>
          <p className="text-sm text-slate-500">Manage discount codes for customer checkout</p>
        </div>
        <Button onClick={() => setModalOpen(true)} className="gap-1.5">
          <Plus className="h-4 w-4" /> Create Coupon
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {isLoading
          ? [1, 2, 3].map((i) => (
              <div key={i} className="h-36 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))
          : coupons.map((c) => (
              <Card key={c._id} className="p-5 flex flex-col justify-between border-dashed border-2">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-base font-extrabold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-3 py-1 rounded-lg">
                      {c.code}
                    </span>
                    <Badge variant={c.isActive ? 'success' : 'default'}>
                      {c.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-3">
                    {c.description}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Min Order: {formatPaiseToINR(c.minOrderPaise || 0)} • Used: {c.usedCount || 0}/
                    {c.usageLimit || '∞'}
                  </p>
                </div>
                <div className="flex justify-end mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-rose-600"
                    onClick={() => deleteMutation.mutate(c._id)}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Storefront Coupon">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Coupon Code *</label>
              <input
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="FESTIVE15"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Discount Type</label>
              <select
                value={form.discountType}
                onChange={(e) => setForm({ ...form, discountType: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              >
                <option value="PERCENTAGE">Percentage (%)</option>
                <option value="FLAT">Flat Amount (₹)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Description *</label>
            <input
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="15% instant discount on electronics orders"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Discount Value ({form.discountType === 'PERCENTAGE' ? '%' : '₹'})
              </label>
              <input
                type="number"
                required
                value={form.discountValue}
                onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Minimum Order (₹)
              </label>
              <input
                type="number"
                value={form.minOrderRupees}
                onChange={(e) => setForm({ ...form, minOrderRupees: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              Save Coupon
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 6. ADMIN BANNERS CMS PAGE (/admin/banners)
// ============================================================================
export function AdminBannersPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    subtitle: '',
    badgeText: 'MEGA ELECTRONICS EVENT',
    imageUrl:
      'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=1400&q=80',
    ctaText: 'Shop Now',
    ctaLink: '/products',
    position: 'HERO',
  });

  const { data: banners = [], isLoading } = useQuery({
    queryKey: ['banners'],
    queryFn: async () => (await api.get('/banners')).data.data,
  });

  const createMutation = useMutation({
    mutationFn: async () => api.post('/banners', form),
    onSuccess: () => {
      toast.success('Homepage promotional banner published');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['banners'] });
      queryClient.invalidateQueries({ queryKey: ['storefront-homepage'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => api.delete(`/banners/${id}`),
    onSuccess: () => {
      toast.success('Banner removed');
      queryClient.invalidateQueries({ queryKey: ['banners'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ImageIcon className="h-6 w-6 text-indigo-600" /> Storefront Banners CMS
          </h1>
          <p className="text-sm text-slate-500">Manage hero carousel and promotional banners on the homepage</p>
        </div>
        <Button onClick={() => setModalOpen(true)} className="gap-1.5">
          <Plus className="h-4 w-4" /> Add Banner
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {isLoading
          ? [1, 2].map((i) => (
              <div key={i} className="h-48 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))
          : banners.map((b) => (
              <Card key={b._id} className="overflow-hidden flex flex-col justify-between">
                <div className="relative h-44 bg-slate-900">
                  {b.imageUrl && (
                    <img
                      src={b.imageUrl}
                      alt={b.title}
                      className="h-full w-full object-cover opacity-55"
                    />
                  )}
                  <div className="absolute inset-0 p-5 flex flex-col justify-end text-white bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-300">
                      {b.badgeText || b.position}
                    </span>
                    <h3 className="text-lg font-extrabold mt-0.5">{b.title}</h3>
                    <p className="text-xs text-slate-300 line-clamp-1">{b.subtitle}</p>
                  </div>
                </div>
                <div className="p-4 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    CTA: <strong>{b.ctaText}</strong> → <code>{b.ctaLink}</code>
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-rose-600"
                    onClick={() => deleteMutation.mutate(b._id)}
                  >
                    Delete
                  </Button>
                </div>
              </Card>
            ))}
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Storefront Banner">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Headline *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Next-Gen AI Laptops & Creator Workstations"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Subtitle</label>
            <input
              value={form.subtitle}
              onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
              placeholder="Up to ₹25,000 instant savings + No-Cost EMI"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Image URL *</label>
            <input
              required
              value={form.imageUrl}
              onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">CTA Text</label>
              <input
                value={form.ctaText}
                onChange={(e) => setForm({ ...form, ctaText: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Target Link</label>
              <input
                value={form.ctaLink}
                onChange={(e) => setForm({ ...form, ctaLink: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              Publish Banner
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 7. ADMIN REVIEWS MODERATION PAGE (/admin/reviews)
// ============================================================================
export function AdminReviewsPage() {
  const queryClient = useQueryClient();

  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ['admin-reviews'],
    queryFn: async () => (await api.get('/reviews')).data.data,
  });

  const moderateMutation = useMutation({
    mutationFn: async ({ id, isApproved }) => api.patch(`/reviews/${id}`, { isApproved }),
    onSuccess: () => {
      toast.success('Review visibility updated');
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => api.delete(`/reviews/${id}`),
    onSuccess: () => {
      toast.success('Review deleted');
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Star className="h-6 w-6 text-amber-500" /> Customer Reviews Moderation
        </h1>
        <p className="text-sm text-slate-500">
          Verify and moderate product reviews submitted by verified buyers ({reviews.length} reviews)
        </p>
      </div>

      {/* Reviews List (Mobile Card Stack < md & Desktop Table md+) */}
      <Card className="overflow-hidden">
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {isLoading ? (
            [1, 2].map((i) => (
              <div key={i} className="p-4">
                <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              </div>
            ))
          ) : reviews.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No customer reviews submitted yet.</div>
          ) : (
            reviews.map((r) => (
              <div key={r._id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white text-sm">
                      {r.product?.name || 'Product'}
                    </p>
                    <p className="text-slate-500">
                      {r.user?.name || r.userName || 'Customer'} • {formatDate(r.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-md font-bold">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    <span>{r.rating}</span>
                  </div>
                </div>
                {r.title && <p className="font-bold text-slate-800 dark:text-slate-200">{r.title}</p>}
                <p className="text-slate-600 dark:text-slate-400">{r.comment}</p>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Badge variant={r.isApproved !== false ? 'success' : 'warning'}>
                    {r.isApproved !== false ? 'Approved' : 'Hidden'}
                  </Badge>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        moderateMutation.mutate({
                          id: r._id,
                          isApproved: r.isApproved === false,
                        })
                      }
                    >
                      {r.isApproved === false ? 'Approve' : 'Hide'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-rose-600"
                      onClick={() => deleteMutation.mutate(r._id)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Product</th>
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Rating</th>
                <th className="py-3.5 px-4">Feedback</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {isLoading ? (
                [1, 2, 3].map((i) => (
                  <tr key={i}>
                    <td colSpan={6} className="p-4">
                      <div className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : reviews.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    No customer reviews submitted yet.
                  </td>
                </tr>
              ) : (
                reviews.map((r) => (
                  <tr key={r._id}>
                    <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                      {r.product?.name || 'Product'}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium">{r.user?.name || 'Customer'}</p>
                      <p className="text-xs text-slate-400">{formatDate(r.createdAt)}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1">
                        <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                        <span className="font-bold">{r.rating}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-md">
                      {r.title && <p className="font-bold text-xs">{r.title}</p>}
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {r.comment}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={r.isApproved !== false ? 'success' : 'warning'}>
                        {r.isApproved !== false ? 'Approved' : 'Hidden'}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            moderateMutation.mutate({
                              id: r._id,
                              isApproved: r.isApproved === false,
                            })
                          }
                        >
                          {r.isApproved === false ? 'Approve' : 'Hide'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-rose-600"
                          onClick={() => deleteMutation.mutate(r._id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
