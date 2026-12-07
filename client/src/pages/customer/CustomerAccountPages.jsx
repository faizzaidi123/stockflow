import React, { useState } from 'react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Package,
  MapPin,
  Star,
  Settings,
  ChevronRight,
  Download,
  RotateCcw,
  XCircle,
  CheckCircle2,
  Clock,
  Truck,
  Box,
  ShieldCheck,
  Plus,
  Trash2,
  Edit,
  Eye,
  ShoppingBag,
  User as UserIcon,
  Lock,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import api from '../../api/axios';
import { formatPaiseToINR, formatDate, formatDateTime, cn } from '../../utils/formatters';
import { setUser } from '../../store';
import { Button, Badge, Card, Modal } from '../../components/ui/primitives';

const ACCOUNT_TABS = [
  { label: 'Overview', path: '/account', icon: UserIcon },
  { label: 'My Orders', path: '/account/orders', icon: Package },
  { label: 'Saved Addresses', path: '/account/addresses', icon: MapPin },
  { label: 'My Reviews', path: '/account/reviews', icon: Star },
  { label: 'Profile & Security', path: '/account/settings', icon: Settings },
];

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

const ORDER_TIMELINE_STEPS = [
  { key: 'Placed', label: 'Order Placed', icon: ShoppingBag },
  { key: 'Confirmed', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'Packed', label: 'Packed', icon: Box },
  { key: 'Shipped', label: 'Shipped', icon: Truck },
  { key: 'Out for Delivery', label: 'Out for Delivery', icon: Truck },
  { key: 'Delivered', label: 'Delivered', icon: ShieldCheck },
];

function getStepIndexFromStatus(status) {
  switch (status) {
    case 'Pending Payment':
      return 0;
    case 'Confirmed':
    case 'Processing':
      return 1;
    case 'Packed':
      return 2;
    case 'Shipped':
      return 3;
    case 'Out for Delivery':
      return 4;
    case 'Delivered':
      return 5;
    default:
      return -1;
  }
}

