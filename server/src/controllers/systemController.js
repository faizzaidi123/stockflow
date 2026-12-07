const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const Settings = require('../models/Settings');
const Product = require('../models/Product');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Invoice = require('../models/Invoice');
const Purchase = require('../models/Purchase');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { logActivity } = require('../services/auditService');
const { ROLES } = require('../constants');

// ========================
// USER MANAGEMENT (ADMIN)
// ========================

// GET /api/v1/users
const getUsers = asyncHandler(async (req, res) => {
  const { search = '', role = '', isActive = '' } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (isActive !== '') filter.isActive = isActive === 'true';
  if (search && search.trim()) {
    filter.$or = [
      { name: { $regex: search.trim(), $options: 'i' } },
      { email: { $regex: search.trim(), $options: 'i' } },
      { department: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const users = await User.find(filter)
    .populate('assignedWarehouse', 'name code')
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: users,
  });
});

// POST /api/v1/users
const createEmployee = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role = ROLES.STAFF, department = 'Operations', assignedWarehouse = null } = req.body;

  if (!name || !email || !password) {
    throw new ApiError(400, 'Name, email, and initial password are required.');
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An employee account with this email already exists.');
  }

  const passwordHash = await User.hashPassword(password);

  const employee = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    phone: phone || '',
    role: Object.values(ROLES).includes(role) ? role : ROLES.STAFF,
    department,
    assignedWarehouse: assignedWarehouse || null,
    isActive: true,
  });

  await logActivity({
    user: req.user,
    action: 'EMPLOYEE_CREATE',
    module: 'User Management',
    resourceType: 'User',
    resourceId: employee._id,
    resourceReference: `${employee.name} (${employee.role})`,
    changes: { email: employee.email, role: employee.role, department },
    ipAddress: req.ip,
  });

  const populated = await User.findById(employee._id).populate('assignedWarehouse', 'name code');

  res.status(201).json({
    success: true,
    message: 'Employee account created successfully',
    data: populated,
  });
});

// PATCH /api/v1/users/:id
const updateEmployee = asyncHandler(async (req, res) => {
  const employee = await User.findById(req.params.id);
  if (!employee) throw new ApiError(404, 'Employee not found.');

  // Prevent admin from deactivating or demoting their own current account
  if (String(employee._id) === String(req.user._id)) {
    if (req.body.isActive === false) {
      throw new ApiError(400, 'You cannot deactivate your own active administrator account.');
    }
    if (req.body.role && req.body.role !== ROLES.ADMIN) {
      throw new ApiError(400, 'You cannot demote your own administrator role.');
    }
  }

  const previousRole = employee.role;
  const previousActive = employee.isActive;

  const fields = ['name', 'phone', 'role', 'department', 'assignedWarehouse', 'isActive'];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      employee[f] = req.body[f];
    }
  }

  if (req.body.password && req.body.password.trim().length >= 6) {
    employee.passwordHash = await User.hashPassword(req.body.password.trim());
  }

  await employee.save();

  if (!employee.isActive) {
    await RefreshToken.updateMany({ user: employee._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }

  await logActivity({
    user: req.user,
    action: previousRole !== employee.role ? 'ROLE_CHANGE' : 'EMPLOYEE_UPDATE',
    module: 'User Management',
    resourceType: 'User',
    resourceId: employee._id,
    resourceReference: `${employee.name} (${employee.email})`,
    changes: {
      previousRole,
      newRole: employee.role,
      previousActive,
      isActive: employee.isActive,
    },
    ipAddress: req.ip,
  });

  const populated = await User.findById(employee._id).populate('assignedWarehouse', 'name code');

  res.status(200).json({
    success: true,
    message: 'Employee profile updated successfully',
    data: populated,
  });
});

// ========================
// NOTIFICATIONS
// ========================

// GET /api/v1/notifications
const getNotifications = asyncHandler(async (req, res) => {
  const { unreadOnly = 'false', type = '', limit = 50 } = req.query;
  const filter = {};
  if (unreadOnly === 'true') filter.isRead = false;
  if (type) filter.type = type;

  if (req.user?.role === 'customer') {
    filter.targetAudience = 'CUSTOMER';
    filter.recipientUser = req.user._id;
  } else {
    filter.targetAudience = { $in: ['ADMIN', 'ALL', null] };
  }

  const unreadFilter =
    req.user?.role === 'customer'
      ? { isRead: false, targetAudience: 'CUSTOMER', recipientUser: req.user._id }
      : { isRead: false, targetAudience: { $in: ['ADMIN', 'ALL', null] } };

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ isRead: 1, createdAt: -1 })
      .limit(Math.min(100, Number(limit) || 50))
      .lean(),
    Notification.countDocuments(unreadFilter),
  ]);

  res.status(200).json({
    success: true,
    data: notifications,
    unreadCount,
  });
});

