import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ScanBarcode,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  UserPlus,
  CheckCircle2,
  FileText,
  Save,
  Loader2,
  Sparkles,
  Building2,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import {
  addToCart,
  updateCartQuantity,
  updateCartDiscount,
  removeFromCart,
  setPosCustomer,
  setPosPaymentMethod,
  setPosAdditionalCharges,
  setPosSupplyType,
  clearCart,
  setSelectedWarehouseId,
} from '../../store';
import { SearchInput, StatusBadge, ModalDialog } from '../../components/common';
import { formatCurrency } from '../../utils/formatters';

export default function PosBillingPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const barcodeRef = useRef(null);

  const { selectedWarehouseId } = useSelector((state) => state.ui);
  const { items, selectedCustomerId, paymentMethod, additionalCharges, supplyType } = useSelector(
    (state) => state.pos
  );

  const [search, setSearch] = useState('');
  const [barcodeText, setBarcodeText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [completedSaleModal, setCompletedSaleModal] = useState(null);

  // Quick Add Customer Modal
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);
  const [quickCustForm, setQuickCustForm] = useState({ name: '', phone: '', companyName: '', gstin: '' });

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => {
      const res = await api.get('/warehouses');
      return res.data.data || [];
    },
  });

  const activeWarehouseId = selectedWarehouseId || warehouses.find((w) => w.isDefault)?._id || warehouses[0]?._id || '';

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await api.get('/categories');
      return res.data.data || [];
    },
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-pos'],
    queryFn: async () => {
      const res = await api.get('/customers?limit=100');
      return res.data.data || [];
    },
  });

  const { data: productsRes, isLoading: productsLoading } = useQuery({
    queryKey: ['pos-products', search, selectedCategory, activeWarehouseId],
    queryFn: async () => {
      const params = new URLSearchParams({
        limit: '60',
        search,
        category: selectedCategory,
      });
      if (activeWarehouseId) params.set('warehouseId', activeWarehouseId);
      const res = await api.get(`/products?${params.toString()}`);
      return res.data.data || [];
    },
    enabled: Boolean(activeWarehouseId),
  });

  const products = productsRes || [];

  // Barcode scan handler
  const handleBarcodeSubmit = (e) => {
    e.preventDefault();
    const code = barcodeText.trim();
    if (!code) return;

    const match = products.find(
      (p) => p.barcode?.toLowerCase() === code.toLowerCase() || p.sku?.toLowerCase() === code.toLowerCase()
    );

    if (match) {
      if (match.totalStock <= 0) {
        toast.error(`${match.name} is out of stock in the selected warehouse.`);
      } else {
        dispatch(addToCart({ ...match, availableStock: match.totalStock }));
        toast.success(`Added ${match.name} to cart`);
      }
      setBarcodeText('');
    } else {
      toast.warning(`No product found matching barcode/SKU '${code}'`);
    }
  };

  // Financial calculations matching backend paise engine
  const cartSummary = items.reduce(
    (acc, item) => {
      const gross = item.sellingPrice * item.quantity;
      const disc = Math.min(item.discount || 0, gross);
      const taxable = gross - disc;
      const tax = (taxable * item.taxRate) / 100;
      const total = taxable + tax;

      acc.subtotal += gross;
      acc.discountTotal += disc;
      acc.taxableTotal += taxable;
      acc.taxTotal += tax;
      acc.grandTotal += total;
      return acc;
    },
    { subtotal: 0, discountTotal: 0, taxableTotal: 0, taxTotal: 0, grandTotal: 0 }
  );

  const finalGrandTotal = cartSummary.grandTotal + (Number(additionalCharges) || 0);
  const cgstAmount = supplyType === 'INTRA_STATE' ? cartSummary.taxTotal / 2 : 0;
  const sgstAmount = supplyType === 'INTRA_STATE' ? cartSummary.taxTotal / 2 : 0;
  const igstAmount = supplyType === 'INTER_STATE' ? cartSummary.taxTotal : 0;

  const completeSaleMutation = useMutation({
    mutationFn: async ({ isDraft = false }) => {
      if (!activeWarehouseId) {
        throw new Error('Please select a billing warehouse.');
      }
      if (items.length === 0) {
        throw new Error('Cart is empty. Add products before completing sale.');
      }

      const idempotencyKey = `POS-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

      const paidAmountVal =
        paidAmountInput !== ''
          ? Number(paidAmountInput)
          : paymentMethod === 'CREDIT'
          ? 0
          : Number(finalGrandTotal.toFixed(2));

      const payload = {
        customerId: selectedCustomerId || null,
        warehouseId: activeWarehouseId,
        channel: 'POS',
        status: isDraft ? 'Draft' : 'Completed',
        idempotencyKey,
        supplyType,
        items: items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          discount: i.discount || 0,
        })),
        additionalCharges: Number(additionalCharges) || 0,
        paymentMethod,
        paidAmount: paidAmountVal,
        paymentReference,
      };

      const res = await api.post('/sales', payload, {
        headers: { 'X-Idempotency-Key': idempotencyKey },
      });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['pos-products'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] });

      dispatch(clearCart());
      setPaidAmountInput('');
      setPaymentReference('');

      if (data.data.status === 'Completed') {
        setCompletedSaleModal(data.data);
        toast.success(`Sale ${data.data.saleNumber} completed!`);
      } else {
        toast.success(`Sale draft ${data.data.saleNumber} saved!`);
        navigate('/sales');
      }
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || err.message || 'Failed to complete sale');
    },
  });

  const createQuickCustomerMutation = useMutation({
    mutationFn: (payload) => api.post('/customers', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['customers-pos'] });
      dispatch(setPosCustomer(res.data.data._id));
      toast.success(`Customer ${res.data.data.name} created and selected`);
      setQuickCustomerOpen(false);
      setQuickCustForm({ name: '', phone: '', companyName: '', gstin: '' });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to create customer'),
  });

  return (
    <div className="space-y-4">
      {/* Top POS Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-indigo-600 text-white">
            <ScanBarcode className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
              Point of Sale (POS) Billing Terminal
            </h1>
            <p className="text-xs text-slate-500">
              Authoritative pricing • Atomic stock deduction • Automatic GST Invoice & Stock Movement ledger
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
            <Building2 className="w-4 h-4 text-indigo-600" />
            <span className="text-slate-500 font-medium">Dispatch Warehouse:</span>
            <select
              value={activeWarehouseId}
              onChange={(e) => dispatch(setSelectedWarehouseId(e.target.value))}
              className="font-bold text-slate-900 dark:text-white bg-transparent focus:outline-none"
            >
              {warehouses.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Split View: Left Catalog (7 Cols) + Right Shopping Cart (5 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT SIDE: Search, Barcode Scanner, Categories, Product Grid */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search product by name, SKU, or brand..."
                />
              </div>
              <form onSubmit={handleBarcodeSubmit} className="sm:col-span-5 relative">
                <ScanBarcode className="w-4 h-4 text-indigo-600 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={barcodeRef}
                  type="text"
                  value={barcodeText}
                  onChange={(e) => setBarcodeText(e.target.value)}
                  placeholder="Scan barcode + Enter..."
                  className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </form>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedCategory === ''
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat._id}
                  type="button"
                  onClick={() => setSelectedCategory(cat._id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    selectedCategory === cat._id
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Product Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[68vh] overflow-y-auto pr-1">
            {productsLoading ? (
              <div className="col-span-full py-12 text-center text-xs text-slate-400">
                Loading warehouse catalog...
              </div>
            ) : products.length === 0 ? (
              <div className="col-span-full py-12 text-center text-xs text-slate-400 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                No products match your search filter.
              </div>
            ) : (
              products.map((prod) => {
                const outOfStock = prod.totalStock <= 0;
                const inCart = items.find((i) => i.productId === prod._id);

                return (
                  <button
                    key={prod._id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => dispatch(addToCart({ ...prod, availableStock: prod.totalStock }))}
                    className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between relative ${
                      outOfStock
                        ? 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-55 cursor-not-allowed'
                        : inCart
                        ? 'bg-indigo-50/40 dark:bg-indigo-950/30 border-indigo-500 shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-indigo-400 hover:shadow-sm'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {prod.sku}
                        </span>
                        <span
                          className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full ${
                            outOfStock
                              ? 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-300'
                              : prod.totalStock <= prod.reorderLevel
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          }`}
                        >
                          {outOfStock ? 'Out of Stock' : `${prod.totalStock} ${prod.unit}`}
                        </span>
                      </div>

                      <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                        {prod.name}
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {prod.brand} • GST {prod.taxRate}%
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <span className="font-mono font-extrabold text-sm text-indigo-600 dark:text-indigo-400">
                        {formatCurrency(prod.sellingPrice)}
                      </span>
                      {inCart ? (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold">
                          In Cart: {inCart.quantity}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-400">+ Add</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT SIDE: Shopping Cart, Customer, Taxes, Payment & Complete Sale */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
          {/* Customer Selection Header */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <ShoppingCart className="w-4 h-4 text-indigo-600" />
                Billing Cart ({items.reduce((a, b) => a + b.quantity, 0)} units)
              </span>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => dispatch(clearCart())}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Clear Cart
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedCustomerId}
                onChange={(e) => dispatch(setPosCustomer(e.target.value))}
                className="flex-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="">Walk-in Customer (Cash / Instant Retail)</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} {c.companyName ? `— ${c.companyName}` : ''} ({c.phone})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setQuickCustomerOpen(true)}
                className="p-2 rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300 hover:bg-indigo-100"
                title="Quick Add Customer"
              >
                <UserPlus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-500 font-medium">GST Supply Mode:</span>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => dispatch(setPosSupplyType('INTRA_STATE'))}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                    supplyType === 'INTRA_STATE' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                  }`}
                >
                  Intra-State (CGST+SGST)
                </button>
                <button
                  type="button"
                  onClick={() => dispatch(setPosSupplyType('INTER_STATE'))}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                    supplyType === 'INTER_STATE' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                  }`}
                >
                  Inter-State (IGST)
                </button>
              </div>
            </div>
          </div>

          {/* Cart Items List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
            {items.length === 0 ? (
              <div className="py-12 px-6 text-center text-xs text-slate-400">
                Click any product card on the left or scan a barcode to add items to the bill.
              </div>
            ) : (
              items.map((item) => {
                const lineGross = item.sellingPrice * item.quantity;
                const lineTaxable = Math.max(0, lineGross - (item.discount || 0));
                const lineTax = (lineTaxable * item.taxRate) / 100;
                const lineTotal = lineTaxable + lineTax;

                return (
                  <div key={item.productId} className="p-3.5 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{item.name}</p>
                        <p className="text-[11px] font-mono text-slate-400">
                          {item.sku} • {formatCurrency(item.sellingPrice)} × {item.quantity} (GST {item.taxRate}%)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => dispatch(removeFromCart(item.productId))}
                        className="text-slate-400 hover:text-rose-500 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      {/* Quantity Controls */}
                      <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() =>
                            dispatch(updateCartQuantity({ productId: item.productId, quantity: item.quantity - 1 }))
                          }
                          className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-3 font-mono font-bold text-slate-900 dark:text-white">{item.quantity}</span>
                        <button
                          type="button"
                          disabled={item.quantity >= item.maxStock}
                          onClick={() =>
                            dispatch(updateCartQuantity({ productId: item.productId, quantity: item.quantity + 1 }))
                          }
                          className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      {/* Item Discount Input */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-400">Disc ₹:</span>
                        <input
                          type="number"
                          min="0"
                          value={item.discount || ''}
                          onChange={(e) =>
                            dispatch(updateCartDiscount({ productId: item.productId, discount: e.target.value }))
                          }
                          placeholder="0"
                          className="w-16 px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </div>

                      <div className="text-right font-mono font-bold text-slate-900 dark:text-white">
                        {formatCurrency(lineTotal)}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Financial Totals & Payment Section */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 space-y-3 text-xs">
            <div className="space-y-1.5">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal (Gross):</span>
                <span className="font-mono">{formatCurrency(cartSummary.subtotal)}</span>
              </div>
              {cartSummary.discountTotal > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Item Discounts:</span>
                  <span className="font-mono">- {formatCurrency(cartSummary.discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Taxable Value:</span>
                <span className="font-mono">{formatCurrency(cartSummary.taxableTotal)}</span>
              </div>
              {supplyType === 'INTRA_STATE' ? (
                <>
                  <div className="flex justify-between text-slate-500">
                    <span>CGST:</span>
                    <span className="font-mono">{formatCurrency(cgstAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>SGST:</span>
                    <span className="font-mono">{formatCurrency(sgstAmount)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-slate-500">
                  <span>IGST:</span>
                  <span className="font-mono">{formatCurrency(igstAmount)}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-600 dark:text-slate-400">Additional Charges (Packing/Freight ₹):</span>
                <input
                  type="number"
                  min="0"
                  value={additionalCharges || ''}
                  onChange={(e) => dispatch(setPosAdditionalCharges(e.target.value))}
                  placeholder="0"
                  className="w-24 px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-base font-extrabold text-slate-900 dark:text-white">
                <span>Grand Total:</span>
                <span className="font-mono text-indigo-600 dark:text-indigo-400">
                  {formatCurrency(finalGrandTotal)}
                </span>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Payment Method</label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {[
                  { key: 'UPI', label: 'UPI' },
                  { key: 'CASH', label: 'CASH' },
                  { key: 'CARD', label: 'CARD' },
                  { key: 'BANK_TRANSFER', label: 'NEFT / BANK' },
                  { key: 'CREDIT', label: 'CREDIT' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => dispatch(setPosPaymentMethod(m.key))}
                    className={`py-1.5 px-1.5 rounded-lg font-bold text-[10px] border transition-all whitespace-nowrap ${
                      paymentMethod === m.key
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Partial Payment / Reference Input */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Amount Received (Leave blank for full)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={paidAmountInput}
                  onChange={(e) => setPaidAmountInput(e.target.value)}
                  placeholder={paymentMethod === 'CREDIT' ? '0.00 (Credit Sale)' : finalGrandTotal.toFixed(2)}
                  className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Txn / UPI Reference #
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g. UPI-41298812"
                  className="w-full px-3 py-1.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            {/* Action Buttons: Save Draft & Complete Sale */}
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-12 gap-2">
              <button
                type="button"
                disabled={items.length === 0 || completeSaleMutation.isPending}
                onClick={() => completeSaleMutation.mutate({ isDraft: true })}
                className="sm:col-span-4 py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 disabled:opacity-40"
              >
                <Save className="w-4 h-4" />
                Save Draft
              </button>
              <button
                type="button"
                disabled={items.length === 0 || completeSaleMutation.isPending}
                onClick={() => completeSaleMutation.mutate({ isDraft: false })}
                className="sm:col-span-8 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 disabled:opacity-40 transition-all"
              >
                {completeSaleMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Complete Sale & Issue Invoice
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Sale Completed Confirmation & Invoice Print Modal */}
      <ModalDialog
        isOpen={Boolean(completedSaleModal)}
        onClose={() => setCompletedSaleModal(null)}
        title="Sale Completed & Tax Invoice Generated"
        maxWidth="max-w-md"
      >
        {completedSaleModal && (
          <div className="space-y-4 text-xs text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Sale Reference: {completedSaleModal.saleNumber}
              </p>
              <p className="text-slate-500 mt-0.5">
                Invoice Number:{' '}
                <span className="font-mono font-bold text-indigo-600">
                  {completedSaleModal.invoice?.invoiceNumber}
                </span>
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-1.5 text-left">
              <div className="flex justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-semibold">{completedSaleModal.customerSnapshot?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Grand Total:</span>
                <span className="font-mono font-bold text-sm">{formatCurrency(completedSaleModal.grandTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid:</span>
                <span className="font-mono text-emerald-600 font-semibold">
                  {formatCurrency(completedSaleModal.paidAmount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Status:</span>
                <StatusBadge status={completedSaleModal.paymentStatus} />
              </div>
            </div>

            <div className="flex items-center justify-center gap-2.5 pt-2">
              {completedSaleModal.invoice?._id && (
                <button
                  type="button"
                  onClick={() => navigate(`/invoices/${completedSaleModal.invoice._id}`)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
                >
                  <FileText className="w-4 h-4" />
                  View / Download PDF Invoice
                </button>
              )}
              <button
                type="button"
                onClick={() => setCompletedSaleModal(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
              >
                New POS Bill
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Quick Create Customer Modal */}
      <ModalDialog
        isOpen={quickCustomerOpen}
        onClose={() => setQuickCustomerOpen(false)}
        title="Quick Register Customer"
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createQuickCustomerMutation.mutate(quickCustForm);
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">Customer Name *</label>
            <input
              type="text"
              required
              value={quickCustForm.name}
              onChange={(e) => setQuickCustForm({ ...quickCustForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Phone Number *</label>
            <input
              type="text"
              required
              value={quickCustForm.phone}
              onChange={(e) => setQuickCustForm({ ...quickCustForm, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Company Name</label>
            <input
              type="text"
              value={quickCustForm.companyName}
              onChange={(e) => setQuickCustForm({ ...quickCustForm, companyName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">GSTIN (Optional)</label>
            <input
              type="text"
              value={quickCustForm.gstin}
              onChange={(e) => setQuickCustForm({ ...quickCustForm, gstin: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="pt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setQuickCustomerOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createQuickCustomerMutation.isPending}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              Save & Select
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
