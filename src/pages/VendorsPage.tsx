import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Edit2,
  Eye,
  Plus,
  Search,
  UserCheck,
  UserX,
  X,
  Trash2,
} from 'lucide-react';
import { db } from '../db/database';
import { formatINR } from '../lib/money';
import {
  createVendor,
  deleteVendor,
  setVendorStatus,
  updateVendor,
  type VendorInput,
} from '../services/vendors';
import type { Bill, Payment, Vendor } from '../types/models';

const EMPTY_FORM: VendorInput = {
  businessName: '',
  contactPerson: '',
  phone: '',
  whatsapp: '',
  email: '',
  address: '',
  gstin: '',
  category: '',
  notes: '',
  status: 'active',
};

export const VendorsPage: React.FC = () => {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [showForm, setShowForm] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [form, setForm] = useState<VendorInput>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [viewingVendor, setViewingVendor] = useState<Vendor | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    const [vList, bList, pList] = await Promise.all([
      db.vendors.orderBy('createdAt').reverse().toArray(),
      db.bills.toArray(),
      db.payments.orderBy('createdAt').reverse().toArray(),
    ]);
    setVendors(vList);
    setBills(bList);
    setPayments(pList);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const vendorStats = useMemo(() => {
    const map = new Map<
      string,
      { invoicedPaise: number; paidPaise: number; balancePaise: number; invoiceCount: number }
    >();
    for (const b of bills) {
      if (b.recipientType !== 'VENDOR' || !b.vendorId || b.status === 'cancelled') continue;
      const cur = map.get(b.vendorId) ?? {
        invoicedPaise: 0,
        paidPaise: 0,
        balancePaise: 0,
        invoiceCount: 0,
      };
      cur.invoicedPaise += b.grandTotalPaise;
      cur.paidPaise += b.paidAmountPaise;
      cur.balancePaise += b.balancePaise;
      cur.invoiceCount += 1;
      map.set(b.vendorId, cur);
    }
    return map;
  }, [bills]);

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.businessName.toLowerCase().includes(q) ||
        v.vendorCode.toLowerCase().includes(q) ||
        v.phone.toLowerCase().includes(q) ||
        (v.contactPerson ?? '').toLowerCase().includes(q) ||
        (v.email ?? '').toLowerCase().includes(q) ||
        (v.gstin ?? '').toLowerCase().includes(q) ||
        (v.category ?? '').toLowerCase().includes(q)
      );
    });
  }, [vendors, search, statusFilter]);

  const openCreate = () => {
    setEditingVendor(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setShowForm(true);
  };

  const openEdit = (v: Vendor) => {
    setEditingVendor(v);
    setForm({
      businessName: v.businessName,
      contactPerson: v.contactPerson ?? '',
      phone: v.phone,
      whatsapp: v.whatsapp ?? '',
      email: v.email ?? '',
      address: v.address ?? '',
      gstin: v.gstin ?? '',
      category: v.category ?? '',
      notes: v.notes ?? '',
      status: v.status,
    });
    setFormError('');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingVendor) {
        await updateVendor(editingVendor.id, form);
        setFeedback({ type: 'success', text: `Updated vendor "${form.businessName}".` });
      } else {
        const created = await createVendor(form);
        setFeedback({
          type: 'success',
          text: `Registered vendor "${created.businessName}" (${created.vendorCode}).`,
        });
      }
      setShowForm(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save vendor.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (v: Vendor) => {
    try {
      const nextStatus = v.status === 'active' ? 'inactive' : 'active';
      await setVendorStatus(v.id, nextStatus);
      setFeedback({
        type: 'success',
        text: `Vendor "${v.businessName}" marked as ${nextStatus}.`,
      });
      await loadData();
      if (viewingVendor?.id === v.id) {
        setViewingVendor({ ...v, status: nextStatus });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update status.',
      });
    }
  };

  const handleDelete = async (v: Vendor) => {
    try {
      await deleteVendor(v.id);
      setFeedback({ type: 'success', text: `Deleted vendor "${v.businessName}".` });
      if (viewingVendor?.id === v.id) setViewingVendor(null);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cannot delete vendor.',
      });
    }
  };

  const viewingBills = useMemo(() => {
    if (!viewingVendor) return [];
    return bills
      .filter((b) => b.recipientType === 'VENDOR' && b.vendorId === viewingVendor.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [bills, viewingVendor]);

  const viewingPayments = useMemo(() => {
    if (!viewingVendor) return [];
    const billIds = new Set(viewingBills.map((b) => b.id));
    return payments.filter((p) => billIds.has(p.billId));
  }, [payments, viewingBills, viewingVendor]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Vendors</h2>
          <p className="text-sm text-slate-500">
            Manage vendor directory, GSTIN details, and vendor invoice balances
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-red-700"
        >
          <Plus className="h-4 w-4" />
          Add Vendor
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="ml-4 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by business name, vendor ID, phone, GSTIN, category..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-red-500 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          {(['all', 'active', 'inactive'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Vendor Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Vendor ID</th>
                <th className="px-4 py-3">Business Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Category / GSTIN</th>
                <th className="px-4 py-3 text-right">Invoiced</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVendors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No vendors found. Click &ldquo;Add Vendor&rdquo; to register one.
                  </td>
                </tr>
              ) : (
                filteredVendors.map((v) => {
                  const st = vendorStats.get(v.id);
                  const hasBills = (st?.invoiceCount ?? 0) > 0;
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                        {v.vendorCode}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{v.businessName}</div>
                        {v.contactPerson && (
                          <div className="text-xs text-slate-500">{v.contactPerson}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800">{v.phone}</div>
                        {v.email && <div className="text-xs text-slate-500">{v.email}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-700">{v.category || '—'}</div>
                        {v.gstin && (
                          <div className="font-mono text-xs text-slate-500">{v.gstin}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {formatINR(st?.invoicedPaise ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-amber-700">
                        {formatINR(st?.balancePaise ?? 0)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            v.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {v.status === 'active' ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setViewingVendor(v)}
                            title="View details"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => openEdit(v)}
                            title="Edit vendor"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleToggleStatus(v)}
                            title={v.status === 'active' ? 'Deactivate' : 'Activate'}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            {v.status === 'active' ? (
                              <UserX className="h-4 w-4 text-amber-600" />
                            ) : (
                              <UserCheck className="h-4 w-4 text-emerald-600" />
                            )}
                          </button>
                          {!hasBills && (
                            <button
                              onClick={() => handleDelete(v)}
                              title="Delete vendor"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Vendor Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-red-600" />
                <h3 className="text-lg font-bold text-slate-900">
                  {editingVendor ? `Edit Vendor (${editingVendor.vendorCode})` : 'Register New Vendor'}
                </h3>
              </div>
              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Business / Vendor Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.businessName}
                    onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Mobile Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    WhatsApp Number
                  </label>
                  <input
                    type="text"
                    value={form.whatsapp}
                    onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                    placeholder="Same as mobile if blank"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Vendor / Contact Name
                  </label>
                  <input
                    type="text"
                    value={form.contactPerson}
                    onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    GST Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                    placeholder="e.g. 33AAAAA0000A1Z5"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm uppercase focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Vendor Category
                  </label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="e.g. Sound & Lighting, Catering, Logistics"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Location / Address (Optional)
                </label>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as 'active' | 'inactive' })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Notes</label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingVendor ? 'Update Vendor' : 'Save Vendor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Vendor Details Modal */}
      {viewingVendor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    {viewingVendor.vendorCode}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      viewingVendor.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {viewingVendor.status}
                  </span>
                </div>
                <h3 className="mt-1 text-xl font-bold text-slate-900">
                  {viewingVendor.businessName}
                </h3>
              </div>
              <button
                onClick={() => setViewingVendor(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-6 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <span className="text-slate-500">Contact Person:</span>{' '}
                <span className="font-medium text-slate-900">
                  {viewingVendor.contactPerson || '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Mobile:</span>{' '}
                <span className="font-medium text-slate-900">{viewingVendor.phone}</span>
              </div>
              <div>
                <span className="text-slate-500">Email:</span>{' '}
                <span className="font-medium text-slate-900">{viewingVendor.email || '—'}</span>
              </div>
              <div>
                <span className="text-slate-500">GSTIN:</span>{' '}
                <span className="font-mono font-medium text-slate-900">
                  {viewingVendor.gstin || '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Category:</span>{' '}
                <span className="font-medium text-slate-900">{viewingVendor.category || '—'}</span>
              </div>
              <div>
                <span className="text-slate-500">Address:</span>{' '}
                <span className="font-medium text-slate-900">{viewingVendor.address || '—'}</span>
              </div>
              {viewingVendor.notes && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500">Notes:</span>{' '}
                  <span className="text-slate-800">{viewingVendor.notes}</span>
                </div>
              )}
            </div>

            {/* Financial Summary */}
            <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="text-xs text-slate-500">Total Invoiced</div>
                <div className="mt-1 text-lg font-bold text-slate-900">
                  {formatINR(vendorStats.get(viewingVendor.id)?.invoicedPaise ?? 0)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="text-xs text-slate-500">Total Received</div>
                <div className="mt-1 text-lg font-bold text-emerald-700">
                  {formatINR(vendorStats.get(viewingVendor.id)?.paidPaise ?? 0)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="text-xs text-slate-500">Outstanding Balance</div>
                <div className="mt-1 text-lg font-bold text-amber-700">
                  {formatINR(vendorStats.get(viewingVendor.id)?.balancePaise ?? 0)}
                </div>
              </div>
            </div>

            {/* Associated Invoices */}
            <h4 className="mb-2 text-sm font-bold text-slate-900">
              Associated Invoices ({viewingBills.length})
            </h4>
            <div className="mb-6 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Invoice #</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Event</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2 text-right">Balance</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewingBills.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                        No invoices for this vendor yet.
                      </td>
                    </tr>
                  ) : (
                    viewingBills.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 font-mono font-semibold">{b.billNumber}</td>
                        <td className="px-3 py-2">{b.billDate}</td>
                        <td className="px-3 py-2">{b.eventName}</td>
                        <td className="px-3 py-2 text-right">{formatINR(b.grandTotalPaise)}</td>
                        <td className="px-3 py-2 text-right">{formatINR(b.balancePaise)}</td>
                        <td className="px-3 py-2 capitalize">{b.status}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Payment History */}
            <h4 className="mb-2 text-sm font-bold text-slate-900">
              Payment History ({viewingPayments.length})
            </h4>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Receipt #</th>
                    <th className="px-3 py-2">Invoice #</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Method</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewingPayments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                        No payments recorded yet.
                      </td>
                    </tr>
                  ) : (
                    viewingPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2 font-mono">{p.receiptNumber}</td>
                        <td className="px-3 py-2 font-mono">{p.billNumber}</td>
                        <td className="px-3 py-2">{p.paymentDate}</td>
                        <td className="px-3 py-2 uppercase">{p.method}</td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                          {formatINR(p.amountPaise)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
