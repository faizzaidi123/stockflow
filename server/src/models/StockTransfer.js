const mongoose = require('mongoose');

const stockTransferSchema = new mongoose.Schema(
  {
    transferNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    sourceWarehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
      index: true,
    },
    destinationWarehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['Completed', 'Cancelled'],
      default: 'Completed',
      index: true,
    },
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        name: { type: String, required: true },
        sku: { type: String, required: true },
        unit: { type: String, default: 'pcs' },
        quantity: { type: Number, required: true, min: 1 },
        unitCostPaise: { type: Number, required: true, min: 0 },
        lineValuePaise: { type: Number, required: true, min: 0 },
      },
    ],
    totalQuantity: { type: Number, required: true, min: 1 },
    totalValuePaise: { type: Number, required: true, min: 0 },
    reason: { type: String, trim: true, default: 'Inter-warehouse stock balancing' },
    notes: { type: String, trim: true, default: '' },
    transferDate: { type: Date, default: Date.now, index: true },
    initiatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('StockTransfer', stockTransferSchema);
