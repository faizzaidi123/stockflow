import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  ScanBarcode,
  Package,
  Layers,
  Boxes,
  Warehouse,
  ShoppingBag,
  ShoppingCart,
  FileText,
  CreditCard,
  Truck,
  Users,
  BarChart3,
  Bell,
  UserCog,
  History,
  Settings,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Search,
  Plus,
  Sun,
  Moon,
  LogOut,
  ChevronDown,
  ShieldCheck,
  ArrowRight,
  Building2,
  Award,
  Ticket,
  Image as ImageIcon,
  Star,
  Store,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../services/api';
import {
  toggleSidebar,
  setMobileSidebarOpen,
  toggleTheme,
  setSelectedWarehouseId,
  setCommandPaletteOpen,
  clearCredentials,
} from '../store';
import { SIDEBAR_GROUPS } from '../constants/navigation';
import { cn, formatCurrency } from '../utils/formatters';

const ICON_MAP = {
  LayoutDashboard,
  ScanBarcode,
  Package,
  Layers,
  Boxes,
  Warehouse,
  ShoppingBag,
  ShoppingCart,
  FileText,
  CreditCard,
  Truck,
  Users,
  BarChart3,
  Bell,
  UserCog,
  History,
  Settings,
  Award,
  Ticket,
  Image: ImageIcon,
  Star,
};

