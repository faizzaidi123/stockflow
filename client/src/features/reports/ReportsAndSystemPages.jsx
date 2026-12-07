import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FileSpreadsheet,
  FileText,
  Printer,
  Bell,
  CheckCheck,
  UserPlus,
  ShieldCheck,
  Edit3,
  History,
  Settings,
  Save,
  Lock,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import { setTheme } from '../../store';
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

const REPORT_TYPES = [
  { key: 'daily-sales', label: 'Daily Sales Report' },
  { key: 'monthly-sales', label: 'Monthly Sales Report' },
  { key: 'yearly-sales', label: 'Yearly Sales Report' },
  { key: 'purchases', label: 'Purchase Procurement Report' },
  { key: 'product-sales', label: 'Product-Wise Sales Report' },
  { key: 'category-revenue', label: 'Category-Wise Revenue Report' },
  { key: 'gross-profit', label: 'Gross Profit & WAC COGS Report' },
  { key: 'inventory-valuation', label: 'Inventory Valuation Report (WAC)' },
  { key: 'low-stock', label: 'Low-Stock & Out-of-Stock Report' },
  { key: 'customer-outstanding', label: 'Customer Receivables Report' },
  { key: 'supplier-outstanding', label: 'Supplier Payables Report' },
  { key: 'warehouse-inventory', label: 'Warehouse Inventory Report' },
  { key: 'payment-collection', label: 'Payment Collection Report' },
  { key: 'stock-movements', label: 'Stock Movement Audit Report' },
];

