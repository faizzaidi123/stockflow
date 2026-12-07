const mongoose = require('mongoose');
const { SALE_STATUS, PAYMENT_STATUS } = require('../constants');

const saleItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    hsnCode: { type: String, default: '8471' },
    unit: { type: String, default: 'pcs' },
    quantity: { type: Number, required: true, min: 1 },
    returnedQuantity: { type: Number, default: 0, min: 0 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    costPricePaise: { type: Number, required: true, min: 0 }, // Immutable WAC snapshot at time of sale
    discountPaise: { type: Number, default: 0, min: 0 },
    taxableAmountPaise: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, default: 18 },
    cgstPaise: { type: Number, default: 0, min: 0 },
    sgstPaise: { type: Number, default: 0, min: 0 },
    igstPaise: { type: Number, default: 0, min: 0 },
    taxAmountPaise: { type: Number, required: true, min: 0 },
    lineTotalPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    saleNumber: {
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
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
      index: true,
    },
    customerSnapshot: {
      name: { type: String, default: 'Walk-in Customer' },
      companyName: { type: String, default: '' },
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      gstin: { type: String, default: '' },
      state: { type: String, default: 'Maharashtra' },
      stateCode: { type: String, default: '27' },
      address: { type: String, default: '' },
    },
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
      index: true,
    },
    channel: {
      type: String,
      enum: ['POS', 'B2B_ORDER'],
      default: 'POS',
    },
    status: {
      type: String,
      enum: Object.values(SALE_STATUS),
      default: SALE_STATUS.COMPLETED,
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: Object.values(PAYMENT_STATUS),
      default: PAYMENT_STATUS.PAID,
      index: true,
    },
    supplyType: {
      type: String,
      enum: ['INTRA_STATE', 'INTER_STATE'],
      default: 'INTRA_STATE',
    },
    items: {
      type: [saleItemSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one sale item is required'],
    },
    subtotalPaise: { type: Number, required: true, min: 0 },
    discountTotalPaise: { type: Number, default: 0, min: 0 },
    taxableTotalPaise: { type: Number, required: true, min: 0 },
    cgstTotalPaise: { type: Number, default: 0, min: 0 },
    sgstTotalPaise: { type: Number, default: 0, min: 0 },
    igstTotalPaise: { type: Number, default: 0, min: 0 },
    taxTotalPaise: { type: Number, required: true, min: 0 },
    additionalChargesPaise: { type: Number, default: 0, min: 0 },
    grandTotalPaise: { type: Number, required: true, min: 0 },
    cogsTotalPaise: { type: Number, required: true, min: 0 },
    grossProfitPaise: { type: Number, required: true },
    paidAmountPaise: { type: Number, default: 0, min: 0 },
    balanceDuePaise: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      default: 'CASH',
      index: true,
    },
    paymentReference: { type: String, default: '' },
    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
    },
    saleDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

saleSchema.index({ saleDate: -1, status: 1 });

module.exports = mongoose.model('Sale', saleSchema);
