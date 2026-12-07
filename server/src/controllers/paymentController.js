const mongoose = require('mongoose');
const Payment = require('../models/Payment');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const Invoice = require('../models/Invoice');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toPaise, toRupees } = require('../utils/currency');
const { logActivity, resolveNotificationByKey } = require('../services/auditService');
const { PAYMENT_STATUS } = require('../constants');

const formatPaymentDto = (p) => {
  const obj = p.toObject ? p.toObject() : p;
  return {
    ...obj,
    amount: toRupees(obj.amountPaise),
  };
};

// GET /api/v1/payments
const getPayments = asyncHandler(async (req, res) => {
  const {
    partyType = '',
    customerId = '',
    supplierId = '',
    paymentMethod = '',
    search = '',
    startDate = '',
    endDate = '',
    page = 1,
    limit = 25,
  } = req.query;

  const filter = {};
  if (partyType) filter.partyType = partyType;
  if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
    filter.customer = new mongoose.Types.ObjectId(customerId);
  }
  if (supplierId && mongoose.Types.ObjectId.isValid(supplierId)) {
    filter.supplier = new mongoose.Types.ObjectId(supplierId);
  }
  if (paymentMethod) filter.paymentMethod = paymentMethod;
  if (startDate || endDate) {
    filter.paymentDate = {};
    if (startDate) filter.paymentDate.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.paymentDate.$lte = end;
    }
  }
  if (search && search.trim()) {
    filter.$or = [
      { paymentNumber: { $regex: search.trim(), $options: 'i' } },
      { referenceNumber: { $regex: search.trim(), $options: 'i' } },
      { notes: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));

  const [total, payments] = await Promise.all([
    Payment.countDocuments(filter),
    Payment.find(filter)
      .populate('customer', 'name companyName code phone')
      .populate('supplier', 'name companyName code phone')
      .populate('sale', 'saleNumber grandTotalPaise')
      .populate('purchase', 'purchaseNumber grandTotalPaise')
      .populate('invoice', 'invoiceNumber')
      .populate('recordedBy', 'name role')
      .sort({ paymentDate: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: payments.map(formatPaymentDto),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// POST /api/v1/payments
// Prevents unintended overpayments and maintains accurate transaction-level allocations.
const createPayment = asyncHandler(async (req, res) => {
  const {
    partyType,
    customerId,
    supplierId,
    referenceType = 'ON_ACCOUNT',
    saleId,
    purchaseId,
    amount,
    paymentMethod = 'UPI',
    referenceNumber = '',
    paymentDate,
    notes = '',
  } = req.body;

  const amountPaise = toPaise(amount);
  if (amountPaise <= 0) {
    throw new ApiError(400, 'Payment amount must be greater than zero.');
  }

  const session = await mongoose.startSession();
  let createdPayment = null;

  try {
    await session.withTransaction(async () => {
      const count = await Payment.countDocuments().session(session);
      const paymentNumber = `PAY-${String(count + 10001).padStart(5, '0')}`;

      if (partyType === 'CUSTOMER') {
        if (!customerId) throw new ApiError(400, 'Customer ID is required for customer payment.');
        const customer = await Customer.findById(customerId).session(session);
        if (!customer) throw new ApiError(404, 'Customer not found.');

        let linkedSale = null;
        let linkedInvoice = null;

        if (saleId) {
          linkedSale = await Sale.findById(saleId).session(session);
          if (!linkedSale) throw new ApiError(404, 'Referenced sale not found.');

          if (amountPaise > linkedSale.balanceDuePaise) {
            throw new ApiError(
              400,
              `Overpayment prevented: Payment of ₹${toRupees(amountPaise)} exceeds sale ${linkedSale.saleNumber} balance due of ₹${toRupees(linkedSale.balanceDuePaise)}.`,
              null,
              'OVERPAYMENT_PREVENTED'
            );
          }

          linkedSale.paidAmountPaise += amountPaise;
          linkedSale.balanceDuePaise -= amountPaise;
          linkedSale.paymentStatus =
            linkedSale.balanceDuePaise === 0 ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.PARTIALLY_PAID;
          await linkedSale.save({ session });

          if (linkedSale.invoice) {
            linkedInvoice = await Invoice.findByIdAndUpdate(
              linkedSale.invoice,
              {
                $set: {
                  paidAmountPaise: linkedSale.paidAmountPaise,
                  balanceDuePaise: linkedSale.balanceDuePaise,
                  paymentStatus: linkedSale.paymentStatus,
                },
              },
              { new: true, session }
            );
          }
        } else {
          // On-account payment validation against customer outstanding balance
          if (customer.outstandingBalancePaise > 0 && amountPaise > customer.outstandingBalancePaise) {
            throw new ApiError(
              400,
              `Overpayment prevented: Payment of ₹${toRupees(amountPaise)} exceeds customer's total outstanding balance of ₹${toRupees(customer.outstandingBalancePaise)}.`,
              null,
              'OVERPAYMENT_PREVENTED'
            );
          }
        }

        customer.totalPaymentsPaise += amountPaise;
        customer.outstandingBalancePaise = Math.max(0, customer.outstandingBalancePaise - amountPaise);
        await customer.save({ session });

        if (customer.outstandingBalancePaise === 0) {
          await resolveNotificationByKey(`CUSTOMER_DUE_${customer._id}`, session);
        }

        [createdPayment] = await Payment.create(
          [
            {
              paymentNumber,
              partyType: 'CUSTOMER',
              customer: customer._id,
              referenceType: linkedSale ? 'SALE' : referenceType,
              sale: linkedSale?._id || null,
              invoice: linkedInvoice?._id || linkedSale?.invoice || null,
              amountPaise,
              paymentMethod,
              referenceNumber: referenceNumber || linkedSale?.saleNumber || paymentNumber,
              paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
              notes,
              recordedBy: req.user?._id,
            },
          ],
          { session }
        );
      } else {
        // SUPPLIER payment
        if (!supplierId) throw new ApiError(400, 'Supplier ID is required for supplier payment.');
        const supplier = await Supplier.findById(supplierId).session(session);
        if (!supplier) throw new ApiError(404, 'Supplier not found.');

        let linkedPurchase = null;
        if (purchaseId) {
          linkedPurchase = await Purchase.findById(purchaseId).session(session);
          if (!linkedPurchase) throw new ApiError(404, 'Referenced purchase order not found.');

          if (amountPaise > linkedPurchase.balanceDuePaise) {
            throw new ApiError(
              400,
              `Overpayment prevented: Payment of ₹${toRupees(amountPaise)} exceeds purchase order ${linkedPurchase.purchaseNumber} balance due of ₹${toRupees(linkedPurchase.balanceDuePaise)}.`,
              null,
              'OVERPAYMENT_PREVENTED'
            );
          }

          linkedPurchase.paidAmountPaise += amountPaise;
          linkedPurchase.balanceDuePaise -= amountPaise;
          linkedPurchase.paymentStatus =
            linkedPurchase.balanceDuePaise === 0 ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.PARTIALLY_PAID;
          await linkedPurchase.save({ session });
        } else if (supplier.outstandingBalancePaise > 0 && amountPaise > supplier.outstandingBalancePaise) {
          throw new ApiError(
            400,
            `Overpayment prevented: Payment of ₹${toRupees(amountPaise)} exceeds supplier's total outstanding balance of ₹${toRupees(supplier.outstandingBalancePaise)}.`,
            null,
            'OVERPAYMENT_PREVENTED'
          );
        }

        supplier.totalPaymentsPaise += amountPaise;
        supplier.outstandingBalancePaise = Math.max(0, supplier.outstandingBalancePaise - amountPaise);
        await supplier.save({ session });

        if (supplier.outstandingBalancePaise === 0) {
          await resolveNotificationByKey(`SUPPLIER_DUE_${supplier._id}`, session);
        }

        [createdPayment] = await Payment.create(
          [
            {
              paymentNumber,
              partyType: 'SUPPLIER',
              supplier: supplier._id,
              referenceType: linkedPurchase ? 'PURCHASE' : referenceType,
              purchase: linkedPurchase?._id || null,
              amountPaise,
              paymentMethod,
              referenceNumber: referenceNumber || linkedPurchase?.purchaseNumber || paymentNumber,
              paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
              notes,
              recordedBy: req.user?._id,
            },
          ],
          { session }
        );
      }

      await logActivity({
        user: req.user,
        action: 'PAYMENT_RECORD',
        module: 'Payments',
        resourceType: 'Payment',
        resourceId: createdPayment._id,
        resourceReference: paymentNumber,
        changes: {
          partyType,
          amount: toRupees(amountPaise),
          paymentMethod,
        },
        ipAddress: req.ip,
        session,
      });
    });
  } finally {
    await session.endSession();
  }

  const populated = await Payment.findById(createdPayment._id)
    .populate('customer', 'name companyName code')
    .populate('supplier', 'name companyName code')
    .populate('sale', 'saleNumber')
    .populate('purchase', 'purchaseNumber');

  res.status(201).json({
    success: true,
    message: 'Payment recorded and balances updated.',
    data: formatPaymentDto(populated),
  });
});

module.exports = {
  getPayments,
  createPayment,
};