// PATCH /api/v1/notifications/:id/read
const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findByIdAndUpdate(
    req.params.id,
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );

  if (!notification) throw new ApiError(404, 'Notification not found.');

  const unreadCount = await Notification.countDocuments({ isRead: false });

  res.status(200).json({
    success: true,
    message: 'Notification marked as read',
    data: notification,
    unreadCount,
  });
});

// PATCH /api/v1/notifications/read-all
const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ isRead: false }, { $set: { isRead: true, readAt: new Date() } });

  res.status(200).json({
    success: true,
    message: 'All notifications marked as read',
    unreadCount: 0,
  });
});

// ========================
// ACTIVITY LOGS
// ========================

// GET /api/v1/activity-logs
const getActivityLogs = asyncHandler(async (req, res) => {
  const { module = '', action = '', userId = '', search = '', page = 1, limit = 35 } = req.query;
  const filter = {};
  if (module) filter.module = module;
  if (action) filter.action = action;
  if (userId) filter.user = userId;
  if (search && search.trim()) {
    filter.$or = [
      { userName: { $regex: search.trim(), $options: 'i' } },
      { action: { $regex: search.trim(), $options: 'i' } },
      { resourceReference: { $regex: search.trim(), $options: 'i' } },
      { module: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 35));

  const [total, logs] = await Promise.all([
    ActivityLog.countDocuments(filter),
    ActivityLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: logs,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// ========================
// APPLICATION SETTINGS
// ========================

// GET /api/v1/settings
const getSettings = asyncHandler(async (req, res) => {
  let settings = await Settings.findOne({ singletonKey: 'GLOBAL_SETTINGS' }).populate('defaultWarehouse', 'name code');
  if (!settings) {
    settings = await Settings.create({ singletonKey: 'GLOBAL_SETTINGS' });
  }

  res.status(200).json({
    success: true,
    data: settings,
  });
});

// PATCH /api/v1/settings
const updateSettings = asyncHandler(async (req, res) => {
  let settings = await Settings.findOne({ singletonKey: 'GLOBAL_SETTINGS' });
  if (!settings) {
    settings = await Settings.create({ singletonKey: 'GLOBAL_SETTINGS' });
  }

  const allowedFields = [
    'companyName',
    'tagline',
    'logoUrl',
    'email',
    'phone',
    'website',
    'gstin',
    'pan',
    'address',
    'currency',
    'currencySymbol',
    'timezone',
    'dateFormat',
    'invoicePrefix',
    'nextInvoiceSequence',
    'invoiceTerms',
    'taxConfig',
    'defaultWarehouse',
    'notificationPreferences',
  ];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      settings[field] = req.body[field];
    }
  }

  await settings.save();

  await logActivity({
    user: req.user,
    action: 'SETTINGS_UPDATE',
    module: 'Settings',
    resourceType: 'Settings',
    resourceId: settings._id,
    resourceReference: settings.companyName,
    ipAddress: req.ip,
  });

  const populated = await Settings.findById(settings._id).populate('defaultWarehouse', 'name code');

  res.status(200).json({
    success: true,
    message: 'Application settings saved successfully',
    data: populated,
  });
});

// GET /api/v1/search?q=
// Global command search across Products, Invoices, Customers, Suppliers, and Purchases
const globalSearch = asyncHandler(async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q || q.length < 2) {
    return res.status(200).json({
      success: true,
      data: { products: [], invoices: [], customers: [], suppliers: [], purchases: [] },
    });
  }

  const regex = { $regex: q, $options: 'i' };

  const [products, invoices, customers, suppliers, purchases] = await Promise.all([
    Product.find({ isArchived: false, $or: [{ name: regex }, { sku: regex }, { barcode: regex }] })
      .select('name sku barcode sellingPricePaise unit')
      .limit(5)
      .lean(),
    Invoice.find({ $or: [{ invoiceNumber: regex }, { 'buyerSnapshot.name': regex }] })
      .select('invoiceNumber buyerSnapshot.name grandTotalPaise paymentStatus invoiceDate')
      .limit(5)
      .lean(),
    Customer.find({ $or: [{ name: regex }, { companyName: regex }, { phone: regex }] })
      .select('name companyName phone code')
      .limit(5)
      .lean(),
    Supplier.find({ $or: [{ companyName: regex }, { name: regex }, { phone: regex }] })
      .select('companyName name phone code')
      .limit(5)
      .lean(),
    Purchase.find({ purchaseNumber: regex })
      .select('purchaseNumber status grandTotalPaise purchaseDate')
      .limit(5)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      products,
      invoices,
      customers,
      suppliers,
      purchases,
    },
  });
});

module.exports = {
  getUsers,
  createEmployee,
  updateEmployee,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getActivityLogs,
  getSettings,
  updateSettings,
  globalSearch,
};
