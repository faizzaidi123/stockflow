import React, { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ScanBarcode,
  FileText,
  Download,
  Printer,
  Mail,
  RotateCcw,
  CheckCircle2,
  Eye,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import {
  PageHeader,
  SearchInput,
  StatusBadge,
  ModalDialog,
  Pagination,
  EmptyState,
  TableSkeleton,
} from '../../components/common';
import { formatCurrency, formatDate } from '../../utils/formatters';

export function SalesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useSelector((state) => state.auth);
  const { selectedWarehouseId } = useSelector((state) => state.ui);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');

  const [selectedSale, setSelectedSale] = useState(null);
  const [returnTargetSale, setReturnTargetSale] = useState(null);
  const [returnReason, setReturnReason] = useState('Customer return / Credit note adjustment');

  const { data: salesRes, isLoading } = useQuery({
    queryKey: ['sales', page, search, statusFilter, paymentFilter, selectedWarehouseId],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        search,
        status: statusFilter,
        paymentStatus: paymentFilter,
      });
      if (selectedWarehouseId) params.set('warehouseId', selectedWarehouseId);
      const res = await api.get(`/sales?${params.toString()}`);
      return res.data;
    },
  });

  const completeDraftMutation = useMutation({
    mutationFn: (id) => api.post(`/sales/${id}/complete`, {}),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      toast.success(res.data.message);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to complete draft sale'),
  });

  const salesReturnMutation = useMutation({
    mutationFn: ({ id, items, reason }) => api.post(`/sales/${id}/return`, { items, reason }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      toast.success(res.data.message);
      setReturnTargetSale(null);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Sales return failed'),
  });

  const sales = salesRes?.data || [];
  const pagination = salesRes?.pagination || { page: 1, totalPages: 1, total: 0, limit: 20 };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Orders & Billing History"
        subtitle="Audit POS transactions, complete saved drafts, inspect WAC gross profit margins, and issue Credit Notes on returns."
        badge={`${pagination.total || 0} Sales`}
        actions={
          <button
            type="button"
            onClick={() => navigate('/pos')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
          >
            <ScanBarcode className="w-4 h-4" />
            New POS Sale
          </button>
        }
      />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search sale #, customer name, or phone..."
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Sale Statuses</option>
          <option value="Completed">Completed</option>
          <option value="Draft">Saved Drafts</option>
          <option value="Partially Returned">Partially Returned</option>
          <option value="Returned">Returned</option>
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => {
            setPaymentFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Payment Statuses</option>
          <option value="Paid">Paid</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Unpaid">Unpaid / Credit</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        {isLoading ? (
          <TableSkeleton rows={8} cols={8} />
        ) : sales.length === 0 ? (
          <EmptyState title="No sales records found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-3.5">Sale # & Invoice</th>
                  <th className="py-3 px-3 hidden sm:table-cell">Date</th>
                  <th className="py-3 px-3">Customer</th>
                  <th className="py-3 px-3 hidden lg:table-cell">Warehouse</th>
                  <th className="py-3 px-3 text-right">Grand Total</th>
                  {user?.role !== 'staff' && <th className="py-3 px-3 text-right hidden md:table-cell">Gross Profit</th>}
                  <th className="py-3 px-3 text-center">Payment</th>
                  <th className="py-3 px-3 text-center hidden xl:table-cell">Status</th>
                  <th className="py-3 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sales.map((sale) => (
                  <tr key={sale._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3.5 font-mono whitespace-nowrap">
                      <span className="font-bold text-slate-900 dark:text-white block">{sale.saleNumber}</span>
                      {sale.invoice && (
                        <Link
                          to={`/invoices/${sale.invoice._id}`}
                          className="text-[11px] text-indigo-600 hover:underline"
                        >
                          {sale.invoice.invoiceNumber}
                        </Link>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-500 hidden sm:table-cell whitespace-nowrap">
                      {formatDate(sale.saleDate)}
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-slate-900 dark:text-white block truncate max-w-[160px] sm:max-w-[200px]">
                        {sale.customerSnapshot?.name || 'Walk-in Customer'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {sale.paymentMethod} • {sale.supplyType === 'INTER_STATE' ? 'IGST' : 'CGST+SGST'}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono hidden lg:table-cell whitespace-nowrap">{sale.warehouse?.code}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatCurrency(sale.grandTotal)}
                      {sale.balanceDue > 0 && (
                        <span className="block text-[10px] text-rose-600">Due: {formatCurrency(sale.balanceDue)}</span>
                      )}
                    </td>
                    {user?.role !== 'staff' && (
                      <td className="py-3 px-3 text-right font-mono font-semibold text-emerald-600 hidden md:table-cell whitespace-nowrap">
                        +{formatCurrency(sale.grossProfit)}
                      </td>
                    )}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <StatusBadge status={sale.paymentStatus} />
                    </td>
                    <td className="py-3 px-3 text-center hidden xl:table-cell whitespace-nowrap">
                      <StatusBadge status={sale.status} />
                    </td>
                    <td className="py-3 px-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {sale.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => completeDraftMutation.mutate(sale._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white font-semibold text-[11px]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Complete
                          </button>
                        )}
                        {sale.status === 'Completed' && (
                          <button
                            type="button"
                            onClick={() => setReturnTargetSale(sale)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 text-[11px]"
                            title="Issue Credit Note / Sales Return"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Return
                          </button>
                        )}
                        {sale.invoice && (
                          <button
                            type="button"
                            onClick={() => navigate(`/invoices/${sale.invoice._id}`)}
                            className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
                            title="Open Tax Invoice"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedSale(sale)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Inspect Sale Snapshot"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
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

      {/* Sale Snapshot Modal */}
      <ModalDialog
        isOpen={Boolean(selectedSale)}
        onClose={() => setSelectedSale(null)}
        title={`Sale Transaction — ${selectedSale?.saleNumber}`}
        maxWidth="max-w-2xl"
      >
        {selectedSale && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div>
                <p className="text-slate-400">Customer</p>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {selectedSale.customerSnapshot?.name}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Payment Mode</p>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">{selectedSale.paymentMethod}</p>
              </div>
              <div>
                <p className="text-slate-400">Tax Regime</p>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">{selectedSale.supplyType}</p>
              </div>
            </div>

            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-[11px] uppercase text-slate-400">
                  <th className="py-2">Item</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Rate</th>
                  <th className="py-2 text-right">GST</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {selectedSale.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5">
                      <span className="font-semibold block">{item.name}</span>
                      <span className="font-mono text-[10px] text-slate-400">{item.sku}</span>
                    </td>
                    <td className="py-2.5 text-right font-mono">{item.quantity}</td>
                    <td className="py-2.5 text-right font-mono">{formatCurrency(item.unitPrice)}</td>
                    <td className="py-2.5 text-right font-mono">{item.taxRate}%</td>
                    <td className="py-2.5 text-right font-mono font-bold">{formatCurrency(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
              <StatusBadge status={selectedSale.paymentStatus} />
              <div className="text-right">
                <span className="text-slate-500">Grand Total: </span>
                <span className="font-mono font-extrabold text-base">{formatCurrency(selectedSale.grandTotal)}</span>
              </div>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Sales Return / Credit Note Modal */}
      <ModalDialog
        isOpen={Boolean(returnTargetSale)}
        onClose={() => setReturnTargetSale(null)}
        title={`Issue Sales Return & Credit Note — ${returnTargetSale?.saleNumber}`}
        subtitle="Restocks returned items to warehouse inventory and generates a Credit Note against the invoice."
        maxWidth="max-w-lg"
      >
        {returnTargetSale && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const firstItem = returnTargetSale.items[0];
              salesReturnMutation.mutate({
                id: returnTargetSale._id,
                items: [{ productId: firstItem.product, quantity: 1 }],
                reason: returnReason,
              });
            }}
            className="space-y-4 text-xs"
          >
            <p className="text-slate-600 dark:text-slate-300">
              Restocking 1 unit of <span className="font-bold">{returnTargetSale.items[0]?.name}</span> from customer{' '}
              <span className="font-bold">{returnTargetSale.customerSnapshot?.name}</span>.
            </p>
            <div>
              <label className="block font-semibold mb-1">Credit Note Reason *</label>
              <input
                type="text"
                required
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReturnTargetSale(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={salesReturnMutation.isPending}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold"
              >
                Issue Credit Note & Restock
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}

export function InvoicesPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data: invoicesRes, isLoading } = useQuery({
    queryKey: ['invoices', page, search, paymentFilter, startDate, endDate],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        search,
        paymentStatus: paymentFilter,
        startDate,
        endDate,
      });
      const res = await api.get(`/invoices?${params.toString()}`);
      return res.data;
    },
  });

  const handleDownloadPdf = async (inv) => {
    try {
      const res = await api.get(`/invoices/${inv._id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${inv.invoiceNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`Downloaded ${inv.invoiceNumber}.pdf`);
    } catch {
      toast.error('Failed to download PDF invoice');
    }
  };

  const invoices = invoicesRes?.data || [];
  const pagination = invoicesRes?.pagination || { page: 1, totalPages: 1, total: 0, limit: 20 };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tax Invoices & Credit Notes"
        subtitle="Immutable GST invoice snapshots (CGST/SGST/IGST) with A4 PDF generation, print preview, and email dispatch."
        badge={`${pagination.total || 0} Invoices`}
      />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search invoice # or customer..."
        />
        <select
          value={paymentFilter}
          onChange={(e) => {
            setPaymentFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Payment Statuses</option>
          <option value="Paid">Paid</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Unpaid">Unpaid</option>
        </select>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        />
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        {isLoading ? (
          <TableSkeleton rows={8} cols={7} />
        ) : invoices.length === 0 ? (
          <EmptyState title="No tax invoices found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3.5 px-4">Invoice Number</th>
                  <th className="py-3.5 px-4">Invoice Date</th>
                  <th className="py-3.5 px-4">Billed To</th>
                  <th className="py-3.5 px-4 text-right">Taxable Value</th>
                  <th className="py-3.5 px-4 text-right">GST Amount</th>
                  <th className="py-3.5 px-4 text-right">Grand Total</th>
                  <th className="py-3.5 px-4 text-center">Payment</th>
                  <th className="py-3.5 px-4 text-right">PDF & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoices.map((inv) => (
                  <tr key={inv._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      <Link to={`/invoices/${inv._id}`} className="hover:underline">
                        {inv.invoiceNumber}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-slate-500">{formatDate(inv.invoiceDate)}</td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 dark:text-white block">
                        {inv.buyerSnapshot?.name}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {inv.buyerSnapshot?.gstin || 'Unregistered Retail'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono">{formatCurrency(inv.taxableTotal)}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500">{formatCurrency(inv.taxTotal)}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 dark:text-white">
                      {formatCurrency(inv.grandTotal)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <StatusBadge status={inv.paymentStatus} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/invoices/${inv._id}`)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="View Printable Invoice"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(inv)}
                          className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
                          title="Download A4 PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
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
    </div>
  );
}

export function InvoiceDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [emailInput, setEmailInput] = useState('');
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  const { data: invoice, isLoading } = useQuery({
    queryKey: ['invoice', id],
    queryFn: async () => {
      const res = await api.get(`/invoices/${id}`);
      return res.data.data;
    },
  });

  const emailMutation = useMutation({
    mutationFn: (email) => api.post(`/invoices/${id}/email`, { email }),
    onSuccess: (res) => {
      toast.success(res.data.message);
      setEmailModalOpen(false);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to email invoice'),
  });

  const handleDownloadPdf = async () => {
    try {
      const res = await api.get(`/invoices/${id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${invoice.invoiceNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`Downloaded ${invoice.invoiceNumber}.pdf`);
    } catch {
      toast.error('Failed to download PDF');
    }
  };

  if (isLoading) return <TableSkeleton rows={8} cols={5} />;
  if (!invoice) return <EmptyState title="Invoice not found" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <button
          type="button"
          onClick={() => navigate('/invoices')}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-indigo-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Invoices
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEmailInput(invoice.buyerSnapshot?.email || 'procurement@client-demo.in');
              setEmailModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50"
          >
            <Mail className="w-3.5 h-3.5 text-indigo-600" />
            Email Invoice
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Print A4
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF
          </button>
        </div>
      </div>

      {/* A4 Printable Tax Invoice Sheet */}
      <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Top Navy Header */}
        <div className="bg-[#0F172A] text-white p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center font-extrabold text-base">
                SF
              </div>
              <span className="text-xl font-extrabold tracking-tight">STOCKFLOW</span>
            </div>
            <p className="text-sm font-semibold text-slate-200 mt-2">{invoice.sellerSnapshot?.companyName}</p>
            <p className="text-xs text-slate-400">
              {invoice.sellerSnapshot?.address}, {invoice.sellerSnapshot?.city}, {invoice.sellerSnapshot?.state} -{' '}
              {invoice.sellerSnapshot?.pincode}
            </p>
            <p className="text-xs font-mono text-indigo-300 mt-1">GSTIN: {invoice.sellerSnapshot?.gstin}</p>
          </div>

          <div className="sm:text-right">
            <span className="text-xs font-bold uppercase tracking-widest text-indigo-400 block">TAX INVOICE</span>
            <p className="text-2xl font-mono font-extrabold text-white mt-1">{invoice.invoiceNumber}</p>
            <p className="text-xs text-slate-400 mt-1">Date: {formatDate(invoice.invoiceDate)}</p>
            <div className="mt-2">
              <StatusBadge status={invoice.paymentStatus} />
            </div>
          </div>
        </div>

        {/* Billing Parties & Supply Details */}
        <div className="p-8 space-y-6 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Billed To (Customer)</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">{invoice.buyerSnapshot?.name}</p>
              {invoice.buyerSnapshot?.companyName && (
                <p className="font-semibold text-slate-700 dark:text-slate-300">{invoice.buyerSnapshot.companyName}</p>
              )}
              <p className="text-slate-500 mt-1">{invoice.buyerSnapshot?.address}</p>
              <p className="text-slate-500">Phone: {invoice.buyerSnapshot?.phone || 'N/A'}</p>
              <p className="font-mono text-slate-700 dark:text-slate-300 mt-1">
                GSTIN: {invoice.buyerSnapshot?.gstin || 'Unregistered Consumer'}
              </p>
            </div>

            <div className="sm:text-right space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Transaction Metadata</p>
              <p className="text-slate-600 dark:text-slate-300">
                Supply Type:{' '}
                <span className="font-semibold">
                  {invoice.supplyType === 'INTER_STATE' ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
                </span>
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Payment Mode: <span className="font-semibold">{invoice.paymentMethod}</span>
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Place of Supply: <span className="font-semibold">{invoice.buyerSnapshot?.state || 'Maharashtra'}</span>
              </p>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 pr-3">#</th>
                  <th className="py-2.5 px-3">Product Description & SKU</th>
                  <th className="py-2.5 px-3">HSN</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3 text-right">Unit Price</th>
                  <th className="py-2.5 px-3 text-right">Taxable</th>
                  <th className="py-2.5 px-3 text-right">GST</th>
                  <th className="py-2.5 pl-3 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoice.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-3 pr-3 font-mono text-slate-400">{idx + 1}</td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-slate-900 dark:text-white block">{item.name}</span>
                      <span className="font-mono text-[11px] text-slate-400">SKU: {item.sku}</span>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-500">{item.hsnCode}</td>
                    <td className="py-3 px-3 text-right font-mono">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">{formatCurrency(item.unitPrice)}</td>
                    <td className="py-3 px-3 text-right font-mono">{formatCurrency(item.taxableAmount)}</td>
                    <td className="py-3 px-3 text-right font-mono">
                      {item.taxRate}% ({formatCurrency(item.taxAmount)})
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                      {formatCurrency(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary & Terms */}
          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-6">
            <div className="sm:col-span-7 space-y-2">
              <p className="text-[11px] font-bold uppercase text-slate-400">Terms & Conditions</p>
              <p className="text-slate-500 whitespace-pre-line leading-relaxed">{invoice.termsAndConditions}</p>
            </div>

            <div className="sm:col-span-5 space-y-2 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal:</span>
                <span className="font-mono">{formatCurrency(invoice.subtotal)}</span>
              </div>
              {invoice.discountTotal > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Discount:</span>
                  <span className="font-mono">- {formatCurrency(invoice.discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Taxable Value:</span>
                <span className="font-mono">{formatCurrency(invoice.taxableTotal)}</span>
              </div>
              {invoice.supplyType === 'INTER_STATE' ? (
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>IGST:</span>
                  <span className="font-mono">{formatCurrency(invoice.igstTotal)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>CGST:</span>
                    <span className="font-mono">{formatCurrency(invoice.cgstTotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>SGST:</span>
                    <span className="font-mono">{formatCurrency(invoice.sgstTotal)}</span>
                  </div>
                </>
              )}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between text-sm font-extrabold text-slate-900 dark:text-white">
                <span>Grand Total:</span>
                <span className="font-mono text-indigo-600 dark:text-indigo-400">
                  {formatCurrency(invoice.grandTotal)}
                </span>
              </div>
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Amount Paid:</span>
                <span className="font-mono">{formatCurrency(invoice.paidAmount)}</span>
              </div>
              {invoice.balanceDue > 0 && (
                <div className="flex justify-between text-rose-600 font-bold">
                  <span>Balance Due:</span>
                  <span className="font-mono">{formatCurrency(invoice.balanceDue)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Email Invoice Modal */}
      <ModalDialog
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        title={`Email Tax Invoice ${invoice.invoiceNumber}`}
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            emailMutation.mutate(emailInput);
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">Recipient Email Address *</label>
            <input
              type="email"
              required
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEmailModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={emailMutation.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              {emailMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Send PDF Attachment
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
