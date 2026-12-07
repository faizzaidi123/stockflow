const Cart = require('../models/Cart');
const Wishlist = require('../models/Wishlist');
const Address = require('../models/Address');
const Product = require('../models/Product');
const Coupon = require('../models/Coupon');
const CouponRedemption = require('../models/CouponRedemption');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toRupees, toPaise } = require('../utils/currency');
const { formatStorefrontProduct, buildAvailableStockMap } = require('./storefrontController');

/**
 * Helper to validate and calculate coupon discount on a cart subtotal in paise.
 */
const evaluateCoupon = async ({ code, subtotalPaise, userId }) => {
  if (!code || !code.trim()) return { valid: false, discountPaise: 0, coupon: null, reason: '' };

  const coupon = await Coupon.findOne({
    code: code.trim().toUpperCase(),
    status: 'active',
  });

  if (!coupon) {
    return { valid: false, discountPaise: 0, coupon: null, reason: 'Invalid or inactive coupon code.' };
  }

  const now = new Date();
  if (coupon.expiryDate < now || coupon.startDate > now) {
    return { valid: false, discountPaise: 0, coupon: null, reason: 'This coupon has expired.' };
  }

  if (coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, discountPaise: 0, coupon: null, reason: 'Coupon usage limit has been reached.' };
  }

  if (subtotalPaise < coupon.minOrderAmountPaise) {
    return {
      valid: false,
      discountPaise: 0,
      coupon: null,
      reason: `Minimum order value of ₹${toRupees(coupon.minOrderAmountPaise)} required for coupon ${coupon.code}.`,
    };
  }

  if (userId) {
    const userRedemptions = await CouponRedemption.countDocuments({
      coupon: coupon._id,
      user: userId,
    });
    if (userRedemptions >= coupon.perCustomerLimit) {
      return {
        valid: false,
        discountPaise: 0,
        coupon: null,
        reason: `You have already used coupon ${coupon.code} the maximum allowed times.`,
      };
    }
  }

  let discountPaise = 0;
  if (coupon.discountType === 'PERCENTAGE') {
    discountPaise = Math.round((subtotalPaise * coupon.discountValue) / 100);
    if (coupon.maxDiscountPaise > 0) {
      discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
    }
  } else {
    discountPaise = toPaise(coupon.discountValue);
  }

  discountPaise = Math.min(discountPaise, subtotalPaise);

  return {
    valid: true,
    discountPaise,
    coupon,
    reason: `Coupon ${coupon.code} applied!`,
  };
};

/**
 * Formats and enriches a user's Cart document with live product prices, stock, and totals.
 */
