import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  ShieldCheck,
  Lock,
  Mail,
  User,
  Phone,
  ArrowRight,
  Loader2,
  Boxes,
  BarChart3,
  CheckCircle2,
  KeyRound,
  Store,
  ShoppingBag,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import { setCredentials, clearGuestCart } from '../../store';

const DEMO_ACCOUNTS = [
  {
    role: 'Customer',
    email: 'customer@stockflow.in',
    password: 'Demo@1234',
    desc: 'Shop electronics, track orders & invoices',
    badge: 'bg-sky-100 text-sky-700 border-sky-200',
  },
  {
    role: 'Admin',
    email: 'admin@stockflow.in',
    password: 'Demo@1234',
    desc: 'Full ERP, storefront CMS, profit & settings',
    badge: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  },
  {
    role: 'Manager',
    email: 'manager@stockflow.in',
    password: 'Demo@1234',
    desc: 'Products, purchases, orders & inventory',
    badge: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  },
  {
    role: 'POS Staff',
    email: 'staff@stockflow.in',
    password: 'Demo@1234',
    desc: 'POS billing, order packing & invoices',
    badge: 'bg-amber-100 text-amber-700 border-amber-200',
  },
];

export default function AuthPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const guestItems = useSelector((state) => state.storeCart?.guestItems || []);

  const initialMode =
    location.pathname === '/register'
      ? 'register'
      : location.pathname === '/forgot-password'
        ? 'forgot'
        : location.pathname === '/reset-password'
          ? 'reset'
          : 'login';

  const [mode, setMode] = useState(initialMode);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (location.pathname === '/register') setMode('register');
    else if (location.pathname === '/forgot-password') setMode('forgot');
    else if (location.pathname === '/reset-password') setMode('reset');
    else if (location.pathname === '/login') setMode('login');
  }, [location.pathname]);

  const [formData, setFormData] = useState({
    name: '',
    email: 'customer@stockflow.in',
    password: 'Demo@1234',
    phone: '',
    resetToken: '',
    newPassword: '',
  });

  const completeLoginNavigation = async (authPayload) => {
    dispatch(setCredentials(authPayload));
    const loggedInUser = authPayload.user;

    // Merge guest cart items if present
    if (guestItems.length > 0) {
      try {
        await api.post('/cart/merge', {
          items: guestItems.map((g) => ({
            productId: g.productId || g.product?._id,
            quantity: g.quantity || 1,
          })),
        });
        dispatch(clearGuestCart());
      } catch {
        // Non-fatal
      }
    }

    const redirectTo = searchParams.get('redirect');
    if (redirectTo) {
      navigate(redirectTo);
      return;
    }

    if (loggedInUser?.role === 'customer') {
      navigate('/');
    } else {
      navigate('/admin');
    }
  };

  const handleDemoFill = async (account) => {
    setFormData((prev) => ({
      ...prev,
      email: account.email,
      password: account.password,
    }));
    setIsLoading(true);
    try {
      const res = await api.post('/auth/login', {
        email: account.email,
        password: account.password,
      });
      toast.success(`Signed in as ${res.data.data.user.name} (${res.data.data.user.role})`);
      await completeLoginNavigation(res.data.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      if (mode === 'login') {
        const res = await api.post('/auth/login', {
          email: formData.email,
          password: formData.password,
        });
        toast.success(`Welcome back, ${res.data.data.user.name}`);
        await completeLoginNavigation(res.data.data);
      } else if (mode === 'register') {
        const res = await api.post('/auth/register', {
          name: formData.name,
          email: formData.email,
          password: formData.password,
          phone: formData.phone,
        });
        toast.success('Account created! Welcome to StockFlow.');
        await completeLoginNavigation(res.data.data);
      } else if (mode === 'forgot') {
        const res = await api.post('/auth/forgot-password', {
          email: formData.email,
        });
        const token = res.data?.data?.resetToken;
        if (token) {
          setFormData((prev) => ({ ...prev, resetToken: token }));
          setMode('reset');
          toast.success('Reset token generated and pre-filled for demonstration.');
        } else {
          toast.success(res.data.message);
          setMode('login');
        }
      } else if (mode === 'reset') {
        await api.post('/auth/reset-password', {
          token: formData.resetToken,
          newPassword: formData.newPassword,
        });
        toast.success('Password reset complete! Please sign in.');
        setMode('login');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Authentication request failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 dark:bg-slate-950">
      {/* Left Enterprise Showcase Column */}
      <div className="hidden lg:flex lg:col-span-7 bg-[#0F172A] text-white p-12 flex-col justify-between relative overflow-hidden">
        <div>
          <div className="flex items-center justify-between">
            <Link to="/" className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center font-extrabold text-xl shadow-lg shadow-indigo-600/30">
                SF
              </div>
              <div>
                <span className="text-xl font-bold tracking-tight block">StockFlow Smart Commerce</span>
                <span className="text-xs text-slate-400">
                  Omni-Channel Electronics Storefront + Multi-Warehouse ERP
                </span>
              </div>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              <Store className="w-4 h-4 text-emerald-400" />
              Browse Storefront
            </Link>
          </div>

          <div className="mt-14 max-w-xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-400/20">
              <ShieldCheck className="w-3.5 h-3.5" />
              Unified Storefront + ACID Transactional Inventory
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight leading-tight text-white">
              One live database powering customer shopping and warehouse operations.
            </h1>
            <p className="mt-4 text-slate-400 text-base leading-relaxed">
              Shop 60+ flagship electronics with instant GST tax invoices, or sign in as Admin/Staff to publish products, fulfill customer orders, and run barcode POS billing.
            </p>
          </div>

          {/* Architecture Highlights */}
          <div className="mt-10 grid grid-cols-2 gap-4 max-w-xl">
            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800">
              <ShoppingBag className="w-5 h-5 text-indigo-400 mb-2" />
              <h3 className="text-sm font-bold text-white">Live Storefront Sync</h3>
              <p className="text-xs text-slate-400 mt-1">
                Publishing a product in Admin immediately exposes it on the customer website with real-time stock.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800">
              <BarChart3 className="w-5 h-5 text-emerald-400 mb-2" />
              <h3 className="text-sm font-bold text-white">Zero-Oversell ACID Engine</h3>
              <p className="text-xs text-slate-400 mt-1">
                Online checkout and offline POS share atomic MongoDB replica-set stock reservations and WAC profit tracking.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-800/80 pt-6">
          <span>Default Currency: INR (₹) • Timezone: Asia/Kolkata</span>
          <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
            <CheckCircle2 className="w-4 h-4" />
            60 Electronics • 10 Categories • 12 Brands • 50 Orders Seeded
          </span>
        </div>
      </div>

      {/* Right Authentication Form Column */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-between mb-6 lg:hidden">
            <Link to="/" className="flex items-center gap-2 font-extrabold text-slate-900 dark:text-white">
              <span className="h-8 w-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-sm">
                SF
              </span>
              StockFlow
            </Link>
            <Link
              to="/"
              className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1"
            >
              <Store className="w-3.5 h-3.5" /> Back to Store
            </Link>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              {mode === 'login' && 'Sign in to StockFlow'}
              {mode === 'register' && 'Create Customer Account'}
              {mode === 'forgot' && 'Reset Your Password'}
              {mode === 'reset' && 'Set New Password'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {mode === 'login' && 'Choose a 1-click demo role below or sign in with your credentials.'}
              {mode === 'register' && 'Create a customer shopping account to place orders & track deliveries.'}
              {mode === 'forgot' && 'Enter your registered email address to generate a reset token.'}
              {mode === 'reset' && 'Enter your reset token and choose a new password.'}
            </p>
          </div>

          {/* One-Click Demo Login Cards */}
          {mode === 'login' && (
            <div className="mb-6">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Instant One-Click Demo Roles (Password: Demo@1234)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    disabled={isLoading}
                    onClick={() => handleDemoFill(acc)}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500 dark:hover:border-indigo-500 text-left transition-all shadow-2xs group cursor-pointer"
                  >
                    <span className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded border ${acc.badge}`}>
                      {acc.role}
                    </span>
                    <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2">
                      {acc.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Aarav Verma"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="9820112233"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>
              </>
            )}

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="name@stockflow.in"
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {(mode === 'login' || mode === 'register') && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => setMode('forgot')}
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {mode === 'reset' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Reset Token
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={formData.resetToken}
                      onChange={(e) => setFormData({ ...formData, resetToken: e.target.value })}
                      className="w-full pl-10 pr-4 py-2.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={formData.newPassword}
                      onChange={(e) => setFormData({ ...formData, newPassword: e.target.value })}
                      placeholder="Minimum 8 characters"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {mode === 'login' && 'Sign In'}
                    {mode === 'register' && 'Create Customer Account'}
                    {mode === 'forgot' && 'Generate Reset Link'}
                    {mode === 'reset' && 'Update Password'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {mode === 'login' ? (
              <>
                New customer?{' '}
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="font-semibold text-indigo-600 hover:underline"
                >
                  Create a customer account
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setMode('login')}
                className="font-semibold text-indigo-600 hover:underline"
              >
                ← Back to Sign In
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
