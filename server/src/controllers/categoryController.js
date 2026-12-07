const Category = require('../models/Category');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { logActivity } = require('../services/auditService');

// GET /api/v1/categories
const getCategories = asyncHandler(async (req, res) => {
  const { search = '', status = '', includeArchived = 'false' } = req.query;
  const filter = {};

  if (includeArchived !== 'true') {
    filter.isArchived = false;
  }
  if (status) {
    filter.status = status;
  }
  if (search.trim()) {
    filter.$or = [
      { name: { $regex: search.trim(), $options: 'i' } },
      { code: { $regex: search.trim(), $options: 'i' } },
      { description: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const categories = await Category.find(filter).sort({ name: 1 }).lean();

  // Compute total products per category dynamically
  const counts = await Product.aggregate([
    { $match: { isArchived: false } },
    { $group: { _id: '$category', totalProducts: { $sum: 1 } } },
  ]);

  const countMap = new Map(counts.map((c) => [String(c._id), c.totalProducts]));

  const data = categories.map((cat) => ({
    ...cat,
    totalProducts: countMap.get(String(cat._id)) || 0,
  }));

  res.status(200).json({
    success: true,
    data,
  });
});

// POST /api/v1/categories
const createCategory = asyncHandler(async (req, res) => {
  const { name, code, description, icon, color, status } = req.body;

  const existing = await Category.findOne({ name: { $regex: `^${name.trim()}$`, $options: 'i' } });
  if (existing) {
    throw new ApiError(409, `Category '${name}' already exists.`, null, 'DUPLICATE_CATEGORY');
  }

  const generatedCode =
    code && code.trim()
      ? code.trim().toUpperCase()
      : `CAT-${name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

  const category = await Category.create({
    name: name.trim(),
    code: generatedCode,
    description: description || '',
    icon: icon || 'Package',
    color: color || '#4F46E5',
    status: status || 'active',
  });

  await logActivity({
    user: req.user,
    action: 'CATEGORY_CREATE',
    module: 'Categories',
    resourceType: 'Category',
    resourceId: category._id,
    resourceReference: category.name,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Category created successfully',
    data: { ...category.toObject(), totalProducts: 0 },
  });
});

// PATCH /api/v1/categories/:id
const updateCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) {
    throw new ApiError(404, 'Category not found.');
  }

  const { name, description, icon, color, status, isArchived } = req.body;
  if (name && name.trim() !== category.name) {
    const dup = await Category.findOne({
      name: { $regex: `^${name.trim()}$`, $options: 'i' },
      _id: { $ne: category._id },
    });
    if (dup) throw new ApiError(409, `Category '${name}' already exists.`);
    category.name = name.trim();
  }

  if (description !== undefined) category.description = description;
  if (icon !== undefined) category.icon = icon;
  if (color !== undefined) category.color = color;
  if (status !== undefined) category.status = status;
  if (isArchived !== undefined) category.isArchived = Boolean(isArchived);

  await category.save();

  const totalProducts = await Product.countDocuments({ category: category._id, isArchived: false });

  res.status(200).json({
    success: true,
    message: 'Category updated successfully',
    data: { ...category.toObject(), totalProducts },
  });
});

// DELETE /api/v1/categories/:id
// Prevents deleting a category when products depend on it
const deleteCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) {
    throw new ApiError(404, 'Category not found.');
  }

  const dependentProductsCount = await Product.countDocuments({ category: category._id });
  if (dependentProductsCount > 0) {
    throw new ApiError(
      400,
      `Cannot delete category '${category.name}' because ${dependentProductsCount} product(s) depend on it. Reassign those products or archive the category instead.`,
      null,
      'CATEGORY_HAS_PRODUCTS'
    );
  }

  await category.deleteOne();

  await logActivity({
    user: req.user,
    action: 'CATEGORY_DELETE',
    module: 'Categories',
    resourceType: 'Category',
    resourceId: category._id,
    resourceReference: category.name,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Category deleted successfully.',
  });
});

module.exports = {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
