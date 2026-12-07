const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: 'GLOBAL_SETTINGS',
      unique: true,
    },
    companyName: {
      type: String,
      default: 'StockFlow Enterprise Distribution Pvt. Ltd.',
      trim: true,
    },
    tagline: {
      type: String,
      default: 'Precision Supply Chain & Omni-Channel Commerce',
    },
    logoUrl: {
      type: String,
      default: '',
    },
    email: {
      type: String,
      default: 'billing@stockflow.in',
    },
    phone: {
      type: String,
      default: '+91 22 4890 7700',
    },
    website: {
      type: String,
      default: 'https://stockflow.in',
    },
    gstin: {
      type: String,
      default: '27AABCS1429B1Z5',
    },
    pan: {
      type: String,
      default: 'AABCS1429B',
    },
    address: {
      line1: { type: String, default: 'Plot 42, MIDC Industrial Area, Andheri East' },
      city: { type: String, default: 'Mumbai' },
      state: { type: String, default: 'Maharashtra' },
      stateCode: { type: String, default: '27' },
      pincode: { type: String, default: '400093' },
    },
    currency: {
      type: String,
      default: 'INR',
    },
    currencySymbol: {
      type: String,
      default: '₹',
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
    },
    dateFormat: {
      type: String,
      default: 'DD/MM/YYYY',
    },
    invoicePrefix: {
      type: String,
      default: 'INV-2026-',
    },
    nextInvoiceSequence: {
      type: Number,
      default: 1001,
    },
    invoiceTerms: {
      type: String,
      default:
        '1. Goods once sold will only be accepted for return within 7 days in original condition.\n2. Interest @ 18% p.a. will be charged on overdue invoices beyond due date.\n3. Subject to Mumbai Jurisdiction.',
    },
    taxConfig: {
      enableGst: { type: Boolean, default: true },
      defaultTaxRate: { type: Number, default: 18 },
      defaultSupplyType: { type: String, default: 'INTRA_STATE' },
      compositionScheme: { type: Boolean, default: false },
    },
    defaultWarehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      default: null,
    },
    notificationPreferences: {
      lowStockAlerts: { type: Boolean, default: true },
      outOfStockAlerts: { type: Boolean, default: true },
      pendingCustomerPayments: { type: Boolean, default: true },
      pendingSupplierPayments: { type: Boolean, default: true },
      completedPurchases: { type: Boolean, default: true },
      completedTransfers: { type: Boolean, default: true },
      significantAdjustmentsThreshold: { type: Number, default: 25 },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Settings', settingsSchema);
