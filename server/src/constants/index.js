const ROLES = {
  ADMIN: 'admin',
  MANAGER: 'manager',
  STAFF: 'staff',
  CUSTOMER: 'customer',
};

const ROLE_HIERARCHY = {
  admin: 4,
  manager: 3,
  staff: 2,
  customer: 1,
};

const MOVEMENT_TYPES = {
  OPENING: 'OPENING',
  PURCHASE_RECEIVE: 'PURCHASE_RECEIVE',
  SALE_DEDUCT: 'SALE_DEDUCT',
  ORDER_RESERVE: 'ORDER_RESERVE',
  ORDER_DEDUCT: 'ORDER_DEDUCT',
  ORDER_RESTORE: 'ORDER_RESTORE',
  ADJUSTMENT_IN: 'ADJUSTMENT_IN',
  ADJUSTMENT_OUT: 'ADJUSTMENT_OUT',
  DAMAGE: 'DAMAGE',
  PURCHASE_RETURN: 'PURCHASE_RETURN',
  SALES_RETURN: 'SALES_RETURN',
  TRANSFER_OUT: 'TRANSFER_OUT',
  TRANSFER_IN: 'TRANSFER_IN',
};

const ORDER_STATUS = {
  PENDING_PAYMENT: 'Pending Payment',
  CONFIRMED: 'Confirmed',
  PROCESSING: 'Processing',
  PACKED: 'Packed',
  SHIPPED: 'Shipped',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  RETURN_REQUESTED: 'Return Requested',
  RETURNED: 'Returned',
};

const ORDER_PAYMENT_STATUS = {
  PENDING: 'Pending',
  PAID: 'Paid',
  FAILED: 'Failed',
  REFUNDED: 'Refunded',
  PARTIALLY_REFUNDED: 'Partially Refunded',
};

// Valid order status state machine transitions
const VALID_ORDER_TRANSITIONS = {
  'Pending Payment': ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Packed', 'Shipped', 'Cancelled'],
  Processing: ['Packed', 'Shipped', 'Cancelled'],
  Packed: ['Shipped', 'Out for Delivery', 'Cancelled'],
  Shipped: ['Out for Delivery', 'Delivered'],
  'Out for Delivery': ['Delivered'],
  Delivered: ['Return Requested', 'Returned'],
  'Return Requested': ['Returned', 'Delivered'],
  Returned: [],
  Cancelled: [],
};

const PURCHASE_STATUS = {
  DRAFT: 'Draft',
  ORDERED: 'Ordered',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
  RETURNED: 'Returned',
};

const SALE_STATUS = {
  DRAFT: 'Draft',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  RETURNED: 'Returned',
  PARTIALLY_RETURNED: 'Partially Returned',
};

const PAYMENT_STATUS = {
  UNPAID: 'Unpaid',
  PARTIALLY_PAID: 'Partially Paid',
  PAID: 'Paid',
};

const PAYMENT_METHODS = ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CREDIT', 'CHEQUE', 'COD', 'RAZORPAY'];

const UNITS = ['pcs', 'kg', 'box', 'ltr', 'mtr', 'set', 'pack'];

const GST_RATES = [0, 5, 12, 18, 28];

const INDIAN_STATES = [
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '07', name: 'Delhi' },
  { code: '24', name: 'Gujarat' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '36', name: 'Telangana' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '19', name: 'West Bengal' },
  { code: '06', name: 'Haryana' },
  { code: '08', name: 'Rajasthan' },
];

module.exports = {
  ROLES,
  ROLE_HIERARCHY,
  MOVEMENT_TYPES,
  ORDER_STATUS,
  ORDER_PAYMENT_STATUS,
  VALID_ORDER_TRANSITIONS,
  PURCHASE_STATUS,
  SALE_STATUS,
  PAYMENT_STATUS,
  PAYMENT_METHODS,
  UNITS,
  GST_RATES,
  INDIAN_STATES,
};
