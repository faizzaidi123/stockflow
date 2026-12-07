const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadImage, uploadExcel } = require('../middleware/upload');
const {
  validate,
  loginSchema,
  registerSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  productSchema,
  categorySchema,
  inventoryAdjustmentSchema,
  purchaseCreateSchema,
  saleCreateSchema,
  stockTransferSchema,
  paymentCreateSchema,
} = require('../validators');

const authController = require('../controllers/authController');
const storefrontController = require('../controllers/storefrontController');
const cartController = require('../controllers/cartController');
const orderController = require('../controllers/orderController');
const cmsController = require('../controllers/cmsController');
const productController = require('../controllers/productController');
const categoryController = require('../controllers/categoryController');
const inventoryController = require('../controllers/inventoryController');
const supplierController = require('../controllers/supplierController');
const customerController = require('../controllers/customerController');
const warehouseController = require('../controllers/warehouseController');
const purchaseController = require('../controllers/purchaseController');
const saleController = require('../controllers/saleController');
const invoiceController = require('../controllers/invoiceController');
const paymentController = require('../controllers/paymentController');
const analyticsController = require('../controllers/analyticsController');
const systemController = require('../controllers/systemController');

const router = express.Router();

// Health check
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'StockFlow Smart Commerce & Inventory API v1',
    timestamp: new Date().toISOString(),
  });
});

// ==========================================
// 1. PUBLIC STOREFRONT APIs (No Auth Required)
// ==========================================
router.get('/storefront/home', storefrontController.getStorefrontHomepage);
router.get('/storefront/products', storefrontController.getPublicProducts);
router.get('/storefront/products/:slugOrId', storefrontController.getPublicProductDetails);
router.get('/storefront/suggestions', storefrontController.getSearchSuggestions);
router.get('/categories/public', categoryController.getCategories);
router.get('/brands/public', cmsController.getBrands);
router.get('/banners/public', cmsController.getBanners);

// ==========================================
// 2. AUTHENTICATION ROUTES
// ==========================================
router.post('/auth/register', validate(registerSchema), authController.register);
router.post('/auth/login', validate(loginSchema), authController.login);
router.post('/auth/refresh', authController.refreshAccessToken);
router.post('/auth/logout', authController.logout);
router.post('/auth/forgot-password', validate(forgotPasswordSchema), authController.forgotPassword);
router.post('/auth/reset-password', validate(resetPasswordSchema), authController.resetPassword);
router.get('/auth/me', authenticate, authController.getMe);
router.put('/auth/profile', authenticate, authController.updateProfile || authController.getMe);
router.patch('/auth/profile', authenticate, authController.updateProfile || authController.getMe);
router.post('/auth/change-password', authenticate, validate(changePasswordSchema), authController.changePassword);
router.put('/auth/change-password', authenticate, validate(changePasswordSchema), authController.changePassword);

// ==========================================
// 3. SHOPPING CART, WISHLIST & ADDRESSES
// ==========================================
router.get('/cart', authenticate, cartController.getCart);
router.post('/cart/items', authenticate, cartController.addOrUpdateCartItem);
router.delete('/cart/items/:productId', authenticate, cartController.removeCartItem);
router.post('/cart/merge', authenticate, cartController.mergeGuestCart);
router.post('/cart/coupon', authenticate, cartController.applyCartCoupon);

router.get('/wishlist', authenticate, cartController.getWishlist);
router.post('/wishlist/toggle', authenticate, cartController.toggleWishlistItem);
router.post('/wishlist/move-to-cart', authenticate, cartController.moveWishlistToCart);

router.get('/addresses', authenticate, cartController.getAddresses);
router.post('/addresses', authenticate, cartController.createAddress);
router.put('/addresses/:id', authenticate, cartController.updateAddress);
router.patch('/addresses/:id', authenticate, cartController.updateAddress);
router.delete('/addresses/:id', authenticate, cartController.deleteAddress);

// ==========================================
// 4. ONLINE ORDERS & RAZORPAY TEST GATEWAY
// ==========================================
router.post('/orders', authenticate, orderController.createOrder);
router.get('/orders/my', authenticate, orderController.getMyOrders);
router.get('/orders', authenticate, authorize('admin', 'manager', 'staff'), orderController.getAllOrders);
router.get('/orders/:id', authenticate, orderController.getOrderById);
router.post('/orders/:id/verify-payment', authenticate, orderController.verifyRazorpayPayment);
router.post('/orders/:id/payment-failed', authenticate, orderController.handlePaymentFailure);
router.patch(
  '/orders/:id/status',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  orderController.updateOrderStatus
);
router.post('/orders/:id/cancel', authenticate, orderController.cancelOrder);
router.post('/orders/:id/return-request', authenticate, orderController.requestOrderReturn);
router.post('/orders/:id/return', authenticate, orderController.requestOrderReturn);

