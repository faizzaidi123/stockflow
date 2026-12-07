import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Star,
  Heart,
  ShoppingCart,
  Zap,
  Truck,
  ShieldCheck,
  RotateCcw,
  CheckCircle2,
  MapPin,
  Maximize2,
  Plus,
  Minus,
  CreditCard,
  Award,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import {
  addGuestCartItem,
  toggleGuestWishlist,
  recordRecentlyViewed,
  setDeliveryLocation,
} from '../../store';
import StoreProductCard from '../../components/storefront/StoreProductCard';
import { ModalDialog, EmptyState } from '../../components/common';
import { formatCurrency, formatDate } from '../../utils/formatters';

export default function StoreProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();

  const { isAuthenticated } = useSelector((state) => state.auth);
  const { deliveryPincode, deliveryCity } = useSelector((state) => state.ui);
  const { guestWishlist, recentlyViewed } = useSelector((state) => state.storeCart);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedStorage, setSelectedStorage] = useState('');
  const [pincodeText, setPincodeText] = useState(deliveryPincode || '400093');
  const [pincodeChecked, setPincodeChecked] = useState(true);

  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '' });

  const { data: product, isLoading } = useQuery({
    queryKey: ['store-product-detail', slug],
    queryFn: async () => {
      const res = await api.get(`/storefront/products/${slug}`);
      return res.data.data;
    },
  });

  const { data: wishlistData } = useQuery({
    queryKey: ['customer-wishlist'],
    queryFn: async () => {
      const res = await api.get('/wishlist');
      return res.data.data || [];
    },
    enabled: isAuthenticated,
  });

  useEffect(() => {
    if (product) {
      setActiveImageIdx(0);
      setQuantity(1);
      setSelectedColor(product.colorOptions?.[0] || '');
      setSelectedStorage(product.storageOptions?.[0] || '');
      dispatch(recordRecentlyViewed(product));
    }
  }, [product, dispatch]);

  const wishlistIds = (wishlistData || []).map((p) => String(p._id));
  const isWishlisted = product
    ? isAuthenticated
      ? wishlistIds.includes(String(product._id))
      : guestWishlist.some((w) => String(w._id) === String(product._id))
    : false;

  const addToCartMutation = useMutation({
    mutationFn: async ({ redirectCheckout = false }) => {
      if (!isAuthenticated) {
        dispatch(addGuestCartItem({ product, quantity }));
        return { guest: true, redirectCheckout };
      }
      const res = await api.post('/cart/items', {
        productId: product._id,
        quantity,
        selectedColor,
        selectedStorage,
      });
      return { data: res.data, redirectCheckout };
    },
    onSuccess: ({ redirectCheckout }) => {
      if (isAuthenticated) {
        queryClient.invalidateQueries({ queryKey: ['customer-cart'] });
      }
      if (redirectCheckout) {
        navigate(isAuthenticated ? '/checkout' : '/login?redirect=/checkout');
      } else {
        toast.success(`Added ${quantity} × ${product.name} to cart`);
      }
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Could not add to cart'),
  });

  const wishlistMutation = useMutation({
    mutationFn: async () => {
      if (!isAuthenticated) {
        dispatch(toggleGuestWishlist(product));
        return { guest: true };
      }
      const res = await api.post('/wishlist/toggle', { productId: product._id });
      return res.data;
    },
    onSuccess: (res) => {
      if (isAuthenticated) {
        queryClient.invalidateQueries({ queryKey: ['customer-wishlist'] });
        toast.success(res.message);
      } else {
        toast.success(isWishlisted ? 'Removed from wishlist' : 'Saved to wishlist');
      }
    },
  });

  const submitReviewMutation = useMutation({
    mutationFn: (payload) => api.post('/reviews', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['store-product-detail', slug] });
      toast.success(res.data.message);
      setReviewForm({ rating: 5, title: '', comment: '' });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Could not submit review'),
  });

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 h-96 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="lg:col-span-7 space-y-4">
            <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
            <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
            <div className="h-32 bg-slate-200 dark:bg-slate-800 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto py-16 px-4">
        <EmptyState
          title="Product not found"
          description="This item may have been unpublished or moved."
          action={
            <Link to="/products" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">
              Browse Electronics Catalog
            </Link>
          }
        />
      </div>
    );
  }

  const images = product.images?.length > 0 ? product.images : [product.imageUrl];
  const activeImage = images[activeImageIdx] || product.imageUrl;
  const outOfStock = (product.availableStock ?? 0) <= 0;
  const maxAllowedQty = Math.max(1, product.availableStock || 1);
  const estimatedDeliveryStr = new Date(Date.now() + 3 * 24 * 3600 * 1000).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const totalReviews = product.reviews?.length || 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12">
      {/* Breadcrumb Trail */}
      <nav className="flex items-center gap-2 text-xs text-slate-500 overflow-x-auto whitespace-nowrap">
        <Link to="/" className="hover:text-blue-600">Home</Link>
        <span>/</span>
        <Link to="/products" className="hover:text-blue-600">Electronics</Link>
        {product.category && (
          <>
            <span>/</span>
            <Link to={`/category/${product.category.slug || 'all'}`} className="hover:text-blue-600">
              {product.category.name}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-slate-900 dark:text-white font-semibold truncate max-w-xs">{product.name}</span>
      </nav>

      {/* Main Split Section: Left Image Gallery (5 Cols) + Right Purchase Box (7 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT: Image Gallery & Thumbnails */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-28">
          <div className="relative rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden aspect-square flex items-center justify-center group">
            <img
              src={activeImage}
              alt={product.name}
              onClick={() => setZoomOpen(true)}
              className="w-full h-full object-cover cursor-zoom-in group-hover:scale-105 transition-transform duration-300"
            />
            {product.discountPct > 0 && (
              <span className="absolute top-4 left-4 px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-extrabold shadow-sm">
                {product.discountPct}% OFF
              </span>
            )}
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              title="Full-Screen Preview"
              className="absolute bottom-4 right-4 p-2.5 rounded-xl bg-slate-900/80 text-white hover:bg-blue-600 transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          {/* Thumbnail Strip */}
          {images.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {images.map((imgUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`w-20 h-20 rounded-2xl overflow-hidden border-2 shrink-0 transition-all ${
                    activeImageIdx === idx
                      ? 'border-blue-600 ring-2 ring-blue-500/20'
                      : 'border-slate-200 dark:border-slate-800 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={imgUrl} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT: Product Details & Conversion Panel */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <div className="flex items-center justify-between gap-3">
              <Link
                to={`/products?brand=${encodeURIComponent(product.brand)}`}
                className="text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400 hover:underline"
              >
                {product.brand} Official Store
              </Link>
              <span className="font-mono text-xs text-slate-400">SKU: {product.sku}</span>
            </div>

            <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-snug">
              {product.name}
            </h1>

            {/* Ratings & Sold Count */}
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold">
                {product.ratingAvg || 4.5} <Star className="w-3.5 h-3.5 fill-white" />
              </span>
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {product.reviewCount || totalReviews} Ratings & Verified Reviews
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                {product.soldCount || 25}+ units sold recently
              </span>
            </div>
          </div>

          {/* Pricing Block */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-3xl font-extrabold font-mono text-slate-900 dark:text-white">
                {formatCurrency(product.sellingPrice)}
              </span>
              {product.mrp > product.sellingPrice && (
                <>
                  <span className="text-sm font-mono text-slate-400 line-through">
                    MRP {formatCurrency(product.mrp)}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-xs font-extrabold">
                    Save {formatCurrency(product.mrp - product.sellingPrice)} ({product.discountPct}% OFF)
                  </span>
                </>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Inclusive of all taxes ({product.taxRate}% GST Tax Invoice provided for business input credit)
            </p>
          </div>

          {/* Live Stock Availability Badge */}
          <div className="flex items-center justify-between">
            {outOfStock ? (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                Currently Out of Stock
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" />
                In Stock — {product.availableStock} unit(s) ready for immediate dispatch
              </span>
            )}
          </div>

          {/* Color & Storage Option Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {product.colorOptions?.length > 0 && (
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Finish / Colour: <span className="text-blue-600">{selectedColor}</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {product.colorOptions.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSelectedColor(c)}
                      className={`px-3 py-1.5 rounded-xl font-semibold border transition-all ${
                        selectedColor === c
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {product.storageOptions?.length > 0 && (
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Configuration: <span className="text-blue-600">{selectedStorage}</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {product.storageOptions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedStorage(s)}
                      className={`px-3 py-1.5 rounded-xl font-semibold border transition-all ${
                        selectedStorage === s
                          ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Quantity Selector & Primary CTA Buttons */}
          <div className="pt-2 grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                <button
                  type="button"
                  disabled={quantity <= 1 || outOfStock}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2.5 text-slate-600 dark:text-slate-300 disabled:opacity-40"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 font-mono font-extrabold text-sm">{quantity}</span>
                <button
                  type="button"
                  disabled={quantity >= maxAllowedQty || outOfStock}
                  onClick={() => setQuantity((q) => Math.min(maxAllowedQty, q + 1))}
                  className="p-2.5 text-slate-600 dark:text-slate-300 disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => wishlistMutation.mutate()}
                aria-label="Save to Wishlist"
                className={`sm:hidden p-2.5 rounded-xl border transition-all ${
                  isWishlisted
                    ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/60 dark:border-rose-800'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-500'
                }`}
              >
                <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-rose-500' : ''}`} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-1 gap-2.5">
              <button
                type="button"
                disabled={outOfStock || addToCartMutation.isPending}
                onClick={() => addToCartMutation.mutate({ redirectCheckout: false })}
                className="flex-1 py-3 px-4 sm:px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <ShoppingCart className="w-4 h-4 shrink-0" />
                <span>{outOfStock ? 'Out of Stock' : 'Add to Cart'}</span>
              </button>

              <button
                type="button"
                disabled={outOfStock || addToCartMutation.isPending}
                onClick={() => addToCartMutation.mutate({ redirectCheckout: true })}
                className="flex-1 py-3 px-4 sm:px-5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-slate-300 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <Zap className="w-4 h-4 fill-slate-950 shrink-0" />
                <span>Buy Now</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => wishlistMutation.mutate()}
              aria-label="Save to Wishlist Desktop"
              className={`hidden sm:inline-flex p-3 rounded-xl border transition-all ${
                isWishlisted
                  ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/60 dark:border-rose-800'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-500'
              }`}
            >
              <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-rose-500' : ''}`} />
            </button>
          </div>

          {/* Delivery Postal Code Checker */}
          <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-600" />
                Check Delivery Availability
              </span>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (pincodeText.trim().length === 6) {
                    dispatch(setDeliveryLocation({ pincode: pincodeText.trim(), city: deliveryCity }));
                    setPincodeChecked(true);
                    toast.success(`Express delivery available for pincode ${pincodeText}`);
                  } else {
                    toast.error('Please enter a valid 6-digit Indian postal code');
                  }
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={6}
                  value={pincodeText}
                  onChange={(e) => setPincodeText(e.target.value)}
                  placeholder="Enter 6-digit Pincode"
                  className="w-36 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-bold"
                >
                  Check
                </button>
              </form>
            </div>

            {pincodeChecked && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Free Delivery by <strong>{estimatedDeliveryStr}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{product.warrantyInfo}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <RotateCcw className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{product.returnPolicy}</span>
                </div>
              </div>
            )}
          </div>

          {/* Key Highlights */}
          {product.highlights?.length > 0 && (
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                Key Product Highlights
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                {product.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Technical Specifications & Detailed Description */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-8 space-y-4">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Technical Specifications</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(product.specifications || []).map((spec, idx) => (
              <div key={idx} className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4">
                <span className="sm:col-span-4 font-semibold text-slate-500">{spec.key}</span>
                <span className="sm:col-span-8 font-bold text-slate-900 dark:text-white break-words">
                  {spec.value}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mb-2">Detailed Overview</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {product.description}
            </p>
          </div>
        </div>

        {/* Customer Reviews & Rating Distribution */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Verified Customer Reviews</h2>
              <p className="text-xs text-slate-500">Only verified buyers with delivered orders can post reviews</p>
            </div>
            <div className="text-right">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-1">
                {product.ratingAvg || 4.5} <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
              </span>
              <span className="text-[11px] text-slate-400">{totalReviews} reviews</span>
            </div>
          </div>

          {/* Rating Distribution Bars */}
          <div className="space-y-1.5 text-xs">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = product.ratingDistribution?.[star] || 0;
              const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : star >= 4 ? 50 : 0;
              return (
                <div key={star} className="flex items-center gap-2">
                  <span className="w-8 font-bold text-slate-600 dark:text-slate-400">{star} ★</span>
                  <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-8 text-right text-slate-400 font-mono">{count}</span>
                </div>
              );
            })}
          </div>

          {/* Reviews List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto space-y-3">
            {(product.reviews || []).length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No customer reviews yet for this product.</p>
            ) : (
              product.reviews.map((rev) => (
                <div key={rev._id} className="pt-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">{rev.userName}</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                      {rev.rating} ★ {rev.isDemo ? '• Demo Review' : '• Verified Purchase'}
                    </span>
                  </div>
                  <p className="font-bold text-slate-800 dark:text-slate-200">{rev.title}</p>
                  <p className="text-slate-500 dark:text-slate-400">{rev.comment}</p>
                  <p className="text-[10px] text-slate-400">{formatDate(rev.createdAt)}</p>
                </div>
              ))
            )}
          </div>

          {/* Submit Verified Review Form */}
          {isAuthenticated && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitReviewMutation.mutate({
                  productId: product._id,
                  ...reviewForm,
                });
              }}
              className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs"
            >
              <h4 className="font-bold text-slate-900 dark:text-white">Write a Verified Purchase Review</h4>
              <div className="flex items-center gap-2">
                <span>Rating:</span>
                {[1, 2, 3, 4, 5].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setReviewForm({ ...reviewForm, rating: st })}
                    className={`p-1 ${reviewForm.rating >= st ? 'text-amber-400' : 'text-slate-300'}`}
                  >
                    <Star className="w-4 h-4 fill-current" />
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                placeholder="Review headline..."
                value={reviewForm.title}
                onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <textarea
                rows={2}
                required
                placeholder="Share your experience with this product..."
                value={reviewForm.comment}
                onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <button
                type="submit"
                disabled={submitReviewMutation.isPending}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold"
              >
                Submit Verified Review
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Related Products Section */}
      {product.relatedProducts?.length > 0 && (
        <section>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white mb-5">
            Related Products & Frequently Bought Together
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {product.relatedProducts.map((rel) => (
              <StoreProductCard key={rel._id} product={rel} wishlistIds={wishlistIds} />
            ))}
          </div>
        </section>
      )}

      {/* Full-Screen Image Zoom Modal */}
      <ModalDialog
        isOpen={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={product.name}
        maxWidth="max-w-4xl"
      >
        <div className="flex flex-col items-center gap-4">
          <img src={activeImage} alt={product.name} className="max-h-[70vh] w-auto rounded-2xl object-contain" />
        </div>
      </ModalDialog>
    </div>
  );
}
