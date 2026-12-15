import React, { useEffect, useState } from 'react';
import { Plus, TicketPercent, ToggleLeft, ToggleRight } from 'lucide-react';
import { db } from '../db/database';
import { formatINR, rupeesToPaise } from '../lib/money';
import type { Voucher } from '../types/models';

export const VouchersPage: React.FC = () => {
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    code: '',
    description: '',
    discountType: 'fixed' as 'fixed' | 'percentage',
    discountValue: '',
    minBillRupees: '0',
    usageLimit: '',
    validUntil: '',
  });

  const load = async () => {
    const list = await db.vouchers.orderBy('code').toArray();
    setVouchers(list);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const valNum = parseFloat(form.discountValue) || 0;
    const discountValue =
      form.discountType === 'fixed' ? rupeesToPaise(valNum) : Math.min(100, Math.max(0, valNum));

    const id = crypto.randomUUID();
    await db.vouchers.add({
      id,
      code: form.code.trim().toUpperCase(),
      description: form.description.trim(),
      discountType: form.discountType,
      discountValue,
      minBillAmountPaise: rupeesToPaise(form.minBillRupees || '0'),
      usageLimit: form.usageLimit ? parseInt(form.usageLimit, 10) : undefined,
      usedCount: 0,
      validUntil: form.validUntil || undefined,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    await db.activity_logs.add({
      id: crypto.randomUUID(),
      action: 'CREATE_VOUCHER',
      entityType: 'voucher',
      entityId: id,
      summary: `Created voucher ${form.code.trim().toUpperCase()}`,
      createdAt: now,
    });
    setShowForm(false);
    setForm({
      code: '',
      description: '',
      discountType: 'fixed',
      discountValue: '',
      minBillRupees: '0',
      usageLimit: '',
      validUntil: '',
    });
    await load();
  };

  const toggleActive = async (v: Voucher) => {
    await db.vouchers.update(v.id, { isActive: !v.isActive, updatedAt: new Date().toISOString() });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Discount Vouchers</h1>
          <p className="text-sm text-slate-500">Create and manage promotional discount codes</p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> New Voucher
        </button>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Create Discount Voucher</h2>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Voucher Code *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. BSR10"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={form.discountType}
                    onChange={(e) =>
                      setForm({ ...form, discountType: e.target.value as 'fixed' | 'percentage' })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="fixed">Fixed (INR)</option>
                    <option value="percentage">Percentage (%)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {form.discountType === 'fixed' ? 'Amount (INR) *' : 'Percent (%) *'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.discountValue}
                    onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Min Bill (INR)
                  </label>
                  <input
                    type="number"
                    value={form.minBillRupees}
                    onChange={(e) => setForm({ ...form, minBillRupees: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Usage Limit
                  </label>
                  <input
                    type="number"
                    placeholder="Unlimited"
                    value={form.usageLimit}
                    onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Valid Until</label>
                <input
                  type="date"
                  value={form.validUntil}
                  onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium"
                >
                  Save Voucher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {vouchers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <TicketPercent className="w-8 h-8 text-slate-300" />
            No discount vouchers created yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Min Bill</th>
                  <th className="px-4 py-3">Usage</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Toggle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-slate-900">
                      {v.code}
                      {v.description && (
                        <div className="text-xs font-normal text-slate-500">{v.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {v.discountType === 'fixed'
                        ? formatINR(v.discountValue)
                        : `${v.discountValue}%`}
                    </td>
                    <td className="px-4 py-3">{formatINR(v.minBillAmountPaise)}</td>
                    <td className="px-4 py-3">
                      {v.usedCount} / {v.usageLimit ?? '∞'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          v.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {v.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => toggleActive(v)}
                        className="text-slate-600 hover:text-red-600"
                        title="Toggle Active"
                      >
                        {v.isActive ? (
                          <ToggleRight className="w-6 h-6 text-emerald-600 inline" />
                        ) : (
                          <ToggleLeft className="w-6 h-6 text-slate-400 inline" />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
