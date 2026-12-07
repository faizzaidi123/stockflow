const mongoose = require('mongoose');
const ExcelJS = require('exceljs');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Inventory = require('../models/Inventory');
const Warehouse = require('../models/Warehouse');
const StockMovement = require('../models/StockMovement');
const Sale = require('../models/Sale');
const Purchase = require('../models/Purchase');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toPaise, toRupees } = require('../utils/currency');
const { logActivity, createNotification } = require('../services/auditService');
const { MOVEMENT_TYPES } = require('../constants');

const generateSku = async (categoryName = 'PRD', brand = 'GEN') => {
  const catPrefix = (categoryName || 'PRD').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'PRD';
  const brandPrefix = (brand || 'GEN').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'GEN';
  const count = await Product.countDocuments();
  const seq = String(count + 1001).padStart(4, '0');
  const randomSuffix = Math.floor(10 + Math.random() * 90);
  return `${catPrefix}-${brandPrefix}-${seq}${randomSuffix}`;
};

const generateBarcode = async () => {
  const count = await Product.countDocuments();
  return `8901058${String(count + 10001).padStart(6, '0')}`;
};

const formatProductDto = (product, totalStock = 0, warehouseBreakdown = []) => {
  const p = product.toObject ? product.toObject() : product;
  const reorderLevel = p.reorderLevel ?? 10;
  let stockStatus = 'IN_STOCK';
  if (totalStock <= 0) stockStatus = 'OUT_OF_STOCK';
  else if (totalStock <= reorderLevel) stockStatus = 'LOW_STOCK';

  const sellingPrice = toRupees(p.sellingPricePaise);
  const mrp = toRupees(p.mrpPaise || Math.round(p.sellingPricePaise * 1.18));

  return {
    ...p,
    purchasePrice: toRupees(p.purchasePricePaise),
    sellingPrice,
    mrp,
    originalPrice: mrp,
    weightedAvgCost: toRupees(p.weightedAvgCostPaise),
    totalStock,
    availableStock: totalStock,
    stockStatus,
    warehouseBreakdown,
  };
};

// GET /api/v1/products
const getProducts = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    search = '',
    category = '',
    brand = '',
    status = '',
    stockStatus = '',
    warehouseId = '',
    includeArchived = 'false',
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = req.query;

  const query = {};
  if (includeArchived !== 'true' && status !== 'archived') {
    query.isArchived = false;
  }
  if (status) {
    if (status === 'archived') query.isArchived = true;
    else query.status = status;
  }
  if (category && mongoose.Types.ObjectId.isValid(category)) {
    query.category = new mongoose.Types.ObjectId(category);
  }
  if (brand) {
    query.brand = { $regex: brand, $options: 'i' };
  }
  if (search && search.trim()) {
    const s = search.trim();
    query.$or = [
      { name: { $regex: s, $options: 'i' } },
      { sku: { $regex: s, $options: 'i' } },
      { barcode: { $regex: s, $options: 'i' } },
      { brand: { $regex: s, $options: 'i' } },
    ];
  }

  const sortDir = sortOrder === 'asc' ? 1 : -1;
  const sortMap = {
    name: { name: sortDir },
    sku: { sku: sortDir },
    sellingPrice: { sellingPricePaise: sortDir },
    purchasePrice: { purchasePricePaise: sortDir },
    createdAt: { createdAt: sortDir },
  };
  const sortOption = sortMap[sortBy] || { createdAt: -1 };

  const allMatchingProducts = await Product.find(query)
    .populate('category', 'name code color icon')
    .sort(sortOption)
    .lean();

  const productIds = allMatchingProducts.map((p) => p._id);

  const inventoryFilter = { product: { $in: productIds } };
  if (warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)) {
    inventoryFilter.warehouse = new mongoose.Types.ObjectId(warehouseId);
  }

  const inventoryDocs = await Inventory.find(inventoryFilter)
    .populate('warehouse', 'name code')
    .lean();

  const stockMap = new Map();
  const breakdownMap = new Map();

  for (const inv of inventoryDocs) {
    const pid = inv.product.toString();
    stockMap.set(pid, (stockMap.get(pid) || 0) + inv.quantity);
    if (!breakdownMap.has(pid)) breakdownMap.set(pid, []);
    breakdownMap.get(pid).push({
      warehouseId: inv.warehouse?._id,
      warehouseName: inv.warehouse?.name || 'Warehouse',
      warehouseCode: inv.warehouse?.code || 'WH',
      quantity: inv.quantity,
      binLocation: inv.binLocation,
    });
  }

  let formatted = allMatchingProducts.map((p) => {
    const pid = p._id.toString();
    return formatProductDto(p, stockMap.get(pid) || 0, breakdownMap.get(pid) || []);
  });

  if (stockStatus) {
    formatted = formatted.filter((p) => p.stockStatus === stockStatus);
  }

  if (sortBy === 'stock') {
    formatted.sort((a, b) => (sortDir === 1 ? a.totalStock - b.totalStock : b.totalStock - a.totalStock));
  }

  const total = formatted.length;
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 20));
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

