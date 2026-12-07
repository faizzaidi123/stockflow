import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, useParams, Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Download,
  Upload,
  Eye,
  Edit3,
  Archive,
  RotateCcw,
  ScanBarcode,
  Sparkles,
  ArrowLeft,
  Package,
  Boxes,
  History,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import {
  PageHeader,
  SearchInput,
  StatusBadge,
  ModalDialog,
  ConfirmDialog,
  Pagination,
  EmptyState,
  TableSkeleton,
} from '../../components/common';
import { formatCurrency, formatDate } from '../../utils/formatters';

export function ProductsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef(null);

  const { user } = useSelector((state) => state.auth);
  const { selectedWarehouseId } = useSelector((state) => state.ui);
  const canEdit = user?.role === 'admin' || user?.role === 'manager';

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStockStatus, setSelectedStockStatus] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);

  const initialForm = {
    name: '',
    description: '',
    sku: '',
    barcode: '',
    category: '',
    brand: 'Lenovo',
    unit: 'pcs',
    hsnCode: '8471',
    purchasePrice: '',
    sellingPrice: '',
    taxRate: 18,
    reorderLevel: 10,
    openingStock: 25,
    imageUrl: '',
  };
  const [formData, setFormData] = useState(initialForm);

  useEffect(() => {
    if (searchParams.get('action') === 'new' && canEdit) {
      setEditingProduct(null);
      setFormData(initialForm);
      setIsModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams);
    }
  }, [searchParams, canEdit, setSearchParams]);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await api.get('/categories');
      return res.data.data || [];
    },
  });

  const { data: productsRes, isLoading } = useQuery({
    queryKey: [
      'products',
      page,
      search,
      selectedCategory,
      selectedStockStatus,
      includeArchived,
      sortBy,
      sortOrder,
      selectedWarehouseId,
    ],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        search,
        category: selectedCategory,
        stockStatus: selectedStockStatus,
        includeArchived: String(includeArchived),
        sortBy,
        sortOrder,
      });
      if (selectedWarehouseId) params.set('warehouseId', selectedWarehouseId);
      const res = await api.get(`/products?${params.toString()}`);
      return res.data;
    },
  });

  const saveProductMutation = useMutation({
    mutationFn: async (payload) => {
      if (editingProduct) {
        return api.patch(`/products/${editingProduct._id}`, payload);
      }
      return api.post('/products', { ...payload, warehouseId: selectedWarehouseId || undefined });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] });
      toast.success(res.data.message || 'Product saved');
      setIsModalOpen(false);
      setEditingProduct(null);
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || 'Failed to save product');
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id) => api.delete(`/products/${id}`),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success(res.data.message);
      setArchiveTarget(null);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Archive failed'),
  });

  const restoreMutation = useMutation({
    mutationFn: (id) => api.post(`/products/${id}/restore`),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success(res.data.message);
    },
  });

  const handleBarcodeScanSubmit = (e) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;
    setSearch(barcodeInput.trim());
    setPage(1);
    toast.info(`Filtered by scanned barcode: ${barcodeInput.trim()}`);
    setBarcodeInput('');
  };

  const handleAutoSku = () => {
    const cat = categories.find((c) => c._id === formData.category);
    const catCode = (cat?.name || 'PRD').slice(0, 3).toUpperCase();
    const brandCode = (formData.brand || 'GEN').slice(0, 3).toUpperCase();
    const rand = Math.floor(1000 + Math.random() * 9000);
    setFormData((prev) => ({ ...prev, sku: `${catCode}-${brandCode}-${rand}` }));
  };

  const handleAutoBarcode = () => {
    const rand = Math.floor(100000 + Math.random() * 900000);
    setFormData((prev) => ({ ...prev, barcode: `8901058${rand}` }));
  };

  const handleOpenEdit = (prod) => {
    setEditingProduct(prod);
    setFormData({
      name: prod.name,
      description: prod.description || '',
      sku: prod.sku,
      barcode: prod.barcode,
      category: prod.category?._id || prod.category || '',
      brand: prod.brand || 'Generic',
      unit: prod.unit || 'pcs',
      hsnCode: prod.hsnCode || '8471',
      purchasePrice: prod.purchasePrice,
      sellingPrice: prod.sellingPrice,
      taxRate: prod.taxRate,
      reorderLevel: prod.reorderLevel,
      openingStock: prod.totalStock || 0,
      imageUrl: prod.imageUrl || '',
    });
    setIsModalOpen(true);
  };

  const handleExportExcel = async () => {
    try {
      const res = await api.get('/products/export/excel', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'StockFlow-Products-Catalog.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Products catalog exported to Excel');
    } catch {
      toast.error('Failed to export Excel catalog');
    }
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await api.post('/products/import/excel', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Excel import failed');
    } finally {
      e.target.value = '';
    }
  };

  const products = productsRes?.data || [];
  const pagination = productsRes?.pagination || { page: 1, totalPages: 1, total: 0, limit: 15 };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Master Catalog"
        subtitle="Manage SKUs, EAN-13 barcodes, GST slabs, weighted-average costs, and multi-warehouse reorder thresholds."
        badge={`${pagination.total || 0} SKUs`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel
            </button>

            {canEdit && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportExcel}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import Excel
                </button>
                <Link
                  to="/admin/products/create"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                >
                  <Sparkles className="w-4 h-4" />
                  Storefront Publisher
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setFormData({
                      ...initialForm,
                      category: categories[0]?._id || '',
                    });
                    setIsModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  Quick Add SKU
                </button>
              </>
            )}
          </div>
        }
      />

      {/* Filter & Barcode Scanner Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4">
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search by product name, SKU, barcode, or brand..."
            />
          </div>

          {/* Dedicated Barcode Scanner Input */}
          <form onSubmit={handleBarcodeScanSubmit} className="lg:col-span-3 relative">
            <ScanBarcode className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Scan barcode & press Enter..."
              className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </form>

          <div className="lg:col-span-2">
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={selectedStockStatus}
              onChange={(e) => {
                setSelectedStockStatus(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="">All Stock Levels</option>
              <option value="IN_STOCK">In Stock</option>
              <option value="LOW_STOCK">Low Stock Alerts</option>
              <option value="OUT_OF_STOCK">Out of Stock</option>
            </select>
          </div>

          <div className="lg:col-span-1 flex items-center justify-end">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => {
                  setIncludeArchived(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Archived
            </label>
          </div>
        </div>
      </div>

      {/* Products Data Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={8} cols={7} />
        ) : products.length === 0 ? (
          <EmptyState
            title="No products matched your criteria"
            description="Try clearing your search or category filter, or add a new SKU to the catalog."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-3">Product & Brand</th>
                  <th className="py-3 px-2.5">SKU & Barcode</th>
                  <th className="py-3 px-2.5 hidden 2xl:table-cell">Category</th>
                  <th className="py-3 px-2.5 text-right hidden lg:table-cell">Cost / WAC</th>
                  <th className="py-3 px-2.5 text-right">Selling Price</th>
                  <th className="py-3 px-2 text-center hidden xl:table-cell">GST</th>
                  <th className="py-3 px-2.5 text-right">Stock</th>
                  <th className="py-3 px-2.5 text-center">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {products.map((prod) => (
                  <tr
                    key={prod._id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 hidden sm:flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold text-xs shrink-0">
                          {prod.brand?.slice(0, 2).toUpperCase() || 'PR'}
                        </div>
                        <div className="min-w-0">
                          <Link
                            to={`/admin/products/${prod._id}`}
                            className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 block truncate max-w-[160px] xl:max-w-[210px]"
                          >
                            {prod.name}
                          </Link>
                          <span className="text-[11px] text-slate-400 block truncate max-w-[160px] xl:max-w-[210px]">
                            {prod.brand} • {prod.category?.name || 'General'} •{' '}
                            <span className={prod.publicationStatus === 'Published' ? 'text-emerald-600 font-semibold' : 'text-amber-600'}>
                              {prod.publicationStatus || 'Published'}
                            </span>
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-2.5 font-mono whitespace-nowrap">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 block">{prod.sku}</span>
                      <span className="text-[10px] text-slate-400">{prod.barcode}</span>
                    </td>
                    <td className="py-2.5 px-2.5 hidden 2xl:table-cell">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">
                        {prod.category?.name || 'General'}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono hidden lg:table-cell whitespace-nowrap">
                      <span className="text-slate-800 dark:text-slate-200 font-medium block">
                        {formatCurrency(prod.purchasePrice)}
                      </span>
                      <span className="text-[10px] text-slate-400">WAC: {formatCurrency(prod.weightedAvgCost)}</span>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatCurrency(prod.sellingPrice)}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono hidden xl:table-cell">
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold">
                        {prod.taxRate}%
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono whitespace-nowrap">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {prod.totalStock} {prod.unit}
                      </span>
                      <span className="block text-[10px] text-slate-400">Min ≤ {prod.reorderLevel}</span>
                    </td>
                    <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                      {prod.isArchived ? (
                        <StatusBadge status="Archived" />
                      ) : (
                        <StatusBadge status={prod.stockStatus} />
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/products/${prod._id}`)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="View Product Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/products/${prod._id}/edit`)}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                              title="Full Storefront Publisher & Specs"
                            >
                              <Sparkles className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(prod)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Quick Edit Modal"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {prod.isArchived ? (
                              <button
                                type="button"
                                onClick={() => restoreMutation.mutate(prod._id)}
                                className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                title="Restore Product"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setArchiveTarget(prod)}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                title="Archive Product"
                              >
                                <Archive className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={pagination.limit}
          onPageChange={setPage}
        />
      </div>

      {/* Add / Edit Product Modal */}
      <ModalDialog
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingProduct ? `Edit Product — ${editingProduct.sku}` : 'Add New Product to Catalog'}
        subtitle="SKUs and barcodes are enforced as unique at the MongoDB index level."
        maxWidth="max-w-3xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveProductMutation.mutate(formData);
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. ThinkPad X1 Carbon Gen 11 (i7/16GB/512GB)"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Category *</label>
              <select
                required
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Brand *</label>
              <input
                type="text"
                required
                value={formData.brand}
                onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                placeholder="e.g. Lenovo, Dell, Cisco"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Unique SKU</label>
                <button
                  type="button"
                  onClick={handleAutoSku}
                  className="text-indigo-600 font-semibold inline-flex items-center gap-1 hover:underline"
                >
                  <Sparkles className="w-3 h-3" /> Auto-generate
                </button>
              </div>
              <input
                type="text"
                value={formData.sku}
                onChange={(e) => setFormData({ ...formData, sku: e.target.value.toUpperCase() })}
                placeholder="Leave blank to auto-generate"
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">EAN-13 Barcode</label>
                <button
                  type="button"
                  onClick={handleAutoBarcode}
                  className="text-indigo-600 font-semibold inline-flex items-center gap-1 hover:underline"
                >
                  <ScanBarcode className="w-3 h-3" /> Auto-generate
                </button>
              </div>
              <input
                type="text"
                value={formData.barcode}
                onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                placeholder="Leave blank to auto-generate"
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Purchase Price (INR) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={formData.purchasePrice}
                onChange={(e) => setFormData({ ...formData, purchasePrice: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Selling Price (INR) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={formData.sellingPrice}
                onChange={(e) => setFormData({ ...formData, sellingPrice: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">GST Tax Rate (%) *</label>
              <select
                value={formData.taxRate}
                onChange={(e) => setFormData({ ...formData, taxRate: Number(e.target.value) })}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {[0, 5, 12, 18, 28].map((r) => (
                  <option key={r} value={r}>
                    GST {r}%
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Unit of Measurement
              </label>
              <select
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {['pcs', 'box', 'set', 'pack', 'kg', 'ltr', 'mtr'].map((u) => (
                  <option key={u} value={u}>
                    {u.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Low-Stock Reorder Level
              </label>
              <input
                type="number"
                min="0"
                value={formData.reorderLevel}
                onChange={(e) => setFormData({ ...formData, reorderLevel: Number(e.target.value) })}
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            {!editingProduct && (
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Opening Stock Quantity
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.openingStock}
                  onChange={(e) => setFormData({ ...formData, openingStock: Number(e.target.value) })}
                  className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Description</label>
              <textarea
                rows={2}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Technical specifications, warranty details, and notes..."
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveProductMutation.isPending}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs"
            >
              {saveProductMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingProduct ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Archive Confirmation Modal */}
      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => archiveMutation.mutate(archiveTarget._id)}
        isLoading={archiveMutation.isPending}
        title="Archive Product SKU"
        message={`Are you sure you want to archive '${archiveTarget?.name}' (${archiveTarget?.sku})? Products referenced in historical transactions are safely soft-archived to preserve audit integrity.`}
        confirmLabel="Archive SKU"
      />
    </div>
  );
}

export function ProductDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data: product, isLoading } = useQuery({
    queryKey: ['product', id],
    queryFn: async () => {
      const res = await api.get(`/products/${id}`);
      return res.data.data;
    },
  });

  if (isLoading) return <TableSkeleton rows={6} cols={5} />;
  if (!product) return <EmptyState title="Product not found" />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/products')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-indigo-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Products Catalog
        </button>
        <StatusBadge status={product.isArchived ? 'Archived' : product.stockStatus} />
      </div>

      {/* Header Overview Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                {product.sku}
              </span>
              <span className="px-2.5 py-0.5 text-xs font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                EAN: {product.barcode}
              </span>
              <span className="text-xs text-slate-400">HSN: {product.hsnCode}</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{product.name}</h1>
            <p className="text-sm text-slate-500 mt-1">{product.description}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 shrink-0">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-400 uppercase">Purchase Price</p>
              <p className="text-base font-bold font-mono mt-1">{formatCurrency(product.purchasePrice)}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-400 uppercase">WAC Unit Cost</p>
              <p className="text-base font-bold font-mono mt-1 text-indigo-600">
                {formatCurrency(product.weightedAvgCost)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-400 uppercase">Selling Price</p>
              <p className="text-base font-bold font-mono mt-1 text-emerald-600">
                {formatCurrency(product.sellingPrice)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-400 uppercase">Total Stock</p>
              <p className="text-base font-bold font-mono mt-1">
                {product.totalStock} {product.unit}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Warehouse Distribution & Recent Stock Movements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <Boxes className="w-4 h-4 text-indigo-600" />
            Stock Breakdown by Warehouse
          </h3>
          <div className="space-y-3">
            {(product.warehouseBreakdown || []).map((wh) => (
              <div
                key={wh.warehouseId}
                className="p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800 flex items-center justify-between"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{wh.warehouseName}</p>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Code: {wh.warehouseCode} • Bin: {wh.binLocation || 'A-01'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold font-mono text-slate-900 dark:text-white">
                    {wh.quantity} {product.unit}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Val: {formatCurrency(wh.quantity * product.weightedAvgCost)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <History className="w-4 h-4 text-indigo-600" />
            Stock Movement Audit History
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-400 uppercase">
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Warehouse</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3 text-right">Prev</th>
                  <th className="py-2 px-3 text-right">Delta</th>
                  <th className="py-2 px-3 text-right">Updated</th>
                  <th className="py-2 px-3">Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(product.recentMovements || []).map((m) => (
                  <tr key={m._id}>
                    <td className="py-2.5 px-3 text-slate-500">{formatDate(m.createdAt)}</td>
                    <td className="py-2.5 px-3 font-medium">{m.warehouse?.code}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-100 dark:bg-slate-800">
                        {m.movementType}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{m.previousQuantity}</td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-bold ${
                        m.movementQuantity > 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {m.movementQuantity > 0 ? `+${m.movementQuantity}` : m.movementQuantity}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold">{m.updatedQuantity}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{m.referenceNumber}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