function AccountSidebar() {
  const location = useLocation();
  const { user } = useSelector((s) => s.auth);

  return (
    <aside className="w-full lg:w-64 shrink-0">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
        <div className="flex items-center gap-3 pb-3 lg:pb-4 mb-3 lg:mb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-indigo-600 text-white font-bold text-base sm:text-lg shadow-sm shrink-0">
            {user?.name?.charAt(0)?.toUpperCase() || 'C'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-slate-900 dark:text-white truncate text-sm sm:text-base">{user?.name}</p>
            <p className="text-xs text-slate-500 truncate">{user?.email}</p>
            <span className="inline-block mt-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
              {user?.role} Account
            </span>
          </div>
        </div>

        {/* Mobile/Tablet Horizontal Scrollable Pills (< lg) + Desktop Vertical List (lg+) */}
        <nav className="flex lg:flex-col gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
          {ACCOUNT_TABS.map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.path === '/account'
                ? location.pathname === '/account'
                : location.pathname.startsWith(tab.path);
            return (
              <Link
                key={tab.path}
                to={tab.path}
                className={cn(
                  'flex items-center justify-between rounded-xl px-3 sm:px-3.5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0',
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 bg-slate-50 lg:bg-transparent dark:bg-slate-800/60 lg:dark:bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
                )}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" />
                  {tab.label}
                </span>
                <ChevronRight className="hidden lg:inline-block h-4 w-4 opacity-60" />
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}

// ============================================================================
// 1. CUSTOMER ACCOUNT OVERVIEW (/account)
// ============================================================================
export function CustomerAccountOverviewPage() {
  const { user } = useSelector((s) => s.auth);

  const { data: ordersData, isLoading: ordersLoading } = useQuery({
    queryKey: ['my-orders-summary'],
    queryFn: async () => (await api.get('/orders/my?limit=5')).data,
  });

  const { data: addresses = [] } = useQuery({
    queryKey: ['my-addresses'],
    queryFn: async () => (await api.get('/addresses')).data.data,
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ['my-reviews'],
    queryFn: async () => (await api.get('/reviews/my')).data.data,
  });

  const orders = Array.isArray(ordersData?.data) ? ordersData.data : ordersData?.data?.orders || [];
  const totalOrders = ordersData?.pagination?.total || orders.length;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        <AccountSidebar />

        <div className="flex-1 space-y-6">
          <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-lg">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 px-3 py-1 text-xs font-semibold text-indigo-300">
              <ShieldCheck className="h-3.5 w-3.5" /> StockFlow Verified Member
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold">
              Welcome back, {user?.name}!
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Track your electronics deliveries, download GST tax invoices, and manage your saved addresses.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Link
                to="/account/orders"
                className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 p-4 transition-colors"
              >
                <p className="text-xs text-slate-300 uppercase font-semibold">Total Orders</p>
                <p className="mt-1 text-2xl font-extrabold">{totalOrders}</p>
              </Link>
              <Link
                to="/account/addresses"
                className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 p-4 transition-colors"
              >
                <p className="text-xs text-slate-300 uppercase font-semibold">Saved Addresses</p>
                <p className="mt-1 text-2xl font-extrabold">{addresses.length}</p>
              </Link>
              <Link
                to="/account/reviews"
                className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 p-4 transition-colors"
              >
                <p className="text-xs text-slate-300 uppercase font-semibold">Product Reviews</p>
                <p className="mt-1 text-2xl font-extrabold">{reviews.length}</p>
              </Link>
            </div>
          </div>

          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Recent Orders</h2>
                <p className="text-xs text-slate-500">Real-time shipment and invoice status</p>
              </div>
              <Link
                to="/account/orders"
                className="text-sm font-semibold text-indigo-600 hover:text-indigo-500"
              >
                View All Orders →
              </Link>
            </div>

            {ordersLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                ))}
              </div>
            ) : orders.length === 0 ? (
              <div className="text-center py-10">
                <Package className="h-10 w-10 mx-auto text-slate-400 mb-2" />
                <p className="font-semibold text-slate-700 dark:text-slate-300">No orders placed yet</p>
                <p className="text-xs text-slate-500 mt-1">Explore our flagship electronics catalog to place your first order.</p>
                <Link to="/products" className="inline-block mt-4">
                  <Button size="sm">Start Shopping</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((order) => (
                  <div
                    key={order._id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4 hover:border-indigo-300 dark:hover:border-indigo-800 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-mono text-sm font-bold text-indigo-600 dark:text-indigo-400">
                          {order.orderNumber}
                        </span>
                        <Badge variant={STATUS_BADGE_MAP[order.orderStatus] || 'default'}>
                          {order.orderStatus}
                        </Badge>
                        <span className="text-xs text-slate-400">• {formatDate(order.createdAt)}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                        {order.items?.map((i) => `${i.productName} (×${i.quantity})`).join(', ')}
                      </p>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {formatPaiseToINR(order.grandTotalPaise)}
                        </p>
                        <p className="text-[11px] text-slate-500">{order.paymentMethod}</p>
                      </div>
                      <Link to={`/account/orders/${order._id}`}>
                        <Button variant="outline" size="sm">
                          Track / Details
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. CUSTOMER ORDERS LIST PAGE (/account/orders)
// ============================================================================
export function CustomerOrdersPage() {
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['my-orders', statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      return (await api.get(`/orders/my?${params.toString()}`)).data;
    },
  });

  const orders = Array.isArray(data?.data) ? data.data : data?.data?.orders || [];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        <AccountSidebar />

        <div className="flex-1 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">My Orders</h1>
              <p className="text-sm text-slate-500">
                Track shipments, download GST invoices, or initiate returns
              </p>
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-medium"
            >
              <option value="">All Order Statuses</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Packed">Packed</option>
              <option value="Shipped">Shipped</option>
              <option value="Out for Delivery">Out for Delivery</option>
              <option value="Delivered">Delivered</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Returned">Returned</option>
            </select>
          </div>

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <Card className="p-12 text-center">
              <Package className="h-12 w-12 mx-auto text-slate-400 mb-3" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">No matching orders found</h3>
              <p className="text-sm text-slate-500 mt-1">
                Try changing the status filter or browse our store to place a new order.
              </p>
              <Link to="/products" className="inline-block mt-4">
                <Button>Explore Electronics</Button>
              </Link>
            </Card>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <Card key={order._id} className="p-5 hover:shadow-md transition-shadow">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="font-mono text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                        {order.orderNumber}
                      </span>
                      <Badge variant={STATUS_BADGE_MAP[order.orderStatus] || 'default'}>
                        {order.orderStatus}
                      </Badge>
                      <Badge variant={order.paymentStatus === 'Paid' ? 'success' : 'warning'}>
                        {order.paymentMethod} • {order.paymentStatus}
                      </Badge>
                    </div>
                    <div className="text-xs text-slate-500">
                      Placed on <span className="font-semibold text-slate-700 dark:text-slate-300">{formatDateTime(order.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      {order.items?.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-3">
                          {item.thumbnailUrl ? (
                            <img
                              src={item.thumbnailUrl}
                              alt={item.productName}
                              className="h-12 w-12 rounded-lg object-cover border border-slate-200 dark:border-slate-800 bg-slate-50"
                            />
                          ) : (
                            <div className="h-12 w-12 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                              <Package className="h-5 w-5 text-slate-400" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {item.productName}
                            </p>
                            <p className="text-xs text-slate-500">
                              SKU: {item.sku} • Qty: {item.quantity} × {formatPaiseToINR(item.unitPricePaise)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800">
                      <div className="text-left md:text-right">
                        <p className="text-xs text-slate-500">Grand Total</p>
                        <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                          {formatPaiseToINR(order.grandTotalPaise)}
                        </p>
                      </div>
                      <Link to={`/account/orders/${order._id}`}>
                        <Button size="sm" className="gap-1.5">
                          <Eye className="h-4 w-4" /> Track & Manage
                        </Button>
                      </Link>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. CUSTOMER ORDER DETAIL & TRACKING TIMELINE (/account/orders/:id)
// ============================================================================
export function CustomerOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');

  const { data: order, isLoading } = useQuery({
    queryKey: ['order-detail', id],
    queryFn: async () => (await api.get(`/orders/${id}`)).data.data,
  });

  const cancelMutation = useMutation({
    mutationFn: async () =>
      api.post(`/orders/${id}/cancel`, { reason: cancelReason || 'Customer requested cancellation' }),
    onSuccess: () => {
      toast.success('Order cancelled and inventory restored');
      setCancelModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['order-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Could not cancel order'),
  });

  const returnMutation = useMutation({
    mutationFn: async () =>
      api.post(`/orders/${id}/return`, { reason: returnReason || 'Defective or unsatisfactory item' }),
    onSuccess: () => {
      toast.success('Return request submitted');
      setReturnModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['order-detail', id] });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Could not submit return request'),
  });

  const handleDownloadInvoice = async () => {
    const invoiceId = order?.invoice?._id || order?.invoice;
    if (!invoiceId) {
      toast.error('Invoice not available for this order');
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
      toast.success('Downloaded GST Tax Invoice PDF');
    } catch (err) {
      toast.error('Failed to download PDF invoice');
    }
  };

  const handleReorder = async () => {
    if (!order?.items?.length) return;
    try {
      for (const item of order.items) {
        const productId = item.product?._id || item.product;
        await api.post('/cart/items', { productId, quantity: item.quantity });
      }
      queryClient.invalidateQueries({ queryKey: ['customer-cart'] });
      toast.success('Items added to your cart');
      navigate('/cart');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Some items could not be reordered');
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 space-y-4">
        <div className="h-40 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        <div className="h-64 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h2 className="text-xl font-bold">Order not found</h2>
        <Link to="/account/orders" className="inline-block mt-4">
          <Button>Back to My Orders</Button>
        </Link>
      </div>
    );
  }

  const currentStepIdx = getStepIndexFromStatus(order.orderStatus);
  const canCancel = ['Pending Payment', 'Confirmed', 'Processing', 'Packed'].includes(order.orderStatus);
  const canReturn = order.orderStatus === 'Delivered';

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        <AccountSidebar />

        <div className="flex-1 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Link
                to="/account/orders"
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white font-mono">
                    {order.orderNumber}
                  </h1>
                  <Badge variant={STATUS_BADGE_MAP[order.orderStatus] || 'default'}>
                    {order.orderStatus}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ordered on {formatDateTime(order.createdAt)} • Estimated Delivery:{' '}
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {formatDate(order.estimatedDeliveryDate)}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {order.invoice && (
                <Button variant="outline" size="sm" onClick={handleDownloadInvoice} className="gap-1.5">
                  <Download className="h-4 w-4" /> Download Invoice PDF
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={handleReorder} className="gap-1.5">
                <RefreshCw className="h-4 w-4" /> Reorder
              </Button>
              {canCancel && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setCancelModalOpen(true)}
                  className="gap-1.5"
                >
                  <XCircle className="h-4 w-4" /> Cancel Order
                </Button>
              )}
              {canReturn && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setReturnModalOpen(true)}
                  className="gap-1.5"
                >
                  <RotateCcw className="h-4 w-4" /> Request Return
                </Button>
              )}
            </div>
          </div>

          {/* Visual Order Tracking Timeline */}
          <Card className="p-6">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-6">
              Live Shipment Progress
            </h2>

            {['Cancelled', 'Returned', 'Return Requested', 'Refunded'].includes(order.orderStatus) ? (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 flex items-center gap-3">
                <XCircle className="h-6 w-6 text-rose-600 shrink-0" />
                <div>
                  <p className="font-bold text-rose-900 dark:text-rose-200">
                    Order Status: {order.orderStatus}
                  </p>
                  <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">
                    {order.cancellationReason || order.returnReason || 'This order is no longer active in transit.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-4">
                {ORDER_TIMELINE_STEPS.map((step, index) => {
                  const Icon = step.icon;
                  const completed = index <= currentStepIdx;
                  const isCurrent = index === currentStepIdx;
                  return (
                    <div
                      key={step.key}
                      className={cn(
                        'rounded-xl border p-3.5 text-center transition-all',
                        completed
                          ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-800 opacity-50',
                        isCurrent && 'ring-2 ring-indigo-600 shadow-sm'
                      )}
                    >
                      <div
                        className={cn(
                          'mx-auto flex h-9 w-9 items-center justify-center rounded-full mb-2',
                          completed
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <p className="text-xs font-bold">{step.label}</p>
                      <p className="text-[10px] mt-0.5">
                        {completed ? (isCurrent ? 'Current Stage' : 'Completed') : 'Pending'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Detailed Audit Trail */}
            {order.timeline?.length > 0 && (
              <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-bold uppercase text-slate-400 mb-3">Status History Log</p>
                <div className="space-y-2.5">
                  {order.timeline.map((event, idx) => (
                    <div key={idx} className="flex items-start gap-3 text-xs">
                      <Clock className="h-3.5 w-3.5 text-indigo-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{event.status}</span>
                        {event.note && <span className="text-slate-600 dark:text-slate-400"> — {event.note}</span>}
                        <span className="block text-[11px] text-slate-400">{formatDateTime(event.timestamp)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Items & Pricing Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 p-6">
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
                Ordered Items ({order.items?.length || 0})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {order.items?.map((item, idx) => (
                  <div key={idx} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.productName}
                          className="h-14 w-14 rounded-xl object-cover border border-slate-200 dark:border-slate-800"
                        />
                      ) : (
                        <div className="h-14 w-14 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                          <Package className="h-6 w-6 text-slate-400" />
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">{item.productName}</p>
                        <p className="text-xs text-slate-500">
                          SKU: {item.sku} • Qty: {item.quantity} × {formatPaiseToINR(item.unitPricePaise)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          GST ({item.taxRatePct}%): {formatPaiseToINR(item.taxAmountPaise)}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {formatPaiseToINR(item.lineTotalPaise)}
                    </p>
                  </div>
                ))}
              </div>
            </Card>

            <div className="space-y-6">
              <Card className="p-5">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Shipping Address
                </h3>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {order.shippingAddress?.fullName}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {order.shippingAddress?.line1}
                  {order.shippingAddress?.line2 ? `, ${order.shippingAddress.line2}` : ''}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {order.shippingAddress?.city}, {order.shippingAddress?.state} -{' '}
                  <span className="font-mono font-semibold">{order.shippingAddress?.postalCode}</span>
                </p>
                <p className="text-xs text-slate-500 mt-1.5">Phone: {order.shippingAddress?.phone}</p>
              </Card>

              <Card className="p-5 space-y-2.5">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Payment Breakdown
                </h3>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Subtotal (Excl. Tax)</span>
                  <span>{formatPaiseToINR(order.subtotalPaise)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>GST Included</span>
                  <span>{formatPaiseToINR(order.taxTotalPaise)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Delivery Charges</span>
                  <span>{order.shippingPaise === 0 ? 'FREE' : formatPaiseToINR(order.shippingPaise)}</span>
                </div>
                {order.discountPaise > 0 && (
                  <div className="flex justify-between text-xs text-emerald-600 font-semibold">
                    <span>Coupon Discount ({order.couponCode})</span>
                    <span>-{formatPaiseToINR(order.discountPaise)}</span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex justify-between text-base font-extrabold text-slate-900 dark:text-white">
                  <span>Grand Total</span>
                  <span>{formatPaiseToINR(order.grandTotalPaise)}</span>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </div>

      {/* Cancel Order Modal */}
      <Modal
        isOpen={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancel Order & Restore Stock"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Are you sure you want to cancel order <span className="font-mono font-bold">{order.orderNumber}</span>? Reserved or deducted inventory will be restored immediately.
          </p>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              Cancellation Reason
            </label>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Ordered by mistake, found better price, changing delivery address..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelModalOpen(false)}>
              Keep Order
            </Button>
            <Button
              variant="danger"
              onClick={() => cancelMutation.mutate()}
              disabled={cancelMutation.isPending}
            >
              {cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancellation'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Request Return Modal */}
      <Modal
        isOpen={returnModalOpen}
        onClose={() => setReturnModalOpen(false)}
        title="Request 7-Day Replacement / Return"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Describe the issue with your delivered product from order{' '}
            <span className="font-mono font-bold">{order.orderNumber}</span>.
          </p>
          <div>
            <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
              Reason for Return
            </label>
            <textarea
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Defective unit, physical damage, or missing accessories..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReturnModalOpen(false)}>
              Close
            </Button>
            <Button onClick={() => returnMutation.mutate()} disabled={returnMutation.isPending}>
              {returnMutation.isPending ? 'Submitting...' : 'Submit Return Request'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ============================================================================
// 4. SAVED ADDRESSES PAGE (/account/addresses)
// ============================================================================
export function CustomerAddressesPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    label: 'Home',
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    landmark: '',
    city: '',
    state: '',
    postalCode: '',
    isDefault: false,
  });

  const { data: addresses = [], isLoading } = useQuery({
    queryKey: ['my-addresses'],
    queryFn: async () => (await api.get('/addresses')).data.data,
  });

  const saveMutation = useMutation({
    mutationFn: async (payload) =>
      editingId ? api.put(`/addresses/${editingId}`, payload) : api.post('/addresses', payload),
    onSuccess: () => {
      toast.success(editingId ? 'Address updated' : 'New address saved');
      setModalOpen(false);
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: ['my-addresses'] });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to save address'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => api.delete(`/addresses/${id}`),
    onSuccess: () => {
      toast.success('Address removed');
      queryClient.invalidateQueries({ queryKey: ['my-addresses'] });
    },
  });

  const openAdd = () => {
    setEditingId(null);
    setForm({
      label: 'Home',
      fullName: '',
      phone: '',
      line1: '',
      line2: '',
      landmark: '',
      city: '',
      state: '',
      postalCode: '',
      isDefault: addresses.length === 0,
    });
    setModalOpen(true);
  };

  const openEdit = (addr) => {
    setEditingId(addr._id);
    setForm({
      label: addr.label || 'Home',
      fullName: addr.fullName || '',
      phone: addr.phone || '',
      line1: addr.line1 || '',
      line2: addr.line2 || '',
      landmark: addr.landmark || '',
      city: addr.city || '',
      state: addr.state || '',
      postalCode: addr.postalCode || '',
      isDefault: Boolean(addr.isDefault),
    });
    setModalOpen(true);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        <AccountSidebar />

        <div className="flex-1 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Saved Addresses</h1>
              <p className="text-sm text-slate-500">Manage your delivery locations for fast checkout</p>
            </div>
            <Button onClick={openAdd} className="gap-1.5">
              <Plus className="h-4 w-4" /> Add New Address
            </Button>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((n) => (
                <div key={n} className="h-40 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : addresses.length === 0 ? (
            <Card className="p-12 text-center">
              <MapPin className="h-10 w-10 mx-auto text-slate-400 mb-2" />
              <p className="font-bold text-slate-800 dark:text-slate-200">No saved addresses yet</p>
              <Button onClick={openAdd} size="sm" className="mt-4">
                Add Delivery Address
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {addresses.map((addr) => (
                <Card key={addr._id} className="p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                        {addr.label}
                      </span>
                      {addr.isDefault && <Badge variant="success">Default</Badge>}
                    </div>
                    <p className="font-bold text-slate-900 dark:text-white">{addr.fullName}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ''}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {addr.city}, {addr.state} - <span className="font-mono font-bold">{addr.postalCode}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-2">Phone: {addr.phone}</p>
                  </div>

                  <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <Button variant="outline" size="sm" onClick={() => openEdit(addr)} className="gap-1">
                      <Edit className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteMutation.mutate(addr._id)}
                      className="text-rose-600 hover:bg-rose-50 gap-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Delivery Address' : 'Add Delivery Address'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate(form);
          }}
          className="space-y-3.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Label</label>
              <select
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="Home">Home</option>
                <option value="Work">Work</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-500 mb-1">Full Name *</label>
              <input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Phone Number *</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">PIN Code *</label>
              <input
                required
                value={form.postalCode}
                onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">Address Line 1 *</label>
            <input
              required
              value={form.line1}
              onChange={(e) => setForm({ ...form, line1: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">City *</label>
              <input
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">State *</label>
              <input
                required
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
            />
            Set as default shipping address
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save Address'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ============================================================================
// 5. CUSTOMER REVIEWS PAGE (/account/reviews)
// ============================================================================
export function CustomerReviewsPage() {
  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ['my-reviews'],
    queryFn: async () => (await api.get('/reviews/my')).data.data,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        <AccountSidebar />

        <div className="flex-1 space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">My Product Reviews</h1>
            <p className="text-sm text-slate-500">Reviews you have submitted on verified purchases</p>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-28 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : reviews.length === 0 ? (
            <Card className="p-12 text-center">
              <Star className="h-10 w-10 mx-auto text-amber-400 mb-2" />
              <p className="font-bold text-slate-800 dark:text-slate-200">No reviews written yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Once your order is delivered, visit the product page to share your feedback.
              </p>
            </Card>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => (
                <Card key={rev._id} className="p-5">
                  <div className="flex items-center justify-between gap-4">
                    <Link
                      to={`/products/${rev.product?.slug || rev.product?._id}`}
                      className="font-bold text-indigo-600 hover:underline text-sm"
                    >
                      {rev.product?.name || 'Electronics Product'}
                    </Link>
                    <span className="text-xs text-slate-400">{formatDate(rev.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-1 mt-1.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={cn(
                          'h-4 w-4',
                          s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                        )}
                      />
                    ))}
                    {rev.isVerifiedPurchase && (
                      <Badge variant="success" className="ml-2">
                        Verified Purchase
                      </Badge>
                    )}
                  </div>
                  {rev.title && <p className="font-bold text-sm mt-2">{rev.title}</p>}
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{rev.comment}</p>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 6. CUSTOMER SETTINGS & SECURITY PAGE (/account/settings)
// ============================================================================
export function CustomerSettingsPage() {
  const { user } = useSelector((s) => s.auth);
  const dispatch = useDispatch();

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
  });

  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
  });

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      const res = await api.put('/auth/profile', profileForm);
      dispatch(setUser(res.data.data));
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile');
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    try {
      await api.put('/auth/change-password', pwForm);
      setPwForm({ currentPassword: '', newPassword: '' });
      toast.success('Password updated successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Password change failed');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        <AccountSidebar />

        <div className="flex-1 space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Profile & Security</h1>
            <p className="text-sm text-slate-500">Update your personal contact details and password</p>
          </div>

          <Card className="p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-indigo-600" /> Personal Details
            </h2>
            <form onSubmit={handleProfileSave} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Full Name</label>
                <input
                  required
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Email Address</label>
                <input
                  disabled
                  value={user?.email || ''}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60 px-3.5 py-2 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Phone Number</label>
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
                />
              </div>
              <Button type="submit">Save Profile Changes</Button>
            </form>
          </Card>

          <Card className="p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Lock className="h-4 w-4 text-indigo-600" /> Change Password
            </h2>
            <form onSubmit={handlePasswordChange} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  New Password (min 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
                />
              </div>
              <Button type="submit" variant="secondary">
                Update Password
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
