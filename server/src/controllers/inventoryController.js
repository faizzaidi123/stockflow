const mongoose = require('mongoose');
const Inventory = require('../models/Inventory');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const StockMovement = require('../models/StockMovement');
const StockTransfer = require('../models/StockTransfer');
const Settings = require('../models/Settings');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toRupees } = require('../utils/currency');
const { logActivity, createNotification, resolveNotificationByKey } = require('../services/auditService');
const { MOVEMENT_TYPES } = require('../constants');

// GET /api/v1/inventory
const getInventory = asyncHandler(async (req, res) => {
  const {
    warehouseId = '',
    categoryId = '',
    stockStatus = '',
    search = '',
    page = 1,
    limit = 30,
  } = req.query;

  const filter = {};
  if (warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)) {
    filter.warehouse = new mongoose.Types.ObjectId(warehouseId);
  }

  const inventoryRecords = await Inventory.find(filter)
    .populate({
      path: 'product',
      populate: { path: 'category', select: 'name code color' },
    })
    .populate('warehouse', 'name code address status')
    .sort({ updatedAt: -1 })
    .lean();

  let rows = inventoryRecords
    .filter((inv) => inv.product && !inv.product.isArchived)
    .map((inv) => {
      const reorderLevel = inv.reorderLevelOverride ?? inv.product.reorderLevel ?? 10;
      let status = 'IN_STOCK';
      if (inv.quantity <= 0) status = 'OUT_OF_STOCK';
      else if (inv.quantity <= reorderLevel) status = 'LOW_STOCK';

      const unitCostPaise = inv.product.weightedAvgCostPaise || inv.product.purchasePricePaise || 0;
      const stockValuationPaise = inv.quantity * unitCostPaise;

      return {
        _id: inv._id,
        product: {
          _id: inv.product._id,
          name: inv.product.name,
          sku: inv.product.sku,
          barcode: inv.product.barcode,
          brand: inv.product.brand,
          unit: inv.product.unit,
          category: inv.product.category,
          purchasePrice: toRupees(inv.product.purchasePricePaise),
          sellingPrice: toRupees(inv.product.sellingPricePaise),
          weightedAvgCost: toRupees(unitCostPaise),
        },
        warehouse: inv.warehouse,
        openingStock: inv.openingStock,
        quantity: inv.quantity,
        damagedQuantity: inv.damagedQuantity,
        reorderLevel,
        binLocation: inv.binLocation,
        stockStatus: status,
        stockValuationPaise,
        stockValuation: toRupees(stockValuationPaise),
        lastMovementAt: inv.lastMovementAt,
      };
    });

  if (categoryId) {
    rows = rows.filter((r) => String(r.product.category?._id) === String(categoryId));
  }

  if (stockStatus) {
    rows = rows.filter((r) => r.stockStatus === stockStatus);
  }

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    rows = rows.filter(
      (r) =>
        r.product.name.toLowerCase().includes(q) ||
        r.product.sku.toLowerCase().includes(q) ||
        (r.product.barcode && r.product.barcode.toLowerCase().includes(q)) ||
        (r.warehouse?.name && r.warehouse.name.toLowerCase().includes(q))
    );
  }

  const summary = {
    totalSkus: rows.length,
    totalUnits: rows.reduce((acc, r) => acc + r.quantity, 0),
    totalValuation: toRupees(rows.reduce((acc, r) => acc + r.stockValuationPaise, 0)),
    lowStockCount: rows.filter((r) => r.stockStatus === 'LOW_STOCK').length,
    outOfStockCount: rows.filter((r) => r.stockStatus === 'OUT_OF_STOCK').length,
  };

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 30));
  const paginated = rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  res.status(200).json({
    success: true,
    data: paginated,
    summary,
    pagination: {
      total: rows.length,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(rows.length / limitNum) || 1,
    },
  });
});

