import React, { useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  MapPin,
  Heart,
  ShoppingCart,
  User,
  PackageCheck,
  LayoutDashboard,
  LogOut,
  ChevronDown,
  Menu,
  X,
  Sun,
  Moon,
  ShieldCheck,
  Truck,
  Headphones,
  RotateCcw,
  CreditCard,
  Home,
  LayoutGrid,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../services/api';
import {
  toggleTheme,
  setDeliveryLocation,
  clearCredentials,
} from '../store';
import { ModalDialog } from '../components/common';
import { formatCurrency } from '../utils/formatters';

const STATIC_CATEGORY_BAR = [
  { name: 'All Products', slug: 'all', path: '/products' },
  { name: 'Mobiles', slug: 'mobiles', path: '/category/mobiles' },
  { name: 'Laptops', slug: 'laptops', path: '/category/laptops' },
  { name: 'Computers', slug: 'computers', path: '/category/computers' },
  { name: 'Tablets', slug: 'tablets', path: '/category/tablets' },
  { name: 'Headphones', slug: 'headphones', path: '/category/headphones' },
  { name: 'Smartwatches', slug: 'smartwatches', path: '/category/smartwatches' },
  { name: 'Cameras', slug: 'cameras', path: '/category/cameras' },
  { name: 'Gaming', slug: 'gaming', path: '/category/gaming' },
  { name: 'Accessories', slug: 'accessories', path: '/category/accessories' },
  { name: "Today's Deals", slug: 'deals', path: '/deals' },
];

export default function StorefrontLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { user, isAuthenticated } = useSelector((state) => state.auth);
  const { theme, deliveryPincode, deliveryCity } = useSelector((state) => state.ui);
  const { guestItems, guestWishlist } = useSelector((state) => state.storeCart);

  const [searchQuery, setSearchQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [pincodeInput, setPincodeInput] = useState(deliveryPincode);
  const [cityInput, setCityInput] = useState(deliveryCity);

  const isStaffOrAdmin = isAuthenticated && ['admin', 'manager', 'staff'].includes(user?.role);

  useEffect(() => {
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [theme]);

  // Fetch authenticated cart
  const { data: cartData } = useQuery({
    queryKey: ['customer-cart'],
    queryFn: async () => {
      const res = await api.get('/cart');
      return res.data.data;
    },
    enabled: isAuthenticated,
  });

  // Fetch authenticated wishlist
  const { data: wishlistData } = useQuery({
    queryKey: ['customer-wishlist'],
    queryFn: async () => {
      const res = await api.get('/wishlist');
      return res.data;
    },
    enabled: isAuthenticated,
  });

  // Fetch search suggestions
  const { data: suggestionsData } = useQuery({
    queryKey: ['store-suggestions', searchQuery],
    queryFn: async () => {
      if (searchQuery.trim().length < 2) return null;
      const res = await api.get(`/storefront/suggestions?q=${encodeURIComponent(searchQuery.trim())}`);
      return res.data.data;
    },
    enabled: showSuggestions && searchQuery.trim().length >= 2,
  });

  const cartItemCount = isAuthenticated
    ? cartData?.summary?.totalItemsCount || 0
    : guestItems.filter((i) => !i.savedForLater).reduce((acc, i) => acc + i.quantity, 0);

  const wishlistCount = isAuthenticated ? wishlistData?.count || 0 : guestWishlist.length;

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setShowSuggestions(false);
    if (!searchQuery.trim()) {
      navigate('/products');
    } else {
      navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    dispatch(clearCredentials());
    queryClient.clear();
    setAccountMenuOpen(false);
    toast.success('Signed out of StockFlow');
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Announcement Bar */}
      <div className="bg-[#0B1120] text-slate-300 text-[11px] py-1.5 px-4 border-b border-slate-800">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 text-blue-400 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" /> 100% Genuine Electronics with GST Tax Invoice
            </span>
            <span className="hidden md:inline text-slate-600">|</span>
            <span className="hidden md:inline">
              Use code <strong className="text-white font-mono">TECH10</strong> for 10% instant discount up to ₹5,000
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link to="/account/orders" className="hover:text-white flex items-center gap-1 font-medium">
              <Truck className="w-3.5 h-3.5 text-blue-400" />
              Track Order
            </Link>
            {isStaffOrAdmin ? (
              <Link
                to="/admin"
                className="px-2.5 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center gap-1"
              >
                <LayoutDashboard className="w-3 h-3" />
                Admin / ERP Dashboard
              </Link>
            ) : (
              <Link to="/login" className="hover:text-white font-medium">
                Admin / Staff Portal
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Main Sticky E-Commerce Header */}
      <header className="sticky top-0 z-40 bg-[#0F172A] text-white shadow-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-14 sm:h-16 py-2 sm:py-0 flex items-center justify-between gap-2 sm:gap-5">
          {/* Left: Mobile Menu & Brand Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open Categories Menu"
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link to="/" className="flex items-center gap-1.5 sm:gap-2">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-600 flex items-center justify-center font-extrabold text-sm sm:text-lg text-white shadow-md shadow-blue-600/30 shrink-0">
                SF
              </div>
              <div className="leading-tight">
                <span className="font-extrabold text-sm sm:text-lg tracking-tight text-white block">StockFlow</span>
                <span className="hidden sm:block text-[10px] text-blue-400 font-semibold uppercase tracking-wider">
                  Smart Commerce
                </span>
              </div>
            </Link>

            {/* Desktop Delivery Postal Code Selector */}
            <button
              type="button"
              onClick={() => {
                setPincodeInput(deliveryPincode);
                setCityInput(deliveryCity);
                setLocationModalOpen(true);
              }}
              className="hidden lg:flex items-center gap-2 ml-2 px-2.5 py-1.5 rounded-xl hover:bg-slate-800/80 border border-slate-800 text-left transition-colors"
            >
              <MapPin className="w-4 h-4 text-blue-400 shrink-0" />
              <div className="leading-tight">
                <span className="text-[10px] text-slate-400 block">Deliver to {deliveryCity}</span>
                <span className="text-xs font-bold font-mono text-white">{deliveryPincode}</span>
              </div>
            </button>
          </div>

          {/* Center: Desktop/Tablet Product Search Bar with Instant Suggestions */}
          <div className="hidden md:block flex-1 max-w-2xl relative">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Search laptops, smartphones, headphones, cameras, SKUs..."
                className="w-full pl-4 pr-11 py-2.5 text-xs sm:text-sm rounded-xl bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-inner"
              />
              <button
                type="submit"
                aria-label="Search Products"
                className="absolute right-1.5 p-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {/* Live Search Suggestions Dropdown */}
            {showSuggestions && searchQuery.trim().length >= 2 && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShowSuggestions(false)} />
                <div className="absolute left-0 right-0 mt-2 bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden z-40">
                  {suggestionsData?.products?.length > 0 ? (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {suggestionsData.products.map((prod) => (
                        <button
                          key={prod._id}
                          type="button"
                          onClick={() => {
                            setShowSuggestions(false);
                            navigate(`/products/${prod.slug || prod._id}`);
                          }}
                          className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 text-left text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={prod.imageUrl}
                              alt={prod.name}
                              className="w-9 h-9 rounded-lg object-cover bg-slate-100 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white truncate">{prod.name}</p>
                              <p className="text-[11px] text-blue-600 font-semibold">{prod.brand}</p>
                            </div>
                          </div>
                          <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                            {formatCurrency(prod.sellingPrice)}
                          </span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleSearchSubmit}
                        className="w-full py-2.5 text-center text-xs font-bold text-blue-600 bg-slate-50 dark:bg-slate-800/60 hover:underline"
                      >
                        See all results for &ldquo;{searchQuery}&rdquo; →
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 text-center text-xs text-slate-400">
                      Press Enter to search catalog for &ldquo;{searchQuery}&rdquo;
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Right: Theme Toggle, Wishlist, Cart & Account Dropdown */}
          <div className="flex items-center gap-0.5 sm:gap-2.5 shrink-0">
            {/* Tablet Pincode Chip (sm..lg) */}
            <button
              type="button"
              onClick={() => {
                setPincodeInput(deliveryPincode);
                setCityInput(deliveryCity);
                setLocationModalOpen(true);
              }}
              className="hidden sm:flex lg:hidden items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/90 border border-slate-700 text-[11px] font-mono text-blue-300"
              title="Delivery Pincode"
            >
              <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>{deliveryPincode}</span>
            </button>

            <button
              type="button"
              onClick={() => dispatch(toggleTheme())}
              aria-label="Toggle Theme"
              className="p-1.5 sm:p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Wishlist Link */}
            <Link
              to="/wishlist"
              className="relative p-1.5 sm:p-2 rounded-xl text-slate-200 hover:text-white hover:bg-slate-800 transition-colors flex items-center gap-1.5"
              title="Wishlist"
            >
              <Heart className="w-4 h-4 sm:w-5 sm:h-5" />
              {wishlistCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-rose-500 text-white text-[9px] sm:text-[10px] font-extrabold flex items-center justify-center">
                  {wishlistCount}
                </span>
              )}
            </Link>

            {/* Shopping Cart Link */}
            <Link
              to="/cart"
              className="relative px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1 sm:gap-2 shadow-xs transition-all"
            >
              <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden sm:inline">Cart</span>
              <span className="px-1.5 py-0.2 rounded-full bg-white text-blue-700 font-extrabold text-[10px] sm:text-[11px]">
                {cartItemCount}
              </span>
            </Link>

            {/* Account / Login Dropdown */}
            <div className="relative">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((v) => !v)}
                  className="flex items-center gap-1.5 sm:gap-2 p-1 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-800 border border-slate-800 transition-colors text-xs"
                >
                  <div className="w-7 h-7 rounded-full bg-blue-500/20 border border-blue-400/40 text-blue-300 font-bold flex items-center justify-center text-[11px]">
                    {user?.name?.slice(0, 2).toUpperCase() || 'U'}
                  </div>
                  <div className="hidden md:block text-left leading-tight">
                    <span className="text-[10px] text-slate-400 block">Hello, {user?.name?.split(' ')[0]}</span>
                    <span className="font-bold text-white flex items-center gap-0.5">
                      Account <ChevronDown className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              ) : (
                <Link
                  to="/login"
                  className="px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-bold text-white flex items-center gap-1"
                >
                  <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-400" />
                  <span className="hidden sm:inline">Sign In</span>
                </Link>
              )}

              {accountMenuOpen && isAuthenticated && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setAccountMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl py-2 z-40 text-xs">
                    <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{user?.name}</p>
                      <p className="text-slate-400 truncate">{user?.email}</p>
                      <span className="mt-1 inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        {user?.role} Account
                      </span>
                    </div>

                    {isStaffOrAdmin && (
                      <Link
                        to="/admin"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50/50 dark:hover:bg-slate-800"
                      >
                        <LayoutDashboard className="w-4 h-4" />
                        Open Admin / ERP Dashboard
                      </Link>
                    )}

                    <Link
                      to="/account"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <User className="w-4 h-4 text-slate-400" />
                      My Account Overview
                    </Link>
                    <Link
                      to="/account/orders"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <PackageCheck className="w-4 h-4 text-slate-400" />
                      My Orders & Tracking
                    </Link>
                    <Link
                      to="/wishlist"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Heart className="w-4 h-4 text-slate-400" />
                      Saved Wishlist ({wishlistCount})
                    </Link>
                    <Link
                      to="/account/addresses"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <MapPin className="w-4 h-4 text-slate-400" />
                      Saved Addresses
                    </Link>

                    <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-1">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-rose-600 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Dedicated Full-Width Mobile Search + Pincode Bar (< md screens) */}
        <div className="md:hidden px-3 pb-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPincodeInput(deliveryPincode);
              setCityInput(deliveryCity);
              setLocationModalOpen(true);
            }}
            className="sm:hidden flex items-center gap-1 px-2 py-2 rounded-xl bg-slate-800 border border-slate-700 text-[11px] font-mono text-blue-300 shrink-0"
            title="Delivery Pincode"
          >
            <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span>{deliveryPincode}</span>
          </button>
          <form onSubmit={handleSearchSubmit} className="relative flex-1 flex items-center">
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setShowSuggestions(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="Search electronics, laptops, mobiles..."
              className="w-full pl-3.5 pr-9 py-2 text-xs rounded-xl bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              aria-label="Search Products Mobile"
              className="absolute right-1 p-1.5 rounded-lg bg-blue-600 text-white"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

        {/* Dynamic Category Navigation Bar */}
        <div className="bg-slate-900/95 border-t border-slate-800/80">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 flex items-center gap-1 overflow-x-auto py-2 no-scrollbar">
            {STATIC_CATEGORY_BAR.map((cat) => (
              <NavLink
                key={cat.slug}
                to={cat.path}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`
                }
              >
                {cat.name}
              </NavLink>
            ))}
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 bg-[#0F172A] text-white h-full flex flex-col justify-between p-5 z-10 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <span className="font-extrabold text-base">StockFlow Categories</span>
                <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1 text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-4 space-y-1">
                {STATIC_CATEGORY_BAR.map((cat) => (
                  <Link
                    key={cat.slug}
                    to={cat.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className="block px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 space-y-2 text-xs">
              {isStaffOrAdmin && (
                <Link
                  to="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block w-full py-2.5 text-center rounded-xl bg-blue-600 text-white font-bold"
                >
                  Open Admin Dashboard
                </Link>
              )}
              <Link
                to="/account/orders"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 text-slate-400 hover:text-white"
              >
                Track My Orders
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Main Storefront Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Customer Service Trust Banner */}
      <section className="bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 py-8 px-4 mt-12">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Express Insured Delivery</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Dispatched directly from our Mumbai, Bengaluru & Delhi NCR hubs.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Official Brand Warranty & GST</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                100% genuine sealed electronics with downloadable A4 GST Tax Invoice.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 shrink-0">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">7-Day Easy Replacement</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Hassle-free returns and instant inventory restocking verification.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Secure Payments & COD</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Pay via Razorpay (UPI, Cards, NetBanking) or Cash on Delivery.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Complete Professional Footer */}
      <footer className="bg-[#0B1120] text-slate-400 text-xs border-t border-slate-800 pb-16 md:pb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          <div className="lg:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center font-extrabold text-white">
                SF
              </div>
              <span className="text-lg font-extrabold text-white">StockFlow Smart Commerce</span>
            </div>
            <p className="text-slate-400 leading-relaxed max-w-sm">
              India’s premier omni-channel electronics storefront powered by real-time multi-warehouse ACID inventory,
              POS billing, and automated GST compliance.
            </p>
            <p className="text-[11px] font-mono text-slate-500">
              GSTIN: 27AABCS1429B1Z5 • Registered Hub: MIDC Andheri East, Mumbai 400093
            </p>
          </div>

          <div>
            <h5 className="font-bold text-white uppercase tracking-wider mb-3">Top Categories</h5>
            <ul className="space-y-2">
              <li><Link to="/category/laptops" className="hover:text-white">Flagship Laptops</Link></li>
              <li><Link to="/category/mobiles" className="hover:text-white">5G Smartphones</Link></li>
              <li><Link to="/category/headphones" className="hover:text-white">ANC Headphones</Link></li>
              <li><Link to="/category/cameras" className="hover:text-white">Mirrorless Cameras</Link></li>
              <li><Link to="/category/gaming" className="hover:text-white">PlayStation & Gaming</Link></li>
            </ul>
          </div>

          <div>
            <h5 className="font-bold text-white uppercase tracking-wider mb-3">Customer Account</h5>
            <ul className="space-y-2">
              <li><Link to="/account" className="hover:text-white">My Profile</Link></li>
              <li><Link to="/account/orders" className="hover:text-white">Order Tracking</Link></li>
              <li><Link to="/wishlist" className="hover:text-white">My Wishlist</Link></li>
              <li><Link to="/cart" className="hover:text-white">Shopping Cart</Link></li>
              <li><Link to="/deals" className="hover:text-white">Today&apos;s Best Deals</Link></li>
            </ul>
          </div>

          <div>
            <h5 className="font-bold text-white uppercase tracking-wider mb-3">Enterprise Portals</h5>
            <ul className="space-y-2">
              <li><Link to="/admin" className="hover:text-white text-blue-400 font-semibold">Admin ERP Dashboard</Link></li>
              <li><Link to="/admin/pos" className="hover:text-white">Offline POS Terminal</Link></li>
              <li><Link to="/admin/inventory" className="hover:text-white">Warehouse Inventory</Link></li>
              <li><Link to="/admin/orders" className="hover:text-white">Order Fulfillment</Link></li>
              <li><Link to="/login" className="hover:text-white">Employee Sign In</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800/80 py-4 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500 text-center sm:text-left">
            <span>© 2026 StockFlow Smart Commerce & Inventory Management System. All rights reserved.</span>
            <span>Unified MongoDB Replica Set • Storefront + Admin + POS Connected</span>
          </div>
        </div>
      </footer>

      {/* Sticky Mobile Bottom Shopping Navigation Bar (< md screens) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-2 py-1.5 pb-safe grid grid-cols-5 text-[10px] font-bold text-slate-500 dark:text-slate-400 shadow-lg no-print">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl ${
              isActive ? 'text-blue-600 dark:text-blue-400' : ''
            }`
          }
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </NavLink>
        <NavLink
          to="/products"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl ${
              isActive ? 'text-blue-600 dark:text-blue-400' : ''
            }`
          }
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Catalog</span>
        </NavLink>
        <NavLink
          to="/deals"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl ${
              isActive ? 'text-blue-600 dark:text-blue-400' : ''
            }`
          }
        >
          <Zap className="w-4 h-4" />
          <span>Deals</span>
        </NavLink>
        <NavLink
          to="/cart"
          className={({ isActive }) =>
            `relative flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl ${
              isActive ? 'text-blue-600 dark:text-blue-400' : ''
            }`
          }
        >
          <div className="relative">
            <ShoppingCart className="w-4 h-4" />
            {cartItemCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 px-1 min-w-[15px] h-[15px] rounded-full bg-blue-600 text-white text-[9px] font-extrabold flex items-center justify-center">
                {cartItemCount}
              </span>
            )}
          </div>
          <span>Cart</span>
        </NavLink>
        <NavLink
          to={isAuthenticated ? '/account' : '/login'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl ${
              isActive ? 'text-blue-600 dark:text-blue-400' : ''
            }`
          }
        >
          <User className="w-4 h-4" />
          <span>{isAuthenticated ? 'Account' : 'Sign In'}</span>
        </NavLink>
      </nav>

      {/* Delivery Location Pincode Modal */}
      <ModalDialog
        isOpen={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        title="Choose Your Delivery Location"
        subtitle="Enter your 6-digit Indian postal code to check instant hub availability and estimated delivery dates."
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            dispatch(setDeliveryLocation({ pincode: pincodeInput, city: cityInput }));
            setLocationModalOpen(false);
            toast.success(`Delivery location updated to ${cityInput} (${pincodeInput})`);
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">City</label>
            <input
              type="text"
              required
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="e.g. Mumbai, Bengaluru, New Delhi"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">6-Digit Postal Code / Pincode</label>
            <input
              type="text"
              required
              pattern="[0-9]{6}"
              maxLength={6}
              value={pincodeInput}
              onChange={(e) => setPincodeInput(e.target.value)}
              placeholder="400093"
              className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLocationModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-blue-600 text-white font-bold">
              Apply Location
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
