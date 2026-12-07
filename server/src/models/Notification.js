const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    targetAudience: {
      type: String,
      enum: ['ADMIN', 'CUSTOMER', 'ALL'],
      default: 'ADMIN',
      index: true,
    },
    recipientUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'LOW_STOCK',
        'OUT_OF_STOCK',
        'CUSTOMER_PAYMENT_DUE',
        'SUPPLIER_PAYMENT_DUE',
        'PURCHASE_COMPLETED',
        'STOCK_TRANSFER',
        'STOCK_ADJUSTMENT',
        'ORDER_PLACED',
        'PAYMENT_CONFIRMED',
        'ORDER_PACKED',
        'ORDER_SHIPPED',
        'ORDER_DELIVERED',
        'ORDER_CANCELLED',
        'RETURN_UPDATED',
        'NEW_REVIEW',
        'PAYMENT_FAILED',
      ],
      required: true,
      index: true,
    },
    severity: {
      type: String,
      enum: ['info', 'warning', 'critical', 'success'],
      default: 'info',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    dedupeKey: {
      type: String,
      index: true,
      default: null,
    },
    resourceType: {
      type: String,
      default: '',
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    isResolved: {
      type: Boolean,
      default: false,
      index: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ dedupeKey: 1, isResolved: 1 });

module.exports = mongoose.model('Notification', notificationSchema);