const buildCartResponse = async (userId) => {
  let cart = await Cart.findOne({ user: userId }).populate({
    path: 'items.product',
    populate: { path: 'category', select: 'name slug' },
  });

  if (!cart) {
    cart = await Cart.create({ user: userId, items: [], couponCode: '' });
  }

  // Filter out deleted/archived products
  const validItems = cart.items.filter(
    (item) => item.product && !item.product.isArchived && item.product.publicationStatus === 'Published'
  );

  const productIds = validItems.map((i) => i.product._id);
  const stockMap = await buildAvailableStockMap(productIds);

  let mrpTotalPaise = 0;
  let sellingSubtotalPaise = 0;
  let taxEstimatePaise = 0;

  const formattedItems = validItems.map((item) => {
    const prod = item.product;
    const availStock = stockMap.get(String(prod._id)) || 0;
    const formattedProd = formatStorefrontProduct(prod, availStock);

    if (!item.savedForLater) {
      const qty = item.quantity;
      const lineMrp = (prod.mrpPaise || prod.sellingPricePaise) * qty;
      const lineSelling = prod.sellingPricePaise * qty;
      const lineTax = Math.round((lineSelling * (prod.taxRate ?? 18)) / (100 + (prod.taxRate ?? 18)));

      mrpTotalPaise += lineMrp;
      sellingSubtotalPaise += lineSelling;
      taxEstimatePaise += lineTax;
    }

    return {
      product: formattedProd,
      productId: prod._id,
      quantity: item.quantity,
      savedForLater: Boolean(item.savedForLater),
      selectedColor: item.selectedColor || '',
      selectedStorage: item.selectedStorage || '',
      lineTotal: toRupees(prod.sellingPricePaise * item.quantity),
      availableStock: availStock,
    };
  });

  let couponDiscountPaise = 0;
  let couponDetails = null;
  if (cart.couponCode && sellingSubtotalPaise > 0) {
    const evalRes = await evaluateCoupon({
      code: cart.couponCode,
      subtotalPaise: sellingSubtotalPaise,
      userId,
    });
    if (evalRes.valid) {
      couponDiscountPaise = evalRes.discountPaise;
      couponDetails = {
        code: evalRes.coupon.code,
        title: evalRes.coupon.title,
        discountAmount: toRupees(couponDiscountPaise),
      };
    } else {
      cart.couponCode = '';
      await cart.save();
    }
  }

  const productDiscountPaise = Math.max(0, mrpTotalPaise - sellingSubtotalPaise);
  const afterCouponPaise = Math.max(0, sellingSubtotalPaise - couponDiscountPaise);
  const shippingChargesPaise = afterCouponPaise > 0 && afterCouponPaise < toPaise(999) ? toPaise(99) : 0;
  const grandTotalPaise = afterCouponPaise + shippingChargesPaise;

  return {
    _id: cart._id,
    items: formattedItems.filter((i) => !i.savedForLater),
    savedForLaterItems: formattedItems.filter((i) => i.savedForLater),
    allItems: formattedItems,
    couponCode: cart.couponCode || '',
    couponDetails,
    summary: {
      totalItemsCount: formattedItems
        .filter((i) => !i.savedForLater)
        .reduce((acc, i) => acc + i.quantity, 0),
      mrpTotal: toRupees(mrpTotalPaise),
      productDiscount: toRupees(productDiscountPaise),
      subtotal: toRupees(sellingSubtotalPaise),
      couponDiscount: toRupees(couponDiscountPaise),
      includedGstEstimate: toRupees(taxEstimatePaise),
      shippingCharges: toRupees(shippingChargesPaise),
      finalPayable: toRupees(grandTotalPaise),
    },
  };
};

// GET /api/v1/cart
const getCart = asyncHandler(async (req, res) => {
  const data = await buildCartResponse(req.user._id);
  res.status(200).json({ success: true, data });
});

// POST /api/v1/cart/items
const addOrUpdateCartItem = asyncHandler(async (req, res) => {
  const { productId, quantity = 1, selectedColor = '', selectedStorage = '', savedForLater } = req.body;
  const qty = Number(quantity);

  if (!Number.isInteger(qty) || qty < 1) {
    throw new ApiError(400, 'Quantity must be a positive integer (>= 1).', null, 'INVALID_QUANTITY');
  }

  const product = await Product.findOne({
    _id: productId,
    isArchived: false,
    publicationStatus: 'Published',
  });
  if (!product) {
    throw new ApiError(404, 'Product not found or is not available for purchase.');
  }

  const stockMap = await buildAvailableStockMap([product._id]);
  const availStock = stockMap.get(String(product._id)) || 0;

  if (availStock < qty) {
    throw new ApiError(
      400,
      `Only ${availStock} unit(s) of ${product.name} are currently available in stock.`,
      null,
      'INSUFFICIENT_STOCK'
    );
  }

  let cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    cart = await Cart.create({ user: req.user._id, items: [] });
  }

  const existingIndex = cart.items.findIndex((i) => String(i.product) === String(product._id));
  if (existingIndex > -1) {
    cart.items[existingIndex].quantity = qty;
    if (selectedColor) cart.items[existingIndex].selectedColor = selectedColor;
    if (selectedStorage) cart.items[existingIndex].selectedStorage = selectedStorage;
    if (savedForLater !== undefined) cart.items[existingIndex].savedForLater = Boolean(savedForLater);
  } else {
    cart.items.push({
      product: product._id,
      quantity: qty,
      savedForLater: Boolean(savedForLater),
      selectedColor,
      selectedStorage,
    });
  }

  await cart.save();
  const data = await buildCartResponse(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Shopping cart updated',
    data,
  });
});

