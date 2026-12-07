const crypto = require('crypto');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const Warehouse = require('../models/Warehouse');
const StockMovement = require('../models/StockMovement');
const StockReservation = require('../models/StockReservation');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Coupon = require('../models/Coupon');
const CouponRedemption = require('../models/CouponRedemption');
const ReturnRequest = require('../models/ReturnRequest');
const Settings = require('../models/Settings');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toRupees, toPaise, calculateLineTax } = require('../utils/currency');
const { evaluateCoupon } = require('./cartController');
const { logActivity, createNotification, resolveNotificationByKey } = require('../services/auditService');
const {
  ORDER_STATUS,
  ORDER_PAYMENT_STATUS,
  VALID_ORDER_TRANSITIONS,
  MOVEMENT_TYPES,
  PAYMENT_STATUS,
} = require('../constants');

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_StockFlowDemoKey2026';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'stockflow_razorpay_test_secret_key_2026';

const formatOrderDto = (o) => {
  const obj = o.toObject ? o.toObject() : o;
  const addr = obj.deliveryAddress || obj.shippingAddress || {};
  const normalizedAddr = {
    ...addr,
    pincode: addr.pincode || addr.postalCode || '',
    postalCode: addr.postalCode || addr.pincode || '',
  };
  return {
    ...obj,
    deliveryAddress: normalizedAddr,
    shippingAddress: normalizedAddr,
    shippingPaise: obj.shippingChargesPaise || 0,
    discountPaise: obj.couponDiscountPaise || obj.discountTotalPaise || 0,
    subtotal: toRupees(obj.subtotalPaise),
    discountTotal: toRupees(obj.discountTotalPaise),
    couponDiscount: toRupees(obj.couponDiscountPaise),
    taxableTotal: toRupees(obj.taxableTotalPaise),
    cgstTotal: toRupees(obj.cgstTotalPaise),
    sgstTotal: toRupees(obj.sgstTotalPaise),
    igstTotal: toRupees(obj.igstTotalPaise),
    taxTotal: toRupees(obj.taxTotalPaise),
    shippingCharges: toRupees(obj.shippingChargesPaise),
    grandTotal: toRupees(obj.grandTotalPaise),
    cogsTotal: toRupees(obj.cogsTotalPaise),
    grossProfit: toRupees(obj.grossProfitPaise),
    items: (obj.items || []).map((i) => ({
      ...i,
      productName: i.name || i.productName,
      taxRatePct: i.taxRate ?? i.taxRatePct ?? 18,
      mrp: toRupees(i.mrpPaise),
      unitPrice: toRupees(i.unitPricePaise),
      costPrice: toRupees(i.costPricePaise),
      discount: toRupees(i.discountPaise),
      taxableAmount: toRupees(i.taxableAmountPaise),
      taxAmount: toRupees(i.taxAmountPaise),
      lineTotal: toRupees(i.lineTotalPaise),
    })),
  };
};

/**
 * Helper: Generates an immutable Tax Invoice snapshot for a confirmed/paid Online Order.
 */