// POST /api/v1/inventory/adjustments
// Uses atomic conditional updates and MongoDB transaction; never allows negative stock.
const createStockAdjustment = asyncHandler(async (req, res) => {
  const { productId, warehouseId, adjustmentType, quantity, reason } = req.body;

  const [product, warehouse] = await Promise.all([
    Product.findById(productId),
    Warehouse.findById(warehouseId),
  ]);

  if (!product) throw new ApiError(404, 'Product not found.');
  if (!warehouse) throw new ApiError(404, 'Warehouse not found.');

  const qty = Math.abs(Number(quantity));
  const isAddition = adjustmentType === 'ADJUSTMENT_IN';
  const signedDelta = isAddition ? qty : -qty;

  const session = await mongoose.startSession();
  let updatedInventory = null;
  let movementDoc = null;

  try {
    await session.withTransaction(async () => {
      let existingInv = await Inventory.findOne({
        product: product._id,
        warehouse: warehouse._id,
      }).session(session);

      if (!existingInv) {
        if (!isAddition) {
          throw new ApiError(400, `Insufficient stock in ${warehouse.name}. Current stock is 0.`, null, 'INSUFFICIENT_STOCK');
        }
        [existingInv] = await Inventory.create(
          [
            {
              product: product._id,
              warehouse: warehouse._id,
              quantity: 0,
              openingStock: 0,
            },
          ],
          { session }
        );
      }

      const previousQuantity = existingInv.quantity;

      if (!isAddition) {
        // Atomic conditional stock deduction to prevent negative stock
        const atomicResult = await Inventory.findOneAndUpdate(
          {
            _id: existingInv._id,
            quantity: { $gte: qty },
          },
          {
            $inc: {
              quantity: -qty,
              ...(adjustmentType === 'DAMAGE' ? { damagedQuantity: qty } : {}),
            },
            $set: { lastMovementAt: new Date() },
          },
          { new: true, session }
        );

        if (!atomicResult) {
          throw new ApiError(
            400,
            `Insufficient stock for ${product.name} in ${warehouse.name}. Available: ${previousQuantity}, Requested deduction: ${qty}.`,
            null,
            'INSUFFICIENT_STOCK'
          );
        }
        updatedInventory = atomicResult;
      } else {
        updatedInventory = await Inventory.findOneAndUpdate(
          { _id: existingInv._id },
          {
            $inc: { quantity: qty },
            $set: { lastMovementAt: new Date() },
          },
          { new: true, session }
        );
      }

      const refNum = `ADJ-${Date.now().toString().slice(-6)}`;

      [movementDoc] = await StockMovement.create(
        [
          {
            product: product._id,
            warehouse: warehouse._id,
            movementType: adjustmentType,
            previousQuantity,
            movementQuantity: signedDelta,
            updatedQuantity: updatedInventory.quantity,
            unitCostPaise: product.weightedAvgCostPaise || product.purchasePricePaise,
            referenceType: 'ADJUSTMENT',
            referenceId: updatedInventory._id,
            referenceNumber: refNum,
            reason,
            performedBy: req.user?._id,
          },
        ],
        { session }
      );

      // Evaluate low stock / out of stock notifications
      const reorderLevel = updatedInventory.reorderLevelOverride ?? product.reorderLevel ?? 10;
      const dedupeKey = `STOCK_${product._id}_${warehouse._id}`;

      if (updatedInventory.quantity === 0) {
        await createNotification({
          type: 'OUT_OF_STOCK',
          severity: 'critical',
          title: `Out of Stock: ${product.name}`,
          message: `${product.name} (${product.sku}) is completely out of stock at ${warehouse.name}.`,
          dedupeKey,
          resourceType: 'Product',
          resourceId: product._id,
          session,
        });
      } else if (updatedInventory.quantity <= reorderLevel) {
        await createNotification({
          type: 'LOW_STOCK',
          severity: 'warning',
          title: `Low Stock Alert: ${product.name}`,
          message: `${product.name} (${product.sku}) has only ${updatedInventory.quantity} ${product.unit} left at ${warehouse.name} (Reorder level: ${reorderLevel}).`,
          dedupeKey,
          resourceType: 'Product',
          resourceId: product._id,
          session,
        });
      } else {
        await resolveNotificationByKey(dedupeKey, session);
      }

      // Check significant stock adjustment notification
      if (qty >= 20 || adjustmentType === 'DAMAGE') {
        await createNotification({
          type: 'STOCK_ADJUSTMENT',
          severity: adjustmentType === 'DAMAGE' ? 'warning' : 'info',
          title: `Stock Adjustment (${adjustmentType})`,
          message: `${req.user?.name || 'User'} adjusted ${signedDelta > 0 ? `+${qty}` : `-${qty}`} ${product.unit} of ${product.name} at ${warehouse.name}. Reason: ${reason}`,
          resourceType: 'Product',
          resourceId: product._id,
          session,
        });
      }

      await logActivity({
        user: req.user,
        action: 'STOCK_ADJUSTMENT',
        module: 'Inventory',
        resourceType: 'Inventory',
        resourceId: updatedInventory._id,
        resourceReference: `${product.sku} @ ${warehouse.code}`,
        changes: {
          adjustmentType,
          previousQuantity,
          movementQuantity: signedDelta,
          updatedQuantity: updatedInventory.quantity,
          reason,
        },
        ipAddress: req.ip,
        session,
      });
    });
  } finally {
    await session.endSession();
  }

  res.status(201).json({
    success: true,
    message: 'Stock adjustment recorded successfully',
    data: {
      inventory: updatedInventory,
      movement: movementDoc,
    },
  });
});

