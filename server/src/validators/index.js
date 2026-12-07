const { z } = require('zod');
const ApiError = require('../utils/ApiError');

const validate = (schema, source = 'body') => (req, res, next) => {
  try {
    const parsed = schema.parse(req[source]);
    req[source] = parsed;
    next();
  } catch (err) {
    next(err);
  }
};

const loginSchema = z.object({
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const registerSchema = z.object({
  name: z.string().min(2, 'Full name is required').max(100),
  email: z.string().email('Valid email address is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  phone: z.string().optional().default(''),
  department: z.string().optional().default('Operations'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});

const forgotPasswordSchema = z.object({
  email: z.string().email('Valid email address is required'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Reset token is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});

const productSchema = z.object({
  name: z.string().min(2, 'Product name is required').max(180),
  slug: z.string().optional(),
  shortDescription: z.string().optional().default(''),
  description: z.string().optional().default(''),
  sku: z.string().optional().default(''),
  barcode: z.string().optional().default(''),
  category: z.string().min(1, 'Category is required'),
  subcategory: z.string().optional().default(''),
  brand: z.string().optional().default('Generic'),
  imageUrl: z.string().optional().default(''),
  thumbnailUrl: z.string().optional().default(''),
  images: z.array(z.string()).optional().default([]),
  highlights: z.array(z.string()).optional().default([]),
  specifications: z
    .array(
      z.object({
        key: z.string(),
        value: z.string(),
      })
    )
    .optional()
    .default([]),
  colorOptions: z.array(z.string()).optional().default([]),
  storageOptions: z.array(z.string()).optional().default([]),
  unit: z.enum(['pcs', 'kg', 'box', 'ltr', 'mtr', 'set', 'pack']).optional().default('pcs'),
  hsnCode: z.string().optional().default('8471'),
  purchasePrice: z.coerce.number().min(0, 'Purchase price must be >= 0').optional(),
  sellingPrice: z.coerce.number().min(0, 'Selling price must be >= 0'),
  mrp: z.coerce.number().min(0).optional(),
  originalPrice: z.coerce.number().min(0).optional(),
  taxRate: z.coerce
    .number()
    .optional()
    .default(18)
    .refine((v) => [0, 5, 12, 18, 28].includes(v), {
      message: 'Tax rate must be 0, 5, 12, 18, or 28%',
    }),
  reorderLevel: z.coerce.number().int().min(0).optional().default(10),
  openingStock: z.coerce.number().int().min(0).optional().default(0),
  stockQuantity: z.coerce.number().int().min(0).optional(),
  warrantyInfo: z.string().optional(),
  returnPolicy: z.string().optional(),
  tags: z.array(z.string()).optional().default([]),
  isFeatured: z.boolean().optional().default(false),
  isTrending: z.boolean().optional().default(false),
  isBestDeal: z.boolean().optional().default(false),
  publicationStatus: z.enum(['Draft', 'Published', 'Archived']).optional().default('Published'),
  seoTitle: z.string().optional().default(''),
  seoDescription: z.string().optional().default(''),
  warehouseId: z.string().optional(),
  status: z.enum(['active', 'inactive', 'archived']).optional().default('active'),
});

const categorySchema = z.object({
  name: z.string().min(2, 'Category name is required').max(80),
  code: z.string().optional(),
  description: z.string().optional().default(''),
  icon: z.string().optional().default('Package'),
  color: z.string().optional().default('#4F46E5'),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});

const inventoryAdjustmentSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  warehouseId: z.string().min(1, 'Warehouse is required'),
  adjustmentType: z.enum(['ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'DAMAGE']),
  quantity: z.coerce.number().int().min(1, 'Adjustment quantity must be at least 1'),
  reason: z.string().min(3, 'Reason for stock adjustment is required'),
});

const purchaseCreateSchema = z.object({
  supplierId: z.string().min(1, 'Supplier is required'),
  warehouseId: z.string().min(1, 'Warehouse is required'),
  status: z.enum(['Draft', 'Ordered', 'Received']).optional().default('Ordered'),
  items: z
    .array(
      z.object({
        productId: z.string().min(1, 'Product is required'),
        quantity: z.coerce.number().int().min(1, 'Quantity must be >= 1'),
        unitPrice: z.coerce.number().min(0, 'Unit price must be >= 0'),
        discount: z.coerce.number().min(0).optional().default(0),
        taxRate: z.coerce.number().optional(),
      })
    )
    .min(1, 'At least one product item is required'),
  shippingCharges: z.coerce.number().min(0).optional().default(0),
  paidAmount: z.coerce.number().min(0).optional().default(0),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CREDIT', 'CHEQUE']).optional().default('BANK_TRANSFER'),
  supplierInvoiceNumber: z.string().optional().default(''),
  expectedDeliveryDate: z.string().optional().nullable(),
  notes: z.string().optional().default(''),
});

const saleCreateSchema = z.object({
  customerId: z.string().optional().nullable(),
  warehouseId: z.string().min(1, 'Warehouse is required'),
  channel: z.enum(['POS', 'B2B_ORDER']).optional().default('POS'),
  status: z.enum(['Draft', 'Completed']).optional().default('Completed'),
  idempotencyKey: z.string().optional(),
  supplyType: z.enum(['INTRA_STATE', 'INTER_STATE']).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1, 'Product ID is required'),
        quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
        discount: z.coerce.number().min(0).optional().default(0),
      })
    )
    .min(1, 'Cart must contain at least one item'),
  additionalCharges: z.coerce.number().min(0).optional().default(0),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CREDIT']).optional().default('CASH'),
  paidAmount: z.coerce.number().min(0).optional(),
  paymentReference: z.string().optional().default(''),
  notes: z.string().optional().default(''),
});

const stockTransferSchema = z.object({
  sourceWarehouseId: z.string().min(1, 'Source warehouse is required'),
  destinationWarehouseId: z.string().min(1, 'Destination warehouse is required'),
  items: z
    .array(
      z.object({
        productId: z.string().min(1, 'Product is required'),
        quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1'),
      })
    )
    .min(1, 'Select at least one product to transfer'),
  reason: z.string().optional().default('Inter-warehouse stock transfer'),
  notes: z.string().optional().default(''),
});

const paymentCreateSchema = z.object({
  partyType: z.enum(['CUSTOMER', 'SUPPLIER']),
  customerId: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  referenceType: z.enum(['SALE', 'PURCHASE', 'ON_ACCOUNT']).optional().default('ON_ACCOUNT'),
  saleId: z.string().optional().nullable(),
  purchaseId: z.string().optional().nullable(),
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CHEQUE']).default('UPI'),
  referenceNumber: z.string().optional().default(''),
  paymentDate: z.string().optional(),
  notes: z.string().optional().default(''),
});

module.exports = {
  validate,
  loginSchema,
  registerSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  productSchema,
  categorySchema,
  inventoryAdjustmentSchema,
  purchaseCreateSchema,
  saleCreateSchema,
  stockTransferSchema,
  paymentCreateSchema,
};