// GET /api/v1/products/:id
const getProductById = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id).populate('category', 'name code color icon');
  if (!product) {
    throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');
  }

  const inventoryDocs = await Inventory.find({ product: product._id }).populate('warehouse', 'name code address');
  const totalStock = inventoryDocs.reduce((acc, item) => acc + item.quantity, 0);
  const warehouseBreakdown = inventoryDocs.map((inv) => ({
    warehouseId: inv.warehouse?._id,
    warehouseName: inv.warehouse?.name,
    warehouseCode: inv.warehouse?.code,
    quantity: inv.quantity,
    damagedQuantity: inv.damagedQuantity,
    binLocation: inv.binLocation,
    lastMovementAt: inv.lastMovementAt,
  }));

  const recentMovements = await StockMovement.find({ product: product._id })
    .populate('warehouse', 'name code')
    .populate('performedBy', 'name role')
    .sort({ createdAt: -1 })
    .limit(25)
    .lean();

  res.status(200).json({
    success: true,
    data: {
      ...formatProductDto(product, totalStock, warehouseBreakdown),
      recentMovements,
    },
  });
});

// POST /api/v1/products
const createProduct = asyncHandler(async (req, res) => {
  const {
    name,
    slug,
    shortDescription,
    description,
    sku,
    barcode,
    category,
    subcategory,
    brand,
    imageUrl,
    thumbnailUrl,
    images,
    highlights,
    specifications,
    colorOptions,
    storageOptions,
    unit,
    hsnCode,
    purchasePrice,
    sellingPrice,
    mrp,
    originalPrice,
    taxRate,
    reorderLevel,
    warrantyInfo,
    returnPolicy,
    tags,
    isFeatured,
    isTrending,
    isBestDeal,
    publicationStatus,
    seoTitle,
    seoDescription,
    openingStock = 0,
    stockQuantity,
    warehouseId,
    status,
  } = req.body;

  const categoryDoc = await Category.findById(category);
  if (!categoryDoc) {
    throw new ApiError(400, 'Selected category does not exist.', null, 'INVALID_CATEGORY');
  }

  const finalSku = sku && sku.trim() ? sku.trim().toUpperCase() : await generateSku(categoryDoc.name, brand);
  const finalBarcode = barcode && barcode.trim() ? barcode.trim() : await generateBarcode();

  const existingSku = await Product.findOne({ sku: finalSku });
  if (existingSku) {
    throw new ApiError(409, `A product with SKU '${finalSku}' already exists.`, null, 'DUPLICATE_SKU');
  }

  const existingBarcode = await Product.findOne({ barcode: finalBarcode });
  if (existingBarcode) {
    throw new ApiError(409, `A product with barcode '${finalBarcode}' already exists.`, null, 'DUPLICATE_BARCODE');
  }

  const purchasePricePaise = toPaise(purchasePrice ?? Math.round(Number(sellingPrice) * 0.78));
  const sellingPricePaise = toPaise(sellingPrice);
  const mrpPaise = toPaise(mrp || originalPrice || Math.round(Number(sellingPrice) * 1.18));
  const initialStockValue = stockQuantity !== undefined ? Number(stockQuantity) : Number(openingStock) || 0;

  const imageList = Array.isArray(images) && images.length > 0 ? images.filter(Boolean) : imageUrl ? [imageUrl] : [];
  const primaryImage = imageUrl || imageList[0] || '';

  const session = await mongoose.startSession();
  let createdProduct = null;

  try {
    await session.withTransaction(async () => {
      const [product] = await Product.create(
        [
          {
            name,
            ...(slug ? { slug } : {}),
            shortDescription: shortDescription || (description ? description.slice(0, 140) : ''),
            description: description || shortDescription || '',
            sku: finalSku,
            barcode: finalBarcode,
            category: categoryDoc._id,
            subcategory: subcategory || '',
            brand: brand || 'Generic',
            imageUrl: primaryImage,
            thumbnailUrl: thumbnailUrl || primaryImage,
            images: imageList,
            highlights: Array.isArray(highlights) ? highlights : [],
            specifications: Array.isArray(specifications) ? specifications : [],
            colorOptions: Array.isArray(colorOptions) ? colorOptions : [],
            storageOptions: Array.isArray(storageOptions) ? storageOptions : [],
            unit: unit || 'pcs',
            hsnCode: hsnCode || '8471',
            purchasePricePaise,
            sellingPricePaise,
            mrpPaise: Math.max(sellingPricePaise, mrpPaise),
            weightedAvgCostPaise: purchasePricePaise,
            taxRate: Number(taxRate ?? 18),
            reorderLevel: Number(reorderLevel ?? 10),
            warrantyInfo: warrantyInfo || '1 Year Official Manufacturer Warranty',
            returnPolicy: returnPolicy || '7 Days Easy Replacement & Return Policy',
            tags: Array.isArray(tags) ? tags : [],
            isFeatured: Boolean(isFeatured),
            isTrending: Boolean(isTrending),
            isBestDeal: Boolean(isBestDeal),
            publicationStatus: publicationStatus || 'Published',
            seoTitle: seoTitle || name,
            seoDescription: seoDescription || shortDescription || '',
            status: status || 'active',
            isArchived: false,
            createdBy: req.user?._id,
          },
        ],
        { session }
      );
      createdProduct = product;

      // Initialize inventory across all active warehouses
      const warehouses = await Warehouse.find({ status: 'active' }).session(session);
      let targetWarehouseId = warehouseId;
      if (!targetWarehouseId && warehouses.length > 0) {
        const defaultWh = warehouses.find((w) => w.isDefault) || warehouses[0];
        targetWarehouseId = defaultWh._id.toString();
      }

      for (const wh of warehouses) {
        const isTarget = wh._id.toString() === String(targetWarehouseId);
        const initialQty = isTarget ? Math.max(0, initialStockValue) : 0;

        await Inventory.create(
          [
            {
              product: product._id,
              warehouse: wh._id,
              quantity: initialQty,
              openingStock: initialQty,
            },
          ],
          { session }
        );

        if (initialQty > 0) {
          await StockMovement.create(
            [
              {
                product: product._id,
                warehouse: wh._id,
                movementType: MOVEMENT_TYPES.OPENING,
                previousQuantity: 0,
                movementQuantity: initialQty,
                updatedQuantity: initialQty,
                unitCostPaise: purchasePricePaise,
                referenceType: 'OPENING',
                referenceId: product._id,
                referenceNumber: product.sku,
                reason: 'Initial opening stock on product creation',
                performedBy: req.user?._id,
              },
            ],
            { session }
          );
        }
      }

      await logActivity({
        user: req.user,
        action: 'PRODUCT_CREATE',
        module: 'Products',
        resourceType: 'Product',
        resourceId: product._id,
        resourceReference: `${product.name} (${product.sku})`,
        changes: {
          sku: product.sku,
          sellingPrice,
          publicationStatus: product.publicationStatus,
          openingStock: initialStockValue,
        },
        ipAddress: req.ip,
        session,
      });
    });
  } finally {
    await session.endSession();
  }

  const populated = await Product.findById(createdProduct._id).populate('category', 'name slug code color icon');
  res.status(201).json({
    success: true,
    message: `Product created and ${createdProduct.publicationStatus === 'Published' ? 'published to storefront' : 'saved as draft'}`,
    data: formatProductDto(populated, initialStockValue),
  });
});

