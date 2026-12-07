const mongoose = require('mongoose');
const Sale = require('../models/Sale');
const SalesReturn = require('../models/SalesReturn');
const Invoice = require('../models/Invoice');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const Customer = require('../models/Customer');
const Warehouse = require('../models/Warehouse');
const StockMovement = require('../models/StockMovement');
const Payment = require('../models/Payment');
const Settings = require('../models/Settings');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toPaise, toRupees, calculateLineTax } = require('../utils/currency');
const { logActivity, createNotification, resolveNotificationByKey } = require('../services/auditService');
const { SALE_STATUS, PAYMENT_STATUS, MOVEMENT_TYPES } = require('../constants');

const formatSaleDto = (s) => {
  const obj = s.toObject ? s.toObject() : s;
  return {
    ...obj,
    subtotal: toRupees(obj.subtotalPaise),
    discountTotal: toRupees(obj.discountTotalPaise),
    taxableTotal: toRupees(obj.taxableTotalPaise),
    cgstTotal: toRupees(obj.cgstTotalPaise),
    sgstTotal: toRupees(obj.sgstTotalPaise),
    igstTotal: toRupees(obj.igstTotalPaise),
    taxTotal: toRupees(obj.taxTotalPaise),
    additionalCharges: toRupees(obj.additionalChargesPaise),
    grandTotal: toRupees(obj.grandTotalPaise),
    cogsTotal: toRupees(obj.cogsTotalPaise),
    grossProfit: toRupees(obj.grossProfitPaise),
    paidAmount: toRupees(obj.paidAmountPaise),
    balanceDue: toRupees(obj.balanceDuePaise),
    items: (obj.items || []).map((i) => ({
      ...i,
      unitPrice: toRupees(i.unitPricePaise),
      costPrice: toRupees(i.costPricePaise),
      discount: toRupees(i.discountPaise),
      taxableAmount: toRupees(i.taxableAmountPaise),
      cgst: toRupees(i.cgstPaise),
      sgst: toRupees(i.sgstPaise),
      igst: toRupees(i.igstPaise),
      taxAmount: toRupees(i.taxAmountPaise),
      lineTotal: toRupees(i.lineTotalPaise),
    })),
  };
};

/**
 * Helper: Finalizes a sale within a MongoDB transaction session:
 * - Atomically deducts stock per product in the selected warehouse
 * - Generates immutable Invoice snapshot
 * - Creates StockMovement records
 * - Creates Payment record & updates Customer outstanding balance
 */
