import React, { useEffect, useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { db } from '../db/database';
import { formatINR } from '../lib/money';
import type { Bill, Payment, RecipientType } from '../types/models';

function getBillRecipientType(b: Bill): RecipientType {
  if (b.recipientType) return b.recipientType;
  return b.participantType === 'academy' ? 'ACADEMY' : 'PARTICIPANT';
}

export const ReportsPage: React.FC = () => {
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [recipientFilter, setRecipientFilter] = useState<'ALL' | RecipientType>('ALL');

  useEffect(() => {
    Promise.all([db.bills.toArray(), db.payments.toArray()]).then(([b, p]) => {
      setBills(b.filter((x) => x.status !== 'cancelled'));
      setPayments(p);
    });
  }, []);

  const filteredBills = useMemo(() => {
    if (recipientFilter === 'ALL') return bills;
    return bills.filter((b) => getBillRecipientType(b) === recipientFilter);
  }, [bills, recipientFilter]);

  const filteredPayments = useMemo(() => {
    if (recipientFilter === 'ALL') return payments;
    const ids = new Set(filteredBills.map((b) => b.id));
    return payments.filter((p) => ids.has(p.billId));
  }, [payments, filteredBills, recipientFilter]);

  const totalInvoicedPaise = filteredBills.reduce((s, b) => s + b.grandTotalPaise, 0);
  const totalReceivedPaise = filteredBills.reduce((s, b) => s + b.paidAmountPaise, 0);
  const totalOutstandingPaise = filteredBills.reduce((s, b) => s + b.balancePaise, 0);
  const totalTaxPaise = filteredBills.reduce((s, b) => s + b.totalTaxPaise, 0);
  const totalDiscountPaise = filteredBills.reduce(
    (s, b) => s + b.discountAmountPaise + b.voucherDiscountPaise,
    0
  );
  const methodTotals = ['cash', 'upi', 'cheque', 'other'].map((m) => ({
    method: m.toUpperCase(),
    amount: Math.round(
      filteredPayments.filter((p) => p.method === m).reduce((s, p) => s + p.amountPaise, 0) / 100
    ),
  }));

  const vendorBills = bills.filter((b) => getBillRecipientType(b) === 'VENDOR');
  const vendorInvoiced = vendorBills.reduce((s, b) => s + b.grandTotalPaise, 0);
  const vendorReceived = vendorBills.reduce((s, b) => s + b.paidAmountPaise, 0);
  const vendorOutstanding = vendorBills.reduce((s, b) => s + b.balancePaise, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports & Analytics</h1>
          <p className="text-sm text-slate-500">Financial breakdown computed locally from IndexedDB</p>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
          {(
            [
              { value: 'ALL', label: 'All' },
              { value: 'PARTICIPANT', label: 'Participants' },
              { value: 'ACADEMY', label: 'Academies' },
              { value: 'VENDOR', label: 'Vendors' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              onClick={() => setRecipientFilter(opt.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                recipientFilter === opt.value
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500 font-medium">Invoiced Amount</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{formatINR(totalInvoicedPaise)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500 font-medium">Received Amount</div>
          <div className="text-xl font-bold text-emerald-700 mt-1">{formatINR(totalReceivedPaise)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500 font-medium">Outstanding Balance</div>
          <div className="text-xl font-bold text-amber-700 mt-1">{formatINR(totalOutstandingPaise)}</div>
        </div>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
          Vendor Summary ({vendorBills.length} Invoices)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-slate-500">Vendor Invoiced:</span>{' '}
            <span className="font-bold text-slate-900">{formatINR(vendorInvoiced)}</span>
          </div>
          <div>
            <span className="text-slate-500">Vendor Received:</span>{' '}
            <span className="font-bold text-emerald-700">{formatINR(vendorReceived)}</span>
          </div>
          <div>
            <span className="text-slate-500">Vendor Outstanding:</span>{' '}
            <span className="font-bold text-amber-700">{formatINR(vendorOutstanding)}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500 font-medium">Total GST Collected/Billed</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{formatINR(totalTaxPaise)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500 font-medium">Total Discounts & Vouchers</div>
          <div className="text-xl font-bold text-slate-900 mt-1">
            {formatINR(totalDiscountPaise)}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500 font-medium">Paid Invoices</div>
          <div className="text-xl font-bold text-emerald-700 mt-1">
            {bills.filter((b) => b.status === 'paid').length} / {bills.length}
          </div>
        </div>
      </div>

      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900 mb-4">
          Collections by Payment Method (INR)
        </h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={methodTotals}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="method" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="amount" name="Collected (INR)" fill="#C81E1E" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