export default function AppLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const { user } = useSelector((state) => state.auth);
  const { sidebarCollapsed, mobileSidebarOpen, theme, selectedWarehouseId, commandPaletteOpen } = useSelector(
    (state) => state.ui
  );

  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  // Apply dark class on mount
  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // Ctrl+K shortcut for Global Search Command Palette
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        dispatch(setCommandPaletteOpen(!commandPaletteOpen));
      }
      if (e.key === 'Escape' && commandPaletteOpen) {
        dispatch(setCommandPaletteOpen(false));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandPaletteOpen, dispatch]);

  // Fetch Warehouses for Top Bar Selector
  const { data: warehousesData } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => {
      const res = await api.get('/warehouses');
      return res.data.data || [];
    },
  });

  // Fetch Unread Notifications for Top Bar
  const { data: notifData } = useQuery({
    queryKey: ['notifications-header'],
    queryFn: async () => {
      const res = await api.get('/notifications?limit=8');
      return res.data;
    },
    refetchInterval: 30000,
  });

  // Global search results
  const { data: searchResults, isFetching: searchLoading } = useQuery({
    queryKey: ['global-search', globalSearchQuery],
    queryFn: async () => {
      if (!globalSearchQuery || globalSearchQuery.trim().length < 2) return null;
      const res = await api.get(`/search?q=${encodeURIComponent(globalSearchQuery.trim())}`);
      return res.data.data;
    },
    enabled: commandPaletteOpen && globalSearchQuery.trim().length >= 2,
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => api.patch('/notifications/read-all'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-header'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('All notifications marked as read');
    },
  });

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network error on logout
    }
    dispatch(clearCredentials());
    queryClient.clear();
    toast.success('Signed out of StockFlow');
    navigate('/login');
  };

  const unreadCount = notifData?.unreadCount || 0;
  const recentNotifications = notifData?.data || [];
  const warehouses = warehousesData || [];

  // Breadcrumb segments
  const pathSegments = location.pathname.split('/').filter(Boolean);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          onClick={() => dispatch(setMobileSidebarOpen(false))}
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={cn(
          'fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col bg-[#0F172A] text-slate-300 border-r border-slate-800 transition-all duration-200 select-none',
          sidebarCollapsed ? 'w-20' : 'w-64',
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand Logo Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800/80">
          <Link to="/admin" className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-extrabold text-lg shadow-md shadow-indigo-600/30 shrink-0">
              SF
            </div>
            {!sidebarCollapsed && (
              <div className="leading-tight">
                <span className="font-bold text-white tracking-tight text-base block">StockFlow</span>
                <span className="text-[11px] text-slate-400 font-medium block">Commerce & ERP v3.0</span>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => dispatch(toggleSidebar())}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => dispatch(setMobileSidebarOpen(false))}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <div className="px-3 pt-3">
          <Link
            to="/"
            className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition-all"
            title="Visit Customer Shopping Website"
          >
            <Store className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Visit Customer Storefront</span>}
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
          {SIDEBAR_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => item.roles.includes(user?.role || 'staff'));
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.groupLabel}>
                {!sidebarCollapsed && (
                  <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {group.groupLabel}
                  </p>
                )}
                <div className="space-y-1">
                  {visibleItems.map((item) => {
                    const Icon = ICON_MAP[item.icon] || Package;
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        onClick={() => dispatch(setMobileSidebarOpen(false))}
                        title={sidebarCollapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all',
                            isActive
                              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                          )
                        }
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                        </div>
                        {!sidebarCollapsed && item.badge && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                            {item.badge}
                          </span>
                        )}
                        {!sidebarCollapsed && item.path === '/notifications' && unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white">
                            {unreadCount}
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Bottom User Role Badge */}
        <div className="p-3 border-t border-slate-800/80 bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center font-bold text-xs shrink-0">
              {user?.name?.slice(0, 2).toUpperCase() || 'SF'}
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
                <p className="text-[11px] text-slate-400 capitalize flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  {user?.role} Access
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 min-h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-4 lg:px-6 py-2 flex flex-col justify-center gap-2 no-print">
          <div className="flex items-center justify-between gap-2 sm:gap-4 w-full">
            {/* Left: Mobile Menu, Mobile Logo & Breadcrumbs */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => dispatch(setMobileSidebarOpen(true))}
                aria-label="Open Navigation Menu"
                className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>

              <Link to="/dashboard" className="lg:hidden flex items-center gap-1.5 shrink-0">
                <div className="w-7 h-7 rounded-md bg-indigo-600 flex items-center justify-center text-white font-extrabold text-xs">
                  SF
                </div>
                <span className="font-bold text-sm text-slate-900 dark:text-white hidden xs:inline sm:inline">
                  StockFlow
                </span>
              </Link>

              <nav className="hidden lg:flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                <Link to="/dashboard" className="hover:text-indigo-600 transition-colors">
                  StockFlow
                </Link>
                {pathSegments.map((seg, idx) => (
                  <React.Fragment key={idx}>
                    <span className="text-slate-300 dark:text-slate-700">/</span>
                    <span className="capitalize text-slate-800 dark:text-slate-200 font-semibold truncate max-w-[160px]">
                      {seg.replace(/-/g, ' ')}
                    </span>
                  </React.Fragment>
                ))}
              </nav>
            </div>

            {/* Center-Right Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Visit Storefront Link */}
              <Link
                to="/"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 transition-colors shrink-0"
              >
                <Store className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Storefront</span>
              </Link>

              {/* Global Search Trigger */}
              <button
                type="button"
                onClick={() => dispatch(setCommandPaletteOpen(true))}
                aria-label="Global Search"
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg border border-slate-200/80 dark:border-slate-700 transition-all shrink-0"
              >
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="hidden xl:inline">Search products, invoices...</span>
                <span className="hidden md:inline xl:hidden">Search...</span>
                <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-700 text-slate-500">
                  Ctrl K
                </kbd>
              </button>

              {/* Desktop Warehouse Context Selector */}
              <div className="hidden lg:flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700 shrink-0">
                <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <select
                  value={selectedWarehouseId}
                  onChange={(e) => dispatch(setSelectedWarehouseId(e.target.value))}
                  aria-label="Active Warehouse Context"
                  className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer max-w-[160px] xl:max-w-[210px] truncate"
                >
                  <option value="">All Warehouses (Consolidated)</option>
                  {warehouses.map((wh) => (
                    <option key={wh._id} value={wh._id}>
                      {wh.code} — {wh.name.split('(')[0].trim()}
                    </option>
                  ))}
                </select>
              </div>

            {/* Quick-Create Dropdown Button */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setQuickCreateOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-all whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Quick Create</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              </button>

              {quickCreateOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setQuickCreateOpen(false)} />
                  <div className="absolute right-0 mt-2 w-52 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl py-1.5 z-40 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickCreateOpen(false);
                        navigate('/admin/pos');
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
                    >
                      <ScanBarcode className="w-4 h-4 text-indigo-600" />
                      New POS Sale / Invoice
                    </button>
                    {user?.role !== 'staff' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickCreateOpen(false);
                            navigate('/admin/products/create');
                          }}
                          className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
                        >
                          <Package className="w-4 h-4 text-emerald-600" />
                          Publish Storefront Product
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickCreateOpen(false);
                            navigate('/admin/purchases?action=new');
                          }}
                          className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
                        >
                          <ShoppingBag className="w-4 h-4 text-amber-600" />
                          Create Purchase Order
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setQuickCreateOpen(false);
                        navigate('/admin/customers?action=new');
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
                    >
                      <Users className="w-4 h-4 text-sky-600" />
                      Add Customer Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickCreateOpen(false);
                        navigate('/admin/payments?action=new');
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
                    >
                      <CreditCard className="w-4 h-4 text-purple-600" />
                      Record Payment
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Notifications Bell Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifPopoverOpen((v) => !v)}
                className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifPopoverOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifPopoverOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl z-40 overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Notifications ({unreadCount} unread)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllReadMutation.mutate()}
                          className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {recentNotifications.length === 0 ? (
                        <p className="p-6 text-center text-xs text-slate-400">No notifications yet.</p>
                      ) : (
                        recentNotifications.slice(0, 6).map((n) => (
                          <div
                            key={n._id}
                            onClick={() => {
                              setNotifPopoverOpen(false);
                              navigate('/notifications');
                            }}
                            className={cn(
                              'px-4 py-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors',
                              !n.isRead && 'bg-indigo-50/40 dark:bg-indigo-950/20'
                            )}
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                              {n.message}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                    <Link
                      to="/notifications"
                      onClick={() => setNotifPopoverOpen(false)}
                      className="block py-2.5 text-center text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-slate-50 dark:bg-slate-800/50 hover:underline"
                    >
                      View Notification Center
                    </Link>
                  </div>
                </>
              )}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => dispatch(toggleTheme())}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle Light/Dark Mode"
              title="Toggle Theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2 pl-2 pr-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {user?.name?.slice(0, 2).toUpperCase() || 'SF'}
                </div>
                <span className="hidden 2xl:inline text-xs font-semibold text-slate-800 dark:text-slate-200 max-w-[95px] truncate">
                  {user?.name}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {profileMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setProfileMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl py-1.5 z-40 text-xs">
                    <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{user?.name}</p>
                      <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{user?.email}</p>
                      <span className="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {user?.role}
                      </span>
                    </div>
                    <Link
                      to="/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Settings className="w-4 h-4 text-slate-400" />
                      Application Settings
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
          </div>

          {/* Mobile & Tablet Warehouse Context Strip (visible on < lg screens) */}
          <div className="flex lg:hidden items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 text-xs">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <Building2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <select
                value={selectedWarehouseId}
                onChange={(e) => dispatch(setSelectedWarehouseId(e.target.value))}
                aria-label="Mobile Warehouse Context"
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none truncate w-full"
              >
                <option value="">All Warehouses (Consolidated)</option>
                {warehouses.map((wh) => (
                  <option key={wh._id} value={wh._id}>
                    {wh.code} — {wh.name.split('(')[0].trim()}
                  </option>
                ))}
              </select>
            </div>
            <span className="capitalize text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
              {pathSegments[0]?.replace(/-/g, ' ') || 'Overview'}
            </span>
          </div>
        </header>

        {/* Page Content Outlet */}
        <main className="flex-1 p-3 sm:p-4 lg:p-6 max-w-[1600px] w-full mx-auto overflow-x-hidden">
          <Outlet />
        </main>
      </div>

      {/* Global Search Command Palette Modal */}
      {commandPaletteOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
              <Search className="w-4 h-4 text-indigo-600" />
              <input
                type="text"
                autoFocus
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Type SKU, barcode, product name, invoice #, customer or supplier..."
                className="flex-1 text-sm bg-transparent text-slate-900 dark:text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => dispatch(setCommandPaletteOpen(false))}
                className="text-xs px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-500"
              >
                ESC
              </button>
            </div>

            <div className="p-4 max-h-96 overflow-y-auto space-y-4 text-xs">
              {globalSearchQuery.trim().length < 2 ? (
                <div className="text-center py-6 text-slate-400">
                  Type at least 2 characters to search across Products, Invoices, Customers & Suppliers.
                </div>
              ) : searchLoading ? (
                <div className="text-center py-6 text-slate-400">Searching StockFlow database...</div>
              ) : (
                <>
                  {searchResults?.products?.length > 0 && (
                    <div>
                      <p className="font-bold uppercase text-[10px] text-slate-400 mb-1.5">Products</p>
                      <div className="space-y-1">
                        {searchResults.products.map((p) => (
                          <button
                            key={p._id}
                            type="button"
                            onClick={() => {
                              dispatch(setCommandPaletteOpen(false));
                              navigate(`/admin/products/${p._id}`);
                            }}
                            className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                          >
                            <div>
                              <span className="font-semibold text-slate-900 dark:text-white">{p.name}</span>
                              <span className="ml-2 font-mono text-slate-500">{p.sku}</span>
                            </div>
                            <span className="font-mono font-semibold text-indigo-600">
                              {formatCurrency((p.sellingPricePaise || 0) / 100)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults?.invoices?.length > 0 && (
                    <div>
                      <p className="font-bold uppercase text-[10px] text-slate-400 mb-1.5">Tax Invoices</p>
                      <div className="space-y-1">
                        {searchResults.invoices.map((inv) => (
                          <button
                            key={inv._id}
                            type="button"
                            onClick={() => {
                              dispatch(setCommandPaletteOpen(false));
                              navigate(`/admin/invoices/${inv._id}`);
                            }}
                            className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                          >
                            <div>
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {inv.invoiceNumber}
                              </span>
                              <span className="ml-2 text-slate-500">{inv.buyerSnapshot?.name}</span>
                            </div>
                            <span className="font-mono font-semibold">
                              {formatCurrency((inv.grandTotalPaise || 0) / 100)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults?.customers?.length > 0 && (
                    <div>
                      <p className="font-bold uppercase text-[10px] text-slate-400 mb-1.5">Customers</p>
                      <div className="space-y-1">
                        {searchResults.customers.map((c) => (
                          <button
                            key={c._id}
                            type="button"
                            onClick={() => {
                              dispatch(setCommandPaletteOpen(false));
                              navigate(`/customers`);
                            }}
                            className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {c.name} {c.companyName ? `(${c.companyName})` : ''}
                            </span>
                            <span className="text-slate-500">{c.phone}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!searchResults?.products?.length &&
                    !searchResults?.invoices?.length &&
                    !searchResults?.customers?.length && (
                      <div className="text-center py-6 text-slate-400">
                        No matching records found for &ldquo;{globalSearchQuery}&rdquo;.
                      </div>
                    )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