// PATCH /api/v1/products/:id
const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');
  }

  const updates = { ...req.body };

  if (updates.sku && updates.sku.trim().toUpperCase() !== product.sku) {
    const newSku = updates.sku.trim().toUpperCase();
    const duplicate = await Product.findOne({ sku: newSku, _id: { $ne: product._id } });
    if (duplicate) {
      throw new ApiError(409, `SKU '${newSku}' is already assigned to another product.`, null, 'DUPLICATE_SKU');
    }
    product.sku = newSku;
  }

  if (updates.barcode && updates.barcode.trim() !== product.barcode) {
    const newBarcode = updates.barcode.trim();
    const duplicateBarcode = await Product.findOne({ barcode: newBarcode, _id: { $ne: product._id } });
    if (duplicateBarcode) {
      throw new ApiError(409, `Barcode '${newBarcode}' is already assigned to another product.`, null, 'DUPLICATE_BARCODE');
    }
    product.barcode = newBarcode;
  }

  if (updates.name !== undefined) product.name = updates.name;
  if (updates.slug !== undefined) product.slug = updates.slug;
  if (updates.shortDescription !== undefined) product.shortDescription = updates.shortDescription;
  if (updates.description !== undefined) product.description = updates.description;
  if (updates.category !== undefined) product.category = updates.category;
  if (updates.subcategory !== undefined) product.subcategory = updates.subcategory;
  if (updates.brand !== undefined) product.brand = updates.brand;
  if (updates.imageUrl !== undefined) product.imageUrl = updates.imageUrl;
  if (updates.thumbnailUrl !== undefined) product.thumbnailUrl = updates.thumbnailUrl;
  if (Array.isArray(updates.images)) {
    product.images = updates.images;
    if (updates.images[0] && !updates.imageUrl) product.imageUrl = updates.images[0];
  }
  if (Array.isArray(updates.highlights)) product.highlights = updates.highlights;
  if (Array.isArray(updates.specifications)) product.specifications = updates.specifications;
  if (Array.isArray(updates.tags)) product.tags = updates.tags;
  if (updates.warrantyInfo !== undefined) product.warrantyInfo = updates.warrantyInfo;
  if (updates.returnPolicy !== undefined) product.returnPolicy = updates.returnPolicy;
  if (updates.isFeatured !== undefined) product.isFeatured = Boolean(updates.isFeatured);
  if (updates.isTrending !== undefined) product.isTrending = Boolean(updates.isTrending);
  if (updates.isBestDeal !== undefined) product.isBestDeal = Boolean(updates.isBestDeal);
  if (updates.publicationStatus !== undefined) {
    product.publicationStatus = updates.publicationStatus;
    product.isArchived = updates.publicationStatus === 'Archived';
    product.status = product.isArchived ? 'archived' : 'active';
  }
  if (updates.seoTitle !== undefined) product.seoTitle = updates.seoTitle;
  if (updates.seoDescription !== undefined) product.seoDescription = updates.seoDescription;
  if (updates.unit !== undefined) product.unit = updates.unit;
  if (updates.hsnCode !== undefined) product.hsnCode = updates.hsnCode;
  if (updates.purchasePrice !== undefined) {
    product.purchasePricePaise = toPaise(updates.purchasePrice);
  }
  if (updates.sellingPrice !== undefined) {
    product.sellingPricePaise = toPaise(updates.sellingPrice);
  }
  if (updates.mrp !== undefined || updates.originalPrice !== undefined) {
    product.mrpPaise = toPaise(updates.mrp ?? updates.originalPrice);
  }
  if (updates.taxRate !== undefined) product.taxRate = Number(updates.taxRate);
  if (updates.reorderLevel !== undefined) product.reorderLevel = Number(updates.reorderLevel);
  if (updates.status !== undefined) {
    product.status = updates.status;
    product.isArchived = updates.status === 'archived';
    if (product.isArchived) product.publicationStatus = 'Archived';
  }
  if (updates.isArchived !== undefined) {
    product.isArchived = Boolean(updates.isArchived);
    product.status = product.isArchived ? 'archived' : 'active';
    product.publicationStatus = product.isArchived ? 'Archived' : 'Published';
  }

  await product.save();

  await logActivity({
    user: req.user,
    action: 'PRODUCT_UPDATE',
    module: 'Products',
    resourceType: 'Product',
    resourceId: product._id,
    resourceReference: `${product.name} (${product.sku})`,
    changes: updates,
    ipAddress: req.ip,
  });

  const populated = await Product.findById(product._id).populate('category', 'name code color icon');
  const invDocs = await Inventory.find({ product: product._id });
  const totalStock = invDocs.reduce((acc, i) => acc + i.quantity, 0);

  res.status(200).json({
    success: true,
    message: 'Product updated successfully',
    data: formatProductDto(populated, totalStock),
  });
});