// ==========================================
// 5. BRANDS, COUPONS, BANNERS & REVIEWS
// ==========================================
router.get('/brands', authenticate, cmsController.getBrands);
router.post('/brands', authenticate, authorize('admin', 'manager'), cmsController.createBrand);
router.put('/brands/:id', authenticate, authorize('admin', 'manager'), cmsController.updateBrand);
router.patch('/brands/:id', authenticate, authorize('admin', 'manager'), cmsController.updateBrand);
router.delete('/brands/:id', authenticate, authorize('admin', 'manager'), cmsController.deleteBrand);

router.get('/coupons', authenticate, cmsController.getCoupons);
router.post('/coupons', authenticate, authorize('admin', 'manager'), cmsController.createCoupon);
router.put('/coupons/:id', authenticate, authorize('admin', 'manager'), cmsController.updateCoupon);
router.patch('/coupons/:id', authenticate, authorize('admin', 'manager'), cmsController.updateCoupon);
router.delete('/coupons/:id', authenticate, authorize('admin', 'manager'), cmsController.deleteCoupon);

router.get('/banners', authenticate, cmsController.getBanners);
router.post('/banners', authenticate, authorize('admin', 'manager'), cmsController.createBanner);
router.put('/banners/:id', authenticate, authorize('admin', 'manager'), cmsController.updateBanner);
router.patch('/banners/:id', authenticate, authorize('admin', 'manager'), cmsController.updateBanner);
router.delete('/banners/:id', authenticate, authorize('admin', 'manager'), cmsController.deleteBanner);

router.post('/reviews', authenticate, cmsController.createReview);
router.get('/reviews/my', authenticate, cmsController.getMyReviews);
router.get('/reviews', authenticate, authorize('admin', 'manager'), cmsController.getAllReviews);
router.patch('/reviews/:id/status', authenticate, authorize('admin', 'manager'), cmsController.moderateReview);
router.patch('/reviews/:id', authenticate, authorize('admin', 'manager'), cmsController.moderateReview);

// ==========================================
// 6. GLOBAL SEARCH & FILE UPLOAD
// ==========================================
router.get('/search', authenticate, authorize('admin', 'manager', 'staff'), systemController.globalSearch);
router.post(
  '/uploads/image',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  uploadImage.single('image'),
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image file provided.' });
    }
    const imageUrl = `/uploads/${req.file.filename}`;
    res.status(201).json({
      success: true,
      message: 'Image uploaded successfully',
      data: { imageUrl },
    });
  }
);

// ==========================================
// 7. PRIVILEGED PRODUCTS MANAGEMENT ROUTES
// ==========================================
router.get(
  '/products/export/excel',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  productController.exportProductsExcel
);
router.post(
  '/products/import/excel',
  authenticate,
  authorize('admin', 'manager'),
  uploadExcel.single('file'),
  productController.importProductsExcel
);
router.get('/products', authenticate, authorize('admin', 'manager', 'staff'), productController.getProducts);
router.post(
  '/products',
  authenticate,
  authorize('admin', 'manager'),
  validate(productSchema),
  productController.createProduct
);
router.get('/products/:id', authenticate, authorize('admin', 'manager', 'staff'), productController.getProductById);
router.put('/products/:id', authenticate, authorize('admin', 'manager'), productController.updateProduct);
router.patch('/products/:id', authenticate, authorize('admin', 'manager'), productController.updateProduct);
router.delete('/products/:id', authenticate, authorize('admin', 'manager'), productController.deleteOrArchiveProduct);
router.post('/products/:id/restore', authenticate, authorize('admin', 'manager'), productController.restoreProduct);

// ==========================================
// 8. CATEGORIES ROUTES
// ==========================================
router.get('/categories', authenticate, categoryController.getCategories);
router.post(
  '/categories',
  authenticate,
  authorize('admin', 'manager'),
  validate(categorySchema),
  categoryController.createCategory
);
router.patch('/categories/:id', authenticate, authorize('admin', 'manager'), categoryController.updateCategory);
router.delete('/categories/:id', authenticate, authorize('admin', 'manager'), categoryController.deleteCategory);

// ==========================================
// 9. INVENTORY & STOCK TRANSFERS ROUTES
// ==========================================
router.get('/inventory', authenticate, authorize('admin', 'manager', 'staff'), inventoryController.getInventory);
router.post(
  '/inventory/adjustments',
  authenticate,
  authorize('admin', 'manager'),
  validate(inventoryAdjustmentSchema),
  inventoryController.createStockAdjustment
);
router.get(
  '/inventory/movements',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  inventoryController.getStockMovements
);

router.get(
  '/stock-transfers',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  inventoryController.getStockTransfers
);
router.post(
  '/stock-transfers',
  authenticate,
  authorize('admin', 'manager'),
  validate(stockTransferSchema),
  inventoryController.createStockTransfer
);

// ==========================================
// 10. SUPPLIERS, CUSTOMERS & WAREHOUSES
// ==========================================
router.get('/suppliers', authenticate, authorize('admin', 'manager', 'staff'), supplierController.getSuppliers);
router.get('/suppliers/:id', authenticate, authorize('admin', 'manager', 'staff'), supplierController.getSupplierById);
router.post('/suppliers', authenticate, authorize('admin', 'manager'), supplierController.createSupplier);
router.patch('/suppliers/:id', authenticate, authorize('admin', 'manager'), supplierController.updateSupplier);

