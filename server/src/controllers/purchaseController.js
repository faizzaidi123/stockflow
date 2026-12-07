const mongoose = require('mongoose');
const Purchase = require('../models/Purchase');
const PurchaseReturn = require('../models/PurchaseReturn');
const Supplier = require('../models/Supplier');
const Warehouse = require('../models/Warehouse');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const StockMovement = require('../models/StockMovement');
const Payment = require('../models/Payment');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toPaise, toRupees, calculateLineTax, calculateWeightedAverageCost } = require('../utils/currency');
const { logActivity, createNotification, resolveNotificationByKey } = require('../services/auditService');
const { PURCHASE_STATUS, PAYMENT_STATUS, MOVEMENT_TYPES } = require('../constants');

const formatPurchaseDto = (p) => {
  const obj = p.toObject ? p.toObject() : p;
  return {
    ...obj,
    subtotal: toRupees(obj.subtotalPaise),
    discountTotal: toRupees(obj.discountTotalPaise),
    taxTotal: toRupees(obj.taxTotalPaise),
    shippingCharges: toRupees(obj.shippingChargesPaise),
    grandTotal: toRupees(obj.grandTotalPaise),
    paidAmount: toRupees(obj.paidAmountPaise),
    balanceDue: toRupees(obj.balanceDuePaise),
    items: (obj.items || []).map((i) => ({
      ...i,
      unitPrice: toRupees(i.unitPricePaise),
      discount: toRupees(i.discountPaise),
      taxableAmount: toRupees(i.taxableAmountPaise),
      taxAmount: toRupees(i.taxAmountPaise),
      lineTotal: toRupees(i.lineTotalPaise),
    })),
  };
};

/**
 * Helper: Receives purchased stock inside an active MongoDB transaction session.
 * Updates inventory, recalculates product Weighted Average Cost (WAC), creates stock movements,
 * and updates supplier financial balances.
 */
const executeReceivePurchaseStock = async ({ purchase, user, session }) => {
  for (const item of purchase.items) {
    const product = await Product.findById(item.product).session(session);
    if (!product) {
      throw new ApiError(404, `Product ${item.name} not found.`);
    }

    // Calculate current total stock across all warehouses for WAC update
    const allInvs = await Inventory.find({ product: product._id }).session(session);
    const currentTotalStock = allInvs.reduce((acc, inv) => acc + inv.quantity, 0);

    const newWacPaise = calculateWeightedAverageCost({
      currentStock: currentTotalStock,
      currentWacPaise: product.weightedAvgCostPaise || product.purchasePricePaise,
      receivedQty: item.quantity,
      receivedUnitCostPaise: item.unitPricePaise,
    });

    product.weightedAvgCostPaise = newWacPaise;
    product.purchasePricePaise = item.unitPricePaise;
    await product.save({ session });

    // Upsert warehouse inventory atomically
    let inv = await Inventory.findOne({
      product: product._id,
      warehouse: purchase.warehouse,
    }).session(session);

    const previousQty = inv ? inv.quantity : 0;

    if (!inv) {
      [inv] = await Inventory.create(
        [
          {
            product: product._id,
            warehouse: purchase.warehouse,
            quantity: item.quantity,
            openingStock: 0,
            lastMovementAt: new Date(),
          },
        ],
        { session }
      );
    } else {
      inv = await Inventory.findOneAndUpdate(
        { _id: inv._id },
        {
          $inc: { quantity: item.quantity },
          $set: { lastMovementAt: new Date() },
        },
        { new: true, session }
      );
    }

    await StockMovement.create(
      [
        {
          product: product._id,
          warehouse: purchase.warehouse,
          movementType: MOVEMENT_TYPES.PURCHASE_RECEIVE,
          previousQuantity: previousQty,
          movementQuantity: item.quantity,
          updatedQuantity: inv.quantity,
          unitCostPaise: item.unitPricePaise,
          referenceType: 'PURCHASE',
          referenceId: purchase._id,
          referenceNumber: purchase.purchaseNumber,
          reason: `Goods received against PO ${purchase.purchaseNumber}`,
          performedBy: user?._id,
        },
      ],
      { session }
    );

    const reorderLevel = inv.reorderLevelOverride ?? product.reorderLevel ?? 10;
    if (inv.quantity > reorderLevel) {
      await resolveNotificationByKey(`STOCK_${product._id}_${purchase.warehouse}`, session);
    }
  }

  purchase.status = PURCHASE_STATUS.RECEIVED;
  purchase.receivedAt = new Date();
  purchase.receivedBy = user?._id;
  await purchase.save({ session });
};

