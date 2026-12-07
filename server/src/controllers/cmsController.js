const Brand = require('../models/Brand');
const Product = require('../models/Product');
const Coupon = require('../models/Coupon');
const Banner = require('../models/Banner');
const Review = require('../models/Review');
const Order = require('../models/Order');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toPaise, toRupees } = require('../utils/currency');
const { logActivity, createNotification } = require('../services/auditService');

// ========================
// BRANDS MANAGEMENT
// ========================

const getBrands = asyncHandler(async (req, res) => {
  const { search = '', status = '' } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (search && search.trim()) {
    filter.name = { $regex: search.trim(), $options: 'i' };
  }

  const brands = await Brand.find(filter).sort({ name: 1 }).lean();
  const counts = await Product.aggregate([
    { $match: { isArchived: false } },
    { $group: { _id: '$brand', totalProducts: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id).toLowerCase(), c.totalProducts]));

  const data = brands.map((b) => ({
    ...b,
    totalProducts: countMap.get(b.name.toLowerCase()) || 0,
  }));

  res.status(200).json({ success: true, data });
});

const createBrand = asyncHandler(async (req, res) => {
  const { name, logoUrl, tagline, description, isFeatured = true, status = 'active' } = req.body;
  if (!name || !name.trim()) throw new ApiError(400, 'Brand name is required.');

  const existing = await Brand.findOne({ name: { $regex: `^${name.trim()}$`, $options: 'i' } });
  if (existing) throw new ApiError(409, `Brand '${name}' already exists.`);

  const brand = await Brand.create({
    name: name.trim(),
    logoUrl: logoUrl || '',
    tagline: tagline || '',
    description: description || '',
    isFeatured: Boolean(isFeatured),
    status,
  });

  await logActivity({
    user: req.user,
    action: 'BRAND_CREATE',
    module: 'Brands',
    resourceType: 'Brand',
    resourceId: brand._id,
    resourceReference: brand.name,
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, message: 'Brand created', data: brand });
});

const updateBrand = asyncHandler(async (req, res) => {
  const brand = await Brand.findById(req.params.id);
  if (!brand) throw new ApiError(404, 'Brand not found.');

  const fields = ['name', 'logoUrl', 'tagline', 'description', 'isFeatured', 'status'];
  for (const f of fields) {
    if (req.body[f] !== undefined) brand[f] = req.body[f];
  }
  await brand.save();

  res.status(200).json({ success: true, message: 'Brand updated', data: brand });
});

const deleteBrand = asyncHandler(async (req, res) => {
  const brand = await Brand.findById(req.params.id);
  if (!brand) throw new ApiError(404, 'Brand not found.');

  const prodCount = await Product.countDocuments({
    brand: { $regex: `^${brand.name}$`, $options: 'i' },
    isArchived: false,
  });
  if (prodCount > 0) {
    throw new ApiError(400, `Cannot delete brand '${brand.name}' because ${prodCount} active products use it.`);
  }

  await brand.deleteOne();
  res.status(200).json({ success: true, message: 'Brand deleted' });
});

// ========================
// COUPONS MANAGEMENT
// ========================

const getCoupons = asyncHandler(async (req, res) => {
  const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
  const data = coupons.map((c) => ({
    ...c,
    minOrderAmount: toRupees(c.minOrderAmountPaise),
    maxDiscount: toRupees(c.maxDiscountPaise),
  }));
  res.status(200).json({ success: true, data });
});

