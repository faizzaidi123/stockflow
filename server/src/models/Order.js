const mongoose = require('mongoose');
const { ORDER_STATUS, ORDER_PAYMENT_STATUS } = require('../constants');

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    name: { type: String, required: true },
    slug: { type: String, default: '' },
    sku: { type: String, required: true },
    brand: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    hsnCode: { type: String, default: '8471' },
    unit: { type: String, default: 'pcs' },
    quantity: { type: Number, required: true, min: 1 },
    mrpPaise: { type: Number, default: 0 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    costPricePaise: { type: Number, required: true, min: 0 }, // WAC snapshot at time of order
    discountPaise: { type: Number, default: 0 },
    taxableAmountPaise: { type: Number, required: true },
    taxRate: { type: Number, default: 18 },
    cgstPaise: { type: Number, default: 0 },
    sgstPaise: { type: Number, default: 0 },
    igstPaise: { type: Number, default: 0 },
    taxAmountPaise: { type: Number, required: true },
    lineTotalPaise: { type: Number, required: true },
    selectedColor: { type: String, default: '' },
    selectedStorage: { type: String, default: '' },
  },
  { _id: false }
);

const orderTimelineSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    note: { type: String, default: '' },
    updatedBy: { type: String, default: 'System' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    customerProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
    },
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'Order must contain at least one product'],
    },
    deliveryAddress: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String, default: '' },
      line1: { type: String, required: true },
      landmark: { type: String, default: '' },
      city: { type: String, required: true },
      state: { type: String, required: true },
      stateCode: { type: String, default: '27' },
      pincode: { type: String, required: true },
      addressType: { type: String, default: 'Home' },
    },
    supplyType: {
      type: String,
      enum: ['INTRA_STATE', 'INTER_STATE'],
      default: 'INTRA_STATE',
    },
    subtotalPaise: { type: Number, required: true, min: 0 },
    discountTotalPaise: { type: Number, default: 0, min: 0 },
    couponCode: { type: String, default: '' },
    couponDiscountPaise: { type: Number, default: 0, min: 0 },
    taxableTotalPaise: { type: Number, required: true, min: 0 },
    cgstTotalPaise: { type: Number, default: 0, min: 0 },
    sgstTotalPaise: { type: Number, default: 0, min: 0 },
    igstTotalPaise: { type: Number, default: 0, min: 0 },
    taxTotalPaise: { type: Number, required: true, min: 0 },
    shippingChargesPaise: { type: Number, default: 0, min: 0 },
    grandTotalPaise: { type: Number, required: true, min: 0 },
    cogsTotalPaise: { type: Number, required: true, min: 0 },
    grossProfitPaise: { type: Number, required: true },
    paymentMethod: {
      type: String,
      enum: ['COD', 'RAZORPAY'],
      default: 'COD',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: Object.values(ORDER_PAYMENT_STATUS),
      default: ORDER_PAYMENT_STATUS.PENDING,
      index: true,
    },
    orderStatus: {
      type: String,
      enum: Object.values(ORDER_STATUS),
      default: ORDER_STATUS.CONFIRMED,
      index: true,
    },
    stockDeducted: {
      type: Boolean,
      default: false,
    },
    stockRestored: {
      type: Boolean,
      default: false,
    },
    razorpayOrderId: {
      type: String,
      default: '',
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      default: '',
    },
    razorpaySignature: {
      type: String,
      default: '',
    },
    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
    },
    timeline: {
      type: [orderTimelineSchema],
      default: [],
    },
    estimatedDeliveryDate: {
      type: Date,
      default: () => new Date(Date.now() + 4 * 24 * 3600 * 1000),
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      default: '',
    },
    returnReason: {
      type: String,
      default: '',
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ createdAt: -1, orderStatus: 1 });

module.exports = mongoose.model('Order', orderSchema);
