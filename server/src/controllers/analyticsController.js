const mongoose = require('mongoose');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const Sale = require('../models/Sale');
const Order = require('../models/Order');
const Purchase = require('../models/Purchase');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Inventory = require('../models/Inventory');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Warehouse = require('../models/Warehouse');
const Payment = require('../models/Payment');
const StockMovement = require('../models/StockMovement');
const asyncHandler = require('../utils/asyncHandler');
const { toRupees } = require('../utils/currency');

const resolveDateRange = (preset = 'this_year', customStart, customEnd) => {
  const now = new Date();
  let start = new Date();
  let end = new Date(now);
  end.setHours(23, 59, 59, 999);

  if (customStart && customEnd) {
    start = new Date(customStart);
    start.setHours(0, 0, 0, 0);
    end = new Date(customEnd);
    end.setHours(23, 59, 59, 999);
  } else if (preset === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (preset === '7d') {
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else if (preset === 'this_month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  } else if (preset === 'this_year') {
    start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  } else {
    // Default last 365 days
    start.setDate(now.getDate() - 365);
    start.setHours(0, 0, 0, 0);
  }

  const durationMs = Math.max(24 * 60 * 60 * 1000, end.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs);

  return { start, end, prevStart, prevEnd };
};

const calcPercentageChange = (currentVal, previousVal) => {
  if (!previousVal || previousVal === 0) {
    return currentVal > 0 ? 100 : 0;
  }
  return Number((((currentVal - previousVal) / Math.abs(previousVal)) * 100).toFixed(1));
};

// GET /api/v1/dashboard/overview
const getDashboardOverview = asyncHandler(async (req, res) => {
  const { period = 'this_year', startDate, endDate, warehouseId = '' } = req.query;
  const { start, end, prevStart, prevEnd } = resolveDateRange(period, startDate, endDate);

  const warehouseFilter =
    warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)
      ? { warehouse: new mongoose.Types.ObjectId(warehouseId) }
      : {};

  // 1. Current vs Previous Period Offline POS Sales, Online E-Commerce Orders & Profit Aggregation
  const [
    currentSalesAgg,
    prevSalesAgg,
    currentOrdersAgg,
    prevOrdersAgg,
    orderStatusBreakdown,
    currentPurchasesAgg,
    prevPurchasesAgg,
  ] = await Promise.all([
    Sale.aggregate([
      {
        $match: {
          ...warehouseFilter,
          status: { $in: ['Completed', 'Partially Returned'] },
          saleDate: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenuePaise: { $sum: '$grandTotalPaise' },
          netTaxableSalesPaise: { $sum: '$taxableTotalPaise' },
          totalCogsPaise: { $sum: '$cogsTotalPaise' },
          grossProfitPaise: { $sum: '$grossProfitPaise' },
          totalSalesCount: { $sum: 1 },
        },
      },
    ]),
    Sale.aggregate([
      {
        $match: {
          ...warehouseFilter,
          status: { $in: ['Completed', 'Partially Returned'] },
          saleDate: { $gte: prevStart, $lte: prevEnd },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenuePaise: { $sum: '$grandTotalPaise' },
          grossProfitPaise: { $sum: '$grossProfitPaise' },
          totalSalesCount: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate([
      {
        $match: {
          ...warehouseFilter,
          orderStatus: { $nin: ['Cancelled', 'Returned', 'Pending Payment'] },
          createdAt: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: null,
          totalOnlineRevenuePaise: { $sum: '$grandTotalPaise' },
          onlineTaxablePaise: { $sum: '$taxableTotalPaise' },
          onlineCogsPaise: { $sum: '$cogsTotalPaise' },
          onlineGrossProfitPaise: { $sum: '$grossProfitPaise' },
          totalOnlineOrdersCount: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate([
      {
        $match: {
          ...warehouseFilter,
          orderStatus: { $nin: ['Cancelled', 'Returned', 'Pending Payment'] },
          createdAt: { $gte: prevStart, $lte: prevEnd },
        },
      },
      {
        $group: {
          _id: null,
          totalOnlineRevenuePaise: { $sum: '$grandTotalPaise' },
          onlineGrossProfitPaise: { $sum: '$grossProfitPaise' },
          totalOnlineOrdersCount: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate([
      { $match: warehouseFilter },
      {
        $group: {
          _id: '$orderStatus',
          count: { $sum: 1 },
          amountPaise: { $sum: '$grandTotalPaise' },
        },
      },
    ]),
    Purchase.aggregate([
      {
        $match: {
          ...warehouseFilter,
          status: { $in: ['Ordered', 'Received'] },
          purchaseDate: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: null,
          totalPurchasesPaise: { $sum: '$grandTotalPaise' },
          totalPurchasesCount: { $sum: 1 },
        },
      },
    ]),
    Purchase.aggregate([
      {
        $match: {
          ...warehouseFilter,
          status: { $in: ['Ordered', 'Received'] },
          purchaseDate: { $gte: prevStart, $lte: prevEnd },
        },
      },
      {
        $group: {
          _id: null,
          totalPurchasesPaise: { $sum: '$grandTotalPaise' },
          totalPurchasesCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const curPos = currentSalesAgg[0] || {
    totalRevenuePaise: 0,
    netTaxableSalesPaise: 0,
    totalCogsPaise: 0,
    grossProfitPaise: 0,
    totalSalesCount: 0,
  };
  const prvPos = prevSalesAgg[0] || {
    totalRevenuePaise: 0,
    grossProfitPaise: 0,
    totalSalesCount: 0,
  };
  const curOnline = currentOrdersAgg[0] || {
    totalOnlineRevenuePaise: 0,
    onlineTaxablePaise: 0,
    onlineCogsPaise: 0,
    onlineGrossProfitPaise: 0,
    totalOnlineOrdersCount: 0,
  };
  const prvOnline = prevOrdersAgg[0] || {
    totalOnlineRevenuePaise: 0,
    onlineGrossProfitPaise: 0,
    totalOnlineOrdersCount: 0,
  };

  // Combined Omni-Channel Totals (Online Storefront Orders + Offline POS Sales without double counting)
  const curSales = {
    totalRevenuePaise: curPos.totalRevenuePaise + curOnline.totalOnlineRevenuePaise,
    netTaxableSalesPaise: curPos.netTaxableSalesPaise + curOnline.onlineTaxablePaise,
    totalCogsPaise: curPos.totalCogsPaise + curOnline.onlineCogsPaise,
    grossProfitPaise: curPos.grossProfitPaise + curOnline.onlineGrossProfitPaise,
    totalSalesCount: curPos.totalSalesCount + curOnline.totalOnlineOrdersCount,
  };
  const prvSales = {
    totalRevenuePaise: prvPos.totalRevenuePaise + prvOnline.totalOnlineRevenuePaise,
    grossProfitPaise: prvPos.grossProfitPaise + prvOnline.onlineGrossProfitPaise,
    totalSalesCount: prvPos.totalSalesCount + prvOnline.totalOnlineOrdersCount,
  };

  const orderStatusCounts = {
    pendingOrders: 0,
    deliveredOrders: 0,
    cancelledOrders: 0,
  };
  for (const st of orderStatusBreakdown) {
    if (['Pending Payment', 'Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery'].includes(st._id)) {
      orderStatusCounts.pendingOrders += st.count;
    } else if (st._id === 'Delivered') {
      orderStatusCounts.deliveredOrders += st.count;
    } else if (st._id === 'Cancelled' || st._id === 'Returned') {
      orderStatusCounts.cancelledOrders += st.count;
    }
  }
  const curPurch = currentPurchasesAgg[0] || { totalPurchasesPaise: 0, totalPurchasesCount: 0 };
  const prvPurch = prevPurchasesAgg[0] || { totalPurchasesPaise: 0, totalPurchasesCount: 0 };

  // 2. Inventory & Master Data Totals
  const [totalProducts, totalCustomers, totalSuppliers, customerOutAgg, supplierOutAgg, inventoryDocs] =
    await Promise.all([
      Product.countDocuments({ isArchived: false }),
      Customer.countDocuments({ status: 'active' }),
      Supplier.countDocuments({ status: 'active' }),
      Customer.aggregate([
        { $group: { _id: null, totalOutstandingPaise: { $sum: '$outstandingBalancePaise' } } },
      ]),
      Supplier.aggregate([
        { $group: { _id: null, totalPendingPaise: { $sum: '$outstandingBalancePaise' } } },
      ]),
      Inventory.find(warehouseFilter)
        .populate({
          path: 'product',
          select: 'name sku reorderLevel weightedAvgCostPaise purchasePricePaise sellingPricePaise isArchived unit',
        })
        .populate('warehouse', 'name code')
        .lean(),
    ]);

  let availableStock = 0;
  let inventoryValuationPaise = 0;
  let lowStockProductsCount = 0;
  let outOfStockProductsCount = 0;
  const lowStockAlerts = [];

  for (const inv of inventoryDocs) {
    if (!inv.product || inv.product.isArchived) continue;
    availableStock += inv.quantity;
    const unitCost = inv.product.weightedAvgCostPaise || inv.product.purchasePricePaise || 0;
    inventoryValuationPaise += inv.quantity * unitCost;

    const threshold = inv.reorderLevelOverride ?? inv.product.reorderLevel ?? 10;
    if (inv.quantity <= 0) {
      outOfStockProductsCount += 1;
      lowStockAlerts.push({
        _id: inv._id,
        productId: inv.product._id,
        name: inv.product.name,
        sku: inv.product.sku,
        unit: inv.product.unit,
        warehouseName: inv.warehouse?.name || 'Main',
        quantity: inv.quantity,
        reorderLevel: threshold,
        status: 'OUT_OF_STOCK',
      });
    } else if (inv.quantity <= threshold) {
      lowStockProductsCount += 1;
      lowStockAlerts.push({
        _id: inv._id,
        productId: inv.product._id,
        name: inv.product.name,
        sku: inv.product.sku,
        unit: inv.product.unit,
        warehouseName: inv.warehouse?.name || 'Main',
        quantity: inv.quantity,
        reorderLevel: threshold,
        status: 'LOW_STOCK',
      });
    }
  }

  lowStockAlerts.sort((a, b) => a.quantity - b.quantity);

  // 3. Monthly Revenue, Sales vs Purchases, and Gross Profit Trends
  const [monthlySalesTrend, monthlyPurchasesTrend] = await Promise.all([
    Sale.aggregate([
      {
        $match: {
          ...warehouseFilter,
          status: { $in: ['Completed', 'Partially Returned'] },
          saleDate: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$saleDate' },
            month: { $month: '$saleDate' },
          },
          revenuePaise: { $sum: '$grandTotalPaise' },
          grossProfitPaise: { $sum: '$grossProfitPaise' },
          orders: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    Purchase.aggregate([
      {
        $match: {
          ...warehouseFilter,
          status: { $in: ['Ordered', 'Received'] },
          purchaseDate: { $gte: start, $lte: end },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$purchaseDate' },
            month: { $month: '$purchaseDate' },
          },
          purchasesPaise: { $sum: '$grandTotalPaise' },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
  ]);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const trendMap = new Map();

  for (const s of monthlySalesTrend) {
    const key = `${s._id.year}-${String(s._id.month).padStart(2, '0')}`;
    trendMap.set(key, {
      period: `${monthNames[s._id.month - 1]} ${String(s._id.year).slice(-2)}`,
      revenue: toRupees(s.revenuePaise),
      sales: toRupees(s.revenuePaise),
      purchases: 0,
      grossProfit: toRupees(s.grossProfitPaise),
      orders: s.orders,
    });
  }

  for (const p of monthlyPurchasesTrend) {
    const key = `${p._id.year}-${String(p._id.month).padStart(2, '0')}`;
    if (!trendMap.has(key)) {
      trendMap.set(key, {
        period: `${monthNames[p._id.month - 1]} ${String(p._id.year).slice(-2)}`,
        revenue: 0,
        sales: 0,
        purchases: toRupees(p.purchasesPaise),
        grossProfit: 0,
        orders: 0,
      });
    } else {
      trendMap.get(key).purchases = toRupees(p.purchasesPaise);
    }
  }

  const revenueAndProfitTrends = Array.from(trendMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, val]) => val);

  // 4. Category-wise Sales & Top-Selling Products Aggregation
  const [categorySalesAgg, topProductsAgg, warehouseStockAgg, paymentMethodAgg, recentSales] =
    await Promise.all([
      Sale.aggregate([
        {
          $match: {
            ...warehouseFilter,
            status: { $in: ['Completed', 'Partially Returned'] },
            saleDate: { $gte: start, $lte: end },
          },
        },
        { $unwind: '$items' },
        {
          $lookup: {
            from: 'products',
            localField: 'items.product',
            foreignField: '_id',
            as: 'prod',
          },
        },
        { $unwind: { path: '$prod', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'categories',
            localField: 'prod.category',
            foreignField: '_id',
            as: 'cat',
          },
        },
        { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: '$cat._id',
            categoryName: { $first: { $ifNull: ['$cat.name', 'Uncategorized'] } },
            color: { $first: { $ifNull: ['$cat.color', '#4F46E5'] } },
            revenuePaise: { $sum: '$items.lineTotalPaise' },
            unitsSold: { $sum: '$items.quantity' },
          },
        },
        { $sort: { revenuePaise: -1 } },
      ]),
      Sale.aggregate([
        {
          $match: {
            ...warehouseFilter,
            status: { $in: ['Completed', 'Partially Returned'] },
            saleDate: { $gte: start, $lte: end },
          },
        },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.product',
            name: { $first: '$items.name' },
            sku: { $first: '$items.sku' },
            unitsSold: { $sum: '$items.quantity' },
            revenuePaise: { $sum: '$items.lineTotalPaise' },
            profitPaise: {
              $sum: {
                $subtract: [
                  '$items.taxableAmountPaise',
                  { $multiply: ['$items.quantity', '$items.costPricePaise'] },
                ],
              },
            },
          },
        },
        { $sort: { revenuePaise: -1 } },
        { $limit: 8 },
      ]),
      Inventory.aggregate([
        {
          $lookup: {
            from: 'warehouses',
            localField: 'warehouse',
            foreignField: '_id',
            as: 'wh',
          },
        },
        { $unwind: '$wh' },
        {
          $lookup: {
            from: 'products',
            localField: 'product',
            foreignField: '_id',
            as: 'prod',
          },
        },
        { $unwind: '$prod' },
        { $match: { 'prod.isArchived': false } },
        {
          $group: {
            _id: '$wh._id',
            warehouseName: { $first: '$wh.name' },
            warehouseCode: { $first: '$wh.code' },
            totalUnits: { $sum: '$quantity' },
            valuationPaise: {
              $sum: { $multiply: ['$quantity', '$prod.weightedAvgCostPaise'] },
            },
          },
        },
        { $sort: { totalUnits: -1 } },
      ]),
      Sale.aggregate([
        {
          $match: {
            ...warehouseFilter,
            status: { $in: ['Completed', 'Partially Returned'] },
            saleDate: { $gte: start, $lte: end },
          },
        },
        {
          $group: {
            _id: '$paymentMethod',
            count: { $sum: 1 },
            amountPaise: { $sum: '$grandTotalPaise' },
          },
        },
        { $sort: { amountPaise: -1 } },
      ]),
      Sale.find(warehouseFilter)
        .populate('customer', 'name companyName')
        .populate('warehouse', 'name code')
        .sort({ saleDate: -1 })
        .limit(8)
        .lean(),
    ]);

  const isStaff = req.user?.role === 'staff';

  res.status(200).json({
    success: true,
    data: {
      period: {
        preset: period,
        startDate: start,
        endDate: end,
      },
      kpis: {
        totalRevenue: toRupees(curSales.totalRevenuePaise),
        revenueChangePct: calcPercentageChange(curSales.totalRevenuePaise, prvSales.totalRevenuePaise),
        totalSalesCount: curSales.totalSalesCount,
        salesCountChangePct: calcPercentageChange(curSales.totalSalesCount, prvSales.totalSalesCount),
        totalOnlineOrders: curOnline.totalOnlineOrdersCount,
        onlineRevenue: toRupees(curOnline.totalOnlineRevenuePaise),
        totalOfflineSales: curPos.totalSalesCount,
        offlineRevenue: toRupees(curPos.totalRevenuePaise),
        pendingOrders: orderStatusCounts.pendingOrders,
        deliveredOrders: orderStatusCounts.deliveredOrders,
        cancelledOrders: orderStatusCounts.cancelledOrders,
        totalPurchases: toRupees(curPurch.totalPurchasesPaise),
        purchasesChangePct: calcPercentageChange(curPurch.totalPurchasesPaise, prvPurch.totalPurchasesPaise),
        totalPurchasesCount: curPurch.totalPurchasesCount,
        grossProfit: isStaff ? null : toRupees(curSales.grossProfitPaise),
        grossProfitChangePct: isStaff
          ? null
          : calcPercentageChange(curSales.grossProfitPaise, prvSales.grossProfitPaise),
        grossMarginPct:
          isStaff || curSales.netTaxableSalesPaise === 0
            ? 0
            : Number(((curSales.grossProfitPaise / curSales.netTaxableSalesPaise) * 100).toFixed(1)),
        totalProducts,
        availableStock,
        lowStockProducts: lowStockProductsCount,
        outOfStockProducts: outOfStockProductsCount,
        inventoryValuation: toRupees(inventoryValuationPaise),
        outstandingCustomerPayments: toRupees(customerOutAgg[0]?.totalOutstandingPaise || 0),
        pendingSupplierPayments: toRupees(supplierOutAgg[0]?.totalPendingPaise || 0),
        totalCustomers,
        totalSuppliers,
      },
      charts: {
        revenueOverTime: revenueAndProfitTrends,
        orderStatusDistribution: orderStatusBreakdown.map((st) => ({
          status: st._id || 'Confirmed',
          count: st.count,
          amount: toRupees(st.amountPaise),
        })),
        categoryWiseSales: categorySalesAgg.map((c) => ({
          name: c.categoryName,
          color: c.color,
          revenue: toRupees(c.revenuePaise),
          unitsSold: c.unitsSold,
        })),
        topSellingProducts: topProductsAgg.map((p) => ({
          productId: p._id,
          name: p.name,
          sku: p.sku,
          unitsSold: p.unitsSold,
          revenue: toRupees(p.revenuePaise),
          profit: isStaff ? null : toRupees(p.profitPaise),
        })),
        warehouseStockDistribution: warehouseStockAgg.map((w) => ({
          warehouseId: w._id,
          name: w.warehouseName,
          code: w.warehouseCode,
          units: w.totalUnits,
          valuation: toRupees(w.valuationPaise),
        })),
        paymentMethodDistribution: paymentMethodAgg.map((pm) => ({
          method: pm._id || 'CASH',
          count: pm.count,
          amount: toRupees(pm.amountPaise),
        })),
      },
      lowStockAlerts: lowStockAlerts.slice(0, 10),
      recentTransactions: recentSales.map((s) => ({
        _id: s._id,
        saleNumber: s.saleNumber,
        customerName: s.customer?.name || s.customerSnapshot?.name || 'Walk-in Customer',
        warehouseName: s.warehouse?.name || 'Main Warehouse',
        grandTotal: toRupees(s.grandTotalPaise),
        paymentStatus: s.paymentStatus,
        paymentMethod: s.paymentMethod,
        status: s.status,
        saleDate: s.saleDate,
      })),
    },
  });
});

// GET /api/v1/reports/:type
// Supports all 14 enterprise report types + Excel and PDF export
const getReportData = asyncHandler(async (req, res) => {
  const { type } = req.params;
  const {
    startDate,
    endDate,
    warehouseId = '',
    categoryId = '',
    productId = '',
    search = '',
    exportFormat = '',
  } = req.query;

  const { start, end } = resolveDateRange('this_year', startDate, endDate);
  const whMatch =
    warehouseId && mongoose.Types.ObjectId.isValid(warehouseId)
      ? { warehouse: new mongoose.Types.ObjectId(warehouseId) }
      : {};

  let reportTitle = 'Enterprise Report';
  let columns = [];
  let rows = [];
  let summary = {};

  switch (type) {
    case 'sales':
    case 'daily-sales':
    case 'monthly-sales':
    case 'yearly-sales': {
      reportTitle =
        type === 'daily-sales'
          ? 'Daily Sales Report'
          : type === 'monthly-sales'
          ? 'Monthly Sales Report'
          : type === 'yearly-sales'
          ? 'Yearly Sales Report'
          : 'Comprehensive Sales Report';

      const dateFormatStr =
        type === 'daily-sales' ? '%Y-%m-%d' : type === 'yearly-sales' ? '%Y' : '%Y-%m';

      const salesAgg = await Sale.aggregate([
        {
          $match: {
            ...whMatch,
            status: { $in: ['Completed', 'Partially Returned'] },
            saleDate: { $gte: start, $lte: end },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: dateFormatStr, date: '$saleDate' } },
            ordersCount: { $sum: 1 },
            subtotalPaise: { $sum: '$subtotalPaise' },
            discountPaise: { $sum: '$discountTotalPaise' },
            taxablePaise: { $sum: '$taxableTotalPaise' },
            taxPaise: { $sum: '$taxTotalPaise' },
            grandTotalPaise: { $sum: '$grandTotalPaise' },
            paidPaise: { $sum: '$paidAmountPaise' },
            balancePaise: { $sum: '$balanceDuePaise' },
          },
        },
        { $sort: { _id: -1 } },
      ]);

      columns = [
        { key: 'period', label: 'Period' },
        { key: 'ordersCount', label: 'Orders' },
        { key: 'taxableAmount', label: 'Taxable Sales (INR)' },
        { key: 'taxAmount', label: 'GST Collected (INR)' },
        { key: 'grandTotal', label: 'Grand Total (INR)' },
        { key: 'paidAmount', label: 'Collected (INR)' },
        { key: 'balanceDue', label: 'Balance Due (INR)' },
      ];

      rows = salesAgg.map((r) => ({
        period: r._id,
        ordersCount: r.ordersCount,
        taxableAmount: toRupees(r.taxablePaise),
        taxAmount: toRupees(r.taxPaise),
        grandTotal: toRupees(r.grandTotalPaise),
        paidAmount: toRupees(r.paidPaise),
        balanceDue: toRupees(r.balancePaise),
      }));

      summary = {
        totalOrders: rows.reduce((a, b) => a + b.ordersCount, 0),
        totalTaxable: Number(rows.reduce((a, b) => a + b.taxableAmount, 0).toFixed(2)),
        totalGst: Number(rows.reduce((a, b) => a + b.taxAmount, 0).toFixed(2)),
        totalRevenue: Number(rows.reduce((a, b) => a + b.grandTotal, 0).toFixed(2)),
      };
      break;
    }

    case 'purchases': {
      reportTitle = 'Purchase Procurement Report';
      const purchases = await Purchase.find({
        ...whMatch,
        status: { $ne: 'Cancelled' },
        purchaseDate: { $gte: start, $lte: end },
      })
        .populate('supplier', 'companyName code')
        .populate('warehouse', 'name code')
        .sort({ purchaseDate: -1 })
        .lean();

      columns = [
        { key: 'purchaseNumber', label: 'PO Number' },
        { key: 'date', label: 'Date' },
        { key: 'supplier', label: 'Supplier' },
        { key: 'warehouse', label: 'Warehouse' },
        { key: 'status', label: 'Order Status' },
        { key: 'paymentStatus', label: 'Payment Status' },
        { key: 'grandTotal', label: 'Total Amount (INR)' },
        { key: 'balanceDue', label: 'Balance Payable (INR)' },
      ];

      rows = purchases.map((p) => ({
        purchaseNumber: p.purchaseNumber,
        date: new Date(p.purchaseDate).toLocaleDateString('en-IN'),
        supplier: p.supplier?.companyName || 'Supplier',
        warehouse: p.warehouse?.name || 'Warehouse',
        status: p.status,
        paymentStatus: p.paymentStatus,
        grandTotal: toRupees(p.grandTotalPaise),
        balanceDue: toRupees(p.balanceDuePaise),
      }));

      summary = {
        totalPurchaseOrders: rows.length,
        totalProcurementValue: Number(rows.reduce((a, b) => a + b.grandTotal, 0).toFixed(2)),
        totalBalancePayable: Number(rows.reduce((a, b) => a + b.balanceDue, 0).toFixed(2)),
      };
      break;
    }

    case 'product-sales': {
      reportTitle = 'Product-Wise Sales Performance Report';
      const prodMatch = {};
      if (productId && mongoose.Types.ObjectId.isValid(productId)) {
        prodMatch['items.product'] = new mongoose.Types.ObjectId(productId);
      }

      const prodSales = await Sale.aggregate([
        {
          $match: {
            ...whMatch,
            status: { $in: ['Completed', 'Partially Returned'] },
            saleDate: { $gte: start, $lte: end },
          },
        },
        { $unwind: '$items' },
        { $match: prodMatch },
        {
          $group: {
            _id: '$items.product',
            sku: { $first: '$items.sku' },
            name: { $first: '$items.name' },
            unitsSold: { $sum: '$items.quantity' },
            taxableRevenuePaise: { $sum: '$items.taxableAmountPaise' },
            totalRevenuePaise: { $sum: '$items.lineTotalPaise' },
            cogsPaise: { $sum: { $multiply: ['$items.quantity', '$items.costPricePaise'] } },
          },
        },
        { $sort: { totalRevenuePaise: -1 } },
      ]);

      columns = [
        { key: 'sku', label: 'SKU' },
        { key: 'name', label: 'Product Name' },
        { key: 'unitsSold', label: 'Units Sold' },
        { key: 'taxableRevenue', label: 'Net Sales (Excl. GST)' },
        { key: 'totalRevenue', label: 'Gross Revenue (Incl. GST)' },
        { key: 'cogs', label: 'COGS (WAC)' },
        { key: 'grossProfit', label: 'Gross Profit' },
      ];

      rows = prodSales.map((p) => {
        const gpPaise = p.taxableRevenuePaise - p.cogsPaise;
        return {
          sku: p.sku,
          name: p.name,
          unitsSold: p.unitsSold,
          taxableRevenue: toRupees(p.taxableRevenuePaise),
          totalRevenue: toRupees(p.totalRevenuePaise),
          cogs: toRupees(p.cogsPaise),
          grossProfit: toRupees(gpPaise),
        };
      });

      summary = {
        totalProductsSold: rows.length,
        totalUnitsSold: rows.reduce((a, b) => a + b.unitsSold, 0),
        totalGrossRevenue: Number(rows.reduce((a, b) => a + b.totalRevenue, 0).toFixed(2)),
        totalGrossProfit: Number(rows.reduce((a, b) => a + b.grossProfit, 0).toFixed(2)),
      };
      break;
    }

    case 'category-revenue': {
      reportTitle = 'Category-Wise Revenue Report';
      const catAgg = await Sale.aggregate([
        {
          $match: {
            ...whMatch,
            status: { $in: ['Completed', 'Partially Returned'] },
            saleDate: { $gte: start, $lte: end },
          },
        },
        { $unwind: '$items' },
        {
          $lookup: {
            from: 'products',
            localField: 'items.product',
            foreignField: '_id',
            as: 'prod',
          },
        },
        { $unwind: { path: '$prod', preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: 'categories',
            localField: 'prod.category',
            foreignField: '_id',
            as: 'cat',
          },
        },
        { $unwind: { path: '$cat', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: '$cat._id',
            categoryName: { $first: { $ifNull: ['$cat.name', 'Uncategorized'] } },
            code: { $first: { $ifNull: ['$cat.code', 'GEN'] } },
            unitsSold: { $sum: '$items.quantity' },
            taxablePaise: { $sum: '$items.taxableAmountPaise' },
            revenuePaise: { $sum: '$items.lineTotalPaise' },
          },
        },
        { $sort: { revenuePaise: -1 } },
      ]);

      columns = [
        { key: 'code', label: 'Code' },
        { key: 'categoryName', label: 'Category' },
        { key: 'unitsSold', label: 'Units Sold' },
        { key: 'taxableRevenue', label: 'Net Sales (INR)' },
        { key: 'totalRevenue', label: 'Total Revenue (INR)' },
      ];

      rows = catAgg.map((c) => ({
        code: c.code,
        categoryName: c.categoryName,
        unitsSold: c.unitsSold,
        taxableRevenue: toRupees(c.taxablePaise),
        totalRevenue: toRupees(c.revenuePaise),
      }));

      summary = {
        totalCategories: rows.length,
        totalUnitsSold: rows.reduce((a, b) => a + b.unitsSold, 0),
        totalRevenue: Number(rows.reduce((a, b) => a + b.totalRevenue, 0).toFixed(2)),
      };
      break;
    }

    case 'profit':
    case 'gross-profit': {
      reportTitle = 'Gross Profit & Weighted-Average COGS Report';
      const profitSales = await Sale.find({
        ...whMatch,
        status: { $in: ['Completed', 'Partially Returned'] },
        saleDate: { $gte: start, $lte: end },
      })
        .populate('warehouse', 'name code')
        .sort({ saleDate: -1 })
        .lean();

      columns = [
        { key: 'saleNumber', label: 'Sale Number' },
        { key: 'date', label: 'Date' },
        { key: 'customer', label: 'Customer' },
        { key: 'netSales', label: 'Net Sales Excl. GST (INR)' },
        { key: 'cogs', label: 'COGS (WAC Snapshot)' },
        { key: 'grossProfit', label: 'Gross Profit (INR)' },
        { key: 'marginPct', label: 'Gross Margin (%)' },
      ];

      rows = profitSales.map((s) => {
        const netSales = toRupees(s.taxableTotalPaise);
        const cogs = toRupees(s.cogsTotalPaise);
        const gp = toRupees(s.grossProfitPaise);
        const marginPct = netSales > 0 ? Number(((gp / netSales) * 100).toFixed(1)) : 0;
        return {
          saleNumber: s.saleNumber,
          date: new Date(s.saleDate).toLocaleDateString('en-IN'),
          customer: s.customerSnapshot?.name || 'Walk-in Customer',
          netSales,
          cogs,
          grossProfit: gp,
          marginPct,
        };
      });

      const totalNetSales = Number(rows.reduce((a, b) => a + b.netSales, 0).toFixed(2));
      const totalCogs = Number(rows.reduce((a, b) => a + b.cogs, 0).toFixed(2));
      const totalGrossProfit = Number(rows.reduce((a, b) => a + b.grossProfit, 0).toFixed(2));

      summary = {
        costingMethod: 'Weighted-Average Cost (WAC)',
        totalNetSales,
        totalCogs,
        totalGrossProfit,
        averageMarginPct: totalNetSales > 0 ? Number(((totalGrossProfit / totalNetSales) * 100).toFixed(1)) : 0,
      };
      break;
    }

    case 'inventory-valuation':
    case 'warehouse-inventory': {
      reportTitle =
        type === 'warehouse-inventory'
          ? 'Warehouse Inventory Breakdown Report'
          : 'Inventory Valuation Report (Weighted-Average Cost)';
      const invs = await Inventory.find(whMatch)
        .populate({
          path: 'product',
          populate: { path: 'category', select: 'name' },
        })
        .populate('warehouse', 'name code')
        .lean();

      columns = [
        { key: 'sku', label: 'SKU' },
        { key: 'productName', label: 'Product Name' },
        { key: 'category', label: 'Category' },
        { key: 'warehouse', label: 'Warehouse' },
        { key: 'quantity', label: 'On-Hand Qty' },
        { key: 'wacUnitCost', label: 'WAC Unit Cost (INR)' },
        { key: 'retailPrice', label: 'Selling Price (INR)' },
        { key: 'totalValuation', label: 'Cost Valuation (INR)' },
      ];

      rows = invs
        .filter((i) => i.product && !i.product.isArchived)
        .map((i) => {
          const wacPaise = i.product.weightedAvgCostPaise || i.product.purchasePricePaise || 0;
          return {
            sku: i.product.sku,
            productName: i.product.name,
            category: i.product.category?.name || 'General',
            warehouse: i.warehouse?.name || 'Main',
            quantity: i.quantity,
            wacUnitCost: toRupees(wacPaise),
            retailPrice: toRupees(i.product.sellingPricePaise),
            totalValuation: toRupees(i.quantity * wacPaise),
          };
        });

      summary = {
        totalRecords: rows.length,
        totalUnitsOnHand: rows.reduce((a, b) => a + b.quantity, 0),
        totalInventoryValuation: Number(rows.reduce((a, b) => a + b.totalValuation, 0).toFixed(2)),
      };
      break;
    }

    case 'low-stock': {
      reportTitle = 'Critical & Low-Stock Replenishment Report';
      const invs = await Inventory.find(whMatch)
        .populate('product')
        .populate('warehouse', 'name code')
        .lean();

      columns = [
        { key: 'sku', label: 'SKU' },
        { key: 'productName', label: 'Product Name' },
        { key: 'warehouse', label: 'Warehouse' },
        { key: 'quantity', label: 'Available Qty' },
        { key: 'reorderLevel', label: 'Reorder Threshold' },
        { key: 'shortfall', label: 'Recommended Order Qty' },
        { key: 'status', label: 'Alert Severity' },
      ];

      rows = invs
        .filter((i) => {
          if (!i.product || i.product.isArchived) return false;
          const threshold = i.reorderLevelOverride ?? i.product.reorderLevel ?? 10;
          return i.quantity <= threshold;
        })
        .map((i) => {
          const threshold = i.reorderLevelOverride ?? i.product.reorderLevel ?? 10;
          return {
            sku: i.product.sku,
            productName: i.product.name,
            warehouse: i.warehouse?.name || 'Main',
            quantity: i.quantity,
            reorderLevel: threshold,
            shortfall: Math.max(10, threshold * 2 - i.quantity),
            status: i.quantity === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK',
          };
        });

      summary = {
        totalAlerts: rows.length,
        outOfStockCount: rows.filter((r) => r.status === 'OUT_OF_STOCK').length,
        lowStockCount: rows.filter((r) => r.status === 'LOW_STOCK').length,
      };
      break;
    }

    case 'customer-outstanding': {
      reportTitle = 'Customer Accounts Receivable (Outstanding Report)';
      const customers = await Customer.find({ outstandingBalancePaise: { $gt: 0 } })
        .sort({ outstandingBalancePaise: -1 })
        .lean();

      columns = [
        { key: 'code', label: 'Customer Code' },
        { key: 'name', label: 'Customer Name' },
        { key: 'companyName', label: 'Company' },
        { key: 'phone', label: 'Phone' },
        { key: 'totalPurchases', label: 'Total Billed (INR)' },
        { key: 'totalPayments', label: 'Total Paid (INR)' },
        { key: 'outstandingBalance', label: 'Balance Due (INR)' },
      ];

      rows = customers.map((c) => ({
        code: c.code,
        name: c.name,
        companyName: c.companyName || '-',
        phone: c.phone,
        totalPurchases: toRupees(c.totalPurchasesPaise),
        totalPayments: toRupees(c.totalPaymentsPaise),
        outstandingBalance: toRupees(c.outstandingBalancePaise),
      }));

      summary = {
        customersWithDues: rows.length,
        totalReceivables: Number(rows.reduce((a, b) => a + b.outstandingBalance, 0).toFixed(2)),
      };
      break;
    }

    case 'supplier-outstanding': {
      reportTitle = 'Supplier Accounts Payable (Outstanding Report)';
      const suppliers = await Supplier.find({ outstandingBalancePaise: { $gt: 0 } })
        .sort({ outstandingBalancePaise: -1 })
        .lean();

      columns = [
        { key: 'code', label: 'Supplier Code' },
        { key: 'companyName', label: 'Supplier Company' },
        { key: 'contactPerson', label: 'Contact Person' },
        { key: 'phone', label: 'Phone' },
        { key: 'totalPurchases', label: 'Total Purchased (INR)' },
        { key: 'totalPayments', label: 'Total Paid (INR)' },
        { key: 'outstandingBalance', label: 'Payable Due (INR)' },
      ];

      rows = suppliers.map((s) => ({
        code: s.code,
        companyName: s.companyName,
        contactPerson: s.contactPerson,
        phone: s.phone,
        totalPurchases: toRupees(s.totalPurchasesPaise),
        totalPayments: toRupees(s.totalPaymentsPaise),
        outstandingBalance: toRupees(s.outstandingBalancePaise),
      }));

      summary = {
        suppliersWithPayables: rows.length,
        totalPayables: Number(rows.reduce((a, b) => a + b.outstandingBalance, 0).toFixed(2)),
      };
      break;
    }

    case 'payment-collection': {
      reportTitle = 'Payment Collection & Disbursement Report';
      const payments = await Payment.find({
        paymentDate: { $gte: start, $lte: end },
      })
        .populate('customer', 'name companyName')
        .populate('supplier', 'companyName')
        .sort({ paymentDate: -1 })
        .lean();

      columns = [
        { key: 'paymentNumber', label: 'Payment Ref #' },
        { key: 'date', label: 'Date' },
        { key: 'partyType', label: 'Type' },
        { key: 'partyName', label: 'Party Name' },
        { key: 'paymentMethod', label: 'Method' },
        { key: 'referenceNumber', label: 'Document Ref' },
        { key: 'amount', label: 'Amount (INR)' },
      ];

      rows = payments.map((p) => ({
        paymentNumber: p.paymentNumber,
        date: new Date(p.paymentDate).toLocaleDateString('en-IN'),
        partyType: p.partyType,
        partyName: p.partyType === 'CUSTOMER' ? p.customer?.name || 'Customer' : p.supplier?.companyName || 'Supplier',
        paymentMethod: p.paymentMethod,
        referenceNumber: p.referenceNumber,
        amount: toRupees(p.amountPaise),
      }));

      summary = {
        totalTransactions: rows.length,
        customerCollections: Number(
          rows.filter((r) => r.partyType === 'CUSTOMER').reduce((a, b) => a + b.amount, 0).toFixed(2)
        ),
        supplierDisbursements: Number(
          rows.filter((r) => r.partyType === 'SUPPLIER').reduce((a, b) => a + b.amount, 0).toFixed(2)
        ),
      };
      break;
    }

    case 'stock-movements':
    default: {
      reportTitle = 'Stock Movement Audit Ledger Report';
      const movements = await StockMovement.find({
        ...whMatch,
        createdAt: { $gte: start, $lte: end },
      })
        .populate('product', 'name sku')
        .populate('warehouse', 'name code')
        .populate('performedBy', 'name')
        .sort({ createdAt: -1 })
        .limit(300)
        .lean();

      columns = [
        { key: 'date', label: 'Timestamp' },
        { key: 'sku', label: 'SKU' },
        { key: 'productName', label: 'Product' },
        { key: 'warehouse', label: 'Warehouse' },
        { key: 'movementType', label: 'Movement Type' },
        { key: 'previousQuantity', label: 'Prev Qty' },
        { key: 'movementQuantity', label: 'Delta Qty' },
        { key: 'updatedQuantity', label: 'New Qty' },
        { key: 'referenceNumber', label: 'Reference' },
      ];

      rows = movements.map((m) => ({
        date: new Date(m.createdAt).toLocaleString('en-IN'),
        sku: m.product?.sku || '-',
        productName: m.product?.name || '-',
        warehouse: m.warehouse?.name || '-',
        movementType: m.movementType,
        previousQuantity: m.previousQuantity,
        movementQuantity: m.movementQuantity,
        updatedQuantity: m.updatedQuantity,
        referenceNumber: m.referenceNumber,
      }));

      summary = {
        totalMovements: rows.length,
      };
      break;
    }
  }

  // Optional search filter on generated report rows
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    rows = rows.filter((row) =>
      Object.values(row).some((v) => String(v).toLowerCase().includes(q))
    );
  }

  // Handle Excel Export
  if (exportFormat === 'excel') {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(reportTitle.slice(0, 30));

    sheet.columns = columns.map((c) => ({
      header: c.label,
      key: c.key,
      width: 22,
    }));
    sheet.getRow(1).font = { bold: true };

    for (const r of rows) {
      sheet.addRow(r);
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="StockFlow-${type}-report.xlsx"`);
    await workbook.xlsx.write(res);
    return res.end();
  }

  // Handle PDF Export
  if (exportFormat === 'pdf') {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 35 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="StockFlow-${type}-report.pdf"`);
    doc.pipe(res);

    doc.rect(35, 30, 770, 50).fill('#0F172A');
    doc.fillColor('#FFFFFF').fontSize(16).font('Helvetica-Bold').text(`STOCKFLOW ERP - ${reportTitle.toUpperCase()}`, 50, 48);
    doc
      .fillColor('#94A3B8')
      .fontSize(9)
      .font('Helvetica')
      .text(`Generated: ${new Date().toLocaleString('en-IN')}`, 600, 52, { width: 190, align: 'right' });

    let y = 95;
    const colWidth = Math.floor(770 / Math.max(1, columns.length));

    doc.rect(35, y, 770, 22).fill('#1E293B');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
    columns.forEach((col, i) => {
      doc.text(col.label, 40 + i * colWidth, y + 7, { width: colWidth - 8 });
    });

    y += 24;
    doc.font('Helvetica').fontSize(8).fillColor('#0F172A');

    rows.slice(0, 120).forEach((row, rIdx) => {
      if (y > 530) {
        doc.addPage({ size: 'A4', layout: 'landscape', margin: 35 });
        y = 40;
      }
      if (rIdx % 2 === 1) {
        doc.rect(35, y - 2, 770, 18).fill('#F8FAFC');
      }
      doc.fillColor('#1E293B');
      columns.forEach((col, i) => {
        doc.text(String(row[col.key] ?? ''), 40 + i * colWidth, y + 2, { width: colWidth - 8 });
      });
      y += 18;
    });

    doc.end();
    return;
  }

  res.status(200).json({
    success: true,
    data: {
      reportType: type,
      title: reportTitle,
      period: { startDate: start, endDate: end },
      columns,
      rows,
      summary,
    },
  });
});

module.exports = {
  getDashboardOverview,
  getReportData,
};