const generateOrderInvoice = async ({ order, warehouseDoc, settingsDoc, session }) => {
  if (order.invoice) {
    return Invoice.findById(order.invoice).session(session);
  }

  const invCount = await Invoice.countDocuments().session(session);
  const prefix = settingsDoc?.invoicePrefix || 'INV-2026-';
  const seq = (settingsDoc?.nextInvoiceSequence || 1001) + invCount;
  const invoiceNumber = `${prefix}EC-${seq}`;

  const sellerSnapshot = {
    companyName: settingsDoc?.companyName || 'StockFlow Smart Commerce & Distribution Pvt. Ltd.',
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

  const addr = order.deliveryAddress;
  const buyerSnapshot = {
    name: addr.fullName,
    companyName: '',
    address: [addr.line1, addr.landmark, addr.city, addr.state, addr.pincode].filter(Boolean).join(', '),
    state: addr.state || 'Maharashtra',
    stateCode: addr.stateCode || '27',
    phone: addr.phone || '',
    email: addr.email || '',
    gstin: '',
  };

  const isPaid = order.paymentStatus === ORDER_PAYMENT_STATUS.PAID;

  const [invoice] = await Invoice.create(
    [
      {
        invoiceNumber,
        sourceType: 'ONLINE_ORDER',
        order: order._id,
        user: order.user,
        warehouse: warehouseDoc._id,
        invoiceDate: new Date(),
        dueDate: new Date(),
        sellerSnapshot,
        buyerSnapshot,
        supplyType: order.supplyType,
        items: order.items.map((i) => ({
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
        subtotalPaise: order.subtotalPaise,
        discountTotalPaise: order.discountTotalPaise + order.couponDiscountPaise,
        taxableTotalPaise: order.taxableTotalPaise,
        cgstTotalPaise: order.cgstTotalPaise,
        sgstTotalPaise: order.sgstTotalPaise,
        igstTotalPaise: order.igstTotalPaise,
        taxTotalPaise: order.taxTotalPaise,
        additionalChargesPaise: order.shippingChargesPaise,
        grandTotalPaise: order.grandTotalPaise,
        paidAmountPaise: isPaid ? order.grandTotalPaise : 0,
        balanceDuePaise: isPaid ? 0 : order.grandTotalPaise,
        paymentStatus: isPaid ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.UNPAID,
        paymentMethod: order.paymentMethod,
        termsAndConditions:
          settingsDoc?.invoiceTerms ||
          'Goods once sold are covered under 7-day replacement warranty. Computer generated tax invoice.',
        status: 'Issued',
      },
    ],
    { session }
  );

  order.invoice = invoice._id;
  await order.save({ session });
  return invoice;
};

/**
 * Helper: Atomically deducts or reserves stock for an order item from the best available warehouse.
 */
const allocateAndDeductStock = async ({
  product,
  quantity,
  preferredWarehouse,
  reserveOnly = false,
  orderId,
  orderNumber,
  userId,
  session,
}) => {
  // Find inventory record in preferred warehouse or any warehouse with sufficient available stock
  const invRecords = await Inventory.find({ product: product._id }).session(session);
  invRecords.sort((a, b) => {
    if (String(a.warehouse) === String(preferredWarehouse._id)) return -1;
    if (String(b.warehouse) === String(preferredWarehouse._id)) return 1;
    return b.quantity - a.quantity;
  });

  const targetInv = invRecords.find((inv) => inv.quantity >= quantity);
  if (!targetInv) {
    const totalAvail = invRecords.reduce((acc, i) => acc + i.quantity, 0);
    throw new ApiError(
      400,
      `Insufficient stock for '${product.name}'. Available: ${totalAvail}, Requested: ${quantity}.`,
      null,
      'INSUFFICIENT_STOCK'
    );
  }

  const previousQty = targetInv.quantity;

  // Atomic conditional guard: quantity must be >= requested quantity
  const updatedInv = await Inventory.findOneAndUpdate(
    {
      _id: targetInv._id,
      quantity: { $gte: quantity },
    },
    {
      $inc: {
        quantity: -quantity,
        ...(reserveOnly ? { reservedQuantity: quantity } : {}),
      },
      $set: { lastMovementAt: new Date() },
    },
    { new: true, session }
  );

  if (!updatedInv) {
    throw new ApiError(
      409,
      `Concurrent checkout prevented overselling for '${product.name}'. Only limited units remained.`,
      null,
      'CONCURRENT_OVERSELL_PREVENTED'
    );
  }

  if (reserveOnly) {
    await StockReservation.create(
      [
        {
          order: orderId,
          user: userId,
          product: product._id,
          warehouse: targetInv.warehouse,
          quantity,
          status: 'ACTIVE',
          expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 min reservation window
        },
      ],
      { session }
    );
  }

  await StockMovement.create(
    [
      {
        product: product._id,
        warehouse: targetInv.warehouse,
        movementType: reserveOnly ? MOVEMENT_TYPES.ORDER_RESERVE : MOVEMENT_TYPES.ORDER_DEDUCT,
        previousQuantity: previousQty,
        movementQuantity: -quantity,
        updatedQuantity: updatedInv.quantity,
        unitCostPaise: product.weightedAvgCostPaise || product.purchasePricePaise,
        referenceType: 'ORDER',
        referenceId: orderId,
        referenceNumber: orderNumber,
        reason: reserveOnly
          ? `Stock reserved for online payment (${orderNumber})`
          : `Online Customer Order (${orderNumber})`,
        performedBy: userId,
      },
    ],
    { session }
  );

  // Increment product soldCount
  await Product.findByIdAndUpdate(product._id, { $inc: { soldCount: quantity } }, { session });

  // Evaluate low-stock / out-of-stock notification
  const reorderLevel = updatedInv.reorderLevelOverride ?? product.reorderLevel ?? 10;
  const dedupeKey = `STOCK_${product._id}_${targetInv.warehouse}`;

  if (updatedInv.quantity === 0) {
    await createNotification({
      targetAudience: 'ADMIN',
      type: 'OUT_OF_STOCK',
      severity: 'critical',
      title: `Out of Stock: ${product.name}`,
      message: `${product.name} (${product.sku}) reached 0 stock after online order ${orderNumber}.`,
      dedupeKey,
      resourceType: 'Product',
      resourceId: product._id,
      session,
    });
  } else if (updatedInv.quantity <= reorderLevel) {
    await createNotification({
      targetAudience: 'ADMIN',
      type: 'LOW_STOCK',
      severity: 'warning',
      title: `Low Stock Alert: ${product.name}`,
      message: `${product.name} (${product.sku}) has only ${updatedInv.quantity} units left after order ${orderNumber}.`,
      dedupeKey,
      resourceType: 'Product',
      resourceId: product._id,
      session,
    });
  }

  return targetInv.warehouse;
};

/**
 * Helper: Restores inventory when an order is cancelled, payment fails, or a return is restocked.
 * Guarantees inventory is never restored twice (`order.stockRestored` guard).
 */
const restoreOrderStock = async ({ order, reason, userId, session }) => {
  if (!order.stockDeducted || order.stockRestored) return;

  // Release any active reservations
  await StockReservation.updateMany(
    { order: order._id, status: 'ACTIVE' },
    { $set: { status: 'RELEASED' } },
    { session }
  );

  for (const item of order.items) {
    const inv = await Inventory.findOne({
      product: item.product,
      warehouse: order.warehouse,
    }).session(session);

    const prevQty = inv ? inv.quantity : 0;

    const updatedInv = await Inventory.findOneAndUpdate(
      { product: item.product, warehouse: order.warehouse },
      {
        $inc: { quantity: item.quantity },
        $set: { lastMovementAt: new Date() },
      },
      { new: true, upsert: true, session }
    );

    await StockMovement.create(
      [
        {
          product: item.product,
          warehouse: order.warehouse,
          movementType: MOVEMENT_TYPES.ORDER_RESTORE,
          previousQuantity: prevQty,
          movementQuantity: item.quantity,
          updatedQuantity: updatedInv.quantity,
          unitCostPaise: item.costPricePaise,
          referenceType: 'ORDER',
          referenceId: order._id,
          referenceNumber: order.orderNumber,
          reason,
          performedBy: userId,
        },
      ],
      { session }
    );

    await Product.findByIdAndUpdate(
      item.product,
      { $inc: { soldCount: -item.quantity } },
      { session }
    );
  }

  order.stockRestored = true;
  await order.save({ session });
};

// POST /api/v1/orders
// Creates a Customer E-Commerce Order (COD or RAZORPAY Test Mode)
const createOrder = asyncHandler(async (req, res) => {
  const {
    items: bodyItems,
    deliveryAddress: rawDeliveryAddress,
    shippingAddress: rawShippingAddress,
    paymentMethod = 'COD',
    couponCode = '',
    idempotencyKey: bodyIdempotencyKey,
  } = req.body;

  const rawAddr = rawDeliveryAddress || rawShippingAddress || null;
  const deliveryAddress = rawAddr
    ? {
        ...rawAddr,
        pincode: rawAddr.pincode || rawAddr.postalCode || '',
        postalCode: rawAddr.postalCode || rawAddr.pincode || '',
      }
    : null;

  const idempotencyKey = req.headers['x-idempotency-key'] || bodyIdempotencyKey || null;

  if (idempotencyKey) {
    const existingOrder = await Order.findOne({ idempotencyKey }).populate('invoice');
    if (existingOrder) {
      return res.status(200).json({
        success: true,
        idempotentReplay: true,
        message: 'Duplicate order submission detected; returning existing order.',
        data: {
          order: formatOrderDto(existingOrder),
          razorpayOrder: existingOrder.razorpayOrderId
            ? {
                id: existingOrder.razorpayOrderId,
                amount: existingOrder.grandTotalPaise,
                currency: 'INR',
                keyId: RAZORPAY_KEY_ID,
              }
            : null,
        },
      });
    }
  }

  if (
    !deliveryAddress ||
    !deliveryAddress.fullName ||
    !deliveryAddress.phone ||
    !deliveryAddress.line1 ||
    !deliveryAddress.city ||
    !deliveryAddress.state ||
    !deliveryAddress.pincode
  ) {
    throw new ApiError(400, 'Complete delivery address (name, phone, address line, city, state, pincode) is required.');
  }

  // Determine items from request body or customer's active database cart
  let requestedItems = bodyItems;
  let userCart = await Cart.findOne({ user: req.user._id });
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    if (!userCart || userCart.items.filter((i) => !i.savedForLater).length === 0) {
      throw new ApiError(400, 'Your cart is empty. Add products before placing an order.');
    }
    requestedItems = userCart.items
      .filter((i) => !i.savedForLater)
      .map((i) => ({
        productId: i.product,
        quantity: i.quantity,
        selectedColor: i.selectedColor,
        selectedStorage: i.selectedStorage,
      }));
  }

  const [defaultWarehouse, settings] = await Promise.all([
    (await Warehouse.findOne({ isDefault: true })) || (await Warehouse.findOne({ status: 'active' })),
    Settings.findOne({ singletonKey: 'GLOBAL_SETTINGS' }),
  ]);

  if (!defaultWarehouse) {
    throw new ApiError(500, 'No active fulfillment warehouse configured.');
  }

  const warehouseStateCode = defaultWarehouse.address?.stateCode || '27';
  const buyerStateCode = deliveryAddress.stateCode || '27';
  const supplyType = buyerStateCode !== warehouseStateCode ? 'INTER_STATE' : 'INTRA_STATE';

  const session = await mongoose.startSession();
  let createdOrder = null;
  let razorpayPayload = null;

  try {
    await session.withTransaction(async () => {
      const orderCount = await Order.countDocuments().session(session);
      const orderNumber = `ORD-2026-${String(orderCount + 10001).padStart(5, '0')}`;

      const builtItems = [];
      let subtotalPaise = 0;
      let mrpTotalPaise = 0;
      let cogsTotalPaise = 0;

      for (const reqItem of requestedItems) {
        const pid = reqItem.productId || reqItem.product;
        const qty = Number(reqItem.quantity);

        if (!Number.isInteger(qty) || qty < 1) {
          throw new ApiError(400, 'Invalid item quantity.', null, 'INVALID_QUANTITY');
        }

        const product = await Product.findOne({
          _id: pid,
          isArchived: false,
          publicationStatus: 'Published',
        }).session(session);

        if (!product) {
          throw new ApiError(404, `Product ${pid} is unavailable or unpublished.`);
        }

        const unitPricePaise = product.sellingPricePaise;
        const mrpPaise = product.mrpPaise || unitPricePaise;
        const costPricePaise = product.weightedAvgCostPaise || product.purchasePricePaise;

        const calc = calculateLineTax({
          quantity: qty,
          unitPricePaise,
          discountPaise: 0,
          taxRate: product.taxRate,
          supplyType,
        });

        builtItems.push({
          product: product._id,
          name: product.name,
          slug: product.slug,
          sku: product.sku,
          brand: product.brand,
          imageUrl: product.thumbnailUrl || product.imageUrl || (product.images && product.images[0]) || '',
          hsnCode: product.hsnCode || '8471',
          unit: product.unit,
          quantity: qty,
          mrpPaise,
          unitPricePaise,
          costPricePaise,
          discountPaise: 0,
          taxableAmountPaise: calc.taxableAmountPaise,
          taxRate: calc.taxRate,
          cgstPaise: calc.cgstPaise,
          sgstPaise: calc.sgstPaise,
          igstPaise: calc.igstPaise,
          taxAmountPaise: calc.taxAmountPaise,
          lineTotalPaise: calc.lineTotalPaise,
          selectedColor: reqItem.selectedColor || '',
          selectedStorage: reqItem.selectedStorage || '',
        });

        subtotalPaise += calc.taxableAmountPaise;
        mrpTotalPaise += mrpPaise * qty;
        cogsTotalPaise += costPricePaise * qty;
      }

      // Evaluate Coupon
      const activeCouponCode = couponCode || userCart?.couponCode || '';
      let couponDiscountPaise = 0;
      let appliedCouponDoc = null;

      if (activeCouponCode) {
        const evalRes = await evaluateCoupon({
          code: activeCouponCode,
          subtotalPaise,
          userId: req.user._id,
        });
        if (!evalRes.valid) {
          throw new ApiError(400, evalRes.reason, null, 'INVALID_COUPON');
        }
        couponDiscountPaise = evalRes.discountPaise;
        appliedCouponDoc = evalRes.coupon;
      }

      const taxableTotalPaise = Math.max(0, subtotalPaise - couponDiscountPaise);
      const cgstTotalPaise = builtItems.reduce((a, b) => a + b.cgstPaise, 0);
      const sgstTotalPaise = builtItems.reduce((a, b) => a + b.sgstPaise, 0);
      const igstTotalPaise = builtItems.reduce((a, b) => a + b.igstPaise, 0);
      const taxTotalPaise = cgstTotalPaise + sgstTotalPaise + igstTotalPaise;

      const shippingChargesPaise = taxableTotalPaise < toPaise(999) ? toPaise(99) : 0;
      const grandTotalPaise = taxableTotalPaise + taxTotalPaise + shippingChargesPaise;
      const grossProfitPaise = taxableTotalPaise - cogsTotalPaise;

      const isRazorpay = paymentMethod === 'RAZORPAY';
      const initialOrderStatus = isRazorpay ? ORDER_STATUS.PENDING_PAYMENT : ORDER_STATUS.CONFIRMED;
      const initialPaymentStatus = ORDER_PAYMENT_STATUS.PENDING;
      const razorpayOrderId = isRazorpay ? `order_rzp_${crypto.randomBytes(8).toString('hex')}` : '';

      const orderId = new mongoose.Types.ObjectId();

      // Atomically allocate & deduct/reserve stock for every line item
      for (const item of builtItems) {
        const product = await Product.findById(item.product).session(session);
        await allocateAndDeductStock({
          product,
          quantity: item.quantity,
          preferredWarehouse: defaultWarehouse,
          reserveOnly: isRazorpay,
          orderId,
          orderNumber,
          userId: req.user._id,
          session,
        });
      }

      [createdOrder] = await Order.create(
        [
          {
            _id: orderId,
            orderNumber,
            ...(idempotencyKey ? { idempotencyKey } : {}),
            user: req.user._id,
            warehouse: defaultWarehouse._id,
            items: builtItems,
            deliveryAddress,
            supplyType,
            subtotalPaise,
            discountTotalPaise: Math.max(0, mrpTotalPaise - subtotalPaise),
            couponCode: appliedCouponDoc ? appliedCouponDoc.code : '',
            couponDiscountPaise,
            taxableTotalPaise,
            cgstTotalPaise,
            sgstTotalPaise,
            igstTotalPaise,
            taxTotalPaise,
            shippingChargesPaise,
            grandTotalPaise,
            cogsTotalPaise,
            grossProfitPaise,
            paymentMethod,
            paymentStatus: initialPaymentStatus,
            orderStatus: initialOrderStatus,
            stockDeducted: true,
            stockRestored: false,
            razorpayOrderId,
            timeline: [
              {
                status: 'Order Placed',
                note: `Order placed via ${paymentMethod === 'RAZORPAY' ? 'Razorpay Online Checkout' : 'Cash on Delivery'}`,
                updatedBy: req.user.name,
                timestamp: new Date(),
              },
              ...(initialOrderStatus === ORDER_STATUS.CONFIRMED
                ? [
                    {
                      status: ORDER_STATUS.CONFIRMED,
                      note: 'Order confirmed and inventory allocated for fulfillment',
                      updatedBy: 'System',
                      timestamp: new Date(),
                    },
                  ]
                : []),
            ],
          },
        ],
        { session }
      );

      if (appliedCouponDoc) {
        await Coupon.findByIdAndUpdate(
          appliedCouponDoc._id,
          { $inc: { usedCount: 1 } },
          { session }
        );
        await CouponRedemption.create(
          [
            {
              coupon: appliedCouponDoc._id,
              couponCode: appliedCouponDoc.code,
              user: req.user._id,
              order: createdOrder._id,
              discountAmountPaise: couponDiscountPaise,
            },
          ],
          { session }
        );
      }

      // Generate Tax Invoice immediately for Confirmed COD orders
      if (!isRazorpay) {
        await generateOrderInvoice({
          order: createdOrder,
          warehouseDoc: defaultWarehouse,
          settingsDoc: settings,
          session,
        });

        // Clear purchased items from customer cart
        if (userCart) {
          userCart.items = userCart.items.filter((i) => i.savedForLater);
          userCart.couponCode = '';
          await userCart.save({ session });
        }
      } else {
        razorpayPayload = {
          id: razorpayOrderId,
          razorpayOrderId,
          amount: grandTotalPaise,
          amountRupees: toRupees(grandTotalPaise),
          currency: 'INR',
          keyId: RAZORPAY_KEY_ID,
          orderId: createdOrder._id,
          orderNumber: createdOrder.orderNumber,
          isTestMode: true,
        };
      }

      // Notify Customer & Admin
      await createNotification({
        targetAudience: 'CUSTOMER',
        recipientUser: req.user._id,
        type: 'ORDER_PLACED',
        severity: 'success',
        title: `Order Placed: ${orderNumber}`,
        message: `Your order ${orderNumber} for ₹${toRupees(grandTotalPaise).toLocaleString('en-IN')} has been received.`,
        resourceType: 'Order',
        resourceId: createdOrder._id,
        session,
      });

      await createNotification({
        targetAudience: 'ADMIN',
        type: 'ORDER_PLACED',
        severity: 'info',
        title: `New Customer Order (${orderNumber})`,
        message: `${req.user.name} placed an online order for ₹${toRupees(grandTotalPaise).toLocaleString('en-IN')} (${paymentMethod}).`,
        resourceType: 'Order',
        resourceId: createdOrder._id,
        session,
      });

      await logActivity({
        user: req.user,
        action: 'ONLINE_ORDER_CREATE',
        module: 'Orders',
        resourceType: 'Order',
        resourceId: createdOrder._id,
        resourceReference: orderNumber,
        changes: {
          grandTotal: toRupees(grandTotalPaise),
          paymentMethod,
          orderStatus: createdOrder.orderStatus,
        },
        ipAddress: req.ip,
        session,
      });
    });
  } finally {
    await session.endSession();
  }

  const populated = await Order.findById(createdOrder._id).populate('invoice');

  res.status(201).json({
    success: true,
    message:
      paymentMethod === 'RAZORPAY'
        ? 'Order initialized and stock reserved. Complete Razorpay test payment to confirm.'
        : 'Order placed and confirmed successfully!',
    data: {
      order: formatOrderDto(populated),
      razorpayOrder: razorpayPayload,
      razorpay: razorpayPayload,
    },
  });
});

// POST /api/v1/orders/:id/verify-payment
// Verifies Razorpay HMAC-SHA256 payment signature on the backend and commits stock reservation
const verifyRazorpayPayment = asyncHandler(async (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    simulateTestSuccess = false,
  } = req.body;

  const session = await mongoose.startSession();
  let updatedOrder = null;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(req.params.id).session(session);
      if (!order) throw new ApiError(404, 'Order not found.');

      // Idempotent duplicate payment prevention
      if (order.paymentStatus === ORDER_PAYMENT_STATUS.PAID) {
        updatedOrder = order;
        return;
      }

      const rzpOrderId = razorpay_order_id || razorpayOrderId || order.razorpayOrderId;
      const rzpPaymentId =
        razorpay_payment_id || razorpayPaymentId || `pay_test_${crypto.randomBytes(8).toString('hex')}`;
      const incomingSignature = razorpay_signature || razorpaySignature;

      // Compute expected HMAC-SHA256 signature using server-side secret key
      const expectedSignature = crypto
        .createHmac('sha256', RAZORPAY_KEY_SECRET)
        .update(`${rzpOrderId}|${rzpPaymentId}`)
        .digest('hex');

      const providedSignature =
        simulateTestSuccess && !incomingSignature ? expectedSignature : incomingSignature;

      if (!providedSignature || providedSignature !== expectedSignature) {
        throw new ApiError(400, 'Razorpay payment signature verification failed.', null, 'INVALID_PAYMENT_SIGNATURE');
      }

      // Commit stock reservation
      const reservations = await StockReservation.find({
        order: order._id,
        status: 'ACTIVE',
      }).session(session);

      for (const resv of reservations) {
        await Inventory.findOneAndUpdate(
          { product: resv.product, warehouse: resv.warehouse },
          { $inc: { reservedQuantity: -resv.quantity } },
          { session }
        );
        resv.status = 'COMMITTED';
        await resv.save({ session });
      }

      order.paymentStatus = ORDER_PAYMENT_STATUS.PAID;
      order.orderStatus = ORDER_STATUS.CONFIRMED;
      order.razorpayPaymentId = rzpPaymentId;
      order.razorpaySignature = providedSignature;
      order.timeline.push({
        status: ORDER_STATUS.CONFIRMED,
        note: `Razorpay payment verified (${rzpPaymentId})`,
        updatedBy: req.user?.name || 'Razorpay Gateway',
        timestamp: new Date(),
      });

      const [warehouse, settings] = await Promise.all([
        Warehouse.findById(order.warehouse).session(session),
        Settings.findOne({ singletonKey: 'GLOBAL_SETTINGS' }).session(session),
      ]);

      const invoice = await generateOrderInvoice({
        order,
        warehouseDoc: warehouse,
        settingsDoc: settings,
        session,
      });

      // Record Payment entry
      const payCount = await Payment.countDocuments().session(session);
      await Payment.create(
        [
          {
            paymentNumber: `PAY-${String(payCount + 10001).padStart(5, '0')}`,
            partyType: 'CUSTOMER',
            user: order.user,
            referenceType: 'ONLINE_ORDER',
            order: order._id,
            invoice: invoice._id,
            amountPaise: order.grandTotalPaise,
            paymentMethod: 'RAZORPAY',
            status: 'Completed',
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: rzpPaymentId,
            referenceNumber: rzpPaymentId,
            notes: `Razorpay Test Payment for ${order.orderNumber}`,
            isTestPayment: true,
            recordedBy: order.user,
          },
        ],
        { session }
      );

      // Clear customer's active cart items
      await Cart.findOneAndUpdate(
        { user: order.user },
        { $set: { items: [], couponCode: '' } },
        { session }
      );

      await createNotification({
        targetAudience: 'CUSTOMER',
        recipientUser: order.user,
        type: 'PAYMENT_CONFIRMED',
        severity: 'success',
        title: `Payment Confirmed: ${order.orderNumber}`,
        message: `Online payment of ₹${toRupees(order.grandTotalPaise)} verified for order ${order.orderNumber}.`,
        resourceType: 'Order',
        resourceId: order._id,
        session,
      });

      updatedOrder = order;
    });
  } finally {
    await session.endSession();
  }

  const populated = await Order.findById(updatedOrder._id).populate('invoice');
  res.status(200).json({
    success: true,
    message: 'Razorpay payment signature verified and order confirmed!',
    data: formatOrderDto(populated),
  });
});

