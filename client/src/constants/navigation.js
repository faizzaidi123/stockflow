export const SIDEBAR_GROUPS = [
  {
    groupLabel: 'Command & POS',
    items: [
      { label: 'Overview', path: '/admin', icon: 'LayoutDashboard', roles: ['admin', 'manager', 'staff'] },
      { label: 'Online Orders', path: '/admin/orders', icon: 'PackageCheck', roles: ['admin', 'manager', 'staff'], badge: 'Live' },
      { label: 'POS Billing', path: '/admin/pos', icon: 'ScanBarcode', roles: ['admin', 'manager', 'staff'], badge: 'Fast' },
      { label: 'Offline Sales', path: '/admin/sales', icon: 'ShoppingCart', roles: ['admin', 'manager', 'staff'] },
    ],
  },
  {
    groupLabel: 'Catalog & Stock',
    items: [
      { label: 'Products', path: '/admin/products', icon: 'Package', roles: ['admin', 'manager', 'staff'] },
      { label: 'Categories', path: '/admin/categories', icon: 'Layers', roles: ['admin', 'manager', 'staff'] },
      { label: 'Brands', path: '/admin/brands', icon: 'Award', roles: ['admin', 'manager', 'staff'] },
      { label: 'Inventory', path: '/admin/inventory', icon: 'Boxes', roles: ['admin', 'manager', 'staff'] },
      { label: 'Warehouses', path: '/admin/warehouses', icon: 'Warehouse', roles: ['admin', 'manager', 'staff'] },
    ],
  },
  {
    groupLabel: 'Storefront CMS',
    items: [
      { label: 'Coupons', path: '/admin/coupons', icon: 'Ticket', roles: ['admin', 'manager'] },
      { label: 'Banners', path: '/admin/banners', icon: 'Image', roles: ['admin', 'manager'] },
      { label: 'Reviews', path: '/admin/reviews', icon: 'Star', roles: ['admin', 'manager'] },
    ],
  },
  {
    groupLabel: 'Procurement & Finance',
    items: [
      { label: 'Suppliers', path: '/admin/suppliers', icon: 'Truck', roles: ['admin', 'manager'] },
      { label: 'Purchases', path: '/admin/purchases', icon: 'ShoppingBag', roles: ['admin', 'manager'] },
      { label: 'Customers', path: '/admin/customers', icon: 'Users', roles: ['admin', 'manager', 'staff'] },
      { label: 'Invoices', path: '/admin/invoices', icon: 'FileText', roles: ['admin', 'manager', 'staff'] },
      { label: 'Payments', path: '/admin/payments', icon: 'CreditCard', roles: ['admin', 'manager', 'staff'] },
    ],
  },
  {
    groupLabel: 'Intelligence & Governance',
    items: [
      { label: 'Reports', path: '/admin/reports', icon: 'BarChart3', roles: ['admin', 'manager'] },
      { label: 'Notifications', path: '/admin/notifications', icon: 'Bell', roles: ['admin', 'manager', 'staff'] },
      { label: 'User Management', path: '/admin/users', icon: 'UserCog', roles: ['admin'] },
      { label: 'Activity Logs', path: '/admin/activity-logs', icon: 'History', roles: ['admin', 'manager'] },
      { label: 'Settings', path: '/admin/settings', icon: 'Settings', roles: ['admin', 'manager', 'staff'] },
    ],
  },
];

export const INDIAN_STATES = [
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '07', name: 'Delhi' },
  { code: '24', name: 'Gujarat' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '36', name: 'Telangana' },
  { code: '19', name: 'West Bengal' },
  { code: '06', name: 'Haryana' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
];