const createCoupon = asyncHandler(async (req, res) => {
  const {
    code,
    title,
    description,
    discountType = 'PERCENTAGE',
    discountValue,
    minOrderAmount = 0,
    maxDiscount = 0,
    startDate,
    expiryDate,
    usageLimit = 500,
    perCustomerLimit = 2,
    status = 'active',
  } = req.body;

  if (!code || !title || !discountValue || !expiryDate) {
    throw new ApiError(400, 'Coupon code, title, discount value, and expiry date are required.');
  }

  const existing = await Coupon.findOne({ code: code.trim().toUpperCase() });
  if (existing) throw new ApiError(409, `Coupon code '${code}' already exists.`);

  const coupon = await Coupon.create({
    code: code.trim().toUpperCase(),
    title,
    description: description || '',
    discountType,
    discountValue: Number(discountValue),
    minOrderAmountPaise: toPaise(minOrderAmount),
    maxDiscountPaise: toPaise(maxDiscount),
    startDate: startDate ? new Date(startDate) : new Date(),
    expiryDate: new Date(expiryDate),
    usageLimit: Number(usageLimit) || 500,
    perCustomerLimit: Number(perCustomerLimit) || 2,
    status,
  });

  res.status(201).json({
    success: true,
    message: 'Discount coupon created',
    data: {
      ...coupon.toObject(),
      minOrderAmount: toRupees(coupon.minOrderAmountPaise),
      maxDiscount: toRupees(coupon.maxDiscountPaise),
    },
  });
});

const updateCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) throw new ApiError(404, 'Coupon not found.');

  const {
    title,
    description,
    discountType,
    discountValue,
    minOrderAmount,
    maxDiscount,
    expiryDate,
    usageLimit,
    perCustomerLimit,
    status,
  } = req.body;

  if (title !== undefined) coupon.title = title;
  if (description !== undefined) coupon.description = description;
  if (discountType !== undefined) coupon.discountType = discountType;
  if (discountValue !== undefined) coupon.discountValue = Number(discountValue);
  if (minOrderAmount !== undefined) coupon.minOrderAmountPaise = toPaise(minOrderAmount);
  if (maxDiscount !== undefined) coupon.maxDiscountPaise = toPaise(maxDiscount);
  if (expiryDate !== undefined) coupon.expiryDate = new Date(expiryDate);
  if (usageLimit !== undefined) coupon.usageLimit = Number(usageLimit);
  if (perCustomerLimit !== undefined) coupon.perCustomerLimit = Number(perCustomerLimit);
  if (status !== undefined) coupon.status = status;

  await coupon.save();
  res.status(200).json({
    success: true,
    message: 'Coupon updated',
    data: {
      ...coupon.toObject(),
      minOrderAmount: toRupees(coupon.minOrderAmountPaise),
      maxDiscount: toRupees(coupon.maxDiscountPaise),
    },
  });
});

const deleteCoupon = asyncHandler(async (req, res) => {
  await Coupon.findByIdAndDelete(req.params.id);
  res.status(200).json({ success: true, message: 'Coupon deleted' });
});

// ========================
// BANNERS CMS MANAGEMENT
// ========================

const getBanners = asyncHandler(async (req, res) => {
  const banners = await Banner.find().sort({ position: 1, displayOrder: 1, createdAt: -1 }).lean();
  res.status(200).json({ success: true, data: banners });
});

const createBanner = asyncHandler(async (req, res) => {
  const {
    title,
    subtitle,
    badgeText,
    buttonText,
    linkUrl,
    imageUrl,
    mobileImageUrl,
    position = 'HERO',
    displayOrder = 1,
    bgGradient,
    startDate,
    endDate,
    isActive = true,
  } = req.body;

  if (!title || !subtitle || !imageUrl) {
    throw new ApiError(400, 'Banner title, subtitle, and image URL are required.');
  }

  const banner = await Banner.create({
    title,
    subtitle,
    badgeText: badgeText || 'EXCLUSIVE OFFER',
    buttonText: buttonText || 'Shop Now',
    linkUrl: linkUrl || '/products',
    imageUrl,
    mobileImageUrl: mobileImageUrl || imageUrl,
    position,
    displayOrder: Number(displayOrder) || 1,
    bgGradient: bgGradient || 'from-slate-950 via-blue-950 to-indigo-950',
    ...(startDate ? { startDate: new Date(startDate) } : {}),
    ...(endDate ? { endDate: new Date(endDate) } : {}),
    isActive: Boolean(isActive),
  });

  res.status(201).json({ success: true, message: 'Storefront banner created', data: banner });
});