// POST /api/v1/orders/:id/payment-failed
// Releases temporary stock reservations when payment fails or is cancelled
const handlePaymentFailure = asyncHandler(async (req, res) => {
  const { reason = 'Payment cancelled or failed at gateway' } = req.body;
  const session = await mongoose.startSession();
  let updatedOrder = null;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(req.params.id).session(session);
      if (!order) throw new ApiError(404, 'Order not found.');

      if (order.paymentStatus === ORDER_PAYMENT_STATUS.PAID) {
        throw new ApiError(400, 'Order is already paid.');
      }

      // Release reserved stock and restore available quantity
      const reservations = await StockReservation.find({
        order: order._id,
        status: 'ACTIVE',
      }).session(session);

      for (const resv of reservations) {
        await Inventory.findOneAndUpdate(
          { product: resv.product, warehouse: resv.warehouse },
          { $inc: { reservedQuantity: -resv.quantity } },
          { session }
        );
        resv.status = 'RELEASED';
        await resv.save({ session });
      }

      await restoreOrderStock({
        order,
        reason: `Payment failed/cancelled: ${reason}`,
        userId: req.user?._id,
        session,
      });

      order.paymentStatus = ORDER_PAYMENT_STATUS.FAILED;
      order.orderStatus = ORDER_STATUS.CANCELLED;
      order.cancelledAt = new Date();
      order.cancellationReason = reason;
      order.timeline.push({
        status: ORDER_STATUS.CANCELLED,
        note: reason,
        updatedBy: req.user?.name || 'System',
        timestamp: new Date(),
      });
      await order.save({ session });

      await createNotification({
        targetAudience: 'ADMIN',
        type: 'PAYMENT_FAILED',
        severity: 'warning',
        title: `Payment Failed (${order.orderNumber})`,
        message: `Payment failed for order ${order.orderNumber}. Reserved stock has been released.`,
        resourceType: 'Order',
        resourceId: order._id,
        session,
      });

      updatedOrder = order;
    });
  } finally {
    await session.endSession();
  }

  res.status(200).json({
    success: true,
    message: 'Payment failure recorded and reserved inventory released.',
    data: formatOrderDto(updatedOrder),
  });
});

