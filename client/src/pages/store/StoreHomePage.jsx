import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Sparkles,
  Flame,
  Zap,
  Award,
  Clock,
  ChevronLeft,
  ChevronRight,
  Ticket,
  Mail,
  Laptop,
  Smartphone,
  Monitor,
  Tablet,
  Headphones,
  Watch,
  Camera,
  Gamepad2,
  Cpu,
  Wifi,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import StoreProductCard from '../../components/storefront/StoreProductCard';

const CATEGORY_ICONS = {
  Smartphone,
  Laptop,
  Monitor,
  Tablet,
  Headphones,
  Watch,
  Camera,
  Gamepad2,
  Cpu,
  Wifi,
};

export default function StoreHomePage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useSelector((state) => state.auth);
  const { recentlyViewed } = useSelector((state) => state.storeCart);

  const [activeSlide, setActiveSlide] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState('');

  const { data: homeData, isLoading } = useQuery({
    queryKey: ['storefront-home'],
    queryFn: async () => {
      const res = await api.get('/storefront/home');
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

  const wishlistIds = (wishlistData || []).map((p) => String(p._id));
  const heroBanners = homeData?.banners?.hero || [];
  const promoBanners = homeData?.banners?.promo || [];
  const categories = homeData?.categories || [];
  const brands = homeData?.brands || [];
  const coupons = homeData?.coupons || [];
  const sections = homeData?.sections || {};

  useEffect(() => {
    if (heroBanners.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % heroBanners.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [heroBanners.length]);

  const currentHero = heroBanners[activeSlide] || {
    title: 'Next-Gen Flagship Laptops & AI Workstations',
    subtitle: 'Official Apple, Lenovo, Dell, Sony & Samsung electronics with instant GST Tax Invoice.',
    badgeText: 'STOCKFLOW SMART COMMERCE',
    buttonText: 'Explore Catalog',
    linkUrl: '/products',
    imageUrl: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=1400&q=85',
  };

  return (
    <div className="space-y-12 pb-8">
      {/* 1. Hero Promotional Banner Carousel */}
      <section className="relative bg-gradient-to-r from-slate-950 via-blue-950 to-indigo-950 text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5 z-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30">
              <Sparkles className="w-3.5 h-3.5" />
              {currentHero.badgeText || 'FLAGSHIP ELECTRONICS'}
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight text-white">
              {currentHero.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
              {currentHero.subtitle}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate(currentHero.linkUrl || '/products')}
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm inline-flex items-center gap-2 shadow-lg shadow-blue-600/30 transition-all"
              >
                <span>{currentHero.buttonText || 'Shop Now'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                to="/deals"
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm border border-white/15 backdrop-blur-xs transition-all"
              >
                View Today&apos;s Deals
              </Link>
            </div>

            {/* Carousel Indicators */}
            {heroBanners.length > 1 && (
              <div className="pt-4 flex items-center gap-2">
                {heroBanners.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    className={`h-2 rounded-full transition-all ${
                      activeSlide === idx ? 'w-8 bg-blue-500' : 'w-2 bg-slate-600 hover:bg-slate-400'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 relative">
            <div className="relative rounded-2xl overflow-hidden border border-white/15 shadow-2xl aspect-[16/11] bg-slate-900">
              <img
                src={currentHero.imageUrl}
                alt={currentHero.title}
                className="w-full h-full object-cover transition-all duration-500"
              />
            </div>
            {heroBanners.length > 1 && (
              <div className="absolute -bottom-3 right-4 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveSlide((prev) => (prev - 1 + heroBanners.length) % heroBanners.length)}
                  className="p-2 rounded-full bg-slate-900/90 border border-slate-700 text-white hover:bg-blue-600"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSlide((prev) => (prev + 1) % heroBanners.length)}
                  className="p-2 rounded-full bg-slate-900/90 border border-slate-700 text-white hover:bg-blue-600"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        {/* Active Coupon Strip */}
        {coupons.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {coupons.slice(0, 3).map((c) => (
              <div
                key={c._id}
                className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-900 dark:to-slate-900 border border-blue-200/80 dark:border-blue-900/60 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-blue-600 text-white shrink-0">
                    <Ticket className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{c.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{c.description}</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-dashed border-blue-400 font-mono font-extrabold text-xs text-blue-600 dark:text-blue-400 shrink-0">
                  {c.code}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* 2. Shop by Category Section */}
        <section>
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Shop by Category</h2>
              <p className="text-xs text-slate-500">Explore our 10 specialized electronics departments</p>
            </div>
            <Link to="/products" className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1">
              View All Categories <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-3">
            {categories.map((cat) => {
              const IconComp = CATEGORY_ICONS[cat.icon] || Laptop;
              return (
                <Link
                  key={cat._id}
                  to={`/category/${cat.slug}`}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-blue-500 hover:shadow-md transition-all text-center group flex flex-col items-center justify-between"
                >
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-slate-800 text-blue-600 dark:text-blue-400 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors">
                    <IconComp className="w-6 h-6" />
                  </div>
                  <div className="mt-2.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">{cat.name}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{cat.totalProducts || 6} items</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 3. Trending Electronics Section */}
        <section>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Trending Electronics</h2>
                <p className="text-xs text-slate-500">Most popular flagship devices right now</p>
              </div>
            </div>
            <Link to="/products?trendingOnly=true" className="text-xs font-bold text-blue-600 hover:underline">
              Explore All →
            </Link>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {(sections.trending || []).slice(0, 8).map((prod) => (
                <StoreProductCard key={prod._id} product={prod} wishlistIds={wishlistIds} />
              ))}
            </div>
          )}
        </section>

        {/* 4. Today's Best Deals Section */}
        <section className="p-6 rounded-3xl bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-600 text-white">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-white">Today&apos;s Best Deals & Flash Offers</h2>
                <p className="text-xs text-blue-200">Highest percentage savings across verified electronics</p>
              </div>
            </div>
            <Link
              to="/deals"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
            >
              View All Flash Deals →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(sections.bestDeals || []).slice(0, 4).map((prod) => (
              <StoreProductCard key={prod._id} product={prod} wishlistIds={wishlistIds} />
            ))}
          </div>
        </section>

        {/* 5. Featured Products Section */}
        <section>
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Editor&apos;s Featured Flagships</h2>
                <p className="text-xs text-slate-500">Handpicked workstation laptops, cameras, and audio</p>
              </div>
            </div>
            <Link to="/products?featuredOnly=true" className="text-xs font-bold text-blue-600 hover:underline">
              See All Featured →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(sections.featured || []).slice(0, 4).map((prod) => (
              <StoreProductCard key={prod._id} product={prod} wishlistIds={wishlistIds} />
            ))}
          </div>
        </section>

        {/* 9. Mid-Page Promotional Offer Banner */}
        {promoBanners.length > 0 && (
          <section className="rounded-3xl bg-gradient-to-r from-blue-600 to-indigo-700 text-white p-6 sm:p-10 flex flex-col lg:flex-row items-center justify-between gap-6 shadow-lg">
            <div className="space-y-2 max-w-2xl">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-white/20">
                {promoBanners[0].badgeText}
              </span>
              <h3 className="text-2xl sm:text-3xl font-extrabold">{promoBanners[0].title}</h3>
              <p className="text-xs sm:text-sm text-blue-100">{promoBanners[0].subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate(promoBanners[0].linkUrl || '/deals')}
              className="px-6 py-3 rounded-xl bg-white text-blue-700 font-extrabold text-xs sm:text-sm shadow-md hover:bg-blue-50 shrink-0"
            >
              {promoBanners[0].buttonText || 'Shop Deals'} →
            </button>
          </section>
        )}

        {/* 6 & 7. Latest Arrivals & Best-Selling Products */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Latest Arrivals</h2>
              <Link to="/products?sortBy=newest" className="text-xs font-bold text-blue-600 hover:underline">
                View All →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(sections.latestArrivals || []).slice(0, 2).map((prod) => (
                <StoreProductCard key={prod._id} product={prod} wishlistIds={wishlistIds} />
              ))}
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Best-Selling Electronics</h2>
              <Link to="/products?sortBy=popularity" className="text-xs font-bold text-blue-600 hover:underline">
                View All →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(sections.bestSellers || []).slice(0, 2).map((prod) => (
                <StoreProductCard key={prod._id} product={prod} wishlistIds={wishlistIds} />
              ))}
            </div>
          </section>
        </div>

        {/* 8. Top Official Brands Section */}
        <section>
          <div className="mb-4">
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Official Brand Partners</h2>
            <p className="text-xs text-slate-500">Click any brand to filter authorized products</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {brands.slice(0, 12).map((b) => (
              <button
                key={b._id}
                type="button"
                onClick={() => navigate(`/products?brand=${encodeURIComponent(b.name)}`)}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-blue-500 hover:shadow-sm transition-all text-center group"
              >
                <span className="text-sm font-extrabold text-slate-800 dark:text-white group-hover:text-blue-600 block">
                  {b.name}
                </span>
                <span className="text-[10px] text-slate-400 line-clamp-1 mt-0.5 block">
                  {b.tagline || 'Authorized Partner'}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* 11. Recently Viewed Products (If available in browsing session) */}
        {recentlyViewed.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-4">
              <Clock className="w-4 h-4 text-blue-600" />
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Recently Viewed By You</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {recentlyViewed.slice(0, 4).map((prod) => (
                <StoreProductCard key={prod._id} product={prod} wishlistIds={wishlistIds} />
              ))}
            </div>
          </section>
        )}

        {/* 12. Newsletter Subscription */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-lg">
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Mail className="w-5 h-5 text-blue-600" />
              Subscribe to StockFlow Tech Alerts
            </h3>
            <p className="text-xs text-slate-500">
              Get early access to flagship launches, GPU restocks, and B2B GST promotional coupon codes.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newsletterEmail.trim()) return;
              toast.success(`Subscribed ${newsletterEmail} to StockFlow Tech Alerts!`);
              setNewsletterEmail('');
            }}
            className="flex w-full md:w-auto items-center gap-2"
          >
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your email address..."
              className="w-full md:w-72 px-4 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shrink-0"
            >
              Subscribe
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