const updateBanner = asyncHandler(async (req, res) => {
  const banner = await Banner.findById(req.params.id);
  if (!banner) throw new ApiError(404, 'Banner not found.');

  const fields = [
    'title',
    'subtitle',
    'badgeText',
    'buttonText',
    'linkUrl',
    'imageUrl',
    'mobileImageUrl',
    'position',
    'displayOrder',
    'bgGradient',
    'isActive',
  ];
  for (const f of fields) {
    if (req.body[f] !== undefined) banner[f] = req.body[f];
  }
  await banner.save();
  res.status(200).json({ success: true, message: 'Banner updated', data: banner });
});

const deleteBanner = asyncHandler(async (req, res) => {
  await Banner.findByIdAndDelete(req.params.id);
  res.status(200).json({ success: true, message: 'Banner deleted' });
});

// ========================
// PRODUCT REVIEWS & RATINGS
// ========================

const recalculateProductRating = async (productId) => {
  const stats = await Review.aggregate([
    { $match: { product: productId, status: 'approved' } },
    {
      $group: {
        _id: '$product',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  if (stats.length > 0) {
    await Product.findByIdAndUpdate(productId, {
      $set: {
        ratingAvg: Number(stats[0].avgRating.toFixed(1)),
        reviewCount: stats[0].count,
      },
    });
  }
};

// POST /api/v1/reviews
// Customer submits a review; verifies delivered purchase eligibility and prevents duplicate reviews
const createReview = asyncHandler(async (req, res) => {
  const { productId, rating, title, comment, images = [] } = req.body;

  if (!productId || !rating || !title || !comment) {
    throw new ApiError(400, 'Product, star rating (1-5), title, and review comment are required.');
  }

  // Verify that the customer has purchased and received (Delivered) this product
  const deliveredOrder = await Order.findOne({
    user: req.user._id,
    orderStatus: 'Delivered',
    'items.product': productId,
  });

  if (!deliveredOrder && req.user.role === 'customer') {
    throw new ApiError(
      403,
      'Only customers with a verified Delivered order for this product can submit a verified review.',
      null,
      'UNVERIFIED_PURCHASE'
    );
  }

  const existing = await Review.findOne({ product: productId, user: req.user._id });
  if (existing) {
    throw new ApiError(409, 'You have already submitted a review for this product.', null, 'DUPLICATE_REVIEW');
  }

  const review = await Review.create({
    product: productId,
    user: req.user._id,
    order: deliveredOrder?._id || null,
    userName: req.user.name,
    rating: Math.min(5, Math.max(1, Number(rating))),
    title,
    comment,
    images,
    isVerifiedPurchase: Boolean(deliveredOrder),
    isDemo: false,
    status: 'approved',
  });

  await recalculateProductRating(review.product);

  await createNotification({
    targetAudience: 'ADMIN',
    type: 'NEW_REVIEW',
    severity: 'info',
    title: `New ${review.rating}★ Customer Review`,
    message: `${req.user.name} reviewed a product: "${review.title}"`,
    resourceType: 'Review',
    resourceId: review._id,
  });

  res.status(201).json({
    success: true,
    message: 'Thank you! Your verified product review has been published.',
    data: review,
  });
});

// GET /api/v1/reviews/my
const getMyReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find({ user: req.user._id })
    .populate('product', 'name slug imageUrl thumbnailUrl brand')
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({ success: true, data: reviews });
});

// GET /api/v1/reviews (Admin moderation list)
const getAllReviews = asyncHandler(async (req, res) => {
  const { status = '' } = req.query;
  const filter = {};
  if (status) filter.status = status;

  const reviews = await Review.find(filter)
    .populate('product', 'name slug sku imageUrl')
    .populate('user', 'name email')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  res.status(200).json({ success: true, data: reviews });
});

// PATCH /api/v1/reviews/:id/status (Admin moderation)
const moderateReview = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const review = await Review.findByIdAndUpdate(
    req.params.id,
    { $set: { status } },
    { new: true }
  );
  if (!review) throw new ApiError(404, 'Review not found.');

  await recalculateProductRating(review.product);

  res.status(200).json({
    success: true,
    message: `Review status updated to ${status}`,
    data: review,
  });
});

module.exports = {
  getBrands,
  createBrand,
  updateBrand,
  deleteBrand,
  getCoupons,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  getBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  createReview,
  getMyReviews,
  getAllReviews,
  moderateReview,
};