// GET /api/v1/inventory/movements
const getStockMovements = asyncHandler(async (req, res) => {
  const {
    productId = '',
    warehouseId = '',
    movementType = '',
    search = '',
    startDate = '',
    endDate = '',
    page = 1,
    limit = 30,
  } = req.query;

  const filter = {};
  if (productId && mongoose.Types.ObjectId.isValid(productId)) {
    filter.product = new mongoose.Types.ObjectId(productId);
  }
  if (warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)) {
    filter.warehouse = new mongoose.Types.ObjectId(warehouseId);
  }
  if (movementType) {
    filter.movementType = movementType;
  }
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }
  if (search && search.trim()) {
    filter.$or = [
      { referenceNumber: { $regex: search.trim(), $options: 'i' } },
      { reason: { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 30));

  const [total, movements] = await Promise.all([
    StockMovement.countDocuments(filter),
    StockMovement.find(filter)
      .populate('product', 'name sku unit')
      .populate('warehouse', 'name code')
      .populate('performedBy', 'name role')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: movements.map((m) => ({
      ...m,
      unitCost: toRupees(m.unitCostPaise),
    })),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// POST /api/v1/stock-transfers
// Executes source deduction, destination addition, and movement logs inside a single ACID transaction.
const createStockTransfer = asyncHandler(async (req, res) => {
  const { sourceWarehouseId, destinationWarehouseId, items, reason, notes } = req.body;

  if (String(sourceWarehouseId) === String(destinationWarehouseId)) {
    throw new ApiError(400, 'Source and destination warehouses must be different.', null, 'SAME_WAREHOUSE');
  }

  const [sourceWarehouse, destinationWarehouse] = await Promise.all([
    Warehouse.findById(sourceWarehouseId),
    Warehouse.findById(destinationWarehouseId),
  ]);

  if (!sourceWarehouse) throw new ApiError(404, 'Source warehouse not found.');
  if (!destinationWarehouse) throw new ApiError(404, 'Destination warehouse not found.');

  const session = await mongoose.startSession();
  let createdTransfer = null;

  try {
    await session.withTransaction(async () => {
      const count = await StockTransfer.countDocuments().session(session);
      const transferNumber = `TRF-${String(count + 1001).padStart(4, '0')}`;

      const transferItems = [];
      let totalQuantity = 0;
      let totalValuePaise = 0;

      for (const reqItem of items) {
        const product = await Product.findById(reqItem.productId).session(session);
        if (!product) {
          throw new ApiError(404, `Product ${reqItem.productId} not found.`);
        }

        const qty = Number(reqItem.quantity);
        const sourceInv = await Inventory.findOne({
          product: product._id,
          warehouse: sourceWarehouse._id,
        }).session(session);

        if (!sourceInv || sourceInv.quantity < qty) {
          throw new ApiError(
            400,
            `Insufficient stock for ${product.name} (${product.sku}) in ${sourceWarehouse.name}. Available: ${sourceInv?.quantity || 0}, Requested: ${qty}.`,
            null,
            'INSUFFICIENT_SOURCE_STOCK'
          );
        }

        const prevSourceQty = sourceInv.quantity;

        // Atomic conditional deduction from source warehouse
        const updatedSource = await Inventory.findOneAndUpdate(
          {
            _id: sourceInv._id,
            quantity: { $gte: qty },
          },
          {
            $inc: { quantity: -qty },
            $set: { lastMovementAt: new Date() },
          },
          { new: true, session }
        );

        if (!updatedSource) {
          throw new ApiError(400, `Concurrent stock modification detected for ${product.name}. Please retry.`, null, 'CONCURRENT_CONFLICT');
        }

        // Upsert destination warehouse inventory
        let destInv = await Inventory.findOne({
          product: product._id,
          warehouse: destinationWarehouse._id,
        }).session(session);

        const prevDestQty = destInv ? destInv.quantity : 0;

        if (!destInv) {
          [destInv] = await Inventory.create(
            [
              {
                product: product._id,
                warehouse: destinationWarehouse._id,
                quantity: qty,
                openingStock: 0,
                lastMovementAt: new Date(),
              },
            ],
            { session }
          );
        } else {
          destInv = await Inventory.findOneAndUpdate(
            { _id: destInv._id },
            {
              $inc: { quantity: qty },
              $set: { lastMovementAt: new Date() },
            },
            { new: true, session }
          );
        }

        const unitCostPaise = product.weightedAvgCostPaise || product.purchasePricePaise || 0;
        const lineValuePaise = qty * unitCostPaise;

        transferItems.push({
          product: product._id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          quantity: qty,
          unitCostPaise,
          lineValuePaise,
        });

        totalQuantity += qty;
        totalValuePaise += lineValuePaise;

        // Record TRANSFER_OUT and TRANSFER_IN stock movement entries
        await StockMovement.create(
          [
            {
              product: product._id,
              warehouse: sourceWarehouse._id,
              movementType: MOVEMENT_TYPES.TRANSFER_OUT,
              previousQuantity: prevSourceQty,
              movementQuantity: -qty,
              updatedQuantity: updatedSource.quantity,
              unitCostPaise,
              referenceType: 'TRANSFER',
              referenceNumber: transferNumber,
              reason: `${reason} (To ${destinationWarehouse.name})`,
              performedBy: req.user?._id,
            },
            {
              product: product._id,
              warehouse: destinationWarehouse._id,
              movementType: MOVEMENT_TYPES.TRANSFER_IN,
              previousQuantity: prevDestQty,
              movementQuantity: qty,
              updatedQuantity: destInv.quantity,
              unitCostPaise,
              referenceType: 'TRANSFER',
              referenceNumber: transferNumber,
              reason: `${reason} (From ${sourceWarehouse.name})`,
              performedBy: req.user?._id,
            },
          ],
          { session, ordered: true }
        );
      }

      [createdTransfer] = await StockTransfer.create(
        [
          {
            transferNumber,
            sourceWarehouse: sourceWarehouse._id,
            destinationWarehouse: destinationWarehouse._id,
            status: 'Completed',
            items: transferItems,
            totalQuantity,
            totalValuePaise,
            reason: reason || 'Inter-warehouse transfer',
            notes: notes || '',
            initiatedBy: req.user?._id,
          },
        ],
        { session }
      );

      await createNotification({
        type: 'STOCK_TRANSFER',
        severity: 'success',
        title: `Stock Transfer Completed (${transferNumber})`,
        message: `Transferred ${totalQuantity} units across ${transferItems.length} SKU(s) from ${sourceWarehouse.name} to ${destinationWarehouse.name}.`,
        resourceType: 'StockTransfer',
        resourceId: createdTransfer._id,
        session,
      });

      await logActivity({
        user: req.user,
        action: 'STOCK_TRANSFER',
        module: 'Warehouses',
        resourceType: 'StockTransfer',
        resourceId: createdTransfer._id,
        resourceReference: transferNumber,
        changes: {
          from: sourceWarehouse.name,
          to: destinationWarehouse.name,
          totalQuantity,
        },
        ipAddress: req.ip,
        session,
      });
    });
  } finally {
    await session.endSession();
  }

  const populated = await StockTransfer.findById(createdTransfer._id)
    .populate('sourceWarehouse', 'name code')
    .populate('destinationWarehouse', 'name code')
    .populate('initiatedBy', 'name role');

  res.status(201).json({
    success: true,
    message: 'Warehouse stock transfer completed atomically.',
    data: {
      ...populated.toObject(),
      totalValue: toRupees(populated.totalValuePaise),
    },
  });
});

// GET /api/v1/stock-transfers
const getStockTransfers = asyncHandler(async (req, res) => {
  const { warehouseId = '', page = 1, limit = 25 } = req.query;
  const filter = {};
  if (warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)) {
    const wid = new mongoose.Types.ObjectId(warehouseId);
    filter.$or = [{ sourceWarehouse: wid }, { destinationWarehouse: wid }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));

  const [total, transfers] = await Promise.all([
    StockTransfer.countDocuments(filter),
    StockTransfer.find(filter)
      .populate('sourceWarehouse', 'name code')
      .populate('destinationWarehouse', 'name code')
      .populate('initiatedBy', 'name role')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: transfers.map((t) => ({
      ...t,
      totalValue: toRupees(t.totalValuePaise),
      items: t.items.map((i) => ({
        ...i,
        unitCost: toRupees(i.unitCostPaise),
        lineValue: toRupees(i.lineValuePaise),
      })),
    })),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

module.exports = {
  getInventory,
  createStockAdjustment,
  getStockMovements,
  createStockTransfer,
  getStockTransfers,
};
