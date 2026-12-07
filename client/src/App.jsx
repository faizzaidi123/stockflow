import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import AppLayout from './layouts/AppLayout';
import StorefrontLayout from './layouts/StorefrontLayout';
import AuthPage from './features/auth/AuthPage';
import { TableSkeleton } from './components/common';

// Storefront Public & Customer Pages
const StoreHomePage = lazy(() => import('./pages/store/StoreHomePage'));
const StoreCatalogPage = lazy(() => import('./pages/store/StoreCatalogPage'));
const StoreProductDetailPage = lazy(() => import('./pages/store/StoreProductDetailPage'));
const StoreCartPage = lazy(() =>
  import('./pages/store/StoreCartAndCheckoutPages').then((m) => ({ default: m.StoreCartPage }))
);
const StoreWishlistPage = lazy(() =>
  import('./pages/store/StoreCartAndCheckoutPages').then((m) => ({ default: m.StoreWishlistPage }))
);
const StoreCheckoutPage = lazy(() =>
  import('./pages/store/StoreCartAndCheckoutPages').then((m) => ({ default: m.StoreCheckoutPage }))
);
const StoreOrderSuccessPage = lazy(() =>
  import('./pages/store/StoreCartAndCheckoutPages').then((m) => ({ default: m.StoreOrderSuccessPage }))
);

// Customer Account Pages
const CustomerAccountOverviewPage = lazy(() =>
  import('./pages/customer/CustomerAccountPages').then((m) => ({
    default: m.CustomerAccountOverviewPage,
  }))
);
const CustomerOrdersPage = lazy(() =>
  import('./pages/customer/CustomerAccountPages').then((m) => ({
    default: m.CustomerOrdersPage,
  }))
);
const CustomerOrderDetailPage = lazy(() =>
  import('./pages/customer/CustomerAccountPages').then((m) => ({
    default: m.CustomerOrderDetailPage,
  }))
);
const CustomerAddressesPage = lazy(() =>
  import('./pages/customer/CustomerAccountPages').then((m) => ({
    default: m.CustomerAddressesPage,
  }))
);
const CustomerReviewsPage = lazy(() =>
  import('./pages/customer/CustomerAccountPages').then((m) => ({
    default: m.CustomerReviewsPage,
  }))
);
const CustomerSettingsPage = lazy(() =>
  import('./pages/customer/CustomerAccountPages').then((m) => ({
    default: m.CustomerSettingsPage,
  }))
);

// Admin & Staff ERP Pages
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage'));
const ProductsPage = lazy(() =>
  import('./features/products/ProductsPage').then((m) => ({ default: m.ProductsPage }))
);
const ProductDetailsPage = lazy(() =>
  import('./features/products/ProductsPage').then((m) => ({ default: m.ProductDetailsPage }))
);
const CategoriesPage = lazy(() => import('./features/products/CategoriesPage'));
const InventoryPage = lazy(() => import('./features/inventory/InventoryPage'));
const PosBillingPage = lazy(() => import('./features/pos/PosBillingPage'));
const PurchasesPage = lazy(() => import('./features/purchases/PurchasesPage'));
const SalesPage = lazy(() =>
  import('./features/sales/SalesAndInvoicesPages').then((m) => ({ default: m.SalesPage }))
);
const InvoicesPage = lazy(() =>
  import('./features/sales/SalesAndInvoicesPages').then((m) => ({ default: m.InvoicesPage }))
);
const InvoiceDetailsPage = lazy(() =>
  import('./features/sales/SalesAndInvoicesPages').then((m) => ({ default: m.InvoiceDetailsPage }))
);
const SuppliersPage = lazy(() =>
  import('./features/suppliers/PartiesAndPaymentsPages').then((m) => ({ default: m.SuppliersPage }))
);
const CustomersPage = lazy(() =>
  import('./features/suppliers/PartiesAndPaymentsPages').then((m) => ({ default: m.CustomersPage }))
);
const WarehousesPage = lazy(() =>
  import('./features/suppliers/PartiesAndPaymentsPages').then((m) => ({ default: m.WarehousesPage }))
);
const PaymentsPage = lazy(() =>
  import('./features/suppliers/PartiesAndPaymentsPages').then((m) => ({ default: m.PaymentsPage }))
);
const ReportsPage = lazy(() =>
  import('./features/reports/ReportsAndSystemPages').then((m) => ({ default: m.ReportsPage }))
);
const NotificationsPage = lazy(() =>
  import('./features/reports/ReportsAndSystemPages').then((m) => ({ default: m.NotificationsPage }))
);
const UsersPage = lazy(() =>
  import('./features/reports/ReportsAndSystemPages').then((m) => ({ default: m.UsersPage }))
);
const ActivityLogsPage = lazy(() =>
  import('./features/reports/ReportsAndSystemPages').then((m) => ({ default: m.ActivityLogsPage }))
);
const SettingsPage = lazy(() =>
  import('./features/reports/ReportsAndSystemPages').then((m) => ({ default: m.SettingsPage }))
);

