const mongoose = require('mongoose');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Brand = require('../models/Brand');
const Inventory = require('../models/Inventory');
const Banner = require('../models/Banner');
const Review = require('../models/Review');
const Coupon = require('../models/Coupon');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toRupees, toPaise } = require('../utils/currency');

/**
 * Formats a product for public storefront responses.
 * NEVER exposes confidential purchasePricePaise, weightedAvgCostPaise, or supplier cost data.
 */
const formatStorefrontProduct = (product, availableStock = 0) => {
  const p = product.toObject ? product.toObject() : product;
  const sellingPrice = toRupees(p.sellingPricePaise);
  const mrp = toRupees(p.mrpPaise || Math.round(p.sellingPricePaise * 1.18));
  const discountPct =
    p.discountPct || (mrp > sellingPrice ? Math.round(((mrp - sellingPrice) / mrp) * 100) : 0);

  return {
    _id: p._id,
    name: p.name,
    slug: p.slug,
    sku: p.sku,
    barcode: p.barcode,
    shortDescription: p.shortDescription || p.description?.slice(0, 140) || '',
    description: p.description || '',
    category: p.category,
    subcategory: p.subcategory || '',
    brand: p.brand || 'Generic',
    imageUrl: p.imageUrl || (p.images && p.images[0]) || '',
    thumbnailUrl: p.thumbnailUrl || p.imageUrl || (p.images && p.images[0]) || '',
    images: p.images && p.images.length > 0 ? p.images : p.imageUrl ? [p.imageUrl] : [],
    highlights: p.highlights || [],
    specifications: p.specifications || [],
    colorOptions: p.colorOptions || [],
    storageOptions: p.storageOptions || [],
    unit: p.unit || 'pcs',
    sellingPrice,
    originalPrice: mrp,
    mrp,
    discountPct,
    taxRate: p.taxRate ?? 18,
    warrantyInfo: p.warrantyInfo || '1 Year Official Manufacturer Warranty',
    returnPolicy: p.returnPolicy || '7 Days Easy Replacement & Return Policy',
    tags: p.tags || [],
    isFeatured: Boolean(p.isFeatured),
    isTrending: Boolean(p.isTrending),
    isBestDeal: Boolean(p.isBestDeal),
    ratingAvg: Number((p.ratingAvg ?? 4.5).toFixed(1)),
    reviewCount: p.reviewCount || 0,
    soldCount: p.soldCount || 0,
    availableStock,
    inStock: availableStock > 0,
    stockStatus:
      availableStock <= 0
        ? 'OUT_OF_STOCK'
        : availableStock <= (p.reorderLevel || 10)
        ? 'LOW_STOCK'
        : 'IN_STOCK',
    createdAt: p.createdAt,
  };
};

/**
 * Helper to compute available stock map across all active warehouses for a list of product IDs.
 */
const buildAvailableStockMap = async (productIds) => {
  const invDocs = await Inventory.find({ product: { $in: productIds } }).lean();
  const stockMap = new Map();
  for (const inv of invDocs) {
    const pid = String(inv.product);
    const netAvailable = Math.max(0, (inv.quantity || 0) - (inv.reservedQuantity || 0));
    stockMap.set(pid, (stockMap.get(pid) || 0) + netAvailable);
  }
  return stockMap;
};