// GET /api/v1/orders/my
// Customer's personal order history
const getMyOrders = asyncHandler(async (req, res) => {
  const { status = '', page = 1, limit = 20 } = req.query;
  const filter = { user: req.user._id };
  if (status) filter.orderStatus = status;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));

  const [total, orders] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter)
      .populate('invoice', 'invoiceNumber status')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: orders.map(formatOrderDto),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// GET /api/v1/orders
// Admin / Staff order management list
const getAllOrders = asyncHandler(async (req, res) => {
  const {
    orderStatus = '',
    paymentStatus = '',
    paymentMethod = '',
    search = '',
    page = 1,
    limit = 20,
  } = req.query;

  const filter = {};
  if (orderStatus) filter.orderStatus = orderStatus;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (paymentMethod) filter.paymentMethod = paymentMethod;
  if (search && search.trim()) {
    const q = search.trim();
    filter.$or = [
      { orderNumber: { $regex: q, $options: 'i' } },
      { 'deliveryAddress.fullName': { $regex: q, $options: 'i' } },
      { 'deliveryAddress.phone': { $regex: q, $options: 'i' } },
      { 'deliveryAddress.city': { $regex: q, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

  const [total, orders] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter)
      .populate('user', 'name email phone')
      .populate('warehouse', 'name code')
      .populate('invoice', 'invoiceNumber')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: orders.map(formatOrderDto),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// GET /api/v1/orders/:id
// Resource-level authorization: Customers can only view their own orders
const getOrderById = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id)
    .populate('user', 'name email phone')
    .populate('warehouse', 'name code address')
    .populate('invoice');

  if (!order) throw new ApiError(404, 'Order not found.');

  if (req.user.role === 'customer' && String(order.user?._id || order.user) !== String(req.user._id)) {
    throw new ApiError(403, 'You are not authorized to view this order.', null, 'FORBIDDEN');
  }

  res.status(200).json({
    success: true,
    data: formatOrderDto(order),
  });
});

// PATCH /api/v1/orders/:id/status
// Admin/Staff order status state-machine transition (Packed -> Shipped -> Out for Delivery -> Delivered)
const updateOrderStatus = asyncHandler(async (req, res) => {
  const { status: nextStatus, note = '' } = req.body;

  const session = await mongoose.startSession();
  let updatedOrder = null;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(req.params.id).session(session);
      if (!order) throw new ApiError(404, 'Order not found.');

      const currentStatus = order.orderStatus;
      if (currentStatus === nextStatus) {
        updatedOrder = order;
        return;
      }

      const allowedTransitions = VALID_ORDER_TRANSITIONS[currentStatus] || [];
      if (!allowedTransitions.includes(nextStatus)) {
        throw new ApiError(
          400,
          `Invalid order status transition from '${currentStatus}' to '${nextStatus}'. Allowed: ${allowedTransitions.join(', ') || 'None'}.`,
          null,
          'INVALID_STATUS_TRANSITION'
        );
      }

      order.orderStatus = nextStatus;
      order.timeline.push({
        status: nextStatus,
        note: note || `Order marked as ${nextStatus}`,
        updatedBy: req.user.name,
        timestamp: new Date(),
      });

      if (nextStatus === ORDER_STATUS.DELIVERED) {
        order.deliveredAt = new Date();
        if (order.paymentMethod === 'COD' && order.paymentStatus !== ORDER_PAYMENT_STATUS.PAID) {
          order.paymentStatus = ORDER_PAYMENT_STATUS.PAID;
          if (order.invoice) {
            await Invoice.findByIdAndUpdate(
              order.invoice,
              {
                $set: {
                  paidAmountPaise: order.grandTotalPaise,
                  balanceDuePaise: 0,
                  paymentStatus: PAYMENT_STATUS.PAID,
                },
              },
              { session }
            );
          }
          const payCount = await Payment.countDocuments().session(session);
          await Payment.create(
            [
              {
                paymentNumber: `PAY-${String(payCount + 10001).padStart(5, '0')}`,
                partyType: 'CUSTOMER',
                user: order.user,
                referenceType: 'ONLINE_ORDER',
                order: order._id,
                invoice: order.invoice,
                amountPaise: order.grandTotalPaise,
                paymentMethod: 'COD',
                status: 'Completed',
                referenceNumber: order.orderNumber,
                notes: `COD cash collected upon delivery of ${order.orderNumber}`,
                recordedBy: req.user._id,
              },
            ],
            { session }
          );
        }
      }

      // If cancelled or returned, restore stock exactly once
      if (nextStatus === ORDER_STATUS.CANCELLED || nextStatus === ORDER_STATUS.RETURNED) {
        if (nextStatus === ORDER_STATUS.CANCELLED) order.cancelledAt = new Date();
        if (order.paymentStatus === ORDER_PAYMENT_STATUS.PAID) {
          order.paymentStatus = ORDER_PAYMENT_STATUS.REFUNDED;
        }
        await restoreOrderStock({
          order,
          reason: `Order ${nextStatus} (${order.orderNumber})`,
          userId: req.user._id,
          session,
        });
      }

      await order.save({ session });

      // Send customer notification
      const notifTypeMap = {
        Packed: 'ORDER_PACKED',
        Shipped: 'ORDER_SHIPPED',
        Delivered: 'ORDER_DELIVERED',
        Cancelled: 'ORDER_CANCELLED',
        Returned: 'RETURN_UPDATED',
      };
      await createNotification({
        targetAudience: 'CUSTOMER',
        recipientUser: order.user,
        type: notifTypeMap[nextStatus] || 'ORDER_SHIPPED',
        severity: nextStatus === 'Cancelled' ? 'warning' : 'success',
        title: `Order ${nextStatus}: ${order.orderNumber}`,
        message: `Your order ${order.orderNumber} status has been updated to '${nextStatus}'.`,
        resourceType: 'Order',
        resourceId: order._id,
        session,
      });

      await logActivity({
        user: req.user,
        action: 'ORDER_STATUS_UPDATE',
        module: 'Orders',
        resourceType: 'Order',
        resourceId: order._id,
        resourceReference: order.orderNumber,
        changes: { from: currentStatus, to: nextStatus },
        ipAddress: req.ip,
        session,
      });

      updatedOrder = order;
    });
  } finally {
    await session.endSession();
  }

  const populated = await Order.findById(updatedOrder._id)
    .populate('user', 'name email phone')
    .populate('warehouse', 'name code')
    .populate('invoice');

  res.status(200).json({
    success: true,
    message: `Order status updated to '${nextStatus}'`,
    data: formatOrderDto(populated),
  });
});

