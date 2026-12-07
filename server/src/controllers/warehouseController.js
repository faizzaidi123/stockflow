const Warehouse = require('../models/Warehouse');
const Inventory = require('../models/Inventory');
const Product = require('../models/Product');
const StockTransfer = require('../models/StockTransfer');
const Sale = require('../models/Sale');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toRupees } = require('../utils/currency');
const { logActivity } = require('../services/auditService');

// GET /api/v1/warehouses
const getWarehouses = asyncHandler(async (req, res) => {
  const { status = '', search = '' } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (search && search.trim()) {
    filter.$or = [
      { name: { $regex: search.trim(), $options: 'i' } },
      { code: { $regex: search.trim(), $options: 'i' } },
      { 'address.city': { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const warehouses = await Warehouse.find(filter).sort({ isDefault: -1, name: 1 }).lean();

  // Compute stock metrics per warehouse
  const invRecords = await Inventory.find().populate('product', 'weightedAvgCostPaise purchasePricePaise sellingPricePaise isArchived').lean();

  const metricsMap = new Map();
  for (const inv of invRecords) {
    if (!inv.product || inv.product.isArchived) continue;
    const wid = String(inv.warehouse);
    if (!metricsMap.has(wid)) {
      metricsMap.set(wid, { totalSkus: 0, totalUnits: 0, stockValuationPaise: 0 });
    }
    const m = metricsMap.get(wid);
    if (inv.quantity > 0) m.totalSkus += 1;
    m.totalUnits += inv.quantity;
    const unitCost = inv.product.weightedAvgCostPaise || inv.product.purchasePricePaise || 0;
    m.stockValuationPaise += inv.quantity * unitCost;
  }

  const data = warehouses.map((wh) => {
    const m = metricsMap.get(String(wh._id)) || { totalSkus: 0, totalUnits: 0, stockValuationPaise: 0 };
    const utilizationPct = wh.capacityUnits > 0 ? Math.min(100, Math.round((m.totalUnits / wh.capacityUnits) * 100)) : 0;
    return {
      ...wh,
      totalSkus: m.totalSkus,
      totalUnits: m.totalUnits,
      stockValuation: toRupees(m.stockValuationPaise),
      utilizationPct,
    };
  });

  res.status(200).json({
    success: true,
    data,
  });
});

// GET /api/v1/warehouses/:id
const getWarehouseById = asyncHandler(async (req, res) => {
  const warehouse = await Warehouse.findById(req.params.id).lean();
  if (!warehouse) throw new ApiError(404, 'Warehouse not found.');

  const [inventoryDocs, transfers, salesStats] = await Promise.all([
    Inventory.find({ warehouse: warehouse._id })
      .populate({
        path: 'product',
        populate: { path: 'category', select: 'name code' },
      })
      .lean(),
    StockTransfer.find({
      $or: [{ sourceWarehouse: warehouse._id }, { destinationWarehouse: warehouse._id }],
    })
      .populate('sourceWarehouse', 'name code')
      .populate('destinationWarehouse', 'name code')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    Sale.aggregate([
      { $match: { warehouse: warehouse._id, status: 'Completed' } },
      {
        $group: {
          _id: null,
          totalSalesCount: { $sum: 1 },
          totalRevenuePaise: { $sum: '$grandTotalPaise' },
          totalGrossProfitPaise: { $sum: '$grossProfitPaise' },
        },
      },
    ]),
  ]);

  const activeInventory = inventoryDocs
    .filter((i) => i.product && !i.product.isArchived)
    .map((i) => {
      const unitCost = i.product.weightedAvgCostPaise || i.product.purchasePricePaise || 0;
      return {
        _id: i._id,
        product: i.product,
        quantity: i.quantity,
        damagedQuantity: i.damagedQuantity,
        binLocation: i.binLocation,
        unitCost: toRupees(unitCost),
        valuation: toRupees(i.quantity * unitCost),
      };
    });

  const totalUnits = activeInventory.reduce((a, b) => a + b.quantity, 0);
  const stockValuation = activeInventory.reduce((a, b) => a + b.valuation, 0);

  res.status(200).json({
    success: true,
    data: {
      ...warehouse,
      totalSkus: activeInventory.filter((i) => i.quantity > 0).length,
      totalUnits,
      stockValuation: Number(stockValuation.toFixed(2)),
      utilizationPct: warehouse.capacityUnits > 0 ? Math.min(100, Math.round((totalUnits / warehouse.capacityUnits) * 100)) : 0,
      performance: {
        totalSalesCount: salesStats[0]?.totalSalesCount || 0,
        totalRevenue: toRupees(salesStats[0]?.totalRevenuePaise || 0),
        totalGrossProfit: toRupees(salesStats[0]?.totalGrossProfitPaise || 0),
      },
      inventory: activeInventory,
      recentTransfers: transfers.map((t) => ({
        ...t,
        totalValue: toRupees(t.totalValuePaise),
      })),
    },
  });
});

// POST /api/v1/warehouses
const createWarehouse = asyncHandler(async (req, res) => {
  const { name, code, address, managerName, contactNumber, email, capacityUnits = 10000, isDefault = false, status } = req.body;

  if (!name || !code) {
    throw new ApiError(400, 'Warehouse name and unique warehouse code are required.');
  }

  const existing = await Warehouse.findOne({
    $or: [{ code: code.trim().toUpperCase() }, { name: { $regex: `^${name.trim()}$`, $options: 'i' } }],
  });
  if (existing) {
    throw new ApiError(409, 'A warehouse with this name or code already exists.');
  }

  if (isDefault) {
    await Warehouse.updateMany({}, { $set: { isDefault: false } });
  }

  const warehouse = await Warehouse.create({
    name: name.trim(),
    code: code.trim().toUpperCase(),
    address: address || { line1: '', city: 'Mumbai', state: 'Maharashtra', stateCode: '27', pincode: '' },
    managerName: managerName || '',
    contactNumber: contactNumber || '',
    email: email || '',
    capacityUnits: Number(capacityUnits) || 10000,
    isDefault: Boolean(isDefault),
    status: status || 'active',
  });

  // Initialize zero-quantity inventory records for all active products
  const products = await Product.find({ isArchived: false }).select('_id');
  if (products.length > 0) {
    await Inventory.insertMany(
      products.map((p) => ({
        product: p._id,
        warehouse: warehouse._id,
        quantity: 0,
        openingStock: 0,
      })),
      { ordered: false }
    ).catch(() => {});
  }

  await logActivity({
    user: req.user,
    action: 'WAREHOUSE_CREATE',
    module: 'Warehouses',
    resourceType: 'Warehouse',
    resourceId: warehouse._id,
    resourceReference: `${warehouse.name} (${warehouse.code})`,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Warehouse created successfully',
    data: warehouse,
  });
});

// PATCH /api/v1/warehouses/:id
const updateWarehouse = asyncHandler(async (req, res) => {
  const warehouse = await Warehouse.findById(req.params.id);
  if (!warehouse) throw new ApiError(404, 'Warehouse not found.');

  if (req.body.isDefault) {
    await Warehouse.updateMany({ _id: { $ne: warehouse._id } }, { $set: { isDefault: false } });
  }

  const fields = ['name', 'address', 'managerName', 'contactNumber', 'email', 'capacityUnits', 'isDefault', 'status'];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      warehouse[f] = req.body[f];
    }
  }

  await warehouse.save();

  res.status(200).json({
    success: true,
    message: 'Warehouse updated successfully',
    data: warehouse,
  });
});

module.exports = {
  getWarehouses,
  getWarehouseById,
  createWarehouse,
  updateWarehouse,
};