export function ReportsPage() {
  const { selectedWarehouseId } = useSelector((state) => state.ui);
  const [reportType, setReportType] = useState('monthly-sales');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data: reportData, isLoading } = useQuery({
    queryKey: ['reports', reportType, search, startDate, endDate, selectedWarehouseId],
    queryFn: async () => {
      const params = new URLSearchParams({ search });
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (selectedWarehouseId) params.set('warehouseId', selectedWarehouseId);
      const res = await api.get(`/reports/${reportType}?${params.toString()}`);
      return res.data.data;
    },
  });

  const handleExport = async (format) => {
    try {
      const params = new URLSearchParams({
        search,
        exportFormat: format,
      });
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (selectedWarehouseId) params.set('warehouseId', selectedWarehouseId);

      const res = await api.get(`/reports/${reportType}?${params.toString()}`, {
        responseType: 'blob',
      });
      const ext = format === 'excel' ? 'xlsx' : 'pdf';
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `StockFlow-${reportType}-report.${ext}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`Exported ${reportData?.title || reportType} as ${ext.toUpperCase()}`);
    } catch {
      toast.error('Export failed');
    }
  };

  const columns = reportData?.columns || [];
  const rows = reportData?.rows || [];
  const summary = reportData?.summary || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Enterprise Reports & Business Intelligence"
        subtitle="14 MongoDB aggregation reports with Weighted-Average Cost (WAC) gross profit tracking, Excel & PDF exports."
        badge="WAC Costing"
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Report
            </button>
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <FileText className="w-3.5 h-3.5 text-rose-600" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => handleExport('excel')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Excel (.xlsx)
            </button>
          </div>
        }
      />

      {/* Report Selector & Date Filter Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 no-print">
        <div className="lg:col-span-4">
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Select Report Module</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            {REPORT_TYPES.map((rt) => (
              <option key={rt.key} value={rt.key}>
                {rt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-4">
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Filter Rows</label>
          <SearchInput value={search} onChange={setSearch} placeholder="Filter inside report rows..." />
        </div>

        <div className="lg:col-span-2">
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">From Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
        </div>

        <div className="lg:col-span-2">
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">To Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
        </div>
      </div>

      {/* Dynamic Summary Cards */}
      {Object.keys(summary).length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {Object.entries(summary).map(([key, val]) => (
            <div
              key={key}
              className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {key.replace(/([A-Z])/g, ' $1').trim()}
              </p>
              <p className="mt-1 text-lg font-extrabold font-mono text-slate-900 dark:text-white">
                {typeof val === 'number' &&
                (key.toLowerCase().includes('revenue') ||
                  key.toLowerCase().includes('profit') ||
                  key.toLowerCase().includes('sales') ||
                  key.toLowerCase().includes('cogs') ||
                  key.toLowerCase().includes('valuation') ||
                  key.toLowerCase().includes('tax') ||
                  key.toLowerCase().includes('gst') ||
                  key.toLowerCase().includes('receivables') ||
                  key.toLowerCase().includes('payables') ||
                  key.toLowerCase().includes('value') ||
                  key.toLowerCase().includes('collections') ||
                  key.toLowerCase().includes('disbursements'))
                  ? formatCurrency(val)
                  : String(val)}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Report Data Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{reportData?.title}</h3>
          <span className="text-xs text-slate-400">{rows.length} rows</span>
        </div>

        {isLoading ? (
          <TableSkeleton rows={8} cols={6} />
        ) : rows.length === 0 ? (
          <EmptyState title="No data rows for the selected filters" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                  {columns.map((col) => (
                    <th key={col.key} className="py-3.5 px-4">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    {columns.map((col) => {
                      const val = row[col.key];
                      const isCurrencyCol =
                        col.label.includes('INR') ||
                        col.label.includes('Sales') ||
                        col.label.includes('Profit') ||
                        col.label.includes('COGS') ||
                        col.label.includes('Valuation') ||
                        col.label.includes('Cost') ||
                        col.label.includes('Price');
                      return (
                        <td
                          key={col.key}
                          className={`py-3 px-4 ${isCurrencyCol ? 'font-mono font-semibold' : ''}`}
                        >
                          {isCurrencyCol && typeof val === 'number' ? formatCurrency(val) : String(val ?? '—')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [filterType, setFilterType] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const { data: notifRes, isLoading } = useQuery({
    queryKey: ['notifications', filterType, unreadOnly],
    queryFn: async () => {
      const params = new URLSearchParams({
        type: filterType,
        unreadOnly: String(unreadOnly),
        limit: '100',
      });
      const res = await api.get(`/notifications?${params.toString()}`);
      return res.data;
    },
  });

  const markOneMutation = useMutation({
    mutationFn: (id) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-header'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => api.patch('/notifications/read-all'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-header'] });
      toast.success('All notifications marked as read');
    },
  });

  const notifications = notifRes?.data || [];
  const unreadCount = notifRes?.unreadCount || 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="In-App Notification Center"
        subtitle="Deduplicated operational alerts for low-stock thresholds, pending payments, stock transfers, and significant adjustments."
        badge={`${unreadCount} Unread`}
        actions={
          unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markAllMutation.mutate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white"
            >
              <CheckCheck className="w-4 h-4" />
              Mark All as Read
            </button>
          )
        }
      />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All Alert Categories</option>
          <option value="OUT_OF_STOCK">Out of Stock Alerts</option>
          <option value="LOW_STOCK">Low Stock Alerts</option>
          <option value="CUSTOMER_PAYMENT_DUE">Pending Customer Payments</option>
          <option value="SUPPLIER_PAYMENT_DUE">Pending Supplier Payments</option>
          <option value="PURCHASE_COMPLETED">Completed Purchases</option>
          <option value="STOCK_TRANSFER">Completed Stock Transfers</option>
          <option value="STOCK_ADJUSTMENT">Significant Stock Adjustments</option>
        </select>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600"
          />
          Show unread notifications only
        </label>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden shadow-xs">
        {isLoading ? (
          <TableSkeleton rows={6} cols={3} />
        ) : notifications.length === 0 ? (
          <EmptyState title="No notifications matching your filter" />
        ) : (
          notifications.map((n) => (
            <div
              key={n._id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                !n.isRead ? 'bg-indigo-50/30 dark:bg-indigo-950/20' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <StatusBadge status={n.severity} />
                  <span className="text-[11px] font-mono text-slate-400">{n.type}</span>
                  <span className="text-[11px] text-slate-400">• {formatDate(n.createdAt, true)}</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
              </div>

              <div className="shrink-0">
                {!n.isRead ? (
                  <button
                    type="button"
                    onClick={() => markOneMutation.mutate(n._id)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50"
                  >
                    Mark as Read
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Read</span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function UsersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    role: 'staff',
    department: 'Sales & Billing',
    assignedWarehouse: '',
    isActive: true,
  });

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users', search],
    queryFn: async () => {
      const res = await api.get(`/users?search=${encodeURIComponent(search)}`);
      return res.data.data || [];
    },
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => {
      const res = await api.get('/warehouses');
      return res.data.data || [];
    },
  });

  const saveUserMutation = useMutation({
    mutationFn: (payload) => {
      if (editingUser) return api.patch(`/users/${editingUser._id}`, payload);
      return api.post('/users', payload);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success(res.data.message);
      setModalOpen(false);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to save employee'),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee & Role Access Management"
        subtitle="Create employee accounts, assign Admin / Manager / Staff roles, bind default warehouses, and control account status."
        badge={`${users.length} Employees`}
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingUser(null);
              setFormData({
                name: '',
                email: '',
                password: '',
                phone: '',
                role: 'staff',
                department: 'POS & Billing',
                assignedWarehouse: warehouses[0]?._id || '',
                isActive: true,
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white"
          >
            <UserPlus className="w-4 h-4" />
            Add Employee
          </button>
        }
      />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search employee by name, email, or department..."
          className="max-w-md"
        />
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        {isLoading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3.5 px-4">Employee</th>
                  <th className="py-3.5 px-4">Role</th>
                  <th className="py-3.5 px-4">Department</th>
                  <th className="py-3.5 px-4">Assigned Warehouse</th>
                  <th className="py-3.5 px-4">Last Login</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900 dark:text-white block">{u.name}</span>
                      <span className="text-[11px] text-slate-400">{u.email}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        <ShieldCheck className="w-3 h-3" />
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-4">{u.department}</td>
                    <td className="py-3 px-4 font-mono">{u.assignedWarehouse?.code || 'All Hubs'}</td>
                    <td className="py-3 px-4 text-slate-500">{formatDate(u.lastLoginAt, true)}</td>
                    <td className="py-3 px-4 text-center">
                      <StatusBadge status={u.isActive ? 'Active' : 'Inactive'} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUser(u);
                          setFormData({
                            name: u.name,
                            email: u.email,
                            password: '',
                            phone: u.phone || '',
                            role: u.role,
                            department: u.department || 'Operations',
                            assignedWarehouse: u.assignedWarehouse?._id || '',
                            isActive: u.isActive,
                          });
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ModalDialog
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? `Edit Employee — ${editingUser.name}` : 'Create Employee Account'}
        maxWidth="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveUserMutation.mutate(formData);
          }}
          className="space-y-3.5 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Email Address *</label>
              <input
                type="email"
                required
                disabled={Boolean(editingUser)}
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                {editingUser ? 'New Password (Optional)' : 'Initial Password *'}
              </label>
              <input
                type="password"
                required={!editingUser}
                minLength={6}
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Access Role *</label>
              <select
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="staff">Staff (POS & Sales Only)</option>
                <option value="manager">Manager (Operations & Reports)</option>
                <option value="admin">Admin (Full System Access)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Department</label>
              <input
                type="text"
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Assigned Warehouse</label>
              <select
                value={formData.assignedWarehouse}
                onChange={(e) => setFormData({ ...formData, assignedWarehouse: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">All Warehouses</option>
                {warehouses.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {editingUser && (
            <label className="inline-flex items-center gap-2 font-semibold pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600"
              />
              Account is Active
            </label>
          )}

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
              disabled={saveUserMutation.isPending}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold"
            >
              Save Employee
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}

export function ActivityLogsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');

  const { data: logsRes, isLoading } = useQuery({
    queryKey: ['activity-logs', page, search, moduleFilter],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '30',
        search,
        module: moduleFilter,
      });
      const res = await api.get(`/activity-logs?${params.toString()}`);
      return res.data;
    },
  });

  const logs = logsRes?.data || [];
  const pagination = logsRes?.pagination || { page: 1, totalPages: 1, total: 0, limit: 30 };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Operational Activity Logs"
        subtitle="Immutable audit trail of user logins, product updates, purchases, POS sales, stock adjustments, and role changes."
        badge={`${pagination.total || 0} Events`}
      />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search user name, action code, or resource reference..."
          className="w-full sm:w-96"
        />
        <select
          value={moduleFilter}
          onChange={(e) => {
            setModuleFilter(e.target.value);
            setPage(1);
          }}
          className="w-full sm:w-52 px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
        >
          <option value="">All System Modules</option>
          <option value="Auth">Auth</option>
          <option value="Products">Products</option>
          <option value="Inventory">Inventory</option>
          <option value="Purchases">Purchases</option>
          <option value="Sales">Sales</option>
          <option value="Warehouses">Warehouses</option>
          <option value="Payments">Payments</option>
          <option value="User Management">User Management</option>
          <option value="Settings">Settings</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        {isLoading ? (
          <TableSkeleton rows={8} cols={6} />
        ) : logs.length === 0 ? (
          <EmptyState title="No activity logs found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3.5 px-4">Timestamp</th>
                  <th className="py-3.5 px-4">Actor & Role</th>
                  <th className="py-3.5 px-4">Module</th>
                  <th className="py-3.5 px-4">Action</th>
                  <th className="py-3.5 px-4">Resource Reference</th>
                  <th className="py-3.5 px-4">Recorded Changes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {formatDate(log.createdAt, true)}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 dark:text-white block">{log.userName}</span>
                      <span className="text-[10px] uppercase text-slate-400">{log.userRole}</span>
                    </td>
                    <td className="py-3 px-4 font-medium">{log.module}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {log.resourceReference}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                      {JSON.stringify(log.changes || {})}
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

export function SettingsPage() {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const { user } = useSelector((state) => state.auth);
  const { theme } = useSelector((state) => state.ui);
  const isAdmin = user?.role === 'admin';

  const [settingsForm, setSettingsForm] = useState(null);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });

  const { data: settingsData, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const res = await api.get('/settings');
      return res.data.data;
    },
  });

  useEffect(() => {
    if (settingsData) {
      setSettingsForm(settingsData);
    }
  }, [settingsData]);

  const saveSettingsMutation = useMutation({
    mutationFn: (payload) => api.patch('/settings', payload),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success(res.data.message);
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Failed to save settings'),
  });

  const changePwdMutation = useMutation({
    mutationFn: (payload) => api.post('/auth/change-password', payload),
    onSuccess: (res) => {
      toast.success(res.data.message);
      setPwdForm({ currentPassword: '', newPassword: '' });
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Password change failed'),
  });

  if (isLoading || !settingsForm) return <TableSkeleton rows={6} cols={4} />;

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        title="Enterprise Configuration & Settings"
        subtitle="Manage business profile, GST tax configuration, invoice numbering sequences, currency (INR), timezone (Asia/Kolkata), and security."
        badge="INR • Asia/Kolkata"
      />

      {/* Business & Invoice Configuration (Admin editable) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveSettingsMutation.mutate(settingsForm);
        }}
        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs space-y-6 text-xs"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Organization Profile & Tax Configuration
            </h3>
            <p className="text-slate-500 mt-0.5">
              Appears on A4 Tax Invoices, Purchase Orders, and Financial Reports.
            </p>
          </div>
          {isAdmin && (
            <button
              type="submit"
              disabled={saveSettingsMutation.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs"
            >
              {saveSettingsMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save Business Settings
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Registered Company Name</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={settingsForm.companyName || ''}
              onChange={(e) => setSettingsForm({ ...settingsForm, companyName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Company GSTIN</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={settingsForm.gstin || ''}
              onChange={(e) => setSettingsForm({ ...settingsForm, gstin: e.target.value.toUpperCase() })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Billing Email</label>
            <input
              type="email"
              disabled={!isAdmin}
              value={settingsForm.email || ''}
              onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Business Phone</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={settingsForm.phone || ''}
              onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Invoice Number Prefix</label>
            <input
              type="text"
              disabled={!isAdmin}
              value={settingsForm.invoicePrefix || 'INV-2026-'}
              onChange={(e) => setSettingsForm({ ...settingsForm, invoicePrefix: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Default Currency</label>
            <input
              type="text"
              disabled
              value="INR (₹) — Stored in Paise Minor Units"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Business Timezone</label>
            <input
              type="text"
              disabled
              value="Asia/Kolkata (UTC Timestamps)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Interface Theme Preference</label>
            <select
              value={theme}
              onChange={(e) => dispatch(setTheme(e.target.value))}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="light">Enterprise Light Mode</option>
              <option value="dark">Deep Slate Dark Mode</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="block font-semibold mb-1">Invoice Terms & Conditions</label>
            <textarea
              rows={3}
              disabled={!isAdmin}
              value={settingsForm.invoiceTerms || ''}
              onChange={(e) => setSettingsForm({ ...settingsForm, invoiceTerms: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
      </form>

      {/* Password Change Section */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          changePwdMutation.mutate(pwdForm);
        }}
        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs space-y-4 text-xs"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <Lock className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Change Account Password</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
          <div>
            <label className="block font-semibold mb-1">Current Password *</label>
            <input
              type="password"
              required
              value={pwdForm.currentPassword}
              onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">New Password (min 6 chars) *</label>
            <input
              type="password"
              required
              minLength={6}
              value={pwdForm.newPassword}
              onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>

        <div>
          <button
            type="submit"
            disabled={changePwdMutation.isPending}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white font-semibold"
          >
            {changePwdMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            Update Password
          </button>
        </div>
      </form>
    </div>
  );
}
