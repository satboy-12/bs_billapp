import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { db } from '../db/database';
import { formatINR } from '../lib/money';
import type { Bill, Payment } from '../types/models';

export const ReportsPage: React.FC = () => {
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  useEffect(() => {
    Promise.all([db.bills.toArray(), db.payments.toArray()]).then(([b, p]) => {
      setBills(b.filter((x) => x.status !== 'cancelled'));
      setPayments(p);
    });
  }, []);

  const totalTaxPaise = bills.reduce((s, b) => s + b.totalTaxPaise, 0);
  const totalDiscountPaise = bills.reduce(
    (s, b) => s + b.discountAmountPaise + b.voucherDiscountPaise,
    0
  );
  const methodTotals = ['cash', 'upi', 'cheque', 'other'].map((m) => ({
    method: m.toUpperCase(),
    amount: Math.round(
      payments.filter((p) => p.method === m).reduce((s, p) => s + p.amountPaise, 0) / 100
    ),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Reports & Analytics</h1>
        <p className="text-sm text-slate-500">Financial breakdown computed locally from IndexedDB</p>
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