const executeFinalizeSale = async ({ sale, customerDoc, warehouseDoc, settingsDoc, user, session }) => {
  // 1. Atomic stock deduction & movement entries
  for (const item of sale.items) {
    const inv = await Inventory.findOne({
      product: item.product,
      warehouse: warehouseDoc._id,
    }).session(session);

    if (!inv || inv.quantity < item.quantity) {
      throw new ApiError(
        400,
        `Insufficient stock for '${item.name}' (${item.sku}) in ${warehouseDoc.name}. Available: ${inv?.quantity || 0}, Requested: ${item.quantity}.`,
        null,
        'INSUFFICIENT_STOCK'
      );
    }

    const previousQty = inv.quantity;

    const updatedInv = await Inventory.findOneAndUpdate(
      {
        _id: inv._id,
        quantity: { $gte: item.quantity },
      },
      {
        $inc: { quantity: -item.quantity },
        $set: { lastMovementAt: new Date() },
      },
      { new: true, session }
    );

    if (!updatedInv) {
      throw new ApiError(
        409,
        `Concurrent stock update prevented overselling for '${item.name}'. Please verify available stock and try again.`,
        null,
        'CONCURRENT_OVERSELL_PREVENTED'
      );
    }

    await StockMovement.create(
      [
        {
          product: item.product,
          warehouse: warehouseDoc._id,
          movementType: MOVEMENT_TYPES.SALE_DEDUCT,
          previousQuantity: previousQty,
          movementQuantity: -item.quantity,
          updatedQuantity: updatedInv.quantity,
          unitCostPaise: item.costPricePaise,
          referenceType: 'SALE',
          referenceId: sale._id,
          referenceNumber: sale.saleNumber,
          reason: `POS / Sales Billing (${sale.saleNumber})`,
          performedBy: user?._id,
        },
      ],
      { session }
    );

    // Check low-stock or out-of-stock threshold
    const product = await Product.findById(item.product).session(session);
    const reorderLevel = updatedInv.reorderLevelOverride ?? product?.reorderLevel ?? 10;
    const dedupeKey = `STOCK_${item.product}_${warehouseDoc._id}`;

    if (updatedInv.quantity === 0) {
      await createNotification({
        type: 'OUT_OF_STOCK',
        severity: 'critical',
        title: `Out of Stock: ${item.name}`,
        message: `${item.name} (${item.sku}) reached 0 stock in ${warehouseDoc.name} after sale ${sale.saleNumber}.`,
        dedupeKey,
        resourceType: 'Product',
        resourceId: item.product,
        session,
      });
    } else if (updatedInv.quantity <= reorderLevel) {
      await createNotification({
        type: 'LOW_STOCK',
        severity: 'warning',
        title: `Low Stock Alert: ${item.name}`,
        message: `${item.name} (${item.sku}) has ${updatedInv.quantity} ${item.unit} left in ${warehouseDoc.name}.`,
        dedupeKey,
        resourceType: 'Product',
        resourceId: item.product,
        session,
      });
    }
  }

  // 2. Generate unique Invoice number & immutable Invoice snapshot
  const invCount = await Invoice.countDocuments().session(session);
  const prefix = settingsDoc?.invoicePrefix || 'INV-2026-';
  const seq = (settingsDoc?.nextInvoiceSequence || 1001) + invCount;
  const invoiceNumber = `${prefix}${seq}`;

  const sellerSnapshot = {
    companyName: settingsDoc?.companyName || 'StockFlow Enterprise Distribution Pvt. Ltd.',
    logoUrl: settingsDoc?.logoUrl || '',
    address: settingsDoc?.address?.line1 || warehouseDoc.address?.line1 || 'MIDC Industrial Area, Andheri East',
    city: settingsDoc?.address?.city || warehouseDoc.address?.city || 'Mumbai',
    state: settingsDoc?.address?.state || warehouseDoc.address?.state || 'Maharashtra',
    stateCode: settingsDoc?.address?.stateCode || warehouseDoc.address?.stateCode || '27',
    pincode: settingsDoc?.address?.pincode || warehouseDoc.address?.pincode || '400093',
    phone: settingsDoc?.phone || '+91 22 4890 7700',
    email: settingsDoc?.email || 'billing@stockflow.in',
    gstin: settingsDoc?.gstin || '27AABCS1429B1Z5',
  };

  const buyerSnapshot = {
    name: sale.customerSnapshot.name,
    companyName: sale.customerSnapshot.companyName,
    address: sale.customerSnapshot.address,
    state: sale.customerSnapshot.state,
    stateCode: sale.customerSnapshot.stateCode,
    phone: sale.customerSnapshot.phone,
    email: sale.customerSnapshot.email,
    gstin: sale.customerSnapshot.gstin,
  };

  const [invoice] = await Invoice.create(
    [
      {
        invoiceNumber,
        sale: sale._id,
        customer: customerDoc?._id || null,
        warehouse: warehouseDoc._id,
        invoiceDate: sale.saleDate || new Date(),
        dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        sellerSnapshot,
        buyerSnapshot,
        supplyType: sale.supplyType,
        items: sale.items.map((i) => ({
          product: i.product,
          name: i.name,
          sku: i.sku,
          hsnCode: i.hsnCode,
          unit: i.unit,
          quantity: i.quantity,
          unitPricePaise: i.unitPricePaise,
          discountPaise: i.discountPaise,
          taxableAmountPaise: i.taxableAmountPaise,
          taxRate: i.taxRate,
          cgstPaise: i.cgstPaise,
          sgstPaise: i.sgstPaise,
          igstPaise: i.igstPaise,
          taxAmountPaise: i.taxAmountPaise,
          lineTotalPaise: i.lineTotalPaise,
        })),
        subtotalPaise: sale.subtotalPaise,
        discountTotalPaise: sale.discountTotalPaise,
        taxableTotalPaise: sale.taxableTotalPaise,
        cgstTotalPaise: sale.cgstTotalPaise,
        sgstTotalPaise: sale.sgstTotalPaise,
        igstTotalPaise: sale.igstTotalPaise,
        taxTotalPaise: sale.taxTotalPaise,
        additionalChargesPaise: sale.additionalChargesPaise,
        grandTotalPaise: sale.grandTotalPaise,
        paidAmountPaise: sale.paidAmountPaise,
        balanceDuePaise: sale.balanceDuePaise,
        paymentStatus: sale.paymentStatus,
        paymentMethod: sale.paymentMethod,
        termsAndConditions:
          settingsDoc?.invoiceTerms ||
          'Goods once sold will only be accepted for return within 7 days in original condition.',
        status: 'Issued',
      },
    ],
    { session }
  );

  sale.invoice = invoice._id;
  sale.status = SALE_STATUS.COMPLETED;
  sale.completedAt = new Date();
  await sale.save({ session });

  // 3. Record Payment if paidAmountPaise > 0
  if (sale.paidAmountPaise > 0) {
    const payCount = await Payment.countDocuments().session(session);
    await Payment.create(
      [
        {
          paymentNumber: `PAY-${String(payCount + 10001).padStart(5, '0')}`,
          partyType: 'CUSTOMER',
          customer: customerDoc?._id || null,
          referenceType: 'SALE',
          sale: sale._id,
          invoice: invoice._id,
          amountPaise: sale.paidAmountPaise,
          paymentMethod: sale.paymentMethod === 'CREDIT' ? 'CASH' : sale.paymentMethod,
          referenceNumber: sale.paymentReference || invoiceNumber,
          notes: `POS/Sales payment for ${invoiceNumber}`,
          recordedBy: user?._id,
        },
      ],
      { session }
    );
  }

  // 4. Update Customer balances
  if (customerDoc) {
    customerDoc.totalPurchasesPaise += sale.grandTotalPaise;
    customerDoc.totalPaymentsPaise += sale.paidAmountPaise;
    customerDoc.outstandingBalancePaise += sale.balanceDuePaise;
    await customerDoc.save({ session });

    if (sale.balanceDuePaise > 0) {
      await createNotification({
        type: 'CUSTOMER_PAYMENT_DUE',
        severity: 'info',
        title: `Outstanding Customer Balance: ${customerDoc.name}`,
        message: `Invoice ${invoiceNumber} has an unpaid balance of ₹${toRupees(sale.balanceDuePaise).toLocaleString('en-IN')}.`,
        dedupeKey: `CUSTOMER_DUE_${customerDoc._id}`,
        resourceType: 'Customer',
        resourceId: customerDoc._id,
        session,
      });
    }
  }

  return invoice;
};

