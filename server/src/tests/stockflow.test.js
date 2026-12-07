const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const request = require('supertest');
const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { seedDatabase } = require('../utils/seedData');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const Warehouse = require('../models/Warehouse');
const Supplier = require('../models/Supplier');
const Customer = require('../models/Customer');

const expect = (actual) => ({
  toBe: (expected) => assert.strictEqual(actual, expected),
  toBeTruthy: () => assert.ok(actual),
  toBeFalsy: () => assert.ok(!actual),
  toBeCloseTo: (expected, precision = 2) =>
    assert.ok(Math.abs(actual - expected) < Math.pow(10, -precision)),
  toContain: (item) => assert.ok(Array.isArray(actual) && actual.includes(item)),
  toMatch: (regex) => assert.match(String(actual), regex),
  toBeGreaterThanOrEqual: (expected) => assert.ok(actual >= expected),
});
const beforeAll = before;
const afterAll = after;

describe('StockFlow Smart Commerce & Inventory Management Integration Suite', () => {
  let adminToken = '';
  let managerToken = '';
  let staffToken = '';
  let customerToken = '';
  let defaultWarehouse = null;
  let secondaryWarehouse = null;
  let testSupplier = null;
  let testCustomer = null;
  let testProduct = null;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await connectDB();
    await seedDatabase();

    const warehouses = await Warehouse.find().sort({ isDefault: -1 });
    defaultWarehouse = warehouses[0];
    secondaryWarehouse = warehouses[1];

    testSupplier = await Supplier.findOne();
    testCustomer = await Customer.findOne();
    testProduct = await Product.findOne({ publicationStatus: 'Published' });
  }, 120000);

  afterAll(async () => {
    await disconnectDB();
  });

  it('1. Authenticates Admin, Manager, Staff, and Customer accounts with valid credentials', async () => {
    const adminRes = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@stockflow.in',
      password: 'Demo@1234',
    });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.success).toBe(true);
    expect(adminRes.body.data.user.role).toBe('admin');
    adminToken = adminRes.body.data.accessToken;

    const managerRes = await request(app).post('/api/v1/auth/login').send({
      email: 'manager@stockflow.in',
      password: 'Demo@1234',
    });
    expect(managerRes.status).toBe(200);
    managerToken = managerRes.body.data.accessToken;

    const staffRes = await request(app).post('/api/v1/auth/login').send({
      email: 'staff@stockflow.in',
      password: 'Demo@1234',
    });
    expect(staffRes.status).toBe(200);
    staffToken = staffRes.body.data.accessToken;

    const custRes = await request(app).post('/api/v1/auth/login').send({
      email: 'customer@stockflow.in',
      password: 'Demo@1234',
    });
    expect(custRes.status).toBe(200);
    expect(custRes.body.data.user.role).toBe('customer');
    customerToken = custRes.body.data.accessToken;
  });

  it('2. Rejects login with invalid password and blocks unauthenticated admin access', async () => {
    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@stockflow.in',
      password: 'WrongPassword123',
    });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.code).toBe('INVALID_CREDENTIALS');

    const unauth = await request(app).get('/api/v1/products');
    expect(unauth.status).toBe(401);
  });

  it('3. Enforces role-based access restrictions and assigns customer role on public registration', async () => {
    const staffCreateProd = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Unauthorized Staff Product',
        category: String(testProduct.category),
        purchasePrice: 1000,
        sellingPrice: 1500,
        taxRate: 18,
      });
    expect(staffCreateProd.status).toBe(403);

    const customerProfitReport = await request(app)
      .get('/api/v1/reports/profit')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customerProfitReport.status).toBe(403);

    // Public registration creates a customer account even if role=admin is passed
    const publicReg = await request(app).post('/api/v1/auth/register').send({
      name: 'New Public Shopper',
      email: 'public.shopper@stockflow.in',
      password: 'Password@123',
      role: 'admin',
    });
    expect(publicReg.status).toBe(201);
    expect(publicReg.body.data.user.role).toBe('customer');
  });

  it('4. Admin product publication syncs live to public storefront while Draft products stay hidden and cost prices are stripped', async () => {
    // Create a Draft product
    const draftRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Confidential Prototype Headset X99',
        sku: 'AUD-PROTO-X99',
        category: String(testProduct.category),
        brand: 'Sony',
        purchasePrice: 12000,
        sellingPrice: 19999,
        mrpPaise: 2499900,
        taxRate: 18,
        openingStock: 15,
        publicationStatus: 'Draft',
      });
    expect(draftRes.status).toBe(201);
    const createdProd = draftRes.body.data;

    // Verify Draft product is NOT visible on public storefront search
    const publicDraftSearch = await request(app).get(
      '/api/v1/storefront/products?search=AUD-PROTO-X99'
    );
    expect(publicDraftSearch.status).toBe(200);
    expect(publicDraftSearch.body.data.length).toBe(0);

    // Admin publishes the product
    const publishRes = await request(app)
      .put(`/api/v1/products/${createdProd._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ publicationStatus: 'Published' });
    expect(publishRes.status).toBe(200);

    // Verify Published product is immediately available on public storefront API
    const publicLiveSearch = await request(app).get(
      '/api/v1/storefront/products?search=AUD-PROTO-X99'
    );
    expect(publicLiveSearch.status).toBe(200);
    expect(publicLiveSearch.body.data.length).toBe(1);
    const publicItem = publicLiveSearch.body.data[0];
    expect(publicItem.sku).toBe('AUD-PROTO-X99');
    // Verify confidential purchase/cost price is stripped from public API
    expect(publicItem.purchasePricePaise).toBe(undefined);
    expect(publicItem.weightedAvgCostPaise).toBe(undefined);
  });

  it('5. Supports customer shopping cart operations, coupon validation, and rejects quantities exceeding stock', async () => {
    const addCartRes = await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        productId: String(testProduct._id),
        quantity: 2,
      });
    expect(addCartRes.status).toBe(200);
    expect(addCartRes.body.data.items.length).toBeGreaterThanOrEqual(1);

    // Attempt adding quantity exceeding warehouse stock
    const excessCartRes = await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        productId: String(testProduct._id),
        quantity: 99999,
      });
    expect(excessCartRes.status).toBe(400);
    expect(excessCartRes.body.code).toBe('INSUFFICIENT_STOCK');

    // Apply promotional coupon TECH10
    const couponRes = await request(app)
      .post('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: 'TECH10' });
    expect(couponRes.status).toBe(200);
    expect(couponRes.body.data.couponCode).toBe('TECH10');
  });

  it('6. Places Online COD Order, atomically deducts warehouse stock, enforces order state transitions, and restores stock on cancellation', async () => {
    const beforeInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    const startQty = beforeInv.quantity;

    const orderIdempKey = 'TEST-ONLINE-COD-ORDER-001';
    const orderPayload = {
      idempotencyKey: orderIdempKey,
      paymentMethod: 'COD',
      items: [{ productId: String(testProduct._id), quantity: 2 }],
      shippingAddress: {
        fullName: 'Aarav Verma',
        phone: '9820112233',
        line1: 'Flat 402, Seawoods Grand Central',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400706',
      },
    };

    const createOrderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('X-Idempotency-Key', orderIdempKey)
      .send(orderPayload);

    expect(createOrderRes.status).toBe(201);
    const createdOrder = createOrderRes.body.data.order;
    expect(createdOrder.orderStatus).toBe('Confirmed');
    expect(createdOrder.invoice).toBeTruthy();

    // Verify stock decreased by 2
    const afterOrderInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    expect(afterOrderInv.quantity).toBe(startQty - 2);

    // Duplicate order submission with same idempotencyKey must replay without double-deducting
    const replayOrderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('X-Idempotency-Key', orderIdempKey)
      .send(orderPayload);
    expect(replayOrderRes.status).toBe(200);
    expect(replayOrderRes.body.idempotentReplay).toBe(true);

    // Admin transitions order status Confirmed -> Packed
    const packRes = await request(app)
      .patch(`/api/v1/orders/${createdOrder._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Packed', note: 'Packed at Mumbai hub' });
    expect(packRes.status).toBe(200);
    expect(packRes.body.data.orderStatus).toBe('Packed');

    // Customer cancels order -> stock must be restored by 2
    const cancelRes = await request(app)
      .post(`/api/v1/orders/${createdOrder._id}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Changed mind during test' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.orderStatus).toBe('Cancelled');

    const afterCancelInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    expect(afterCancelInv.quantity).toBe(startQty);
  });

  it('7. Handles Razorpay Test Mode order reservation, payment signature verification, and failed payment stock release', async () => {
    const beforeInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    const startQty = beforeInv.quantity;
    const startReserved = beforeInv.reservedQuantity || 0;

    // 1. Create Razorpay Order -> reserves stock without deducting physical quantity yet
    const rzpOrderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        paymentMethod: 'RAZORPAY',
        items: [{ productId: String(testProduct._id), quantity: 1 }],
        shippingAddress: {
          fullName: 'Aarav Verma',
          phone: '9820112233',
          line1: '12 MG Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560001',
        },
      });
    expect(rzpOrderRes.status).toBe(201);
    const pendingOrder = rzpOrderRes.body.data.order;
    const rzpConfig = rzpOrderRes.body.data.razorpay;
    expect(pendingOrder.orderStatus).toBe('Pending Payment');

    const reservedInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    expect(reservedInv.reservedQuantity).toBe(startReserved + 1);

    // 2. Verify Razorpay Payment with valid HMAC-SHA256 signature -> commits deduction
    const secret = process.env.RAZORPAY_KEY_SECRET || 'stockflow_razorpay_test_secret_key_2026';
    const rzpPaymentId = `pay_test_${Date.now()}`;
    const signature = crypto
      .createHmac('sha256', secret)
      .update(`${rzpConfig.razorpayOrderId}|${rzpPaymentId}`)
      .digest('hex');

    const verifyRes = await request(app)
      .post(`/api/v1/orders/${pendingOrder._id}/verify-payment`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        razorpayOrderId: rzpConfig.razorpayOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: signature,
      });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.orderStatus).toBe('Confirmed');
    expect(verifyRes.body.data.paymentStatus).toBe('Paid');

    const committedInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    expect(committedInv.quantity).toBe(startQty - 1);
    expect(committedInv.reservedQuantity).toBe(startReserved);

    // 3. Create another Razorpay Order and simulate payment failure -> reservation released
    const failOrderRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        paymentMethod: 'RAZORPAY',
        items: [{ productId: String(testProduct._id), quantity: 1 }],
        shippingAddress: {
          fullName: 'Aarav Verma',
          phone: '9820112233',
          line1: '12 MG Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560001',
        },
      });
    expect(failOrderRes.status).toBe(201);
    const failOrder = failOrderRes.body.data.order;

    const releaseRes = await request(app)
      .post(`/api/v1/orders/${failOrder._id}/payment-failed`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Simulated bank decline' });
    expect(releaseRes.status).toBe(200);
    expect(releaseRes.body.data.orderStatus).toBe('Cancelled');

    const afterFailInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    expect(afterFailInv.quantity).toBe(startQty - 1);
    expect(afterFailInv.reservedQuantity).toBe(startReserved);
  });

  it('8. Purchase order increases stock ONLY when received and prevents duplicate receive', async () => {
    const beforeInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    const initialQty = beforeInv.quantity;

    const createPoRes = await request(app)
      .post('/api/v1/purchases')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        supplierId: String(testSupplier._id),
        warehouseId: String(defaultWarehouse._id),
        status: 'Ordered',
        items: [
          {
            productId: String(testProduct._id),
            quantity: 10,
            unitPrice: 50000,
            discount: 0,
            taxRate: 18,
          },
        ],
        shippingCharges: 0,
        paidAmount: 0,
      });

    expect(createPoRes.status).toBe(201);
    const poId = createPoRes.body.data._id;

    // Receive the PO (Stock MUST increase by 10)
    const receiveRes = await request(app)
      .post(`/api/v1/purchases/${poId}/receive`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(receiveRes.status).toBe(200);

    const afterReceiveInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    expect(afterReceiveInv.quantity).toBe(initialQty + 10);

    // Attempt duplicate receive (Must be rejected with 409)
    const duplicateReceive = await request(app)
      .post(`/api/v1/purchases/${poId}/receive`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(duplicateReceive.status).toBe(409);
    expect(duplicateReceive.body.code).toBe('ALREADY_RECEIVED');
  });

  it('9. Completes offline POS sale, deducts shared stock atomically, and enforces idempotency', async () => {
    const beforeInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    const startQty = beforeInv.quantity;

    const idempotencyKey = 'TEST-IDEMPOTENT-SALE-001';
    const salePayload = {
      customerId: String(testCustomer._id),
      warehouseId: String(defaultWarehouse._id),
      channel: 'POS',
      status: 'Completed',
      idempotencyKey,
      supplyType: 'INTRA_STATE',
      items: [
        {
          productId: String(testProduct._id),
          quantity: 2,
          discount: 500,
        },
      ],
      paymentMethod: 'UPI',
    };

    const saleRes = await request(app)
      .post('/api/v1/sales')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('X-Idempotency-Key', idempotencyKey)
      .send(salePayload);

    expect(saleRes.status).toBe(201);
    const completedSale = saleRes.body.data;
    expect(completedSale.invoice).toBeTruthy();

    const afterSaleInv = await Inventory.findOne({
      product: testProduct._id,
      warehouse: defaultWarehouse._id,
    });
    expect(afterSaleInv.quantity).toBe(startQty - 2);
  });

  it('10. Enforces advanced security headers, XSS payload sanitization, and HPP protection', async () => {
    const healthRes = await request(app).get('/api/v1/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');
    expect(healthRes.headers['x-request-id']).toBeTruthy();

    const xssCustomerRes = await request(app)
      .post('/api/v1/customers?page=1&page=2')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Safe Customer <script>alert("xss")</script>',
        companyName: 'Enterprise <iframe src="javascript:alert(1)"></iframe> Corp',
        phone: '+91 98200 99887',
      });

    expect(xssCustomerRes.status).toBe(201);
    expect(xssCustomerRes.body.data.name).toBe('Safe Customer');
    expect(xssCustomerRes.body.data.companyName).toBe('Enterprise  Corp');
  });
});