// DELETE /api/v1/products/:id
// Never permanently delete products referenced by completed transactions; soft-archive instead.
const deleteOrArchiveProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');
  }

  const [hasSales, hasPurchases, hasMovements] = await Promise.all([
    Sale.exists({ 'items.product': product._id }),
    Purchase.exists({ 'items.product': product._id }),
    StockMovement.exists({ product: product._id, movementType: { $ne: MOVEMENT_TYPES.OPENING } }),
  ]);

  product.isArchived = true;
  product.status = 'archived';
  await product.save();

  await logActivity({
    user: req.user,
    action: 'PRODUCT_ARCHIVE',
    module: 'Products',
    resourceType: 'Product',
    resourceId: product._id,
    resourceReference: `${product.name} (${product.sku})`,
    changes: {
      archived: true,
      hasHistoricalTransactions: Boolean(hasSales || hasPurchases || hasMovements),
    },
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message:
      hasSales || hasPurchases || hasMovements
        ? 'Product is referenced in historical transactions and has been safely archived.'
        : 'Product archived successfully.',
    data: formatProductDto(product),
  });
});

// POST /api/v1/products/:id/restore
const restoreProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) {
    throw new ApiError(404, 'Product not found.', null, 'PRODUCT_NOT_FOUND');
  }

  product.isArchived = false;
  product.status = 'active';
  await product.save();

  await logActivity({
    user: req.user,
    action: 'PRODUCT_RESTORE',
    module: 'Products',
    resourceType: 'Product',
    resourceId: product._id,
    resourceReference: `${product.name} (${product.sku})`,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Product restored to active catalog.',
    data: formatProductDto(product),
  });
});

