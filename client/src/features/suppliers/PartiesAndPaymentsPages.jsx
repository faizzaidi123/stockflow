import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Eye,
  Edit3,
  Truck,
  Users,
  Warehouse,
  CreditCard,
  Loader2,
  BookOpen,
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

export function SuppliersPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [onlyOutstanding, setOnlyOutstanding] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [ledgerSupplierId, setLedgerSupplierId] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    gstin: '',
    contactPerson: '',
    openingBalance: 0,
    address: { line1: '', city: 'Mumbai', state: 'Maharashtra', stateCode: '27', pincode: '400093' },
  });

  const { data: suppliersRes, isLoading } = useQuery({
    queryKey: ['suppliers', page, search, onlyOutstanding],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        search,
        hasOutstanding: String(onlyOutstanding),
      });
      const res = await api.get(`/suppliers?${params.toString()}`);
      return res.data;
    },
  });

  const { data: supplierDetails } = useQuery({
    queryKey: ['supplier-detail', ledgerSupplierId],
    queryFn: async () => {
      const res = await api.get(`/suppliers/${ledgerSupplierId}`);
      return res.data.data;
    },
    enabled: Boolean(ledgerSupplierId),
  });

  const saveMutation = useMutation({
    mutationFn: (payload) => {
      if (editingSupplier) return api.patch(`/suppliers/${editingSupplier._id}`, payload);
      return api.post('/suppliers', payload);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success(res.data.message);
      setModalOpen(false);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to save supplier'),
  });

  const suppliers = suppliersRes?.data || [];
  const pagination = suppliersRes?.pagination || { page: 1, totalPages: 1, total: 0, limit: 20 };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier & Vendor Directory"
        subtitle="Manage supplier profiles, GSTIN verification, purchase histories, and accounts payable transaction ledgers."
        badge={`${pagination.total || 0} Suppliers`}
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingSupplier(null);
              setFormData({
                name: '',
                companyName: '',
                email: '',
                phone: '',
                gstin: '',
                contactPerson: '',
                openingBalance: 0,
                address: { line1: '', city: 'Mumbai', state: 'Maharashtra', stateCode: '27', pincode: '400093' },
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add Supplier
          </button>
        }
      />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search supplier company, contact person, phone, or GSTIN..."
          className="w-full sm:w-96"
        />
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyOutstanding}
            onChange={(e) => {
              setOnlyOutstanding(e.target.checked);
              setPage(1);
            }}
            className="rounded border-slate-300 text-indigo-600"
          />
          Show only suppliers with pending payables
        </label>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        {isLoading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : suppliers.length === 0 ? (
          <EmptyState title="No suppliers found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3.5 px-4">Company & Code</th>
                  <th className="py-3.5 px-4">Contact Person</th>
                  <th className="py-3.5 px-4">GSTIN & City</th>
                  <th className="py-3.5 px-4 text-right">Total Purchases</th>
                  <th className="py-3.5 px-4 text-right">Total Paid</th>
                  <th className="py-3.5 px-4 text-right">Outstanding Payable</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {suppliers.map((sup) => (
                  <tr key={sup._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 dark:text-white block">{sup.companyName}</span>
                      <span className="font-mono text-[11px] text-indigo-600">{sup.code}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-medium block">{sup.name}</span>
                      <span className="text-[11px] text-slate-400">{sup.phone}</span>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <span className="block">{sup.gstin || 'Unregistered'}</span>
                      <span className="text-[11px] font-sans text-slate-400">
                        {sup.address?.city}, {sup.address?.state}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono">{formatCurrency(sup.totalPurchases)}</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-600">
                      {formatCurrency(sup.totalPayments)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                      {formatCurrency(sup.outstandingBalance)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setLedgerSupplierId(sup._id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold text-[11px]"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Ledger
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSupplier(sup);
                            setFormData({
                              name: sup.name,
                              companyName: sup.companyName,
                              email: sup.email,
                              phone: sup.phone,
                              gstin: sup.gstin,
                              contactPerson: sup.contactPerson,
                              openingBalance: sup.openingBalance,
                              address: sup.address || { city: 'Mumbai', state: 'Maharashtra' },
                            });
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-4 h-4" />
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

      {/* Create/Edit Supplier Modal */}
      <ModalDialog
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingSupplier ? 'Edit Supplier Profile' : 'Add Supplier Profile'}
        maxWidth="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate(formData);
          }}
          className="space-y-3.5 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block font-semibold mb-1">Company Name *</label>
              <input
                type="text"
                required
                value={formData.companyName}
                onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Contact Person *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Phone Number *</label>
              <input
                type="text"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Email</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">GSTIN</label>
              <input
                type="text"
                value={formData.gstin}
                onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="pt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              Save Supplier
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Supplier Transaction Ledger Modal */}
      <ModalDialog
        isOpen={Boolean(ledgerSupplierId)}
        onClose={() => setLedgerSupplierId(null)}
        title={`Supplier Transaction Ledger — ${supplierDetails?.companyName || ''}`}
        maxWidth="max-w-3xl"
      >
        {supplierDetails && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div>
                <p className="text-slate-400">Total Purchased</p>
                <p className="text-sm font-bold font-mono mt-0.5">{formatCurrency(supplierDetails.totalPurchases)}</p>
              </div>
              <div>
                <p className="text-slate-400">Total Disbursed</p>
                <p className="text-sm font-bold font-mono text-emerald-600 mt-0.5">
                  {formatCurrency(supplierDetails.totalPayments)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Net Payable Balance</p>
                <p className="text-sm font-bold font-mono text-rose-600 mt-0.5">
                  {formatCurrency(supplierDetails.outstandingBalance)}
                </p>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-[11px] uppercase text-slate-400">
                    <th className="py-2">Date</th>
                    <th className="py-2">Reference</th>
                    <th className="py-2">Description</th>
                    <th className="py-2 text-right">Billed (Debit)</th>
                    <th className="py-2 text-right">Paid (Credit)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(supplierDetails.ledger || []).map((entry, idx) => (
                    <tr key={idx}>
                      <td className="py-2 text-slate-500">{formatDate(entry.date)}</td>
                      <td className="py-2 font-mono font-semibold text-indigo-600">{entry.reference}</td>
                      <td className="py-2">{entry.description}</td>
                      <td className="py-2 text-right font-mono">
                        {entry.debit > 0 ? formatCurrency(entry.debit) : '—'}
                      </td>
                      <td className="py-2 text-right font-mono text-emerald-600">
                        {entry.credit > 0 ? formatCurrency(entry.credit) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

export function CustomersPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [onlyOutstanding, setOnlyOutstanding] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [ledgerCustomerId, setLedgerCustomerId] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    gstin: '',
    billingAddress: { line1: '', city: 'Mumbai', state: 'Maharashtra', stateCode: '27', pincode: '400001' },
  });

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      setEditingCustomer(null);
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams);
    }
  }, [searchParams, setSearchParams]);

  const { data: customersRes, isLoading } = useQuery({
    queryKey: ['customers', page, search, onlyOutstanding],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        search,
        hasOutstanding: String(onlyOutstanding),
      });
      const res = await api.get(`/customers?${params.toString()}`);
      return res.data;
    },
  });

  const { data: customerDetails } = useQuery({
    queryKey: ['customer-detail', ledgerCustomerId],
    queryFn: async () => {
      const res = await api.get(`/customers/${ledgerCustomerId}`);
      return res.data.data;
    },
    enabled: Boolean(ledgerCustomerId),
  });

  const saveMutation = useMutation({
    mutationFn: (payload) => {
      if (editingCustomer) return api.patch(`/customers/${editingCustomer._id}`, payload);
      return api.post('/customers', payload);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success(res.data.message);
      setModalOpen(false);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to save customer'),
  });

  const customers = customersRes?.data || [];
  const pagination = customersRes?.pagination || { page: 1, totalPages: 1, total: 0, limit: 20 };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Accounts & Receivables"
        subtitle="Manage retail & B2B customer profiles, GSTINs, billing addresses, and accounts receivable ledgers."
        badge={`${pagination.total || 0} Customers`}
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingCustomer(null);
              setFormData({
                name: '',
                companyName: '',
                email: '',
                phone: '',
                gstin: '',
                billingAddress: { line1: '', city: 'Mumbai', state: 'Maharashtra', stateCode: '27', pincode: '400001' },
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        }
      />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search customer name, company, phone, or GSTIN..."
          className="w-full sm:w-96"
        />
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyOutstanding}
            onChange={(e) => {
              setOnlyOutstanding(e.target.checked);
              setPage(1);
            }}
            className="rounded border-slate-300 text-indigo-600"
          />
          Show only customers with unpaid balance
        </label>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        {isLoading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : customers.length === 0 ? (
          <EmptyState title="No customers found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3.5 px-4">Customer & Code</th>
                  <th className="py-3.5 px-4">Company & GSTIN</th>
                  <th className="py-3.5 px-4">Phone & City</th>
                  <th className="py-3.5 px-4 text-right">Total Billed</th>
                  <th className="py-3.5 px-4 text-right">Total Paid</th>
                  <th className="py-3.5 px-4 text-right">Outstanding Due</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {customers.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 dark:text-white block">{c.name}</span>
                      <span className="font-mono text-[11px] text-indigo-600">{c.code}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-medium block">{c.companyName || 'Retail Individual'}</span>
                      <span className="font-mono text-[11px] text-slate-400">{c.gstin || 'Unregistered'}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="block">{c.phone}</span>
                      <span className="text-[11px] text-slate-400">
                        {c.billingAddress?.city}, {c.billingAddress?.state}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono">{formatCurrency(c.totalPurchases)}</td>
                    <td className="py-3 px-4 text-right font-mono text-emerald-600">
                      {formatCurrency(c.totalPayments)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                      {formatCurrency(c.outstandingBalance)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setLedgerCustomerId(c._id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold text-[11px]"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Ledger
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCustomer(c);
                            setFormData({
                              name: c.name,
                              companyName: c.companyName || '',
                              email: c.email || '',
                              phone: c.phone,
                              gstin: c.gstin || '',
                              billingAddress: c.billingAddress || { city: 'Mumbai', state: 'Maharashtra' },
                            });
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-4 h-4" />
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

      {/* Add/Edit Customer Modal */}
      <ModalDialog
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCustomer ? 'Edit Customer Profile' : 'Add Customer Profile'}
        maxWidth="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate(formData);
          }}
          className="space-y-3.5 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Customer Full Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Phone Number *</label>
              <input
                type="text"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Company Name</label>
              <input
                type="text"
                value={formData.companyName}
                onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">GSTIN</label>
              <input
                type="text"
                value={formData.gstin}
                onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div className="col-span-2">
              <label className="block font-semibold mb-1">Email Address</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="pt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              Save Customer
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Customer Ledger Modal */}
      <ModalDialog
        isOpen={Boolean(ledgerCustomerId)}
        onClose={() => setLedgerCustomerId(null)}
        title={`Customer Transaction Ledger — ${customerDetails?.name || ''}`}
        maxWidth="max-w-3xl"
      >
        {customerDetails && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div>
                <p className="text-slate-400">Total Billed</p>
                <p className="text-sm font-bold font-mono mt-0.5">{formatCurrency(customerDetails.totalPurchases)}</p>
              </div>
              <div>
                <p className="text-slate-400">Total Collected</p>
                <p className="text-sm font-bold font-mono text-emerald-600 mt-0.5">
                  {formatCurrency(customerDetails.totalPayments)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Outstanding Balance</p>
                <p className="text-sm font-bold font-mono text-rose-600 mt-0.5">
                  {formatCurrency(customerDetails.outstandingBalance)}
                </p>
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-[11px] uppercase text-slate-400">
                    <th className="py-2">Date</th>
                    <th className="py-2">Reference</th>
                    <th className="py-2">Description</th>
                    <th className="py-2 text-right">Billed (Debit)</th>
                    <th className="py-2 text-right">Received (Credit)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(customerDetails.ledger || []).map((entry, idx) => (
                    <tr key={idx}>
                      <td className="py-2 text-slate-500">{formatDate(entry.date)}</td>
                      <td className="py-2 font-mono font-semibold text-indigo-600">{entry.reference}</td>
                      <td className="py-2">{entry.description}</td>
                      <td className="py-2 text-right font-mono">
                        {entry.debit > 0 ? formatCurrency(entry.debit) : '—'}
                      </td>
                      <td className="py-2 text-right font-mono text-emerald-600">
                        {entry.credit > 0 ? formatCurrency(entry.credit) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

export function WarehousesPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const isAdmin = user?.role === 'admin';

  const [modalOpen, setModalOpen] = useState(false);
  const [inspectWarehouseId, setInspectWarehouseId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    managerName: '',
    contactNumber: '',
    email: '',
    capacityUnits: 10000,
    address: { line1: '', city: 'Pune', state: 'Maharashtra', stateCode: '27', pincode: '411001' },
  });

  const { data: warehouses = [], isLoading } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => {
      const res = await api.get('/warehouses');
      return res.data.data || [];
    },
  });

  const { data: warehouseDetails } = useQuery({
    queryKey: ['warehouse-detail', inspectWarehouseId],
    queryFn: async () => {
      const res = await api.get(`/warehouses/${inspectWarehouseId}`);
      return res.data.data;
    },
    enabled: Boolean(inspectWarehouseId),
  });

  const createMutation = useMutation({
    mutationFn: (payload) => api.post('/warehouses', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      toast.success(res.data.message);
      setModalOpen(false);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to create warehouse'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Multi-Warehouse Network & Hubs"
        subtitle="Monitor warehouse capacity utilization, regional stock valuation, and inter-warehouse stock movements."
        badge={`${warehouses.length} Active Hubs`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/inventory')}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              Stock Transfers
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white"
              >
                <Plus className="w-4 h-4" />
                Add Warehouse
              </button>
            )}
          </div>
        }
      />

      {isLoading ? (
        <TableSkeleton rows={4} cols={4} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {warehouses.map((wh) => (
            <div
              key={wh._id}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      {wh.code}
                    </span>
                    {wh.isDefault && (
                      <span className="ml-2 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-emerald-50 text-emerald-700">
                        Default Hub
                      </span>
                    )}
                  </div>
                  <StatusBadge status={wh.status} />
                </div>

                <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-3">{wh.name}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {wh.address?.line1}, {wh.address?.city}, {wh.address?.state} - {wh.address?.pincode}
                </p>

                <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-slate-400">Hub Manager</p>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">{wh.managerName || 'Assigned'}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Contact</p>
                    <p className="font-mono text-slate-700 dark:text-slate-300">{wh.contactNumber}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Stock On-Hand</p>
                    <p className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                      {(wh.totalUnits || 0).toLocaleString('en-IN')} units ({wh.totalSkus} SKUs)
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">WAC Valuation</p>
                    <p className="font-mono font-bold text-sm text-emerald-600">
                      {formatCurrency(wh.stockValuation)}
                    </p>
                  </div>
                </div>

                {/* Capacity Utilization Bar */}
                <div className="mt-4">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-500">Capacity Utilization</span>
                    <span className="font-mono font-semibold">
                      {wh.utilizationPct}% of {(wh.capacityUnits || 10000).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full transition-all"
                      style={{ width: `${Math.min(100, wh.utilizationPct || 10)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setInspectWarehouseId(wh._id)}
                  className="text-xs font-semibold text-indigo-600 hover:underline inline-flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Inspect Warehouse Stock & Performance →
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inspect Warehouse Modal */}
      <ModalDialog
        isOpen={Boolean(inspectWarehouseId)}
        onClose={() => setInspectWarehouseId(null)}
        title={`Warehouse Breakdown — ${warehouseDetails?.name || ''}`}
        maxWidth="max-w-3xl"
      >
        {warehouseDetails && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
              <div>
                <p className="text-slate-400">Completed Sales Orders</p>
                <p className="text-sm font-bold font-mono mt-0.5">
                  {warehouseDetails.performance?.totalSalesCount || 0}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Realized Hub Revenue</p>
                <p className="text-sm font-bold font-mono text-indigo-600 mt-0.5">
                  {formatCurrency(warehouseDetails.performance?.totalRevenue || 0)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Inventory Valuation</p>
                <p className="text-sm font-bold font-mono text-emerald-600 mt-0.5">
                  {formatCurrency(warehouseDetails.stockValuation || 0)}
                </p>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-[11px] uppercase text-slate-400">
                    <th className="py-2">SKU</th>
                    <th className="py-2">Product Name</th>
                    <th className="py-2">Bin</th>
                    <th className="py-2 text-right">Available Qty</th>
                    <th className="py-2 text-right">Valuation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(warehouseDetails.inventory || []).slice(0, 35).map((item) => (
                    <tr key={item._id}>
                      <td className="py-2 font-mono text-indigo-600">{item.product?.sku}</td>
                      <td className="py-2 font-medium">{item.product?.name}</td>
                      <td className="py-2 font-mono text-slate-400">{item.binLocation}</td>
                      <td className="py-2 text-right font-mono font-bold">{item.quantity}</td>
                      <td className="py-2 text-right font-mono">{formatCurrency(item.valuation)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Add Warehouse Modal */}
      <ModalDialog
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register New Warehouse Facility"
        maxWidth="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate(formData);
          }}
          className="space-y-3.5 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Warehouse Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Pune West Distribution Hub"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Unique Code *</label>
              <input
                type="text"
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                placeholder="e.g. WH-PUN-04"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Manager Name</label>
              <input
                type="text"
                value={formData.managerName}
                onChange={(e) => setFormData({ ...formData, managerName: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Capacity (Units)</label>
              <input
                type="number"
                min="100"
                value={formData.capacityUnits}
                onChange={(e) => setFormData({ ...formData, capacityUnits: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="pt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              Create Warehouse
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

export function PaymentsPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [partyTypeFilter, setPartyTypeFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    partyType: 'CUSTOMER',
    customerId: '',
    supplierId: '',
    amount: '',
    paymentMethod: 'UPI',
    referenceNumber: '',
    notes: '',
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-dropdown'],
    queryFn: async () => {
      const res = await api.get('/customers?limit=100');
      return res.data.data || [];
    },
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers-dropdown'],
    queryFn: async () => {
      const res = await api.get('/suppliers?limit=100');
      return res.data.data || [];
    },
  });

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      setModalOpen(true);
      searchParams.delete('action');
      setSearchParams(searchParams);
    }
  }, [searchParams, setSearchParams]);

  const { data: paymentsRes, isLoading } = useQuery({
    queryKey: ['payments', page, search, partyTypeFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        search,
        partyType: partyTypeFilter,
      });
      const res = await api.get(`/payments?${params.toString()}`);
      return res.data;
    },
  });

  const recordPaymentMutation = useMutation({
    mutationFn: (payload) => api.post('/payments', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-overview'] });
      toast.success(res.data.message);
      setModalOpen(false);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to record payment'),
  });

  const payments = paymentsRes?.data || [];
  const pagination = paymentsRes?.pagination || { page: 1, totalPages: 1, total: 0, limit: 20 };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centralized Payments & Settlements"
        subtitle="Record customer collections and supplier disbursements with overpayment protection and automatic balance reconciliation."
        badge={`${pagination.total || 0} Transactions`}
        actions={
          <button
            type="button"
            onClick={() => {
              setFormData({
                partyType: 'CUSTOMER',
                customerId: customers.find((c) => c.outstandingBalance > 0)?._id || customers[0]?._id || '',
                supplierId: suppliers.find((s) => s.outstandingBalance > 0)?._id || suppliers[0]?._id || '',
                amount: '',
                paymentMethod: 'UPI',
                referenceNumber: `TXN-${Math.floor(100000 + Math.random() * 900000)}`,
                notes: 'Account balance settlement',
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Record Payment
          </button>
        }
      />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search payment number, reference #, or notes..."
          className="w-full sm:w-96"
        />
        <select
          value={partyTypeFilter}
          onChange={(e) => {
            setPartyTypeFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-56 px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Parties (Inflows & Outflows)</option>
          <option value="CUSTOMER">Customer Collections (Inflow)</option>
          <option value="SUPPLIER">Supplier Payments (Outflow)</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        {isLoading ? (
          <TableSkeleton rows={8} cols={7} />
        ) : payments.length === 0 ? (
          <EmptyState title="No payment records found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3.5 px-4">Payment #</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Party Type</th>
                  <th className="py-3.5 px-4">Customer / Supplier</th>
                  <th className="py-3.5 px-4">Method & Reference</th>
                  <th className="py-3.5 px-4 text-right">Amount (INR)</th>
                  <th className="py-3.5 px-4">Recorded By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((pay) => (
                  <tr key={pay._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-600">{pay.paymentNumber}</td>
                    <td className="py-3 px-4 text-slate-500">{formatDate(pay.paymentDate)}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          pay.partyType === 'CUSTOMER'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {pay.partyType === 'CUSTOMER' ? 'INFLOW (CUSTOMER)' : 'OUTFLOW (SUPPLIER)'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                      {pay.partyType === 'CUSTOMER'
                        ? pay.customer?.name || 'Walk-in Customer'
                        : pay.supplier?.companyName || 'Supplier'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold block">{pay.paymentMethod}</span>
                      <span className="font-mono text-[11px] text-slate-400">{pay.referenceNumber}</span>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold text-sm ${
                        pay.partyType === 'CUSTOMER' ? 'text-emerald-600' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {pay.partyType === 'CUSTOMER' ? '+' : '-'}
                      {formatCurrency(pay.amount)}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{pay.recordedBy?.name || 'System'}</td>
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

      {/* Record Payment Modal */}
      <ModalDialog
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Customer or Supplier Payment"
        subtitle="Validates against outstanding balance to prevent unintended overpayments."
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            recordPaymentMutation.mutate(formData);
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">Payment Direction *</label>
            <div className="grid grid-cols-2 gap-2">
              {['CUSTOMER', 'SUPPLIER'].map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => setFormData({ ...formData, partyType: pt })}
                  className={`py-2 px-3 rounded-lg font-bold border ${
                    formData.partyType === pt
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {pt === 'CUSTOMER' ? 'Customer Receipt' : 'Supplier Payment'}
                </button>
              ))}
            </div>
          </div>

          {formData.partyType === 'CUSTOMER' ? (
            <div>
              <label className="block font-semibold mb-1">Select Customer *</label>
              <select
                required
                value={formData.customerId}
                onChange={(e) => setFormData({ ...formData, customerId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">Choose Customer</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} — Due: {formatCurrency(c.outstandingBalance)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block font-semibold mb-1">Select Supplier *</label>
              <select
                required
                value={formData.supplierId}
                onChange={(e) => setFormData({ ...formData, supplierId: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">Choose Supplier</option>
                {suppliers.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.companyName} — Due: {formatCurrency(s.outstandingBalance)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Amount (INR) *</label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Payment Method *</label>
              <select
                value={formData.paymentMethod}
                onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">NEFT / RTGS / IMPS</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="CHEQUE">Cheque</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Transaction Reference / UTR #</label>
            <input
              type="text"
              value={formData.referenceNumber}
              onChange={(e) => setFormData({ ...formData, referenceNumber: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="pt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={recordPaymentMutation.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              {recordPaymentMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Payment
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