// Admin E-Commerce Management Pages
const AdminOrdersPage = lazy(() =>
  import('./pages/admin/AdminEcommercePages').then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminOrderDetailPage = lazy(() =>
  import('./pages/admin/AdminEcommercePages').then((m) => ({ default: m.AdminOrderDetailPage }))
);
const AdminProductEditorPage = lazy(() =>
  import('./pages/admin/AdminEcommercePages').then((m) => ({ default: m.AdminProductEditorPage }))
);
const AdminBrandsPage = lazy(() =>
  import('./pages/admin/AdminEcommercePages').then((m) => ({ default: m.AdminBrandsPage }))
);
const AdminCouponsPage = lazy(() =>
  import('./pages/admin/AdminEcommercePages').then((m) => ({ default: m.AdminCouponsPage }))
);
const AdminBannersPage = lazy(() =>
  import('./pages/admin/AdminEcommercePages').then((m) => ({ default: m.AdminBannersPage }))
);
const AdminReviewsPage = lazy(() =>
  import('./pages/admin/AdminEcommercePages').then((m) => ({ default: m.AdminReviewsPage }))
);

function CustomerProtectedRoute({ children }) {
  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }
  return children;
}

function AdminProtectedRoute({ children, allowedRoles = ['admin', 'manager', 'staff'] }) {
  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }

  if (user.role === 'customer') {
    return <Navigate to="/account" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}

