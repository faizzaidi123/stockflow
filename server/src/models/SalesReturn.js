const mongoose = require('mongoose');

const salesReturnSchema = new mongoose.Schema(
  {
    creditNoteNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    sale: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      required: true,
      index: true,
    },
    invoice: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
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
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        name: { type: String, required: true },
        sku: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        unitPricePaise: { type: Number, required: true },
        costPricePaise: { type: Number, required: true },
        taxRate: { type: Number, default: 18 },
        taxAmountPaise: { type: Number, required: true },
        lineTotalPaise: { type: Number, required: true },
      },
    ],
    subtotalPaise: { type: Number, required: true },
    taxTotalPaise: { type: Number, required: true },
    totalCreditPaise: { type: Number, required: true },
    cogsReversedPaise: { type: Number, required: true },
    refundMethod: {
      type: String,
      enum: ['BALANCE_ADJUSTMENT', 'CASH_REFUND'],
      default: 'BALANCE_ADJUSTMENT',
    },
    reason: { type: String, required: true, trim: true },
    returnDate: { type: Date, default: Date.now },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('SalesReturn', salesReturnSchema);