// GET /api/v1/products/export/excel
const exportProductsExcel = asyncHandler(async (req, res) => {
  const products = await Product.find({ isArchived: false }).populate('category', 'name').sort({ name: 1 }).lean();
  const invDocs = await Inventory.find().lean();
  const stockMap = new Map();
  for (const inv of invDocs) {
    const pid = inv.product.toString();
    stockMap.set(pid, (stockMap.get(pid) || 0) + inv.quantity);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'StockFlow Enterprise';
  const sheet = workbook.addWorksheet('Products Catalog');

  sheet.columns = [
    { header: 'SKU', key: 'sku', width: 18 },
    { header: 'Barcode', key: 'barcode', width: 18 },
    { header: 'Product Name', key: 'name', width: 34 },
    { header: 'Category', key: 'category', width: 20 },
    { header: 'Brand', key: 'brand', width: 16 },
    { header: 'Unit', key: 'unit', width: 10 },
    { header: 'HSN Code', key: 'hsnCode', width: 12 },
    { header: 'Purchase Price (INR)', key: 'purchasePrice', width: 20 },
    { header: 'Selling Price (INR)', key: 'sellingPrice', width: 20 },
    { header: 'GST Rate (%)', key: 'taxRate', width: 14 },
    { header: 'Reorder Level', key: 'reorderLevel', width: 15 },
    { header: 'Available Stock', key: 'totalStock', width: 16 },
    { header: 'Status', key: 'status', width: 12 },
  ];

  sheet.getRow(1).font = { bold: true };

  for (const p of products) {
    sheet.addRow({
      sku: p.sku,
      barcode: p.barcode,
      name: p.name,
      category: p.category?.name || 'Uncategorized',
      brand: p.brand,
      unit: p.unit,
      hsnCode: p.hsnCode,
      purchasePrice: toRupees(p.purchasePricePaise),
      sellingPrice: toRupees(p.sellingPricePaise),
      taxRate: p.taxRate,
      reorderLevel: p.reorderLevel,
      totalStock: stockMap.get(p._id.toString()) || 0,
      status: p.status,
    });
  }

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="StockFlow-Products-Catalog.xlsx"');
  await workbook.xlsx.write(res);
  res.end();
});

// POST /api/v1/products/import/excel
const importProductsExcel = asyncHandler(async (req, res) => {
  if (!req.file && !Array.isArray(req.body?.products)) {
    throw new ApiError(400, 'Please upload an Excel (.xlsx) file or provide a product rows array.');
  }

  let rowsToImport = [];

  if (req.file) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(req.file.buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new ApiError(400, 'Uploaded Excel file has no worksheets.');
    }

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return; // Skip header row
      const name = String(row.getCell(3).value || row.getCell(1).value || '').trim();
      if (!name) return;
      rowsToImport.push({
        sku: String(row.getCell(1).value || '').trim(),
        barcode: String(row.getCell(2).value || '').trim(),
        name,
        categoryName: String(row.getCell(4).value || 'General').trim(),
        brand: String(row.getCell(5).value || 'Generic').trim(),
        unit: String(row.getCell(6).value || 'pcs').trim().toLowerCase(),
        hsnCode: String(row.getCell(7).value || '8471').trim(),
        purchasePrice: Number(row.getCell(8).value || 100),
        sellingPrice: Number(row.getCell(9).value || 150),
        taxRate: Number(row.getCell(10).value || 18),
        reorderLevel: Number(row.getCell(11).value || 10),
        openingStock: Number(row.getCell(12).value || 0),
      });
    });
  } else {
    rowsToImport = req.body.products;
  }

  const defaultWh = (await Warehouse.findOne({ isDefault: true })) || (await Warehouse.findOne({ status: 'active' }));
  const defaultCategory = await Category.findOne();
  let createdCount = 0;
  let skippedCount = 0;

  for (const item of rowsToImport) {
    const sku = item.sku ? item.sku.toUpperCase() : await generateSku(item.categoryName, item.brand);
    const exists = await Product.findOne({ sku });
    if (exists) {
      skippedCount += 1;
      continue;
    }

    let categoryDoc = defaultCategory;
    if (item.categoryName) {
      const matchedCat = await Category.findOne({ name: { $regex: `^${item.categoryName}$`, $options: 'i' } });
      if (matchedCat) categoryDoc = matchedCat;
    }

    const barcode = item.barcode || (await generateBarcode());
    const pPrice = toPaise(item.purchasePrice || 0);
    const sPrice = toPaise(item.sellingPrice || 0);

    const created = await Product.create({
      name: item.name,
      sku,
      barcode,
      category: categoryDoc._id,
      brand: item.brand || 'Generic',
      unit: ['pcs', 'kg', 'box', 'ltr', 'mtr', 'set', 'pack'].includes(item.unit) ? item.unit : 'pcs',
      hsnCode: item.hsnCode || '8471',
      purchasePricePaise: pPrice,
      sellingPricePaise: sPrice,
      weightedAvgCostPaise: pPrice,
      taxRate: [0, 5, 12, 18, 28].includes(Number(item.taxRate)) ? Number(item.taxRate) : 18,
      reorderLevel: Number(item.reorderLevel) || 10,
      status: 'active',
      createdBy: req.user?._id,
    });

    if (defaultWh) {
      const qty = Math.max(0, Number(item.openingStock) || 0);
      await Inventory.create({
        product: created._id,
        warehouse: defaultWh._id,
        quantity: qty,
        openingStock: qty,
      });
    }
    createdCount += 1;
  }

  res.status(200).json({
    success: true,
    message: `Imported ${createdCount} products (${skippedCount} duplicates skipped).`,
    data: { createdCount, skippedCount },
  });
});

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteOrArchiveProduct,
  restoreProduct,
  exportProductsExcel,
  importProductsExcel,
};
