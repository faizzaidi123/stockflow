const mongoose = require('mongoose');
const { PURCHASE_STATUS, PAYMENT_STATUS } = require('../constants');

const purchaseItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    unit: { type: String, default: 'pcs' },
    quantity: { type: Number, required: true, min: 1 },
    returnedQuantity: { type: Number, default: 0, min: 0 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    taxableAmountPaise: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, default: 18 },
    taxAmountPaise: { type: Number, required: true, min: 0 },
    lineTotalPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const purchaseSchema = new mongoose.Schema(
  {
    purchaseNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
      index: true,
    },
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(PURCHASE_STATUS),
      default: PURCHASE_STATUS.ORDERED,
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: Object.values(PAYMENT_STATUS),
      default: PAYMENT_STATUS.UNPAID,
      index: true,
    },
    items: {
      type: [purchaseItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one purchase item is required'],
    },
    subtotalPaise: { type: Number, required: true, min: 0 },
    discountTotalPaise: { type: Number, default: 0, min: 0 },
    taxTotalPaise: { type: Number, required: true, min: 0 },
    shippingChargesPaise: { type: Number, default: 0, min: 0 },
    grandTotalPaise: { type: Number, required: true, min: 0 },
    paidAmountPaise: { type: Number, default: 0, min: 0 },
    balanceDuePaise: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, default: 'BANK_TRANSFER' },
    supplierInvoiceNumber: { type: String, trim: true, default: '' },
    purchaseDate: { type: Date, default: Date.now, index: true },
    expectedDeliveryDate: { type: Date, default: null },
    receivedAt: { type: Date, default: null },
    receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
  }
);

purchaseSchema.index({ purchaseDate: -1 });

module.exports = mongoose.model('Purchase', purchaseSchema);