// POST /api/v1/orders/:id/cancel
// Customer or Admin cancellation before shipment
const cancelOrder = asyncHandler(async (req, res) => {
  const { reason = 'Cancelled by customer' } = req.body;
  const session = await mongoose.startSession();
  let cancelledOrder = null;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(req.params.id).session(session);
      if (!order) throw new ApiError(404, 'Order not found.');

      if (req.user.role === 'customer' && String(order.user) !== String(req.user._id)) {
        throw new ApiError(403, 'Not authorized to cancel this order.');
      }

      const cancellableStatuses = [
        ORDER_STATUS.PENDING_PAYMENT,
        ORDER_STATUS.CONFIRMED,
        ORDER_STATUS.PROCESSING,
        ORDER_STATUS.PACKED,
      ];
      if (!cancellableStatuses.includes(order.orderStatus)) {
        throw new ApiError(
          400,
          `Order cannot be cancelled once it is '${order.orderStatus}'. Please request a return after delivery.`
        );
      }

      order.orderStatus = ORDER_STATUS.CANCELLED;
      order.cancelledAt = new Date();
      order.cancellationReason = reason;
      if (order.paymentStatus === ORDER_PAYMENT_STATUS.PAID) {
        order.paymentStatus = ORDER_PAYMENT_STATUS.REFUNDED;
      }
      order.timeline.push({
        status: ORDER_STATUS.CANCELLED,
        note: `Cancelled: ${reason}`,
        updatedBy: req.user.name,
        timestamp: new Date(),
      });

      await restoreOrderStock({
        order,
        reason: `Order cancelled: ${reason}`,
        userId: req.user._id,
        session,
      });

      await order.save({ session });
      cancelledOrder = order;
    });
  } finally {
    await session.endSession();
  }

  res.status(200).json({
    success: true,
    message: 'Order cancelled and reserved inventory restored.',
    data: formatOrderDto(cancelledOrder),
  });
});