function NotFoundPage() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
      <span className="rounded-full bg-indigo-100 dark:bg-indigo-950/60 px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
        404 Page Not Found
      </span>
      <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
        We couldn&apos;t find that page
      </h1>
      <p className="mt-2 text-sm text-slate-500 max-w-md">
        The product or dashboard URL you requested may have moved. Use the links below to return to the Storefront or Admin ERP.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link
          to="/"
          className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm"
        >
          Go to Customer Storefront
        </Link>
        <Link
          to="/admin"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-2.5 text-sm font-bold text-slate-700 dark:text-slate-200"
        >
          Open Admin Dashboard
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<TableSkeleton rows={8} cols={6} />}>
      <Routes>
        {/* Authentication Routes */}
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />
        <Route path="/forgot-password" element={<AuthPage />} />
        <Route path="/reset-password" element={<AuthPage />} />

        {/* A. Public Customer Shopping Website & Customer Account Portal */}
        <Route path="/" element={<StorefrontLayout />}>
          <Route index element={<StoreHomePage />} />
          <Route path="products" element={<StoreCatalogPage />} />
          <Route path="products/:slug" element={<StoreProductDetailPage />} />
          <Route path="category/:slug" element={<StoreCatalogPage />} />
          <Route path="search" element={<StoreCatalogPage />} />
          <Route path="deals" element={<StoreCatalogPage />} />
          <Route path="cart" element={<StoreCartPage />} />
          <Route path="wishlist" element={<StoreWishlistPage />} />
          <Route
            path="checkout"
            element={
              <CustomerProtectedRoute>
                <StoreCheckoutPage />
              </CustomerProtectedRoute>
            }
          />
          <Route
            path="order-success/:id"
            element={
              <CustomerProtectedRoute>
                <StoreOrderSuccessPage />
              </CustomerProtectedRoute>
            }
          />

          {/* Customer Account Portal */}
          <Route
            path="account"
            element={
              <CustomerProtectedRoute>
                <CustomerAccountOverviewPage />
              </CustomerProtectedRoute>
            }
          />
          <Route
            path="account/orders"
            element={
              <CustomerProtectedRoute>
                <CustomerOrdersPage />
              </CustomerProtectedRoute>
            }
          />
          <Route
            path="account/orders/:id"
            element={
              <CustomerProtectedRoute>
                <CustomerOrderDetailPage />
              </CustomerProtectedRoute>
            }
          />
          <Route
            path="account/addresses"
            element={
              <CustomerProtectedRoute>
                <CustomerAddressesPage />
              </CustomerProtectedRoute>
            }
          />
          <Route
            path="account/reviews"
            element={
              <CustomerProtectedRoute>
                <CustomerReviewsPage />
              </CustomerProtectedRoute>
            }
          />
          <Route
            path="account/settings"
            element={
              <CustomerProtectedRoute>
                <CustomerSettingsPage />
              </CustomerProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* B & C. Admin & Staff ERP Dashboard (/admin/*) */}
        <Route
          path="/admin"
          element={
            <AdminProtectedRoute>
              <AppLayout />
            </AdminProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="orders/:id" element={<AdminOrderDetailPage />} />
          <Route path="pos" element={<PosBillingPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route
            path="products/create"
            element={
              <AdminProtectedRoute allowedRoles={['admin', 'manager']}>
                <AdminProductEditorPage />
              </AdminProtectedRoute>
            }
          />
          <Route
            path="products/:id/edit"
            element={
              <AdminProtectedRoute allowedRoles={['admin', 'manager']}>
                <AdminProductEditorPage />
              </AdminProtectedRoute>
            }
          />
          <Route path="products/:id" element={<ProductDetailsPage />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route
            path="brands"
            element={
              <AdminProtectedRoute allowedRoles={['admin', 'manager']}>
                <AdminBrandsPage />
              </AdminProtectedRoute>
            }
          />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="warehouses" element={<WarehousesPage />} />
          <Route
            path="purchases"
            element={
              <AdminProtectedRoute allowedRoles={['admin', 'manager']}>
                <PurchasesPage />
              </AdminProtectedRoute>
            }
          />
          <Route path="sales" element={<SalesPage />} />
          <Route
            path="coupons"
            element={
              <AdminProtectedRoute allowedRoles={['admin', 'manager']}>
                <AdminCouponsPage />
              </AdminProtectedRoute>
            }
          />
          <Route
            path="banners"
            element={
              <AdminProtectedRoute allowedRoles={['admin', 'manager']}>
                <AdminBannersPage />
              </AdminProtectedRoute>
            }
          />
          <Route
            path="reviews"
            element={
              <AdminProtectedRoute allowedRoles={['admin', 'manager']}>
                <AdminReviewsPage />
              </AdminProtectedRoute>
            }
          />
          <Route path="invoices" element={<InvoicesPage />} />
          <Route path="invoices/:id" element={<InvoiceDetailsPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route
            path="suppliers"
            element={
              <AdminProtectedRoute allowedRoles={['admin', 'manager']}>
                <SuppliersPage />
              </AdminProtectedRoute>
            }
          />
          <Route path="customers" element={<CustomersPage />} />
          <Route
            path="reports"
            element={
              <AdminProtectedRoute allowedRoles={['admin', 'manager']}>
                <ReportsPage />
              </AdminProtectedRoute>
            }
          />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route
            path="users"
            element={
              <AdminProtectedRoute allowedRoles={['admin']}>
                <UsersPage />
              </AdminProtectedRoute>
            }
          />
          <Route
            path="activity-logs"
            element={
              <AdminProtectedRoute allowedRoles={['admin', 'manager']}>
                <ActivityLogsPage />
              </AdminProtectedRoute>
            }
          />
          <Route
            path="settings"
            element={
              <AdminProtectedRoute allowedRoles={['admin']}>
                <SettingsPage />
              </AdminProtectedRoute>
            }
          />
        </Route>

        {/* Legacy ERP Direct URL Redirects for backwards compatibility */}
        <Route path="/dashboard" element={<Navigate to="/admin" replace />} />
        <Route path="/pos" element={<Navigate to="/admin/pos" replace />} />
        <Route path="/categories" element={<Navigate to="/admin/categories" replace />} />
        <Route path="/inventory" element={<Navigate to="/admin/inventory" replace />} />
        <Route path="/warehouses" element={<Navigate to="/admin/warehouses" replace />} />
        <Route path="/purchases" element={<Navigate to="/admin/purchases" replace />} />
        <Route path="/sales" element={<Navigate to="/admin/sales" replace />} />
        <Route path="/invoices" element={<Navigate to="/admin/invoices" replace />} />
        <Route path="/invoices/:id" element={<RedirectInvoiceDetail />} />
        <Route path="/payments" element={<Navigate to="/admin/payments" replace />} />
        <Route path="/suppliers" element={<Navigate to="/admin/suppliers" replace />} />
        <Route path="/customers" element={<Navigate to="/admin/customers" replace />} />
        <Route path="/reports" element={<Navigate to="/admin/reports" replace />} />
        <Route path="/notifications" element={<Navigate to="/admin/notifications" replace />} />
        <Route path="/users" element={<Navigate to="/admin/users" replace />} />
        <Route path="/activity-logs" element={<Navigate to="/admin/activity-logs" replace />} />
        <Route path="/settings" element={<Navigate to="/admin/settings" replace />} />
      </Routes>
    </Suspense>
  );
}

function RedirectInvoiceDetail() {
  const location = useLocation();
  return <Navigate to={`/admin${location.pathname}`} replace />;
}