router.get('/customers', authenticate, authorize('admin', 'manager', 'staff'), customerController.getCustomers);
router.get('/customers/:id', authenticate, authorize('admin', 'manager', 'staff'), customerController.getCustomerById);
router.post('/customers', authenticate, authorize('admin', 'manager', 'staff'), customerController.createCustomer);
router.patch('/customers/:id', authenticate, authorize('admin', 'manager', 'staff'), customerController.updateCustomer);

router.get('/warehouses', authenticate, authorize('admin', 'manager', 'staff'), warehouseController.getWarehouses);
router.get(
  '/warehouses/:id',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  warehouseController.getWarehouseById
);
router.post('/warehouses', authenticate, authorize('admin'), warehouseController.createWarehouse);
router.patch('/warehouses/:id', authenticate, authorize('admin', 'manager'), warehouseController.updateWarehouse);

// ==========================================
// 11. PURCHASES ROUTES
// ==========================================
router.get('/purchases', authenticate, authorize('admin', 'manager', 'staff'), purchaseController.getPurchases);
router.get('/purchases/:id', authenticate, authorize('admin', 'manager', 'staff'), purchaseController.getPurchaseById);
router.post(
  '/purchases',
  authenticate,
  authorize('admin', 'manager'),
  validate(purchaseCreateSchema),
  purchaseController.createPurchase
);
router.post(
  '/purchases/:id/receive',
  authenticate,
  authorize('admin', 'manager'),
  purchaseController.receivePurchaseOrder
);
router.post(
  '/purchases/:id/return',
  authenticate,
  authorize('admin', 'manager'),
  purchaseController.createPurchaseReturn
);

// ==========================================
// 12. OFFLINE POS & SALES ROUTES
// ==========================================
router.get('/sales', authenticate, authorize('admin', 'manager', 'staff'), saleController.getSales);
router.get('/sales/:id', authenticate, authorize('admin', 'manager', 'staff'), saleController.getSaleById);
router.post(
  '/sales',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  validate(saleCreateSchema),
  saleController.createSale
);
router.post(
  '/sales/:id/complete',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  saleController.completeDraftSale
);
router.post('/sales/:id/return', authenticate, authorize('admin', 'manager', 'staff'), saleController.createSalesReturn);

// Alias /pos routes
router.get('/pos/sales', authenticate, authorize('admin', 'manager', 'staff'), saleController.getSales);
router.post(
  '/pos/sales',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  validate(saleCreateSchema),
  saleController.createSale
);

// ==========================================
// 13. INVOICES & PAYMENTS ROUTES
// ==========================================
router.get('/invoices', authenticate, authorize('admin', 'manager', 'staff'), invoiceController.getInvoices);
router.get('/invoices/:id', authenticate, invoiceController.getInvoiceById);
router.get('/invoices/:id/pdf', authenticate, invoiceController.downloadInvoicePdf);
router.post('/invoices/:id/email', authenticate, invoiceController.emailInvoice);

router.get('/payments', authenticate, authorize('admin', 'manager', 'staff'), paymentController.getPayments);
router.post(
  '/payments',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  validate(paymentCreateSchema),
  paymentController.createPayment
);

// ==========================================
// 14. DASHBOARD, REPORTS, NOTIFICATIONS, USERS & SETTINGS
// ==========================================
router.get(
  '/dashboard/overview',
  authenticate,
  authorize('admin', 'manager', 'staff'),
  analyticsController.getDashboardOverview
);
router.get(
  '/reports/profit',
  authenticate,
  authorize('admin', 'manager'),
  (req, res, next) => {
    req.params.type = 'profit';
    return analyticsController.getReportData(req, res, next);
  }
);
router.get(
  '/reports/gross-profit',
  authenticate,
  authorize('admin', 'manager'),
  (req, res, next) => {
    req.params.type = 'gross-profit';
    return analyticsController.getReportData(req, res, next);
  }
);
router.get('/reports/:type', authenticate, authorize('admin', 'manager'), analyticsController.getReportData);

router.get('/notifications', authenticate, systemController.getNotifications);
router.patch('/notifications/read-all', authenticate, systemController.markAllNotificationsRead);
router.patch('/notifications/:id/read', authenticate, systemController.markNotificationRead);

router.get('/users', authenticate, authorize('admin'), systemController.getUsers);
router.post('/users', authenticate, authorize('admin'), systemController.createEmployee);
router.patch('/users/:id', authenticate, authorize('admin'), systemController.updateEmployee);

router.get('/activity-logs', authenticate, authorize('admin', 'manager'), systemController.getActivityLogs);

router.get('/settings', authenticate, systemController.getSettings);
router.patch('/settings', authenticate, authorize('admin'), systemController.updateSettings);

module.exports = router;
