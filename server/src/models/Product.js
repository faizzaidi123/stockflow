const mongoose = require('mongoose');
const { UNITS, GST_RATES } = require('../constants');

const slugify = (str) =>
  String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      maxlength: 180,
      index: true,
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    shortDescription: {
      type: String,
      trim: true,
      default: '',
      maxlength: 350,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 3000,
    },
    sku: {
      type: String,
      required: [true, 'SKU is required'],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    barcode: {
      type: String,
      required: [true, 'Barcode is required'],
      unique: true,
      trim: true,
      index: true,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required'],
      index: true,
    },
    subcategory: {
      type: String,
      trim: true,
      default: '',
    },
    brand: {
      type: String,
      trim: true,
      default: 'Generic',
      index: true,
    },
    brandRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Brand',
      default: null,
    },
    imageUrl: {
      type: String,
      default: '',
    },
    thumbnailUrl: {
      type: String,
      default: '',
    },
    images: {
      type: [String],
      default: [],
    },
    highlights: {
      type: [String],
      default: [],
    },
    specifications: [
      {
        key: { type: String, trim: true },
        value: { type: String, trim: true },
      },
    ],
    colorOptions: {
      type: [String],
      default: [],
    },
    storageOptions: {
      type: [String],
      default: [],
    },
    unit: {
      type: String,
      enum: UNITS,
      default: 'pcs',
    },
    hsnCode: {
      type: String,
      trim: true,
      default: '8471',
    },
    purchasePricePaise: {
      type: Number,
      required: true,
      min: 0,
    },
    sellingPricePaise: {
      type: Number,
      required: true,
      min: 0,
      index: true,
    },
    mrpPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    discountPct: {
      type: Number,
      default: 0,
      min: 0,
      max: 95,
      index: true,
    },
    weightedAvgCostPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    taxRate: {
      type: Number,
      enum: GST_RATES,
      default: 18,
    },
    reorderLevel: {
      type: Number,
      default: 10,
      min: 0,
    },
    warrantyInfo: {
      type: String,
      default: '1 Year Official Manufacturer Warranty',
    },
    returnPolicy: {
      type: String,
      default: '7 Days Easy Replacement & Return Policy',
    },
    tags: {
      type: [String],
      default: [],
    },
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
    },
    isTrending: {
      type: Boolean,
      default: false,
      index: true,
    },
    isBestDeal: {
      type: Boolean,
      default: false,
      index: true,
    },
    ratingAvg: {
      type: Number,
      default: 4.5,
      min: 0,
      max: 5,
      index: true,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    soldCount: {
      type: Number,
      default: 0,
      min: 0,
      index: true,
    },
    publicationStatus: {
      type: String,
      enum: ['Draft', 'Published', 'Archived'],
      default: 'Published',
      index: true,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'archived'],
      default: 'active',
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    seoTitle: {
      type: String,
      trim: true,
      default: '',
    },
    seoDescription: {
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

productSchema.pre('validate', function (next) {
  if (!this.slug && this.name) {
    const base = slugify(this.name);
    const suffix = (this.sku || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(-4);
    this.slug = suffix ? `${base}-${suffix}` : base;
  }
  if (!this.mrpPaise || this.mrpPaise < this.sellingPricePaise) {
    this.mrpPaise = Math.round(this.sellingPricePaise * 1.18);
  }
  if (this.mrpPaise > 0 && this.sellingPricePaise <= this.mrpPaise) {
    this.discountPct = Math.round(((this.mrpPaise - this.sellingPricePaise) / this.mrpPaise) * 100);
  }
  if (!this.thumbnailUrl && this.imageUrl) {
    this.thumbnailUrl = this.imageUrl;
  }
  if (!this.imageUrl && this.images && this.images.length > 0) {
    this.imageUrl = this.images[0];
    this.thumbnailUrl = this.images[0];
  }
  if (this.imageUrl && (!this.images || this.images.length === 0)) {
    this.images = [this.imageUrl];
  }
  if (this.isArchived) {
    this.publicationStatus = 'Archived';
    this.status = 'archived';
  }
  next();
});

productSchema.index({ name: 'text', sku: 'text', brand: 'text', barcode: 'text', shortDescription: 'text' });

module.exports = mongoose.model('Product', productSchema);