// POST /api/v1/orders/:id/return-request
// Customer requests a return on a Delivered order
const requestOrderReturn = asyncHandler(async (req, res) => {
  const { reason = 'Defective or unsatisfactory item', description = '' } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) throw new ApiError(404, 'Order not found.');

  if (req.user.role === 'customer' && String(order.user) !== String(req.user._id)) {
    throw new ApiError(403, 'Not authorized.');
  }

  if (order.orderStatus !== ORDER_STATUS.DELIVERED) {
    throw new ApiError(400, 'Return requests can only be submitted for Delivered orders.');
  }

  order.orderStatus = ORDER_STATUS.RETURN_REQUESTED;
  order.returnReason = reason;
  order.timeline.push({
    status: ORDER_STATUS.RETURN_REQUESTED,
    note: `Return requested: ${reason}`,
    updatedBy: req.user.name,
    timestamp: new Date(),
  });
  await order.save();

  const count = await ReturnRequest.countDocuments();
  await ReturnRequest.create({
    returnNumber: `RET-2026-${String(count + 1001).padStart(4, '0')}`,
    order: order._id,
    user: req.user._id,
    reason,
    description,
    items: order.items.map((i) => ({
      product: i.product,
      name: i.name,
      sku: i.sku,
      quantity: i.quantity,
      refundAmountPaise: i.lineTotalPaise,
    })),
    totalRefundPaise: order.grandTotalPaise,
    status: 'Pending',
  });

  await createNotification({
    targetAudience: 'ADMIN',
    type: 'RETURN_UPDATED',
    severity: 'warning',
    title: `Return Requested (${order.orderNumber})`,
    message: `${req.user.name} requested a return for order ${order.orderNumber}. Reason: ${reason}`,
    resourceType: 'Order',
    resourceId: order._id,
  });

  res.status(200).json({
    success: true,
    message: 'Return request submitted for admin approval.',
    data: formatOrderDto(order),
  });
});

module.exports = {
  formatOrderDto,
  createOrder,
  verifyRazorpayPayment,
  handlePaymentFailure,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
  requestOrderReturn,
};
