const Customer = require('../models/Customer');
const Sale = require('../models/Sale');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toPaise, toRupees } = require('../utils/currency');
const { logActivity } = require('../services/auditService');

const formatCustomer = (c) => {
  const obj = c.toObject ? c.toObject() : c;
  return {
    ...obj,
    openingBalance: toRupees(obj.openingBalancePaise),
    totalPurchases: toRupees(obj.totalPurchasesPaise),
    totalPayments: toRupees(obj.totalPaymentsPaise),
    outstandingBalance: toRupees(obj.outstandingBalancePaise),
  };
};

// GET /api/v1/customers
const getCustomers = asyncHandler(async (req, res) => {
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

  const [total, customers] = await Promise.all([
    Customer.countDocuments(filter),
    Customer.find(filter)
      .sort({ name: 1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: customers.map(formatCustomer),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// GET /api/v1/customers/:id
const getCustomerById = asyncHandler(async (req, res) => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) throw new ApiError(404, 'Customer not found.');

  const [sales, invoices, payments] = await Promise.all([
    Sale.find({ customer: customer._id })
      .populate('warehouse', 'name code')
      .sort({ saleDate: -1 })
      .limit(50)
      .lean(),
    Invoice.find({ customer: customer._id })
      .sort({ invoiceDate: -1 })
      .limit(50)
      .lean(),
    Payment.find({ customer: customer._id })
      .populate('recordedBy', 'name')
      .sort({ paymentDate: -1 })
      .limit(50)
      .lean(),
  ]);

  const ledger = [
    ...sales
      .filter((s) => s.status !== 'Draft' && s.status !== 'Cancelled')
      .map((s) => ({
        date: s.saleDate,
        type: 'SALE',
        reference: s.saleNumber,
        description: `Sales Invoice (${s.paymentStatus})`,
        debit: toRupees(s.grandTotalPaise),
        credit: 0,
      })),
    ...payments.map((pay) => ({
      date: pay.paymentDate,
      type: 'PAYMENT',
      reference: pay.paymentNumber,
      description: `Customer Payment (${pay.paymentMethod})`,
      debit: 0,
      credit: toRupees(pay.amountPaise),
    })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  res.status(200).json({
    success: true,
    data: {
      ...formatCustomer(customer),
      sales: sales.map((s) => ({
        ...s,
        grandTotal: toRupees(s.grandTotalPaise),
        paidAmount: toRupees(s.paidAmountPaise),
        balanceDue: toRupees(s.balanceDuePaise),
      })),
      invoices: invoices.map((inv) => ({
        ...inv,
        grandTotal: toRupees(inv.grandTotalPaise),
        paidAmount: toRupees(inv.paidAmountPaise),
        balanceDue: toRupees(inv.balanceDuePaise),
      })),
      payments: payments.map((p) => ({
        ...p,
        amount: toRupees(p.amountPaise),
      })),
      ledger,
    },
  });
});

// POST /api/v1/customers
const createCustomer = asyncHandler(async (req, res) => {
  const {
    name,
    companyName,
    email,
    phone,
    gstin,
    billingAddress,
    shippingAddress,
    openingBalance = 0,
    status,
  } = req.body;

  if (!name || !phone) {
    throw new ApiError(400, 'Customer name and phone number are required.');
  }

  const count = await Customer.countDocuments();
  const code = `CUS-${String(count + 1001).padStart(4, '0')}`;
  const openingPaise = toPaise(openingBalance);

  const defaultAddr = { line1: '', city: 'Mumbai', state: 'Maharashtra', stateCode: '27', pincode: '' };

  const customer = await Customer.create({
    name,
    companyName: companyName || '',
    code,
    email: email || '',
    phone,
    gstin: gstin || '',
    billingAddress: billingAddress || defaultAddr,
    shippingAddress: shippingAddress || billingAddress || defaultAddr,
    openingBalancePaise: openingPaise,
    totalPurchasesPaise: 0,
    totalPaymentsPaise: 0,
    outstandingBalancePaise: openingPaise,
    status: status || 'active',
  });

  await logActivity({
    user: req.user,
    action: 'CUSTOMER_CREATE',
    module: 'Customers',
    resourceType: 'Customer',
    resourceId: customer._id,
    resourceReference: `${customer.name} (${customer.code})`,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Customer created successfully',
    data: formatCustomer(customer),
  });
});

// PATCH /api/v1/customers/:id
const updateCustomer = asyncHandler(async (req, res) => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) throw new ApiError(404, 'Customer not found.');

  const fields = ['name', 'companyName', 'email', 'phone', 'gstin', 'billingAddress', 'shippingAddress', 'status'];
  for (const field of fields) {
    if (req.body[field] !== undefined) {
      customer[field] = req.body[field];
    }
  }

  await customer.save();

  res.status(200).json({
    success: true,
    message: 'Customer updated successfully',
    data: formatCustomer(customer),
  });
});

module.exports = {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
};
