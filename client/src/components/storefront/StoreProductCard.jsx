import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Heart, ShoppingCart, Star, Eye, CheckCircle2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import { addGuestCartItem, toggleGuestWishlist } from '../../store';
import { formatCurrency } from '../../utils/formatters';

export default function StoreProductCard({ product, wishlistIds = [], viewMode = 'grid' }) {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();

  const { isAuthenticated } = useSelector((state) => state.auth);
  const { guestWishlist } = useSelector((state) => state.storeCart);

  const isWishlisted = isAuthenticated
    ? wishlistIds.includes(String(product._id))
    : guestWishlist.some((w) => String(w._id) === String(product._id));

  const outOfStock = (product.availableStock ?? 0) <= 0;
  const lowStock = !outOfStock && (product.availableStock ?? 0) <= 5;

  const addToCartMutation = useMutation({
    mutationFn: async () => {
      if (!isAuthenticated) {
        dispatch(addGuestCartItem({ product, quantity: 1 }));
        return { guest: true };
      }
      const res = await api.post('/cart/items', {
        productId: product._id,
        quantity: 1,
      });
      return res.data;
    },
    onSuccess: () => {
      if (isAuthenticated) {
        queryClient.invalidateQueries({ queryKey: ['customer-cart'] });
      }
      toast.success(`Added ${product.name.slice(0, 32)}... to cart`);
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || 'Could not add item to cart');
    },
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

  const productUrl = `/products/${product.slug || product._id}`;

  if (viewMode === 'list') {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex flex-col sm:flex-row gap-5 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-md transition-all group">
        <Link
          to={productUrl}
          className="relative w-full sm:w-52 h-48 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center"
        >
          <img
            src={product.thumbnailUrl || product.imageUrl}
            alt={product.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
          {product.discountPct > 0 && (
            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-extrabold shadow-xs">
              {product.discountPct}% OFF
            </span>
          )}
        </Link>

        <div className="flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                {product.brand}
              </span>
              <button
                type="button"
                onClick={() => wishlistMutation.mutate()}
                aria-label="Toggle Wishlist"
                className={`p-1.5 rounded-full border transition-colors ${
                  isWishlisted
                    ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/60 dark:border-rose-800'
                    : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500'
                }`}
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-rose-500' : ''}`} />
              </button>
            </div>

            <Link
              to={productUrl}
              className="mt-1 text-base font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 line-clamp-2"
            >
              {product.name}
            </Link>

            <div className="mt-2 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-xs font-bold">
                {product.ratingAvg || 4.5} <Star className="w-3 h-3 fill-white" />
              </span>
              <span className="text-xs text-slate-500">({product.reviewCount || 0} verified reviews)</span>
            </div>

            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
              {product.shortDescription || product.description}
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-extrabold font-mono text-slate-900 dark:text-white">
                  {formatCurrency(product.sellingPrice)}
                </span>
                {product.mrp > product.sellingPrice && (
                  <span className="text-xs font-mono text-slate-400 line-through">
                    {formatCurrency(product.mrp)}
                  </span>
                )}
              </div>
              <span
                className={`text-[11px] font-semibold flex items-center gap-1 mt-0.5 ${
                  outOfStock ? 'text-rose-600' : lowStock ? 'text-amber-600' : 'text-emerald-600'
                }`}
              >
                {outOfStock
                  ? 'Out of Stock'
                  : lowStock
                  ? `Only ${product.availableStock} left in stock`
                  : `In Stock (${product.availableStock} units)`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(productUrl)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                View Details
              </button>
              <button
                type="button"
                disabled={outOfStock || addToCartMutation.isPending}
                onClick={() => addToCartMutation.mutate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white text-xs font-bold shadow-xs transition-all"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                {outOfStock ? 'Unavailable' : 'Add to Cart'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col justify-between hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-lg transition-all duration-200 group">
      <div>
        {/* Product Image Container */}
        <div className="relative h-48 sm:h-52 bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
          <Link to={productUrl} className="block w-full h-full">
            <img
              src={product.thumbnailUrl || product.imageUrl}
              alt={product.name}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </Link>

          {/* Top Left Badges */}
          <div className="absolute top-2.5 left-2.5 flex flex-col gap-1">
            {product.discountPct > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[10px] font-extrabold shadow-xs">
                {product.discountPct}% OFF
              </span>
            )}
            {outOfStock && (
              <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-extrabold shadow-xs">
                OUT OF STOCK
              </span>
            )}
          </div>

          {/* Top Right Wishlist Button */}
          <button
            type="button"
            onClick={() => wishlistMutation.mutate()}
            aria-label="Add to Wishlist"
            className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md shadow-xs transition-all ${
              isWishlisted
                ? 'bg-rose-500 text-white'
                : 'bg-white/90 dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 hover:text-rose-500'
            }`}
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-white' : ''}`} />
          </button>
        </div>

        {/* Product Info */}
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              {product.brand}
            </span>
            <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
              <span>{product.ratingAvg || 4.5}</span>
              <Star className="w-3 h-3 fill-emerald-500 text-emerald-500" />
              <span className="text-slate-400 font-normal">({product.reviewCount || 0})</span>
            </div>
          </div>

          <Link
            to={productUrl}
            className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 line-clamp-2 min-h-[2.5rem] leading-snug block"
          >
            {product.name}
          </Link>

          {/* Price & Stock Row */}
          <div className="mt-2.5">
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-extrabold font-mono text-slate-900 dark:text-white">
                {formatCurrency(product.sellingPrice)}
              </span>
              {product.mrp > product.sellingPrice && (
                <span className="text-xs font-mono text-slate-400 line-through">
                  {formatCurrency(product.mrp)}
                </span>
              )}
            </div>

            <div className="mt-1 flex items-center gap-1 text-[11px] font-medium">
              {outOfStock ? (
                <span className="text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Out of Stock
                </span>
              ) : lowStock ? (
                <span className="text-amber-600 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Hurry, only {product.availableStock} left!
                </span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> In Stock ({product.availableStock} available)
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Buttons */}
      <div className="px-4 pb-4 pt-1 grid grid-cols-12 gap-2">
        <button
          type="button"
          onClick={() => navigate(productUrl)}
          title="View Product Details"
          className="col-span-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
        >
          <Eye className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={outOfStock || addToCartMutation.isPending}
          onClick={() => addToCartMutation.mutate()}
          className="col-span-9 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-2xs transition-all"
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>{outOfStock ? 'Out of Stock' : 'Add to Cart'}</span>
        </button>
      </div>
    </div>
  );
}