// GET /api/v1/sales
const getSales = asyncHandler(async (req, res) => {
  const {
    customerId = '',
    warehouseId = '',
    status = '',
    paymentStatus = '',
    search = '',
    startDate = '',
    endDate = '',
    page = 1,
    limit = 25,
  } = req.query;

  const filter = {};
  if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
    filter.customer = new mongoose.Types.ObjectId(customerId);
  }
  if (warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)) {
    filter.warehouse = new mongoose.Types.ObjectId(warehouseId);
  }
  if (status) filter.status = status;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (startDate || endDate) {
    filter.saleDate = {};
    if (startDate) filter.saleDate.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.saleDate.$lte = end;
    }
  }
  if (search && search.trim()) {
    filter.$or = [
      { saleNumber: { $regex: search.trim(), $options: 'i' } },
      { 'customerSnapshot.name': { $regex: search.trim(), $options: 'i' } },
      { 'customerSnapshot.phone': { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));

  const [total, sales] = await Promise.all([
    Sale.countDocuments(filter),
    Sale.find(filter)
      .populate('customer', 'name companyName phone code')
      .populate('warehouse', 'name code')
      .populate('invoice', 'invoiceNumber status')
      .populate('createdBy', 'name role')
      .sort({ saleDate: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: sales.map(formatSaleDto),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// GET /api/v1/sales/:id
const getSaleById = asyncHandler(async (req, res) => {
  const sale = await Sale.findById(req.params.id)
    .populate('customer')
    .populate('warehouse')
    .populate('invoice')
    .populate('createdBy', 'name role');

  if (!sale) throw new ApiError(404, 'Sale record not found.');

  const returns = await SalesReturn.find({ sale: sale._id }).sort({ createdAt: -1 }).lean();

  res.status(200).json({
    success: true,
    data: {
      ...formatSaleDto(sale),
      returns: returns.map((r) => ({
        ...r,
        totalCredit: toRupees(r.totalCreditPaise),
      })),
    },
  });
});

// POST /api/v1/sales
// Complete 11-step ACID POS & Sales workflow with authoritative pricing & idempotency protection
const createSale = asyncHandler(async (req, res) => {
  const {
    customerId = null,
    warehouseId,
    channel = 'POS',
    status = SALE_STATUS.COMPLETED,
    idempotencyKey: bodyIdempotencyKey,
    supplyType: requestedSupplyType,
    items,
    additionalCharges = 0,
    paymentMethod = 'CASH',
    paidAmount,
    paymentReference = '',
    notes = '',
  } = req.body;

  const idempotencyKey = req.headers['x-idempotency-key'] || bodyIdempotencyKey || null;

  // Idempotency check: prevent duplicate sales on repeated submissions
  if (idempotencyKey) {
    const existingSale = await Sale.findOne({ idempotencyKey })
      .populate('customer', 'name companyName phone')
      .populate('warehouse', 'name code')
      .populate('invoice', 'invoiceNumber status');

    if (existingSale) {
      return res.status(200).json({
        success: true,
        idempotentReplay: true,
        message: 'Duplicate submission detected; returning existing completed sale.',
        data: formatSaleDto(existingSale),
      });
    }
  }

  const [warehouse, customer, settings] = await Promise.all([
    Warehouse.findById(warehouseId),
    customerId && mongoose.Types.ObjectId.isValid(customerId) ? Customer.findById(customerId) : null,
    Settings.findOne({ singletonKey: 'GLOBAL_SETTINGS' }),
  ]);

  if (!warehouse) {
    throw new ApiError(404, 'Selected warehouse not found.', null, 'WAREHOUSE_NOT_FOUND');
  }

  const warehouseStateCode = warehouse.address?.stateCode || settings?.address?.stateCode || '27';
  const customerStateCode = customer?.billingAddress?.stateCode || warehouseStateCode;
  const supplyType =
    requestedSupplyType || (customerStateCode !== warehouseStateCode ? 'INTER_STATE' : 'INTRA_STATE');

  const session = await mongoose.startSession();
  let createdSale = null;

  try {
    await session.withTransaction(async () => {
      const saleCount = await Sale.countDocuments().session(session);
      const saleNumber = `SL-2026-${String(saleCount + 10001).padStart(5, '0')}`;

      const builtItems = [];
      let subtotalPaise = 0;
      let discountTotalPaise = 0;
      let taxableTotalPaise = 0;
      let cgstTotalPaise = 0;
      let sgstTotalPaise = 0;
      let igstTotalPaise = 0;
      let taxTotalPaise = 0;
      let cogsTotalPaise = 0;

      // Retrieve authoritative product & pricing info from database
      for (const reqItem of items) {
        const product = await Product.findById(reqItem.productId).session(session);
        if (!product || product.isArchived) {
          throw new ApiError(404, `Product ${reqItem.productId} is unavailable or archived.`);
        }

        const qty = Number(reqItem.quantity);
        const authoritativeUnitPricePaise = product.sellingPricePaise;
        const authoritativeCostPaise = product.weightedAvgCostPaise || product.purchasePricePaise;
        const discountPaise = toPaise(reqItem.discount || 0);

        const calc = calculateLineTax({
          quantity: qty,
          unitPricePaise: authoritativeUnitPricePaise,
          discountPaise,
          taxRate: product.taxRate,
          supplyType,
        });

        builtItems.push({
          product: product._id,
          name: product.name,
          sku: product.sku,
          hsnCode: product.hsnCode || '8471',
          unit: product.unit,
          quantity: qty,
          returnedQuantity: 0,
          unitPricePaise: authoritativeUnitPricePaise,
          costPricePaise: authoritativeCostPaise,
          discountPaise: calc.discountPaise,
          taxableAmountPaise: calc.taxableAmountPaise,
          taxRate: calc.taxRate,
          cgstPaise: calc.cgstPaise,
          sgstPaise: calc.sgstPaise,
          igstPaise: calc.igstPaise,
          taxAmountPaise: calc.taxAmountPaise,
          lineTotalPaise: calc.lineTotalPaise,
        });

        subtotalPaise += calc.grossPaise;
        discountTotalPaise += calc.discountPaise;
        taxableTotalPaise += calc.taxableAmountPaise;
        cgstTotalPaise += calc.cgstPaise;
        sgstTotalPaise += calc.sgstPaise;
        igstTotalPaise += calc.igstPaise;
        taxTotalPaise += calc.taxAmountPaise;
        cogsTotalPaise += qty * authoritativeCostPaise;
      }

      const additionalChargesPaise = toPaise(additionalCharges);
      const grandTotalPaise = taxableTotalPaise + taxTotalPaise + additionalChargesPaise;
      // Gross Profit = Net Revenue (Taxable Amount excluding GST) - COGS
      const grossProfitPaise = taxableTotalPaise - cogsTotalPaise;

      let paidAmountPaise = grandTotalPaise;
      if (status === SALE_STATUS.DRAFT) {
        paidAmountPaise = 0;
      } else if (paymentMethod === 'CREDIT') {
        paidAmountPaise = paidAmount !== undefined ? Math.min(toPaise(paidAmount), grandTotalPaise) : 0;
      } else if (paidAmount !== undefined) {
        paidAmountPaise = Math.min(toPaise(paidAmount), grandTotalPaise);
      }

      const balanceDuePaise = grandTotalPaise - paidAmountPaise;

      if (balanceDuePaise > 0 && !customer && status === SALE_STATUS.COMPLETED) {
        throw new ApiError(
          400,
          'A registered customer profile must be selected for credit or partially paid sales.',
          null,
          'CUSTOMER_REQUIRED_FOR_CREDIT'
        );
      }

      let paymentStatus = PAYMENT_STATUS.UNPAID;
      if (paidAmountPaise >= grandTotalPaise && grandTotalPaise > 0) {
        paymentStatus = PAYMENT_STATUS.PAID;
      } else if (paidAmountPaise > 0) {
        paymentStatus = PAYMENT_STATUS.PARTIALLY_PAID;
      }

      const customerSnapshot = customer
        ? {
            name: customer.name,
            companyName: customer.companyName || '',
            phone: customer.phone || '',
            email: customer.email || '',
            gstin: customer.gstin || '',
            state: customer.billingAddress?.state || 'Maharashtra',
            stateCode: customer.billingAddress?.stateCode || '27',
            address: [
              customer.billingAddress?.line1,
              customer.billingAddress?.city,
              customer.billingAddress?.state,
              customer.billingAddress?.pincode,
            ]
              .filter(Boolean)
              .join(', '),
          }
        : {
            name: 'Walk-in Customer',
            companyName: '',
            phone: '',
            email: '',
            gstin: '',
            state: warehouse.address?.state || 'Maharashtra',
            stateCode: warehouseStateCode,
            address: warehouse.address?.city || 'Mumbai',
          };

      [createdSale] = await Sale.create(
        [
          {
            saleNumber,
            ...(idempotencyKey ? { idempotencyKey } : {}),
            customer: customer?._id || null,
            customerSnapshot,
            warehouse: warehouse._id,
            channel,
            status: status === SALE_STATUS.DRAFT ? SALE_STATUS.DRAFT : SALE_STATUS.COMPLETED,
            paymentStatus,
            supplyType,
            items: builtItems,
            subtotalPaise,
            discountTotalPaise,
            taxableTotalPaise,
            cgstTotalPaise,
            sgstTotalPaise,
            igstTotalPaise,
            taxTotalPaise,
            additionalChargesPaise,
            grandTotalPaise,
            cogsTotalPaise,
            grossProfitPaise,
            paidAmountPaise,
            balanceDuePaise,
            paymentMethod,
            paymentReference,
            notes,
            createdBy: req.user?._id,
          },
        ],
        { session }
      );

      if (status === SALE_STATUS.COMPLETED) {
        await executeFinalizeSale({
          sale: createdSale,
          customerDoc: customer,
          warehouseDoc: warehouse,
          settingsDoc: settings,
          user: req.user,
          session,
        });
      }

      await logActivity({
        user: req.user,
        action: status === SALE_STATUS.DRAFT ? 'SALE_DRAFT_SAVE' : 'SALE_COMPLETE',
        module: 'Sales',
        resourceType: 'Sale',
        resourceId: createdSale._id,
        resourceReference: saleNumber,
        changes: {
          customer: customerSnapshot.name,
          grandTotal: toRupees(grandTotalPaise),
          paymentStatus,
          status: createdSale.status,
        },
        ipAddress: req.ip,
        session,
      });
    });
  } finally {
    await session.endSession();
  }

  const populated = await Sale.findById(createdSale._id)
    .populate('customer', 'name companyName phone code')
    .populate('warehouse', 'name code')
    .populate('invoice');

  res.status(201).json({
    success: true,
    message:
      createdSale.status === SALE_STATUS.COMPLETED
        ? 'Sale completed and tax invoice generated.'
        : 'Sale draft saved.',
    data: formatSaleDto(populated),
  });
});

// POST /api/v1/sales/:id/complete
const completeDraftSale = asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();
  let completedSale = null;

  try {
    await session.withTransaction(async () => {
      const sale = await Sale.findById(req.params.id).session(session);
      if (!sale) throw new ApiError(404, 'Sale not found.');

      if (sale.status === SALE_STATUS.COMPLETED) {
        throw new ApiError(409, `Sale ${sale.saleNumber} is already completed.`, null, 'ALREADY_COMPLETED');
      }
      if (sale.status !== SALE_STATUS.DRAFT) {
        throw new ApiError(400, `Cannot complete sale with status '${sale.status}'.`);
      }

      const [warehouse, customer, settings] = await Promise.all([
        Warehouse.findById(sale.warehouse).session(session),
        sale.customer ? Customer.findById(sale.customer).session(session) : null,
        Settings.findOne({ singletonKey: 'GLOBAL_SETTINGS' }).session(session),
      ]);

      if (req.body.paymentMethod) {
        sale.paymentMethod = req.body.paymentMethod;
      }

      if (req.body.paidAmount !== undefined) {
        sale.paidAmountPaise = Math.min(toPaise(req.body.paidAmount), sale.grandTotalPaise);
      } else if (sale.paymentMethod !== 'CREDIT') {
        sale.paidAmountPaise = sale.grandTotalPaise;
      }

      sale.balanceDuePaise = sale.grandTotalPaise - sale.paidAmountPaise;
      if (sale.paidAmountPaise >= sale.grandTotalPaise) {
        sale.paymentStatus = PAYMENT_STATUS.PAID;
      } else if (sale.paidAmountPaise > 0) {
        sale.paymentStatus = PAYMENT_STATUS.PARTIALLY_PAID;
      } else {
        sale.paymentStatus = PAYMENT_STATUS.UNPAID;
      }

      await executeFinalizeSale({
        sale,
        customerDoc: customer,
        warehouseDoc: warehouse,
        settingsDoc: settings,
        user: req.user,
        session,
      });

      await logActivity({
        user: req.user,
        action: 'SALE_COMPLETE',
        module: 'Sales',
        resourceType: 'Sale',
        resourceId: sale._id,
        resourceReference: sale.saleNumber,
        ipAddress: req.ip,
        session,
      });

      completedSale = sale;
    });
  } finally {
    await session.endSession();
  }

  const populated = await Sale.findById(completedSale._id)
    .populate('customer', 'name companyName phone')
    .populate('warehouse', 'name code')
    .populate('invoice');

  res.status(200).json({
    success: true,
    message: 'Draft sale completed and invoice generated.',
    data: formatSaleDto(populated),
  });
});

// POST /api/v1/sales/:id/return
const createSalesReturn = asyncHandler(async (req, res) => {
  const { items, reason = 'Customer return / Credit Note', refundMethod = 'BALANCE_ADJUSTMENT' } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'Please specify at least one product to return.');
  }

  const session = await mongoose.startSession();
  let createdReturn = null;

  try {
    await session.withTransaction(async () => {
      const sale = await Sale.findById(req.params.id).session(session);
      if (!sale) throw new ApiError(404, 'Sale not found.');

      if (sale.status !== SALE_STATUS.COMPLETED && sale.status !== SALE_STATUS.PARTIALLY_RETURNED) {
        throw new ApiError(400, `Cannot process sales return for sale with status '${sale.status}'.`);
      }

      const returnItems = [];
      let subtotalPaise = 0;
      let taxTotalPaise = 0;
      let cogsReversedPaise = 0;

      for (const reqItem of items) {
        const saleItem = sale.items.find((i) => String(i.product) === String(reqItem.productId));
        if (!saleItem) {
          throw new ApiError(400, `Product ${reqItem.productId} was not part of sale ${sale.saleNumber}.`);
        }

        const returnQty = Number(reqItem.quantity);
        const remainingReturnable = saleItem.quantity - (saleItem.returnedQuantity || 0);
        if (returnQty <= 0 || returnQty > remainingReturnable) {
          throw new ApiError(
            400,
            `Invalid return quantity for ${saleItem.name}. Maximum returnable quantity is ${remainingReturnable}.`
          );
        }

        // Restock warehouse inventory atomically
        const inv = await Inventory.findOne({
          product: saleItem.product,
          warehouse: sale.warehouse,
        }).session(session);

        const prevQty = inv ? inv.quantity : 0;
        const updatedInv = await Inventory.findOneAndUpdate(
          { product: saleItem.product, warehouse: sale.warehouse },
          {
            $inc: { quantity: returnQty },
            $set: { lastMovementAt: new Date() },
          },
          { new: true, upsert: true, session }
        );

        // Proportional net unit price and tax from original sale snapshot
        const netUnitTaxablePaise = Math.round(saleItem.taxableAmountPaise / saleItem.quantity);
        const lineSub = netUnitTaxablePaise * returnQty;
        const lineTax = Math.round((lineSub * saleItem.taxRate) / 100);
        const lineTotal = lineSub + lineTax;
        const lineCogs = saleItem.costPricePaise * returnQty;

        saleItem.returnedQuantity = (saleItem.returnedQuantity || 0) + returnQty;

        returnItems.push({
          product: saleItem.product,
          name: saleItem.name,
          sku: saleItem.sku,
          quantity: returnQty,
          unitPricePaise: netUnitTaxablePaise,
          costPricePaise: saleItem.costPricePaise,
          taxRate: saleItem.taxRate,
          taxAmountPaise: lineTax,
          lineTotalPaise: lineTotal,
        });

        subtotalPaise += lineSub;
        taxTotalPaise += lineTax;
        cogsReversedPaise += lineCogs;

        await StockMovement.create(
          [
            {
              product: saleItem.product,
              warehouse: sale.warehouse,
              movementType: MOVEMENT_TYPES.SALES_RETURN,
              previousQuantity: prevQty,
              movementQuantity: returnQty,
              updatedQuantity: updatedInv.quantity,
              unitCostPaise: saleItem.costPricePaise,
              referenceType: 'SALES_RETURN',
              referenceId: sale._id,
              referenceNumber: sale.saleNumber,
              reason,
              performedBy: req.user?._id,
            },
          ],
          { session }
        );
      }

      const totalCreditPaise = subtotalPaise + taxTotalPaise;
      const count = await SalesReturn.countDocuments().session(session);
      const creditNoteNumber = `CN-2026-${String(count + 1001).padStart(4, '0')}`;

      [createdReturn] = await SalesReturn.create(
        [
          {
            creditNoteNumber,
            sale: sale._id,
            invoice: sale.invoice,
            customer: sale.customer,
            warehouse: sale.warehouse,
            items: returnItems,
            subtotalPaise,
            taxTotalPaise,
            totalCreditPaise,
            cogsReversedPaise,
            refundMethod,
            reason,
            processedBy: req.user?._id,
          },
        ],
        { session }
      );

      // Update sale status & profit snapshot
      const allReturned = sale.items.every((i) => i.returnedQuantity >= i.quantity);
      sale.status = allReturned ? SALE_STATUS.RETURNED : SALE_STATUS.PARTIALLY_RETURNED;
      sale.taxableTotalPaise = Math.max(0, sale.taxableTotalPaise - subtotalPaise);
      sale.taxTotalPaise = Math.max(0, sale.taxTotalPaise - taxTotalPaise);
      sale.grandTotalPaise = Math.max(0, sale.grandTotalPaise - totalCreditPaise);
      sale.cogsTotalPaise = Math.max(0, sale.cogsTotalPaise - cogsReversedPaise);
      sale.grossProfitPaise = sale.taxableTotalPaise - sale.cogsTotalPaise;
      sale.balanceDuePaise = Math.max(0, sale.balanceDuePaise - totalCreditPaise);
      if (sale.balanceDuePaise === 0) {
        sale.paymentStatus = PAYMENT_STATUS.PAID;
      }
      await sale.save({ session });

      // Append credit note to Invoice record
      if (sale.invoice) {
        await Invoice.findByIdAndUpdate(
          sale.invoice,
          {
            $set: {
              status: allReturned ? 'Credited' : 'Issued',
              balanceDuePaise: sale.balanceDuePaise,
              paymentStatus: sale.paymentStatus,
            },
            $push: {
              creditNotes: {
                creditNoteNumber,
                amountPaise: totalCreditPaise,
                reason,
                createdAt: new Date(),
              },
            },
          },
          { session }
        );
      }

      // Adjust customer outstanding balance if applicable
      if (sale.customer) {
        const customer = await Customer.findById(sale.customer).session(session);
        if (customer) {
          customer.outstandingBalancePaise = Math.max(0, customer.outstandingBalancePaise - totalCreditPaise);
          await customer.save({ session });
        }
      }

      await logActivity({
        user: req.user,
        action: 'SALES_RETURN',
        module: 'Sales',
        resourceType: 'SalesReturn',
        resourceId: createdReturn._id,
        resourceReference: creditNoteNumber,
        changes: {
          saleNumber: sale.saleNumber,
          totalCredit: toRupees(totalCreditPaise),
        },
        ipAddress: req.ip,
        session,
      });
    });
  } finally {
    await session.endSession();
  }

  res.status(201).json({
    success: true,
    message: `Sales return processed and Credit Note ${createdReturn.creditNoteNumber} issued.`,
    data: {
      ...createdReturn.toObject(),
      subtotal: toRupees(createdReturn.subtotalPaise),
      taxTotal: toRupees(createdReturn.taxTotalPaise),
      totalCredit: toRupees(createdReturn.totalCreditPaise),
    },
  });
});

module.exports = {
  getSales,
  getSaleById,
  createSale,
  completeDraftSale,
  createSalesReturn,
};
