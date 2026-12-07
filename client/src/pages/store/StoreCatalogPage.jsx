import React, { useState, useEffect } from 'react';
import { useParams, useSearchParams, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutGrid,
  List,
  SlidersHorizontal,
  X,
  Star,
  RotateCcw,
} from 'lucide-react';
import api from '../../services/api';
import StoreProductCard from '../../components/storefront/StoreProductCard';
import { Pagination, EmptyState } from '../../components/common';

export default function StoreCatalogPage() {
  const { slug: routeCategorySlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { isAuthenticated } = useSelector((state) => state.auth);

  const isDealsRoute = location.pathname === '/deals';

  const [viewMode, setViewMode] = useState('grid');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState(routeCategorySlug || searchParams.get('category') || '');
  const [selectedBrands, setSelectedBrands] = useState(
    searchParams.get('brand') ? searchParams.get('brand').split(',') : []
  );
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [minDiscount, setMinDiscount] = useState(isDealsRoute ? '15' : '');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState(isDealsRoute ? 'discount' : searchParams.get('sortBy') || 'popularity');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Sync URL params when navigating between /category/:slug, /search?q=, or /deals
  useEffect(() => {
    if (routeCategorySlug) {
      setSelectedCategory(routeCategorySlug);
      setPage(1);
    } else if (location.pathname === '/products' && !searchParams.get('category')) {
      setSelectedCategory('');
    }
    if (searchParams.get('q') !== null) {
      setSearch(searchParams.get('q') || '');
      setPage(1);
    }
    if (searchParams.get('brand')) {
      setSelectedBrands(searchParams.get('brand').split(','));
    }
    if (isDealsRoute) {
      setMinDiscount('15');
      setSortBy('discount');
    }
  }, [routeCategorySlug, searchParams, location.pathname, isDealsRoute]);

  const { data: categories = [] } = useQuery({
    queryKey: ['public-categories'],
    queryFn: async () => {
      const res = await api.get('/categories/public');
      return res.data.data || [];
    },
  });

  const { data: brands = [] } = useQuery({
    queryKey: ['public-brands'],
    queryFn: async () => {
      const res = await api.get('/brands/public');
      return res.data.data || [];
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

  const { data: productsRes, isLoading } = useQuery({
    queryKey: [
      'storefront-products',
      page,
      search,
      selectedCategory,
      selectedBrands.join(','),
      minPrice,
      maxPrice,
      minRating,
      minDiscount,
      inStockOnly,
      sortBy,
      isDealsRoute,
    ],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '12',
        search,
        category: selectedCategory,
        brand: selectedBrands.join(','),
        minPrice,
        maxPrice,
        minRating,
        minDiscount,
        inStockOnly: String(inStockOnly),
        dealsOnly: String(isDealsRoute),
        sortBy,
      });
      const res = await api.get(`/storefront/products?${params.toString()}`);
      return res.data;
    },
  });

  const toggleBrand = (brandName) => {
    setPage(1);
    setSelectedBrands((prev) =>
      prev.includes(brandName) ? prev.filter((b) => b !== brandName) : [...prev, brandName]
    );
  };

  const clearAllFilters = () => {
    setSearch('');
    setSelectedCategory(routeCategorySlug || '');
    setSelectedBrands([]);
    setMinPrice('');
    setMaxPrice('');
    setMinRating('');
    setMinDiscount('');
    setInStockOnly(false);
    setSortBy('popularity');
    setPage(1);
    setSearchParams({});
  };

  const products = productsRes?.data || [];
  const pagination = productsRes?.pagination || { page: 1, totalPages: 1, total: 0, limit: 12 };
  const wishlistIds = (wishlistData || []).map((p) => String(p._id));

  const activeCategoryObj = categories.find(
    (c) => c.slug === selectedCategory || String(c._id) === String(selectedCategory)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Top Page Title & Sort Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {isDealsRoute
              ? "Today's Best Electronics Deals"
              : activeCategoryObj
              ? `${activeCategoryObj.name} Store`
              : search
              ? `Search Results for "${search}"`
              : 'All Electronics Catalog'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Showing {pagination.total || 0} verified products with live warehouse stock availability
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
          >
            <SlidersHorizontal className="w-4 h-4 text-blue-600" />
            Filters
          </button>

          {/* Sort Dropdown */}
          <div className="flex items-center gap-2 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
            <span className="text-slate-400 font-medium">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="font-bold text-slate-900 dark:text-white bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="popularity">Popularity</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="newest">Newest First</option>
              <option value="rating">Highest Rated</option>
              <option value="discount">Biggest Discount</option>
            </select>
          </div>

          {/* Grid / List View Switcher */}
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid View"
              className={`p-1.5 rounded-lg ${
                viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List View"
              className={`p-1.5 rounded-lg ${
                viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-700'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Active Filter Chips */}
      {(search ||
        selectedCategory ||
        selectedBrands.length > 0 ||
        minPrice ||
        maxPrice ||
        minRating ||
        minDiscount ||
        inStockOnly) && (
        <div className="flex flex-wrap items-center gap-2 pt-4">
          <span className="text-xs font-bold text-slate-500">Active Filters:</span>
          {search && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              Query: {search}
              <button type="button" onClick={() => setSearch('')}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {activeCategoryObj && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              Category: {activeCategoryObj.name}
              <button type="button" onClick={() => setSelectedCategory('')}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {selectedBrands.map((b) => (
            <span
              key={b}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
            >
              Brand: {b}
              <button type="button" onClick={() => toggleBrand(b)}>
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {minRating && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700">
              {minRating}★ & above
              <button type="button" onClick={() => setMinRating('')}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {minDiscount && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
              {minDiscount}%+ Discount
              <button type="button" onClick={() => setMinDiscount('')}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {inStockOnly && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
              In Stock Only
              <button type="button" onClick={() => setInStockOnly(false)}>
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-bold text-rose-600 hover:underline inline-flex items-center gap-1 ml-2"
          >
            <RotateCcw className="w-3 h-3" /> Clear All
          </button>
        </div>
      )}

      {/* Main Layout: Left Sidebar Filters (3 Cols) + Right Product Grid/List (9 Cols) */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Filters */}
        <aside
          className={`lg:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-6 text-xs ${
            mobileFiltersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <span className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-blue-600" />
              Filters
            </span>
            <button type="button" onClick={clearAllFilters} className="text-blue-600 font-bold hover:underline">
              Reset
            </button>
          </div>

          {/* Category Filter */}
          <div>
            <h4 className="font-bold uppercase tracking-wider text-slate-400 text-[11px] mb-2.5">Categories</h4>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('');
                  setPage(1);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg font-semibold ${
                  selectedCategory === ''
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat._id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.slug);
                    setPage(1);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg font-medium ${
                    selectedCategory === cat.slug || selectedCategory === String(cat._id)
                      ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 font-bold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{cat.name}</span>
                  <span className="text-[11px] text-slate-400">{cat.totalProducts}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Brand Filter */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h4 className="font-bold uppercase tracking-wider text-slate-400 text-[11px] mb-2.5">Brands</h4>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {brands.map((b) => (
                <label key={b._id} className="flex items-center justify-between cursor-pointer py-0.5">
                  <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={selectedBrands.includes(b.name)}
                      onChange={() => toggleBrand(b.name)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    {b.name}
                  </span>
                  <span className="text-[11px] text-slate-400">{b.totalProducts}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Price Range Filter */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h4 className="font-bold uppercase tracking-wider text-slate-400 text-[11px] mb-2.5">Price Range (INR)</h4>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                placeholder="Min ₹"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
              <input
                type="number"
                min="0"
                placeholder="Max ₹"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
            </div>
          </div>

          {/* Customer Ratings Filter */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h4 className="font-bold uppercase tracking-wider text-slate-400 text-[11px] mb-2.5">Customer Rating</h4>
            <div className="space-y-1.5">
              {[4, 3].map((stars) => (
                <button
                  key={stars}
                  type="button"
                  onClick={() => {
                    setMinRating(minRating === String(stars) ? '' : String(stars));
                    setPage(1);
                  }}
                  className={`w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg ${
                    minRating === String(stars)
                      ? 'bg-amber-50 text-amber-700 font-bold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>{stars}★ & above</span>
                </button>
              ))}
            </div>
          </div>

          {/* Discount Filter */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h4 className="font-bold uppercase tracking-wider text-slate-400 text-[11px] mb-2.5">Minimum Discount</h4>
            <div className="space-y-1">
              {[10, 15, 20].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    setMinDiscount(minDiscount === String(pct) ? '' : String(pct));
                    setPage(1);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg ${
                    minDiscount === String(pct)
                      ? 'bg-emerald-50 text-emerald-700 font-bold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {pct}% Off or more
                </button>
              ))}
            </div>
          </div>

          {/* Stock Availability Filter */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300 text-blue-600"
              />
              Exclude Out of Stock
            </label>
          </div>
        </aside>

        {/* Products Grid or List */}
        <div className="lg:col-span-9 space-y-6">
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <EmptyState
                title="No electronics matched your current filters"
                description="Try clearing some brand, price, or discount filters to broaden your search."
                action={
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
                  >
                    Clear All Filters
                  </button>
                }
              />
            </div>
          ) : viewMode === 'list' ? (
            <div className="space-y-4">
              {products.map((prod) => (
                <StoreProductCard
                  key={prod._id}
                  product={prod}
                  wishlistIds={wishlistIds}
                  viewMode="list"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {products.map((prod) => (
                <StoreProductCard
                  key={prod._id}
                  product={prod}
                  wishlistIds={wishlistIds}
                  viewMode="grid"
                />
              ))}
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              limit={pagination.limit}
              onPageChange={setPage}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