// DELETE /api/v1/cart/items/:productId
const removeCartItem = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  await Cart.findOneAndUpdate(
    { user: req.user._id },
    { $pull: { items: { product: productId } } }
  );

  const data = await buildCartResponse(req.user._id);
  res.status(200).json({
    success: true,
    message: 'Item removed from cart',
    data,
  });
});

// POST /api/v1/cart/merge
// Safely merges guest localStorage cart items into the authenticated customer's MongoDB cart
const mergeGuestCart = asyncHandler(async (req, res) => {
  const { items = [] } = req.body;
  let cart = await Cart.findOne({ user: req.user._id });
  if (!cart) {
    cart = await Cart.create({ user: req.user._id, items: [] });
  }

  if (Array.isArray(items) && items.length > 0) {
    for (const guestItem of items) {
      const pid = guestItem.productId || guestItem.product?._id;
      const qty = Math.max(1, Number(guestItem.quantity) || 1);
      if (!pid) continue;

      const prod = await Product.findOne({ _id: pid, isArchived: false, publicationStatus: 'Published' });
      if (!prod) continue;

      const stockMap = await buildAvailableStockMap([prod._id]);
      const avail = stockMap.get(String(prod._id)) || 0;
      if (avail <= 0) continue;

      const existingIdx = cart.items.findIndex((i) => String(i.product) === String(prod._id));
      if (existingIdx > -1) {
        cart.items[existingIdx].quantity = Math.min(avail, cart.items[existingIdx].quantity + qty);
      } else {
        cart.items.push({
          product: prod._id,
          quantity: Math.min(avail, qty),
          savedForLater: false,
        });
      }
    }
    await cart.save();
  }

  const data = await buildCartResponse(req.user._id);
  res.status(200).json({
    success: true,
    message: 'Guest cart merged with account cart',
    data,
  });
});

// POST /api/v1/cart/coupon
const applyCartCoupon = asyncHandler(async (req, res) => {
  const { code = '' } = req.body;
  let cart = await Cart.findOne({ user: req.user._id }).populate('items.product');
  if (!cart) {
    throw new ApiError(400, 'Your cart is empty.');
  }

  if (!code.trim()) {
    cart.couponCode = '';
    await cart.save();
    const data = await buildCartResponse(req.user._id);
    return res.status(200).json({ success: true, message: 'Coupon removed', data });
  }

  const subtotalPaise = cart.items
    .filter((i) => i.product && !i.savedForLater)
    .reduce((acc, i) => acc + i.product.sellingPricePaise * i.quantity, 0);

  const evalRes = await evaluateCoupon({
    code,
    subtotalPaise,
    userId: req.user._id,
  });

  if (!evalRes.valid) {
    throw new ApiError(400, evalRes.reason, null, 'INVALID_COUPON');
  }

  cart.couponCode = evalRes.coupon.code;
  await cart.save();

  const data = await buildCartResponse(req.user._id);
  res.status(200).json({
    success: true,
    message: evalRes.reason,
    data,
  });
});

// ========================
// WISHLIST ENDPOINTS
// ========================

// GET /api/v1/wishlist
const getWishlist = asyncHandler(async (req, res) => {
  let wishlist = await Wishlist.findOne({ user: req.user._id }).populate({
    path: 'products',
    populate: { path: 'category', select: 'name slug' },
  });

  if (!wishlist) {
    wishlist = await Wishlist.create({ user: req.user._id, products: [] });
  }

  const activeProducts = (wishlist.products || []).filter(
    (p) => p && !p.isArchived && p.publicationStatus === 'Published'
  );
  const stockMap = await buildAvailableStockMap(activeProducts.map((p) => p._id));

  const formatted = activeProducts.map((p) =>
    formatStorefrontProduct(p, stockMap.get(String(p._id)) || 0)
  );

  res.status(200).json({
    success: true,
    data: formatted,
    count: formatted.length,
  });
});