// GET /api/v1/storefront/home
// Returns all 14 homepage sections dynamically from MongoDB
const getStorefrontHomepage = asyncHandler(async (req, res) => {
  const now = new Date();
  const publishedQuery = { isArchived: false, publicationStatus: 'Published', status: 'active' };

  const [banners, categories, brands, allPublishedProducts, activeCoupons] = await Promise.all([
    Banner.find({
      isActive: true,
      startDate: { $lte: now },
      endDate: { $gte: now },
    })
      .sort({ displayOrder: 1, createdAt: -1 })
      .lean(),
    Category.find({ isArchived: false, status: 'active' }).sort({ displayOrder: 1, name: 1 }).lean(),
    Brand.find({ status: 'active' }).sort({ isFeatured: -1, name: 1 }).lean(),
    Product.find(publishedQuery).populate('category', 'name slug icon color imageUrl').sort({ createdAt: -1 }).lean(),
    Coupon.find({ status: 'active', expiryDate: { $gt: now } }).select('code title description discountType discountValue minOrderAmountPaise').limit(4).lean(),
  ]);

  const productIds = allPublishedProducts.map((p) => p._id);
  const stockMap = await buildAvailableStockMap(productIds);

  const formattedProducts = allPublishedProducts.map((p) =>
    formatStorefrontProduct(p, stockMap.get(String(p._id)) || 0)
  );

  // Category product counts
  const catCountMap = new Map();
  for (const p of formattedProducts) {
    const cid = String(p.category?._id || p.category);
    catCountMap.set(cid, (catCountMap.get(cid) || 0) + 1);
  }

  const enrichedCategories = categories.map((c) => ({
    ...c,
    totalProducts: catCountMap.get(String(c._id)) || 0,
  }));

  const trendingProducts = formattedProducts.filter((p) => p.isTrending).slice(0, 8);
  const bestDeals = [...formattedProducts]
    .sort((a, b) => b.discountPct - a.discountPct)
    .slice(0, 8);
  const featuredProducts = formattedProducts.filter((p) => p.isFeatured).slice(0, 8);
  const latestArrivals = [...formattedProducts]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 8);
  const bestSellers = [...formattedProducts]
    .sort((a, b) => b.soldCount - a.soldCount || b.ratingAvg - a.ratingAvg)
    .slice(0, 8);

  res.status(200).json({
    success: true,
    data: {
      banners: {
        hero: banners.filter((b) => b.position === 'HERO'),
        promo: banners.filter((b) => b.position !== 'HERO'),
      },
      categories: enrichedCategories,
      brands,
      coupons: activeCoupons.map((c) => ({
        ...c,
        minOrderAmount: toRupees(c.minOrderAmountPaise),
      })),
      sections: {
        trending: trendingProducts.length > 0 ? trendingProducts : formattedProducts.slice(0, 8),
        bestDeals,
        featured: featuredProducts.length > 0 ? featuredProducts : formattedProducts.slice(4, 12),
        latestArrivals,
        bestSellers,
        recommended: formattedProducts.slice(0, 10),
      },
    },
  });
});

