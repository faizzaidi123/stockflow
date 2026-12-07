const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      index: true,
    },
    companyName: {
      type: String,
      trim: true,
      default: '',
    },
    code: {
      type: String,
      unique: true,
      uppercase: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      index: true,
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    billingAddress: {
      line1: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: 'Maharashtra' },
      stateCode: { type: String, default: '27' },
      pincode: { type: String, default: '' },
    },
    shippingAddress: {
      line1: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: 'Maharashtra' },
      stateCode: { type: String, default: '27' },
      pincode: { type: String, default: '' },
    },
    openingBalancePaise: {
      type: Number,
      default: 0,
    },
    totalPurchasesPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalPaymentsPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    outstandingBalancePaise: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Customer', customerSchema);
