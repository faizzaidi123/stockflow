const mongoose = require('mongoose');
const { MOVEMENT_TYPES } = require('../constants');

const stockMovementSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
      index: true,
    },
    movementType: {
      type: String,
      enum: Object.values(MOVEMENT_TYPES),
      required: true,
      index: true,
    },
    previousQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    movementQuantity: {
      type: Number,
      required: true, // Signed integer (+ for in, - for out)
    },
    updatedQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    unitCostPaise: {
      type: Number,
      default: 0,
    },
    referenceType: {
      type: String,
      enum: [
        'PURCHASE',
        'SALE',
        'ORDER',
        'ADJUSTMENT',
        'TRANSFER',
        'PURCHASE_RETURN',
        'SALES_RETURN',
        'OPENING',
      ],
      required: true,
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    referenceNumber: {
      type: String,
      default: '',
      index: true,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ product: 1, warehouse: 1, createdAt: -1 });

module.exports = mongoose.model('StockMovement', stockMovementSchema);
