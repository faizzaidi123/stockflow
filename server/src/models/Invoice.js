const mongoose = require('mongoose');
const { PAYMENT_STATUS } = require('../constants');

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    sourceType: {
      type: String,
      enum: ['POS_SALE', 'ONLINE_ORDER'],
      default: 'POS_SALE',
      index: true,
    },
    sale: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      default: null,
      index: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
      index: true,
    },
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
    },
    invoiceDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    dueDate: {
      type: Date,
      default: Date.now,
    },
    sellerSnapshot: {
      companyName: { type: String, required: true },
      logoUrl: { type: String, default: '' },
      address: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: 'Maharashtra' },
      stateCode: { type: String, default: '27' },
      pincode: { type: String, default: '' },
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      gstin: { type: String, default: '' },
    },
    buyerSnapshot: {
      name: { type: String, required: true },
      companyName: { type: String, default: '' },
      address: { type: String, default: '' },
      state: { type: String, default: 'Maharashtra' },
      stateCode: { type: String, default: '27' },
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      gstin: { type: String, default: '' },
    },
    supplyType: {
      type: String,
      enum: ['INTRA_STATE', 'INTER_STATE'],
      default: 'INTRA_STATE',
    },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
        name: { type: String, required: true },
        sku: { type: String, required: true },
        hsnCode: { type: String, default: '8471' },
        unit: { type: String, default: 'pcs' },
        quantity: { type: Number, required: true },
        unitPricePaise: { type: Number, required: true },
        discountPaise: { type: Number, default: 0 },
        taxableAmountPaise: { type: Number, required: true },
        taxRate: { type: Number, required: true },
        cgstPaise: { type: Number, default: 0 },
        sgstPaise: { type: Number, default: 0 },
        igstPaise: { type: Number, default: 0 },
        taxAmountPaise: { type: Number, required: true },
        lineTotalPaise: { type: Number, required: true },
      },
    ],
    subtotalPaise: { type: Number, required: true },
    discountTotalPaise: { type: Number, default: 0 },
    taxableTotalPaise: { type: Number, required: true },
    cgstTotalPaise: { type: Number, default: 0 },
    sgstTotalPaise: { type: Number, default: 0 },
    igstTotalPaise: { type: Number, default: 0 },
    taxTotalPaise: { type: Number, required: true },
    additionalChargesPaise: { type: Number, default: 0 },
    grandTotalPaise: { type: Number, required: true },
    paidAmountPaise: { type: Number, default: 0 },
    balanceDuePaise: { type: Number, required: true },
    paymentStatus: {
      type: String,
      enum: [...Object.values(PAYMENT_STATUS), 'Pending', 'Refunded'],
      default: PAYMENT_STATUS.PAID,
      index: true,
    },
    paymentMethod: { type: String, default: 'CASH' },
    termsAndConditions: {
      type: String,
      default:
        'Goods once sold will only be accepted for return within 7 days in original packaging. Demo tax invoice — verify tax compliance before commercial deployment.',
    },
    status: {
      type: String,
      enum: ['Issued', 'Cancelled', 'Credited'],
      default: 'Issued',
      index: true,
    },
    creditNotes: [
      {
        creditNoteNumber: String,
        amountPaise: Number,
        reason: String,
        createdAt: Date,
      },
    ],
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Invoice', invoiceSchema);
