const Supplier = require('../models/Supplier');
const Purchase = require('../models/Purchase');
const Payment = require('../models/Payment');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toPaise, toRupees } = require('../utils/currency');
const { logActivity } = require('../services/auditService');

const formatSupplier = (s) => {
  const obj = s.toObject ? s.toObject() : s;
  return {
    ...obj,
    openingBalance: toRupees(obj.openingBalancePaise),
    totalPurchases: toRupees(obj.totalPurchasesPaise),
    totalPayments: toRupees(obj.totalPaymentsPaise),
    outstandingBalance: toRupees(obj.outstandingBalancePaise),
  };
};

// GET /api/v1/suppliers
const getSuppliers = asyncHandler(async (req, res) => {
  const { search = '', status = '', hasOutstanding = '', page = 1, limit = 25 } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (hasOutstanding === 'true') {
    filter.outstandingBalancePaise = { $gt: 0 };
  }
  if (search && search.trim()) {
    const q = search.trim();
    filter.$or = [
      { name: { $regex: q, $options: 'i' } },
      { companyName: { $regex: q, $options: 'i' } },
      { email: { $regex: q, $options: 'i' } },
      { phone: { $regex: q, $options: 'i' } },
      { gstin: { $regex: q, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));

  const [total, suppliers] = await Promise.all([
    Supplier.countDocuments(filter),
    Supplier.find(filter)
      .sort({ companyName: 1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: suppliers.map(formatSupplier),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// GET /api/v1/suppliers/:id
const getSupplierById = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findById(req.params.id);
  if (!supplier) throw new ApiError(404, 'Supplier not found.');

  const [purchases, payments] = await Promise.all([
    Purchase.find({ supplier: supplier._id })
      .populate('warehouse', 'name code')
      .sort({ purchaseDate: -1 })
      .limit(50)
      .lean(),
    Payment.find({ supplier: supplier._id })
      .populate('recordedBy', 'name')
      .sort({ paymentDate: -1 })
      .limit(50)
      .lean(),
  ]);

  // Build unified supplier transaction ledger
  const ledger = [
    ...purchases
      .filter((p) => p.status !== 'Draft' && p.status !== 'Cancelled')
      .map((p) => ({
        date: p.purchaseDate,
        type: 'PURCHASE',
        reference: p.purchaseNumber,
        description: `Purchase Order (${p.status})`,
        debit: toRupees(p.grandTotalPaise),
        credit: 0,
      })),
    ...payments.map((pay) => ({
      date: pay.paymentDate,
      type: 'PAYMENT',
      reference: pay.paymentNumber,
      description: `Supplier Payment via ${pay.paymentMethod}`,
      debit: 0,
      credit: toRupees(pay.amountPaise),
    })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  res.status(200).json({
    success: true,
    data: {
      ...formatSupplier(supplier),
      purchases: purchases.map((p) => ({
        ...p,
        grandTotal: toRupees(p.grandTotalPaise),
        paidAmount: toRupees(p.paidAmountPaise),
        balanceDue: toRupees(p.balanceDuePaise),
      })),
      payments: payments.map((p) => ({
        ...p,
        amount: toRupees(p.amountPaise),
      })),
      ledger,
    },
  });
});

// POST /api/v1/suppliers
const createSupplier = asyncHandler(async (req, res) => {
  const { name, companyName, email, phone, gstin, contactPerson, address, openingBalance = 0, status } = req.body;

  if (!name || !companyName || !phone) {
    throw new ApiError(400, 'Supplier name, company name, and phone number are required.');
  }

  const count = await Supplier.countDocuments();
  const code = `SUP-${String(count + 101).padStart(3, '0')}`;
  const openingPaise = toPaise(openingBalance);

  const supplier = await Supplier.create({
    name,
    companyName,
    code,
    email: email || '',
    phone,
    gstin: gstin || '',
    contactPerson: contactPerson || name,
    address: address || { line1: '', city: 'Mumbai', state: 'Maharashtra', stateCode: '27', pincode: '' },
    openingBalancePaise: openingPaise,
    totalPurchasesPaise: 0,
    totalPaymentsPaise: 0,
    outstandingBalancePaise: openingPaise,
    status: status || 'active',
  });

  await logActivity({
    user: req.user,
    action: 'SUPPLIER_CREATE',
    module: 'Suppliers',
    resourceType: 'Supplier',
    resourceId: supplier._id,
    resourceReference: `${supplier.companyName} (${supplier.code})`,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Supplier created successfully',
    data: formatSupplier(supplier),
  });
});

// PATCH /api/v1/suppliers/:id
const updateSupplier = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findById(req.params.id);
  if (!supplier) throw new ApiError(404, 'Supplier not found.');

  const fields = ['name', 'companyName', 'email', 'phone', 'gstin', 'contactPerson', 'address', 'status'];
  for (const field of fields) {
    if (req.body[field] !== undefined) {
      supplier[field] = req.body[field];
    }
  }

  await supplier.save();

  res.status(200).json({
    success: true,
    message: 'Supplier updated successfully',
    data: formatSupplier(supplier),
  });
});

module.exports = {
  getSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
};
