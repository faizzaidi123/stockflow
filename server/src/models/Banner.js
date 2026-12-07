const mongoose = require('mongoose');

const bannerSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Banner heading is required'],
      trim: true,
    },
    subtitle: {
      type: String,
      required: [true, 'Banner subtitle is required'],
      trim: true,
    },
    badgeText: {
      type: String,
      default: 'MEGA TECH FEST',
    },
    buttonText: {
      type: String,
      default: 'Shop Now',
    },
    linkUrl: {
      type: String,
      default: '/products',
    },
    imageUrl: {
      type: String,
      required: [true, 'Banner image URL is required'],
    },
    mobileImageUrl: {
      type: String,
      default: '',
    },
    position: {
      type: String,
      enum: ['HERO', 'MID_PROMO', 'DEAL_STRIP'],
      default: 'HERO',
      index: true,
    },
    displayOrder: {
      type: Number,
      default: 1,
    },
    bgGradient: {
      type: String,
      default: 'from-slate-950 via-blue-950 to-indigo-950',
    },
    startDate: {
      type: Date,
      default: () => new Date(Date.now() - 24 * 3600 * 1000),
    },
    endDate: {
      type: Date,
      default: () => new Date(Date.now() + 365 * 24 * 3600 * 1000),
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Banner', bannerSchema);