// POST /api/v1/wishlist/toggle
const toggleWishlistItem = asyncHandler(async (req, res) => {
  const { productId } = req.body;
  let wishlist = await Wishlist.findOne({ user: req.user._id });
  if (!wishlist) {
    wishlist = await Wishlist.create({ user: req.user._id, products: [] });
  }

  const exists = wishlist.products.some((id) => String(id) === String(productId));
  if (exists) {
    wishlist.products = wishlist.products.filter((id) => String(id) !== String(productId));
  } else {
    wishlist.products.push(productId);
  }

  await wishlist.save();

  res.status(200).json({
    success: true,
    added: !exists,
    message: exists ? 'Removed from wishlist' : 'Saved to wishlist',
    count: wishlist.products.length,
  });
});

// POST /api/v1/wishlist/move-to-cart
const moveWishlistToCart = asyncHandler(async (req, res) => {
  const { productId } = req.body;
  await Wishlist.findOneAndUpdate({ user: req.user._id }, { $pull: { products: productId } });

  req.body = { productId, quantity: 1 };
  return addOrUpdateCartItem(req, res);
});

// ========================
// CUSTOMER ADDRESSES
// ========================

// GET /api/v1/addresses
const getAddresses = asyncHandler(async (req, res) => {
  const addresses = await Address.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 }).lean();
  res.status(200).json({ success: true, data: addresses });
});

// POST /api/v1/addresses
const createAddress = asyncHandler(async (req, res) => {
  const { fullName, phone, email, line1, landmark, city, state, stateCode, pincode, addressType, isDefault } = req.body;
  if (!fullName || !phone || !line1 || !city || !state || !pincode) {
    throw new ApiError(400, 'Full name, phone, address line, city, state, and postal code are required.');
  }

  if (isDefault) {
    await Address.updateMany({ user: req.user._id }, { $set: { isDefault: false } });
  }

  const count = await Address.countDocuments({ user: req.user._id });
  const address = await Address.create({
    user: req.user._id,
    fullName,
    phone,
    email: email || req.user.email,
    line1,
    landmark: landmark || '',
    city,
    state,
    stateCode: stateCode || '27',
    pincode,
    addressType: addressType || 'Home',
    isDefault: count === 0 ? true : Boolean(isDefault),
  });

  res.status(201).json({
    success: true,
    message: 'Delivery address saved',
    data: address,
  });
});

// PATCH /api/v1/addresses/:id
const updateAddress = asyncHandler(async (req, res) => {
  const address = await Address.findOne({ _id: req.params.id, user: req.user._id });
  if (!address) throw new ApiError(404, 'Address not found.');

  if (req.body.isDefault) {
    await Address.updateMany({ user: req.user._id, _id: { $ne: address._id } }, { $set: { isDefault: false } });
  }

  const fields = ['fullName', 'phone', 'email', 'line1', 'landmark', 'city', 'state', 'stateCode', 'pincode', 'addressType', 'isDefault'];
  for (const f of fields) {
    if (req.body[f] !== undefined) address[f] = req.body[f];
  }
  await address.save();

  res.status(200).json({
    success: true,
    message: 'Address updated',
    data: address,
  });
});

// DELETE /api/v1/addresses/:id
const deleteAddress = asyncHandler(async (req, res) => {
  const address = await Address.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!address) throw new ApiError(404, 'Address not found.');

  res.status(200).json({
    success: true,
    message: 'Address deleted',
  });
});

module.exports = {
  evaluateCoupon,
  getCart,
  addOrUpdateCartItem,
  removeCartItem,
  mergeGuestCart,
  applyCartCoupon,
  getWishlist,
  toggleWishlistItem,
  moveWishlistToCart,
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
};