// GET /api/v1/purchases
const getPurchases = asyncHandler(async (req, res) => {
  const {
    supplierId = '',
    warehouseId = '',
    status = '',
    paymentStatus = '',
    search = '',
    page = 1,
    limit = 25,
  } = req.query;

  const filter = {};
  if (supplierId && mongoose.Types.ObjectId.isValid(supplierId)) {
    filter.supplier = new mongoose.Types.ObjectId(supplierId);
  }
  if (warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)) {
    filter.warehouse = new mongoose.Types.ObjectId(warehouseId);
  }
  if (status) filter.status = status;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (search && search.trim()) {
    filter.$or = [
      { purchaseNumber: { $regex: search.trim(), $options: 'i' } },
      { supplierInvoiceNumber: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));

  const [total, purchases] = await Promise.all([
    Purchase.countDocuments(filter),
    Purchase.find(filter)
      .populate('supplier', 'name companyName code phone gstin')
      .populate('warehouse', 'name code')
      .populate('createdBy', 'name role')
      .sort({ purchaseDate: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: purchases.map(formatPurchaseDto),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// GET /api/v1/purchases/:id
const getPurchaseById = asyncHandler(async (req, res) => {
  const purchase = await Purchase.findById(req.params.id)
    .populate('supplier')
    .populate('warehouse')
    .populate('createdBy', 'name role')
    .populate('receivedBy', 'name role');

  if (!purchase) throw new ApiError(404, 'Purchase order not found.');

  const payments = await Payment.find({ purchase: purchase._id })
    .populate('recordedBy', 'name')
    .sort({ paymentDate: -1 })
    .lean();

  const returns = await PurchaseReturn.find({ purchase: purchase._id })
    .populate('processedBy', 'name')
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: {
      ...formatPurchaseDto(purchase),
      payments: payments.map((p) => ({ ...p, amount: toRupees(p.amountPaise) })),
      returns: returns.map((r) => ({ ...r, totalReturn: toRupees(r.totalReturnPaise) })),
    },
  });
});

// POST /api/v1/purchases
// Inventory increases ONLY when status === 'Received' (or when /:id/receive is called), never on Draft or Ordered.
const createPurchase = asyncHandler(async (req, res) => {
  const {
    supplierId,
    warehouseId,
    status = PURCHASE_STATUS.ORDERED,
    items,
    shippingCharges = 0,
    paidAmount = 0,
    paymentMethod = 'BANK_TRANSFER',
    supplierInvoiceNumber = '',
    expectedDeliveryDate = null,
    notes = '',
  } = req.body;

  const [supplier, warehouse] = await Promise.all([
    Supplier.findById(supplierId),
    Warehouse.findById(warehouseId),
  ]);

  if (!supplier) throw new ApiError(404, 'Supplier not found.');
  if (!warehouse) throw new ApiError(404, 'Warehouse not found.');

  const session = await mongoose.startSession();
  let createdPurchase = null;

  try {
    await session.withTransaction(async () => {
      const count = await Purchase.countDocuments().session(session);
      const purchaseNumber = `PO-2026-${String(count + 1001).padStart(4, '0')}`;

      const builtItems = [];
      let subtotalPaise = 0;
      let discountTotalPaise = 0;
      let taxTotalPaise = 0;

      for (const reqItem of items) {
        const product = await Product.findById(reqItem.productId).session(session);
        if (!product) {
          throw new ApiError(404, `Product ${reqItem.productId} not found.`);
        }

        const qty = Number(reqItem.quantity);
        const unitPricePaise = toPaise(reqItem.unitPrice);
        const discountPaise = toPaise(reqItem.discount || 0);
        const taxRate = reqItem.taxRate !== undefined ? Number(reqItem.taxRate) : product.taxRate;

        const calc = calculateLineTax({
          quantity: qty,
          unitPricePaise,
          discountPaise,
          taxRate,
        });

        builtItems.push({
          product: product._id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          quantity: qty,
          returnedQuantity: 0,
          unitPricePaise,
          discountPaise: calc.discountPaise,
          taxableAmountPaise: calc.taxableAmountPaise,
          taxRate: calc.taxRate,
          taxAmountPaise: calc.taxAmountPaise,
          lineTotalPaise: calc.lineTotalPaise,
        });

        subtotalPaise += calc.grossPaise;
        discountTotalPaise += calc.discountPaise;
        taxTotalPaise += calc.taxAmountPaise;
      }

      const shippingChargesPaise = toPaise(shippingCharges);
      const grandTotalPaise = subtotalPaise - discountTotalPaise + taxTotalPaise + shippingChargesPaise;

      let paidAmountPaise = Math.min(toPaise(paidAmount), grandTotalPaise);
      if (status === PURCHASE_STATUS.DRAFT) {
        paidAmountPaise = 0;
      }
      const balanceDuePaise = grandTotalPaise - paidAmountPaise;

      let paymentStatus = PAYMENT_STATUS.UNPAID;
      if (paidAmountPaise >= grandTotalPaise && grandTotalPaise > 0) {
        paymentStatus = PAYMENT_STATUS.PAID;
      } else if (paidAmountPaise > 0) {
        paymentStatus = PAYMENT_STATUS.PARTIALLY_PAID;
      }

      [createdPurchase] = await Purchase.create(
        [
          {
            purchaseNumber,
            supplier: supplier._id,
            warehouse: warehouse._id,
            status: status === PURCHASE_STATUS.RECEIVED ? PURCHASE_STATUS.ORDERED : status,
            paymentStatus,
            items: builtItems,
            subtotalPaise,
            discountTotalPaise,
            taxTotalPaise,
            shippingChargesPaise,
            grandTotalPaise,
            paidAmountPaise,
            balanceDuePaise,
            paymentMethod,
            supplierInvoiceNumber,
            expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate) : null,
            notes,
            createdBy: req.user?._id,
          },
        ],
        { session }
      );

      // Update supplier financial balances only when non-Draft
      if (status !== PURCHASE_STATUS.DRAFT) {
        supplier.totalPurchasesPaise += grandTotalPaise;
        supplier.totalPaymentsPaise += paidAmountPaise;
        supplier.outstandingBalancePaise += balanceDuePaise;
        await supplier.save({ session });

        if (paidAmountPaise > 0) {
          const payCount = await Payment.countDocuments().session(session);
          await Payment.create(
            [
              {
                paymentNumber: `PAY-${String(payCount + 10001).padStart(5, '0')}`,
                partyType: 'SUPPLIER',
                supplier: supplier._id,
                referenceType: 'PURCHASE',
                purchase: createdPurchase._id,
                amountPaise: paidAmountPaise,
                paymentMethod: paymentMethod === 'CREDIT' ? 'BANK_TRANSFER' : paymentMethod,
                referenceNumber: purchaseNumber,
                notes: `Initial payment for ${purchaseNumber}`,
                recordedBy: req.user?._id,
              },
            ],
            { session }
          );
        }

        if (balanceDuePaise > 0) {
          await createNotification({
            type: 'SUPPLIER_PAYMENT_DUE',
            severity: 'warning',
            title: `Pending Supplier Payment: ${supplier.companyName}`,
            message: `Balance of ₹${toRupees(balanceDuePaise).toLocaleString('en-IN')} is payable to ${supplier.companyName} for ${purchaseNumber}.`,
            dedupeKey: `SUPPLIER_DUE_${supplier._id}`,
            resourceType: 'Supplier',
            resourceId: supplier._id,
            session,
          });
        }
      }

      // If created directly with 'Received' status, receive stock inside the same transaction
      if (status === PURCHASE_STATUS.RECEIVED) {
        await executeReceivePurchaseStock({
          purchase: createdPurchase,
          user: req.user,
          session,
        });

        await createNotification({
          type: 'PURCHASE_COMPLETED',
          severity: 'success',
          title: `Purchase Received (${purchaseNumber})`,
          message: `Stock from ${supplier.companyName} received into ${warehouse.name}.`,
          resourceType: 'Purchase',
          resourceId: createdPurchase._id,
          session,
        });
      }

      await logActivity({
        user: req.user,
        action: 'PURCHASE_CREATE',
        module: 'Purchases',
        resourceType: 'Purchase',
        resourceId: createdPurchase._id,
        resourceReference: purchaseNumber,
        changes: {
          supplier: supplier.companyName,
          status: createdPurchase.status,
          grandTotal: toRupees(grandTotalPaise),
        },
        ipAddress: req.ip,
        session,
      });
    });
  } finally {
    await session.endSession();
  }

  const populated = await Purchase.findById(createdPurchase._id)
    .populate('supplier', 'name companyName code')
    .populate('warehouse', 'name code');

  res.status(201).json({
    success: true,
    message:
      createdPurchase.status === PURCHASE_STATUS.RECEIVED
        ? 'Purchase order created and stock received into inventory.'
        : `Purchase order saved as ${createdPurchase.status}.`,
    data: formatPurchaseDto(populated),
  });
});

// POST /api/v1/purchases/:id/receive
// Idempotent protection: prevents duplicate stock updates if the same purchase is received twice.
const receivePurchaseOrder = asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();
  let updatedPurchase = null;

  try {
    await session.withTransaction(async () => {
      const purchase = await Purchase.findById(req.params.id).session(session);
      if (!purchase) {
        throw new ApiError(404, 'Purchase order not found.');
      }

      if (purchase.status === PURCHASE_STATUS.RECEIVED) {
        throw new ApiError(
          409,
          `Purchase order ${purchase.purchaseNumber} has already been received on ${purchase.receivedAt?.toISOString()}. Duplicate stock update prevented.`,
          null,
          'ALREADY_RECEIVED'
        );
      }

      if (purchase.status === PURCHASE_STATUS.CANCELLED || purchase.status === PURCHASE_STATUS.RETURNED) {
        throw new ApiError(400, `Cannot receive purchase order with status '${purchase.status}'.`);
      }

      const wasDraft = purchase.status === PURCHASE_STATUS.DRAFT;

      await executeReceivePurchaseStock({
        purchase,
        user: req.user,
        session,
      });

      const supplier = await Supplier.findById(purchase.supplier).session(session);
      if (wasDraft && supplier) {
        supplier.totalPurchasesPaise += purchase.grandTotalPaise;
        supplier.outstandingBalancePaise += purchase.balanceDuePaise;
        await supplier.save({ session });
      }

      await createNotification({
        type: 'PURCHASE_COMPLETED',
        severity: 'success',
        title: `Purchase Stock Received (${purchase.purchaseNumber})`,
        message: `Received ${purchase.items.reduce((a, b) => a + b.quantity, 0)} units for ${purchase.purchaseNumber}.`,
        resourceType: 'Purchase',
        resourceId: purchase._id,
        session,
      });

      await logActivity({
        user: req.user,
        action: 'PURCHASE_RECEIVE',
        module: 'Purchases',
        resourceType: 'Purchase',
        resourceId: purchase._id,
        resourceReference: purchase.purchaseNumber,
        changes: { status: PURCHASE_STATUS.RECEIVED },
        ipAddress: req.ip,
        session,
      });

      updatedPurchase = purchase;
    });
  } finally {
    await session.endSession();
  }

  const populated = await Purchase.findById(updatedPurchase._id)
    .populate('supplier', 'name companyName code')
    .populate('warehouse', 'name code');

  res.status(200).json({
    success: true,
    message: 'Purchase order received and inventory updated.',
    data: formatPurchaseDto(populated),
  });
});

// POST /api/v1/purchases/:id/return
const createPurchaseReturn = asyncHandler(async (req, res) => {
  const { items, reason = 'Defective or excess goods returned to supplier' } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'Please specify at least one item to return.');
  }

  const session = await mongoose.startSession();
  let returnRecord = null;

  try {
    await session.withTransaction(async () => {
      const purchase = await Purchase.findById(req.params.id).session(session);
      if (!purchase) throw new ApiError(404, 'Purchase order not found.');

      if (purchase.status !== PURCHASE_STATUS.RECEIVED) {
        throw new ApiError(400, 'Only received purchase orders can have stock returned.');
      }

      const returnItems = [];
      let subtotalPaise = 0;
      let taxTotalPaise = 0;

      for (const reqItem of items) {
        const poItem = purchase.items.find((i) => String(i.product) === String(reqItem.productId));
        if (!poItem) {
          throw new ApiError(400, `Product ${reqItem.productId} was not part of this purchase order.`);
        }

        const returnQty = Number(reqItem.quantity);
        const remainingReturnable = poItem.quantity - (poItem.returnedQuantity || 0);
        if (returnQty <= 0 || returnQty > remainingReturnable) {
          throw new ApiError(400, `Invalid return quantity for ${poItem.name}. Maximum returnable: ${remainingReturnable}.`);
        }

        // Deduct from warehouse inventory atomically
        const inv = await Inventory.findOneAndUpdate(
          {
            product: poItem.product,
            warehouse: purchase.warehouse,
            quantity: { $gte: returnQty },
          },
          {
            $inc: { quantity: -returnQty },
            $set: { lastMovementAt: new Date() },
          },
          { new: true, session }
        );

        if (!inv) {
          throw new ApiError(400, `Insufficient stock in warehouse to process purchase return for ${poItem.name}.`, null, 'INSUFFICIENT_STOCK');
        }

        const prevQty = inv.quantity + returnQty;
        const lineSub = returnQty * poItem.unitPricePaise;
        const lineTax = Math.round((lineSub * poItem.taxRate) / 100);
        const lineTotal = lineSub + lineTax;

        poItem.returnedQuantity = (poItem.returnedQuantity || 0) + returnQty;

        returnItems.push({
          product: poItem.product,
          name: poItem.name,
          sku: poItem.sku,
          quantity: returnQty,
          unitPricePaise: poItem.unitPricePaise,
          taxRate: poItem.taxRate,
          taxAmountPaise: lineTax,
          lineTotalPaise: lineTotal,
        });

        subtotalPaise += lineSub;
        taxTotalPaise += lineTax;

        await StockMovement.create(
          [
            {
              product: poItem.product,
              warehouse: purchase.warehouse,
              movementType: MOVEMENT_TYPES.PURCHASE_RETURN,
              previousQuantity: prevQty,
              movementQuantity: -returnQty,
              updatedQuantity: inv.quantity,
              unitCostPaise: poItem.unitPricePaise,
              referenceType: 'PURCHASE_RETURN',
              referenceId: purchase._id,
              referenceNumber: purchase.purchaseNumber,
              reason,
              performedBy: req.user?._id,
            },
          ],
          { session }
        );
      }

      const totalReturnPaise = subtotalPaise + taxTotalPaise;
      const count = await PurchaseReturn.countDocuments().session(session);
      const returnNumber = `PRN-${String(count + 1001).padStart(4, '0')}`;

      [returnRecord] = await PurchaseReturn.create(
        [
          {
            returnNumber,
            purchase: purchase._id,
            supplier: purchase.supplier,
            warehouse: purchase.warehouse,
            items: returnItems,
            subtotalPaise,
            taxTotalPaise,
            totalReturnPaise,
            reason,
            processedBy: req.user?._id,
          },
        ],
        { session }
      );

      const allReturned = purchase.items.every((i) => i.returnedQuantity >= i.quantity);
      if (allReturned) {
        purchase.status = PURCHASE_STATUS.RETURNED;
      }
      purchase.balanceDuePaise = Math.max(0, purchase.balanceDuePaise - totalReturnPaise);
      if (purchase.balanceDuePaise === 0) {
        purchase.paymentStatus = PAYMENT_STATUS.PAID;
      }
      await purchase.save({ session });

      // Adjust supplier outstanding balance
      const supplier = await Supplier.findById(purchase.supplier).session(session);
      if (supplier) {
        supplier.outstandingBalancePaise = Math.max(0, supplier.outstandingBalancePaise - totalReturnPaise);
        await supplier.save({ session });
      }

      await logActivity({
        user: req.user,
        action: 'PURCHASE_RETURN',
        module: 'Purchases',
        resourceType: 'PurchaseReturn',
        resourceId: returnRecord._id,
        resourceReference: returnNumber,
        changes: { purchaseNumber: purchase.purchaseNumber, totalReturn: toRupees(totalReturnPaise) },
        ipAddress: req.ip,
        session,
      });
    });
  } finally {
    await session.endSession();
  }

  res.status(201).json({
    success: true,
    message: 'Purchase return processed and stock deducted.',
    data: {
      ...returnRecord.toObject(),
      totalReturn: toRupees(returnRecord.totalReturnPaise),
    },
  });
});

module.exports = {
  getPurchases,
  getPurchaseById,
  createPurchase,
  receivePurchaseOrder,
  createPurchaseReturn,
};
