import React, { useEffect, useState } from 'react';
import { CreditCard, CheckCircle2 } from 'lucide-react';
import { db } from '../db/database';
import { formatINR, rupeesToPaise } from '../lib/money';
import { recordPaymentTransactional } from '../services/billing';
import type { Bill, Payment, PaymentMethod } from '../types/models';

export const PaymentsPage: React.FC = () => {
  const [openBills, setOpenBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [selectedBillId, setSelectedBillId] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const load = async () => {
    const [allBills, allPayments] = await Promise.all([
      db.bills.orderBy('createdAt').reverse().toArray(),
      db.payments.orderBy('createdAt').reverse().toArray(),
    ]);
    setOpenBills(allBills.filter((b) => b.balancePaise > 0 && b.status !== 'cancelled'));
    setPayments(allPayments);
  };

  useEffect(() => {
    load();
  }, []);

  const selectedBill = openBills.find((b) => b.id === selectedBillId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!selectedBill) {
      setError('Please select an invoice.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await recordPaymentTransactional({
        billId: selectedBill.id,
        paymentDate,
        amountPaise: rupeesToPaise(amountRupees),
        method,
        referenceNumber,
        notes,
      });
      setSuccessMsg(
        `Payment recorded! Generated receipt ${result.receipt.receiptNumber}. Remaining balance: ${formatINR(
          result.updatedBill.balancePaise
        )}.`
      );
      setSelectedBillId('');
      setAmountRupees('');
      setReferenceNumber('');
      setNotes('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
        <p className="text-sm text-slate-500">
          Atomic payment recording with automatic receipt generation
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-red-600" />
            Record Payment
          </h2>

          {error && (
            <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="mb-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pending Invoice *
              </label>
              <select
                required
                value={selectedBillId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedBillId(id);
                  const b = openBills.find((x) => x.id === id);
                  if (b) setAmountRupees((b.balancePaise / 100).toFixed(2));
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              >
                <option value="">Select invoice...</option>
                {openBills.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.billNumber} — {b.participantName} (Bal: {formatINR(b.balancePaise)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Amount (INR) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Date *
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Method *</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reference Number {(method === 'upi' || method === 'cheque') && '*'}
              </label>
              <input
                type="text"
                required={method === 'upi' || method === 'cheque'}
                placeholder={
                  method === 'upi'
                    ? 'UPI Transaction ID'
                    : method === 'cheque'
                      ? 'Cheque Number'
                      : 'Optional'
                }
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg text-sm transition disabled:opacity-50"
            >
              {submitting ? 'Processing...' : 'Record Payment & Generate Receipt'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Payment History</h2>
          </div>
          {payments.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No payments recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Receipt #</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-600">{p.paymentDate}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{p.billNumber}</td>
                      <td className="px-4 py-3 text-slate-700">{p.receiptNumber}</td>
                      <td className="px-4 py-3 uppercase text-xs font-medium text-slate-600">
                        {p.method}
                        {p.referenceNumber && (
                          <div className="text-[11px] text-slate-400 normal-case">
                            Ref: {p.referenceNumber}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                        {formatINR(p.amountPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
