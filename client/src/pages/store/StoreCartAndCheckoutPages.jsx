import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  Heart,
  Ticket,
  ArrowRight,
  ShieldCheck,
  MapPin,
  CreditCard,
  CheckCircle2,
  Truck,
  Bookmark,
  Loader2,
  Lock,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import {
  updateGuestCartItem,
  removeGuestCartItem,
  toggleGuestWishlist,
  addGuestCartItem,
} from '../../store';
import StoreProductCard from '../../components/storefront/StoreProductCard';
import { ModalDialog, EmptyState } from '../../components/common';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { INDIAN_STATES } from '../../constants/navigation';

// ==========================================
// 1. SHOPPING CART PAGE (/cart)
// ==========================================
export function StoreCartPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();

  const { isAuthenticated } = useSelector((state) => state.auth);
  const { guestItems } = useSelector((state) => state.storeCart);
  const [couponInput, setCouponInput] = useState('');

  const { data: cartData, isLoading } = useQuery({
    queryKey: ['customer-cart'],
    queryFn: async () => {
      const res = await api.get('/cart');
      return res.data.data;
    },
    enabled: isAuthenticated,
  });

  const updateItemMutation = useMutation({
    mutationFn: ({ productId, quantity, savedForLater }) =>
      api.post('/cart/items', { productId, quantity, savedForLater }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['customer-cart'] }),
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to update quantity'),
  });

  const removeItemMutation = useMutation({
    mutationFn: (productId) => api.delete(`/cart/items/${productId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-cart'] });
      toast.success('Removed from cart');
    },
  });

  const moveToWishlistMutation = useMutation({
    mutationFn: async (product) => {
      if (!isAuthenticated) {
        dispatch(toggleGuestWishlist(product));
        dispatch(removeGuestCartItem(product._id));
        return;
      }
      await api.post('/wishlist/toggle', { productId: product._id });
      await api.delete(`/cart/items/${product._id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-cart'] });
      queryClient.invalidateQueries({ queryKey: ['customer-wishlist'] });
      toast.success('Moved to wishlist');
    },
  });

  const applyCouponMutation = useMutation({
    mutationFn: (code) => api.post('/cart/coupon', { code }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['customer-cart'] });
      toast.success(res.data.message);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Invalid coupon'),
  });

  // Resolve active items & summary for either Authenticated or Guest cart
  const activeItems = isAuthenticated
    ? cartData?.items || []
    : guestItems
        .filter((i) => !i.savedForLater && i.product)
        .map((i) => ({
          ...i,
          lineTotal: (i.product.sellingPrice || 0) * i.quantity,
          availableStock: i.product.availableStock || 10,
        }));

  const savedItems = isAuthenticated
    ? cartData?.savedForLaterItems || []
    : guestItems.filter((i) => i.savedForLater && i.product);

  const guestSubtotal = activeItems.reduce((a, b) => a + b.lineTotal, 0);
  const guestMrpTotal = activeItems.reduce(
    (a, b) => a + (b.product.mrp || b.product.sellingPrice) * b.quantity,
    0
  );
  const guestShipping = guestSubtotal > 0 && guestSubtotal < 999 ? 99 : 0;

  const summary = isAuthenticated
    ? cartData?.summary || {
        totalItemsCount: 0,
        mrpTotal: 0,
        productDiscount: 0,
        subtotal: 0,
        couponDiscount: 0,
        includedGstEstimate: 0,
        shippingCharges: 0,
        finalPayable: 0,
      }
    : {
        totalItemsCount: activeItems.reduce((a, b) => a + b.quantity, 0),
        mrpTotal: guestMrpTotal,
        productDiscount: Math.max(0, guestMrpTotal - guestSubtotal),
        subtotal: guestSubtotal,
        couponDiscount: 0,
        includedGstEstimate: Math.round((guestSubtotal * 18) / 118),
        shippingCharges: guestShipping,
        finalPayable: guestSubtotal + guestShipping,
      };

  const handleQtyChange = (item, nextQty) => {
    if (nextQty <= 0) {
      if (isAuthenticated) removeItemMutation.mutate(item.product._id);
      else dispatch(removeGuestCartItem(item.product._id));
      return;
    }
    if (isAuthenticated) {
      updateItemMutation.mutate({
        productId: item.product._id,
        quantity: nextQty,
        savedForLater: item.savedForLater,
      });
    } else {
      dispatch(updateGuestCartItem({ productId: item.product._id, quantity: nextQty }));
    }
  };

  const handleSaveForLater = (item, saveFlag) => {
    if (isAuthenticated) {
      updateItemMutation.mutate({
        productId: item.product._id,
        quantity: item.quantity,
        savedForLater: saveFlag,
      });
    } else {
      dispatch(updateGuestCartItem({ productId: item.product._id, savedForLater: saveFlag }));
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Shopping Cart ({summary.totalItemsCount || 0} items)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Items in your cart do not permanently deduct inventory until checkout is completed.
          </p>
        </div>
        <Link to="/products" className="text-xs font-bold text-blue-600 hover:underline">
          ← Continue Shopping
        </Link>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-400">Loading your shopping cart...</div>
      ) : activeItems.length === 0 && savedItems.length === 0 ? (
        <div className="mt-8 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
          <EmptyState
            title="Your shopping cart is empty"
            description="Explore our 60+ flagship laptops, smartphones, headphones, and gaming accessories."
            action={
              <Link
                to="/products"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold"
              >
                <ShoppingCart className="w-4 h-4" />
                Start Shopping
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Cart Items List (8 Cols) */}
          <div className="lg:col-span-8 space-y-6">
            {activeItems.length > 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-xs">
                {activeItems.map((item) => {
                  const prod = item.product;
                  return (
                    <div key={prod._id} className="p-5 flex flex-col sm:flex-row gap-4">
                      <Link
                        to={`/products/${prod.slug || prod._id}`}
                        className="w-24 h-24 rounded-2xl bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0"
                      >
                        <img
                          src={prod.thumbnailUrl || prod.imageUrl}
                          alt={prod.name}
                          className="w-full h-full object-cover"
                        />
                      </Link>

                      <div className="flex-1 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-[11px] font-bold uppercase text-blue-600">{prod.brand}</span>
                            <Link
                              to={`/products/${prod.slug || prod._id}`}
                              className="text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 block mt-0.5"
                            >
                              {prod.name}
                            </Link>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              SKU: {prod.sku} • GST {prod.taxRate || 18}% Included
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-base font-extrabold font-mono text-slate-900 dark:text-white block">
                              {formatCurrency(prod.sellingPrice * item.quantity)}
                            </span>
                            {prod.mrp > prod.sellingPrice && (
                              <span className="text-xs font-mono text-slate-400 line-through">
                                {formatCurrency(prod.mrp * item.quantity)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                            <button
                              type="button"
                              onClick={() => handleQtyChange(item, item.quantity - 1)}
                              className="p-1.5 text-slate-600 dark:text-slate-300"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-3 font-mono font-bold">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => handleQtyChange(item, item.quantity + 1)}
                              className="p-1.5 text-slate-600 dark:text-slate-300"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleSaveForLater(item, true)}
                              className="text-slate-500 hover:text-blue-600 font-semibold flex items-center gap-1"
                            >
                              <Bookmark className="w-3.5 h-3.5" /> Save for Later
                            </button>
                            <button
                              type="button"
                              onClick={() => moveToWishlistMutation.mutate(prod)}
                              className="text-slate-500 hover:text-rose-500 font-semibold flex items-center gap-1"
                            >
                              <Heart className="w-3.5 h-3.5" /> Move to Wishlist
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQtyChange(item, 0)}
                              className="text-rose-600 font-semibold flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Saved for Later Section */}
            {savedItems.length > 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Saved for Later ({savedItems.length})
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {savedItems.map((item) => (
                    <div key={item.product._id} className="py-3 flex items-center justify-between gap-4 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={item.product.thumbnailUrl || item.product.imageUrl}
                          alt={item.product.name}
                          className="w-12 h-12 rounded-xl object-cover"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white truncate">{item.product.name}</p>
                          <p className="font-mono font-bold text-blue-600">
                            {formatCurrency(item.product.sellingPrice)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveForLater(item, false)}
                        className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 font-bold shrink-0"
                      >
                        Move to Cart
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Price Breakdown & Coupon Application (4 Cols) */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 space-y-5 shadow-xs lg:sticky lg:top-28 text-xs">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Order Price Breakdown</h3>

            {/* Coupon Code Input */}
            {isAuthenticated ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  applyCouponMutation.mutate(couponInput);
                }}
                className="space-y-2"
              >
                <label className="block font-bold text-slate-600 dark:text-slate-400">
                  Have a Promo Coupon? (Try <span className="font-mono text-blue-600">TECH10</span> or{' '}
                  <span className="font-mono text-blue-600">WELCOME500</span>)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter coupon code"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono uppercase"
                  />
                  <button
                    type="submit"
                    disabled={applyCouponMutation.isPending}
                    className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white font-bold"
                  >
                    Apply
                  </button>
                </div>
                {cartData?.couponDetails && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-between">
                    <span className="font-bold flex items-center gap-1">
                      <Ticket className="w-3.5 h-3.5" /> {cartData.couponDetails.code} Applied!
                    </span>
                    <button
                      type="button"
                      onClick={() => applyCouponMutation.mutate('')}
                      className="text-rose-600 font-bold hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </form>
            ) : (
              <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                Sign in at checkout to apply discount coupons like <strong>TECH10</strong>.
              </div>
            )}

            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex justify-between text-slate-500">
                <span>Total MRP ({summary.totalItemsCount} items):</span>
                <span className="font-mono">{formatCurrency(summary.mrpTotal)}</span>
              </div>
              {summary.productDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Product Discount on MRP:</span>
                  <span className="font-mono">- {formatCurrency(summary.productDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-300 font-semibold">
                <span>Selling Subtotal:</span>
                <span className="font-mono">{formatCurrency(summary.subtotal)}</span>
              </div>
              {summary.couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 font-bold">
                  <span>Coupon Discount ({cartData?.couponCode}):</span>
                  <span className="font-mono">- {formatCurrency(summary.couponDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-500">
                <span>Estimated GST Included:</span>
                <span className="font-mono">{formatCurrency(summary.includedGstEstimate)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Shipping Charges:</span>
                <span className="font-mono font-semibold text-emerald-600">
                  {summary.shippingCharges === 0 ? 'FREE' : formatCurrency(summary.shippingCharges)}
                </span>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-base font-extrabold text-slate-900 dark:text-white">
                <span>Final Payable:</span>
                <span className="font-mono text-blue-600 dark:text-blue-400">
                  {formatCurrency(summary.finalPayable)}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={activeItems.length === 0}
              onClick={() => navigate(isAuthenticated ? '/checkout' : '/login?redirect=/checkout')}
              className="w-full py-3.5 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 transition-all"
            >
              <span>Proceed to Secure Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>100% Secure Checkout • GST Tax Invoice Included</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================
// 2. WISHLIST PAGE (/wishlist)
// ==========================================
export function StoreWishlistPage() {
  const { isAuthenticated } = useSelector((state) => state.auth);
  const { guestWishlist } = useSelector((state) => state.storeCart);

  const { data: wishlistRes, isLoading } = useQuery({
    queryKey: ['customer-wishlist'],
    queryFn: async () => {
      const res = await api.get('/wishlist');
      return res.data.data || [];
    },
    enabled: isAuthenticated,
  });

  const items = isAuthenticated ? wishlistRes || [] : guestWishlist;
  const wishlistIds = items.map((p) => String(p._id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center justify-between pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            My Saved Wishlist ({items.length})
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Save your favorite electronics and move them to your shopping cart anytime.
          </p>
        </div>
        <Link to="/products" className="text-xs font-bold text-blue-600 hover:underline">
          Explore More Electronics →
        </Link>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-xs text-slate-400">Loading your wishlist...</div>
      ) : items.length === 0 ? (
        <div className="mt-8 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
          <EmptyState
            title="Your wishlist is empty"
            description="Tap the heart icon on any product card to save it here for quick comparison."
            action={
              <Link to="/products" className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold">
                Browse Electronics
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((prod) => (
            <StoreProductCard key={prod._id} product={prod} wishlistIds={wishlistIds} />
          ))}
        </div>
      )}
    </div>
  );
}

// ==========================================
// 3. MULTI-STEP CHECKOUT PAGE (/checkout)
// ==========================================
export function StoreCheckoutPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useSelector((state) => state.auth);

  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('COD'); // 'COD' | 'RAZORPAY'
  const [razorpayModalOrder, setRazorpayModalOrder] = useState(null);

  const [newAddress, setNewAddress] = useState({
    fullName: user?.name || '',
    phone: user?.phone || '+91 98201 10001',
    email: user?.email || '',
    line1: '',
    landmark: '',
    city: 'Mumbai',
    state: 'Maharashtra',
    stateCode: '27',
    pincode: '400093',
    addressType: 'Home',
  });

  const { data: cartData, isLoading: cartLoading } = useQuery({
    queryKey: ['customer-cart'],
    queryFn: async () => {
      const res = await api.get('/cart');
      return res.data.data;
    },
  });

  const { data: addresses = [] } = useQuery({
    queryKey: ['customer-addresses'],
    queryFn: async () => {
      const res = await api.get('/addresses');
      return res.data.data || [];
    },
  });

  useEffect(() => {
    if (addresses.length > 0 && !selectedAddressId) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      setSelectedAddressId(def._id);
    } else if (addresses.length === 0) {
      setShowNewAddressForm(true);
    }
  }, [addresses, selectedAddressId]);

  const saveAddressMutation = useMutation({
    mutationFn: (payload) => api.post('/addresses', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['customer-addresses'] });
      setSelectedAddressId(res.data.data._id);
      setShowNewAddressForm(false);
      toast.success('Delivery address added');
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Could not save address'),
  });

  const placeOrderMutation = useMutation({
    mutationFn: async () => {
      const chosenAddr = addresses.find((a) => a._id === selectedAddressId);
      const deliveryAddress = chosenAddr || newAddress;

      if (!deliveryAddress.line1 || !deliveryAddress.city || !deliveryAddress.pincode) {
        throw new Error('Please select or enter a valid delivery address.');
      }

      const idempotencyKey = `CHK-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await api.post(
        '/orders',
        {
          deliveryAddress,
          paymentMethod,
          couponCode: cartData?.couponCode || '',
          idempotencyKey,
        },
        { headers: { 'X-Idempotency-Key': idempotencyKey } }
      );
      return res.data.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['customer-cart'] });
      queryClient.invalidateQueries({ queryKey: ['storefront-home'] });
      queryClient.invalidateQueries({ queryKey: ['storefront-products'] });
      queryClient.invalidateQueries({ queryKey: ['my-orders'] });

      if (paymentMethod === 'RAZORPAY' && data.razorpayOrder) {
        setRazorpayModalOrder(data);
      } else {
        toast.success(`Order ${data.order.orderNumber} confirmed!`);
        navigate(`/order-success/${data.order._id}`);
      }
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || err.message || 'Order placement failed');
    },
  });

  const verifyRazorpayMutation = useMutation({
    mutationFn: (orderId) =>
      api.post(`/orders/${orderId}/verify-payment`, {
        simulateTestSuccess: true,
      }),
    onSuccess: (res) => {
      const confirmedOrder = res.data.data;
      setRazorpayModalOrder(null);
      toast.success('Razorpay Test Payment Verified! Order Confirmed.');
      navigate(`/order-success/${confirmedOrder._id}`);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Payment verification failed'),
  });

  const failRazorpayMutation = useMutation({
    mutationFn: (orderId) =>
      api.post(`/orders/${orderId}/payment-failed`, {
        reason: 'Customer cancelled Razorpay test checkout modal',
      }),
    onSuccess: () => {
      setRazorpayModalOrder(null);
      toast.warning('Payment cancelled. Reserved inventory has been released.');
    },
  });

  const items = cartData?.items || [];
  const summary = cartData?.summary || {};

  if (cartLoading) {
    return <div className="py-16 text-center text-xs text-slate-400">Preparing secure checkout...</div>;
  }

  if (items.length === 0 && !razorpayModalOrder) {
    return (
      <div className="max-w-4xl mx-auto py-16 px-4">
        <EmptyState
          title="No items in cart for checkout"
          description="Add products to your cart before proceeding to checkout."
          action={
            <Link to="/products" className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold">
              Browse Products
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Secure Multi-Step Checkout</h1>
        <p className="text-xs text-slate-500">
          Step 1: Account Info → Step 2: Delivery Address → Step 3: Order Summary → Step 4: Payment
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Steps Column (8 Cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Step 1: Customer Information */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center">
                  1
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Customer Information</h3>
                  <p className="text-xs text-slate-500">
                    Signed in as <strong>{user?.name}</strong> ({user?.email})
                  </p>
                </div>
              </div>
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            </div>
          </div>

          {/* Step 2: Delivery Address */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-full bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center">
                  2
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Delivery Address</h3>
                  <p className="text-xs text-slate-500">Choose a saved address or add a new delivery location</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewAddressForm((v) => !v)}
                className="text-xs font-bold text-blue-600 hover:underline"
              >
                {showNewAddressForm ? 'Cancel' : '+ Add New Address'}
              </button>
            </div>

            {addresses.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {addresses.map((addr) => (
                  <div
                    key={addr._id}
                    onClick={() => setSelectedAddressId(addr._id)}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                      selectedAddressId === addr._id
                        ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-white">{addr.fullName}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase">
                        {addr.addressType}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 mt-1">{addr.line1}</p>
                    <p className="text-slate-500">
                      {addr.city}, {addr.state} - <strong className="font-mono">{addr.pincode}</strong>
                    </p>
                    <p className="text-slate-400 mt-1">Phone: {addr.phone}</p>
                  </div>
                ))}
              </div>
            )}

            {showNewAddressForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveAddressMutation.mutate(newAddress);
                }}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3 text-xs"
              >
                <h4 className="font-bold text-slate-900 dark:text-white">New Delivery Address</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Full Name *"
                    value={newAddress.fullName}
                    onChange={(e) => setNewAddress({ ...newAddress, fullName: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Mobile Number *"
                    value={newAddress.phone}
                    onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Flat, House No., Building, Street *"
                    value={newAddress.line1}
                    onChange={(e) => setNewAddress({ ...newAddress, line1: e.target.value })}
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="City *"
                    value={newAddress.city}
                    onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <select
                    value={newAddress.state}
                    onChange={(e) => {
                      const st = INDIAN_STATES.find((s) => s.name === e.target.value);
                      setNewAddress({
                        ...newAddress,
                        state: e.target.value,
                        stateCode: st?.code || '27',
                      });
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    placeholder="6-Digit Pincode *"
                    value={newAddress.pincode}
                    onChange={(e) => setNewAddress({ ...newAddress, pincode: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                  <select
                    value={newAddress.addressType}
                    onChange={(e) => setNewAddress({ ...newAddress, addressType: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="Home">Home</option>
                    <option value="Work">Work / Office</option>
                  </select>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saveAddressMutation.isPending}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold"
                  >
                    Save & Use Address
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Step 3: Order Items Review */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-full bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center">
                3
              </span>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Order Summary ({items.length} products)
              </h3>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {items.map((item) => (
                <div key={item.product._id} className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={item.product.thumbnailUrl || item.product.imageUrl}
                      alt={item.product.name}
                      className="w-12 h-12 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{item.product.name}</p>
                      <p className="text-slate-500">
                        Qty: {item.quantity} × {formatCurrency(item.product.sellingPrice)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                    {formatCurrency(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Step 4: Payment Method */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-full bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center">
                4
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Select Payment Method</h3>
                <p className="text-xs text-slate-500">
                  Cash on Delivery or Razorpay Test Gateway (UPI, Cards, NetBanking with Stock Reservation)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div
                onClick={() => setPaymentMethod('COD')}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                  paymentMethod === 'COD'
                    ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Cash on Delivery (COD)
                  </span>
                  <Truck className="w-5 h-5 text-blue-600" />
                </div>
                <p className="text-slate-500 mt-1">
                  Pay in cash or UPI at your doorstep upon delivery. Instant order confirmation & invoice generation.
                </p>
              </div>

              <div
                onClick={() => setPaymentMethod('RAZORPAY')}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                  paymentMethod === 'RAZORPAY'
                    ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Razorpay Online (Test Mode)
                  </span>
                  <CreditCard className="w-5 h-5 text-indigo-600" />
                </div>
                <p className="text-slate-500 mt-1">
                  Pay via UPI, Credit/Debit Cards, or NetBanking. Temporarily reserves stock & verifies HMAC signature.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sticky Order Summary & Place Order CTA (4 Cols) */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 space-y-5 shadow-sm lg:sticky lg:top-28 text-xs">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">Final Payment Summary</h3>

          <div className="space-y-2.5">
            <div className="flex justify-between text-slate-500">
              <span>Items Subtotal:</span>
              <span className="font-mono">{formatCurrency(summary.subtotal)}</span>
            </div>
            {summary.couponDiscount > 0 && (
              <div className="flex justify-between text-emerald-600 font-bold">
                <span>Coupon Discount ({cartData?.couponCode}):</span>
                <span className="font-mono">- {formatCurrency(summary.couponDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-500">
              <span>Included GST (18%):</span>
              <span className="font-mono">{formatCurrency(summary.includedGstEstimate)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>Express Delivery:</span>
              <span className="font-mono font-bold text-emerald-600">
                {summary.shippingCharges === 0 ? 'FREE' : formatCurrency(summary.shippingCharges)}
              </span>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-lg font-extrabold text-slate-900 dark:text-white">
              <span>Total Payable:</span>
              <span className="font-mono text-blue-600">{formatCurrency(summary.finalPayable)}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={placeOrderMutation.isPending}
            onClick={() => placeOrderMutation.mutate()}
            className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all"
          >
            {placeOrderMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Lock className="w-4 h-4" />
            )}
            <span>
              {paymentMethod === 'RAZORPAY'
                ? `Pay ${formatCurrency(summary.finalPayable)} via Razorpay`
                : `Place Order (Cash on Delivery)`}
            </span>
          </button>
        </div>
      </div>

      {/* Interactive Razorpay Test Gateway Simulation Modal */}
      <ModalDialog
        isOpen={Boolean(razorpayModalOrder)}
        onClose={() => {
          if (razorpayModalOrder?.order?._id) {
            failRazorpayMutation.mutate(razorpayModalOrder.order._id);
          }
        }}
        title="Razorpay Secure Checkout — [TEST MODE]"
        subtitle="Simulating Razorpay payment gateway with backend HMAC-SHA256 signature verification & active inventory reservation."
        maxWidth="max-w-md"
      >
        {razorpayModalOrder && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-2xl bg-indigo-950 text-white flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-indigo-300 font-bold">
                  StockFlow Smart Commerce
                </p>
                <p className="font-mono text-xs text-slate-300 mt-0.5">
                  Gateway Order: {razorpayModalOrder.razorpayOrder?.id}
                </p>
              </div>
              <span className="text-lg font-extrabold font-mono">
                {formatCurrency(razorpayModalOrder.order?.grandTotal)}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
              <strong>Test Mode Notice:</strong> No real money is charged. Inventory is currently reserved for 15
              minutes while payment is pending.
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={verifyRazorpayMutation.isPending}
                onClick={() => verifyRazorpayMutation.mutate(razorpayModalOrder.order._id)}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2"
              >
                {verifyRazorpayMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                Simulate Successful UPI / Card Payment
              </button>
              <button
                type="button"
                disabled={failRazorpayMutation.isPending}
                onClick={() => failRazorpayMutation.mutate(razorpayModalOrder.order._id)}
                className="w-full py-2.5 rounded-xl border border-rose-200 text-rose-600 font-bold hover:bg-rose-50"
              >
                Simulate Payment Failure (Release Stock Reservation)
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

// ==========================================
// 4. ORDER CONFIRMATION PAGE (/order-success/:id)
// ==========================================
export function StoreOrderSuccessPage() {
  const { id } = useParams();

  const { data: order, isLoading } = useQuery({
    queryKey: ['order-detail', id],
    queryFn: async () => {
      const res = await api.get(`/orders/${id}`);
      return res.data.data;
    },
  });

  if (isLoading) {
    return <div className="py-16 text-center text-xs text-slate-400">Loading your order confirmation...</div>;
  }

  if (!order) {
    return <EmptyState title="Order not found" />;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-6 shadow-sm">
        <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-10 h-10" />
        </div>

        <div>
          <span className="px-3 py-1 rounded-full text-xs font-extrabold uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            Order Confirmed & Inventory Allocated
          </span>
          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Thank you for your order!
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Order Number: <strong className="font-mono text-blue-600 text-sm">{order.orderNumber}</strong>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-left text-xs">
          <div>
            <p className="text-slate-400">Delivery Address</p>
            <p className="font-bold text-slate-900 dark:text-white mt-0.5">{order.deliveryAddress?.fullName}</p>
            <p className="text-slate-500">
              {order.deliveryAddress?.city}, {order.deliveryAddress?.state} - {order.deliveryAddress?.pincode}
            </p>
          </div>
          <div>
            <p className="text-slate-400">Payment Method & Status</p>
            <p className="font-bold text-slate-900 dark:text-white mt-0.5">
              {order.paymentMethod} ({order.paymentStatus})
            </p>
            <p className="font-mono font-extrabold text-blue-600 mt-0.5">{formatCurrency(order.grandTotal)}</p>
          </div>
          <div>
            <p className="text-slate-400">Estimated Delivery</p>
            <p className="font-bold text-emerald-600 mt-0.5">{formatDate(order.estimatedDeliveryDate)}</p>
            <p className="text-slate-500">Status: {order.orderStatus}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to={`/account/orders/${order._id}`}
            className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-2 shadow-sm"
          >
            <Truck className="w-4 h-4" />
            Track Order Live
          </Link>
          <Link
            to="/products"
            className="px-6 py-3 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