// GET /api/v1/storefront/products
// Public product listing with category, brand, price, rating, discount, availability filters, sorting & pagination
const getPublicProducts = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 16,
    search = '',
    category = '', // slug or ObjectId
    brand = '',
    minPrice = '',
    maxPrice = '',
    minRating = '',
    minDiscount = '',
    inStockOnly = 'false',
    dealsOnly = 'false',
    featuredOnly = 'false',
    trendingOnly = 'false',
    sortBy = 'popularity', // price_asc | price_desc | newest | popularity | rating | discount
  } = req.query;

  const query = {
    isArchived: false,
    publicationStatus: 'Published',
    status: 'active',
  };

  if (category && category !== 'all') {
    if (mongoose.Types.ObjectId.isValid(category)) {
      query.category = new mongoose.Types.ObjectId(category);
    } else {
      const catDoc = await Category.findOne({ slug: category.toLowerCase() });
      if (catDoc) {
        query.category = catDoc._id;
      } else {
        query.category = new mongoose.Types.ObjectId(); // non-matching
      }
    }
  }

  if (brand) {
    const brandList = brand.split(',').map((b) => b.trim()).filter(Boolean);
    if (brandList.length === 1) {
      query.brand = { $regex: `^${brandList[0]}$`, $options: 'i' };
    } else if (brandList.length > 1) {
      query.brand = { $in: brandList.map((b) => new RegExp(`^${b}$`, 'i')) };
    }
  }

  if (minPrice !== '' || maxPrice !== '') {
    query.sellingPricePaise = {};
    if (minPrice !== '') query.sellingPricePaise.$gte = toPaise(minPrice);
    if (maxPrice !== '') query.sellingPricePaise.$lte = toPaise(maxPrice);
  }

  if (minRating !== '' && Number(minRating) > 0) {
    query.ratingAvg = { $gte: Number(minRating) };
  }

  if (minDiscount !== '' && Number(minDiscount) > 0) {
    query.discountPct = { $gte: Number(minDiscount) };
  }

  if (dealsOnly === 'true') {
    query.$or = [{ isBestDeal: true }, { discountPct: { $gte: 15 } }];
  }

  if (featuredOnly === 'true') query.isFeatured = true;
  if (trendingOnly === 'true') query.isTrending = true;

  if (search && search.trim()) {
    const s = search.trim();
    query.$and = [
      ...(query.$and || []),
      {
        $or: [
          { name: { $regex: s, $options: 'i' } },
          { brand: { $regex: s, $options: 'i' } },
          { sku: { $regex: s, $options: 'i' } },
          { shortDescription: { $regex: s, $options: 'i' } },
          { tags: { $regex: s, $options: 'i' } },
        ],
      },
    ];
  }

  const sortMap = {
    price_asc: { sellingPricePaise: 1 },
    price_desc: { sellingPricePaise: -1 },
    newest: { createdAt: -1 },
    popularity: { soldCount: -1, ratingAvg: -1 },
    rating: { ratingAvg: -1, reviewCount: -1 },
    discount: { discountPct: -1 },
  };
  const sortOption = sortMap[sortBy] || sortMap.popularity;

  const matchingDocs = await Product.find(query)
    .populate('category', 'name slug icon color')
    .sort(sortOption)
    .lean();

  const stockMap = await buildAvailableStockMap(matchingDocs.map((p) => p._id));

  let formatted = matchingDocs.map((p) =>
    formatStorefrontProduct(p, stockMap.get(String(p._id)) || 0)
  );

  if (inStockOnly === 'true') {
    formatted = formatted.filter((p) => p.availableStock > 0);
  }

  const total = formatted.length;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(60, Math.max(1, Number(limit) || 16));
  const paginated = formatted.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  res.status(200).json({
    success: true,
    data: paginated,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// GET /api/v1/storefront/products/:slugOrId
// Public product details page with reviews, rating distribution, related products, and frequently bought together
const getPublicProductDetails = asyncHandler(async (req, res) => {
  const { slugOrId } = req.params;
  let product = null;

  if (mongoose.Types.ObjectId.isValid(slugOrId)) {
    product = await Product.findOne({
      _id: slugOrId,
      isArchived: false,
      publicationStatus: 'Published',
    }).populate('category', 'name slug icon color');
  }

  if (!product) {
    product = await Product.findOne({
      slug: slugOrId.toLowerCase(),
      isArchived: false,
      publicationStatus: 'Published',
    }).populate('category', 'name slug icon color');
  }

  if (!product) {
    throw new ApiError(404, 'Product not found or is not currently published.', null, 'PRODUCT_NOT_FOUND');
  }

  const [stockMap, reviews, relatedDocs] = await Promise.all([
    buildAvailableStockMap([product._id]),
    Review.find({ product: product._id, status: 'approved' })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
    Product.find({
      _id: { $ne: product._id },
      category: product.category?._id || product.category,
      isArchived: false,
      publicationStatus: 'Published',
    })
      .populate('category', 'name slug icon color')
      .limit(8)
      .lean(),
  ]);

  const relatedStockMap = await buildAvailableStockMap(relatedDocs.map((r) => r._id));
  const relatedProducts = relatedDocs.map((r) =>
    formatStorefrontProduct(r, relatedStockMap.get(String(r._id)) || 0)
  );

  // Rating breakdown distribution (5★ down to 1★)
  const ratingDistribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const rev of reviews) {
    const star = Math.min(5, Math.max(1, Math.round(rev.rating)));
    ratingDistribution[star] += 1;
  }

  res.status(200).json({
    success: true,
    data: {
      ...formatStorefrontProduct(product, stockMap.get(String(product._id)) || 0),
      reviews,
      ratingDistribution,
      relatedProducts: relatedProducts.slice(0, 4),
      frequentlyBoughtTogether: relatedProducts.slice(0, 2),
    },
  });
});

// GET /api/v1/storefront/suggestions?q=
const getSearchSuggestions = asyncHandler(async (req, res) => {
  const q = (req.query.q || '').trim();
  if (q.length < 2) {
    return res.status(200).json({ success: true, data: { products: [], categories: [] } });
  }

  const regex = { $regex: q, $options: 'i' };
  const [products, categories] = await Promise.all([
    Product.find({
      isArchived: false,
      publicationStatus: 'Published',
      $or: [{ name: regex }, { brand: regex }, { sku: regex }],
    })
      .select('name slug brand sellingPricePaise mrpPaise imageUrl thumbnailUrl')
      .limit(6)
      .lean(),
    Category.find({ isArchived: false, status: 'active', name: regex })
      .select('name slug icon')
      .limit(3)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      products: products.map((p) => ({
        _id: p._id,
        name: p.name,
        slug: p.slug,
        brand: p.brand,
        sellingPrice: toRupees(p.sellingPricePaise),
        mrp: toRupees(p.mrpPaise),
        imageUrl: p.thumbnailUrl || p.imageUrl,
      })),
      categories,
    },
  });
});

module.exports = {
  formatStorefrontProduct,
  buildAvailableStockMap,
  getStorefrontHomepage,
  getPublicProducts,
  getPublicProductDetails,
  getSearchSuggestions,
};
