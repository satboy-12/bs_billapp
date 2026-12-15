import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Download, Printer, History, Search } from 'lucide-react';
import { db, ensureDefaultSettings } from '../db/database';
import { calculateInvoiceTotals, formatINR, rupeesToPaise } from '../lib/money';
import { createBillTransactional } from '../services/billing';
import { generateInvoicePdf } from '../services/pdf';
import type {
  Bill,
  BillRevision,
  DiscountType,
  GstMode,
  Participant,
} from '../types/models';

export const InvoicesPage: React.FC = () => {
  const [bills, setBills] = useState<Bill[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showQuickParticipant, setShowQuickParticipant] = useState(false);
  const [quickPart, setQuickPart] = useState({
    type: 'individual' as 'individual' | 'academy',
    name: '',
    phone: '',
  });
  const [revisionsModal, setRevisionsModal] = useState<{
    bill: Bill;
    revisions: BillRevision[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    participantId: '',
    billDate: today,
    dueDate: today,
    eventName: '',
    eventType: '',
    eventDate: '',
    venue: '',
    discountType: 'none' as DiscountType,
    discountInput: '0',
    voucherCode: '',
    gstMode: 'cgst_sgst' as GstMode,
    cgstRate: 9,
    sgstRate: 9,
    igstRate: 18,
    terms: '',
    notes: '',
  });

  const [items, setItems] = useState<Array<{ description: string; quantity: number; rateRupees: string }>>([
    { description: '', quantity: 1, rateRupees: '' },
  ]);

  const load = async () => {
    const [b, p, settings] = await Promise.all([
      db.bills.orderBy('createdAt').reverse().toArray(),
      db.participants.where('status').equals('active').toArray(),
      ensureDefaultSettings(),
    ]);
    setBills(b);
    setParticipants(p);
    setForm((prev) => ({
      ...prev,
      cgstRate: settings.defaultCgstRate,
      sgstRate: settings.defaultSgstRate,
      igstRate: settings.defaultIgstRate,
      terms: prev.terms || settings.defaultTerms,
    }));
  };

  useEffect(() => {
    load();
  }, []);

  const parsedItems = items.map((it) => ({
    description: it.description,
    quantity: Number(it.quantity) || 0,
    ratePaise: rupeesToPaise(it.rateRupees || '0'),
  }));

  const discountVal =
    form.discountType === 'fixed'
      ? rupeesToPaise(form.discountInput || '0')
      : parseFloat(form.discountInput || '0') || 0;

  const previewTotals = calculateInvoiceTotals({
    items: parsedItems,
    discountType: form.discountType,
    discountValue: discountVal,
    gstMode: form.gstMode,
    cgstRatePercent: form.cgstRate,
    sgstRatePercent: form.sgstRate,
    igstRatePercent: form.igstRate,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      let targetParticipantId = form.participantId;
      if (!targetParticipantId && quickPart.name.trim() && quickPart.phone.trim()) {
        const now = new Date().toISOString();
        targetParticipantId = crypto.randomUUID();
        await db.participants.add({
          id: targetParticipantId,
          type: quickPart.type,
          name: quickPart.name.trim(),
          phone: quickPart.phone.trim(),
          status: 'active',
          createdAt: now,
          updatedAt: now,
        });
        setQuickPart({ type: 'individual', name: '', phone: '' });
        setShowQuickParticipant(false);
      }
      if (!targetParticipantId) {
        setError('Please select a participant or fill in Quick Add (Name & Phone).');
        return;
      }
      await createBillTransactional({
        participantId: targetParticipantId,
        billDate: form.billDate,
        dueDate: form.dueDate,
        eventName: form.eventName,
        eventType: form.eventType,
        eventDate: form.eventDate,
        venue: form.venue,
        items: parsedItems,
        discountType: form.discountType,
        discountValue: discountVal,
        voucherCode: form.voucherCode,
        gstMode: form.gstMode,
        cgstRatePercent: form.cgstRate,
        sgstRatePercent: form.sgstRate,
        igstRatePercent: form.igstRate,
        terms: form.terms,
        notes: form.notes,
      });
      setShowCreate(false);
      setItems([{ description: '', quantity: 1, rateRupees: '' }]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invoice.');
    }
  };

  const handleDownloadPdf = async (bill: Bill, mode: 'download' | 'print') => {
    const [billItems, participant, settings] = await Promise.all([
      db.bill_items.where('billId').equals(bill.id).sortBy('sortOrder'),
      db.participants.get(bill.participantId),
      ensureDefaultSettings(),
    ]);
    const doc = await generateInvoicePdf(bill, billItems, participant, settings);
    if (mode === 'download') {
      doc.save(`${bill.billNumber.replace(/\//g, '-')}.pdf`);
    } else {
      doc.autoPrint();
      window.open(doc.output('bloburl'), '_blank');
    }
    await db.share_logs.add({
      id: crypto.randomUUID(),
      entityType: 'bill',
      entityId: bill.id,
      channel: mode === 'download' ? 'pdf_download' : 'print',
      createdAt: new Date().toISOString(),
    });
  };

  const viewRevisions = async (bill: Bill) => {
    const revs = await db.bill_revisions.where('billId').equals(bill.id).sortBy('revisionNumber');
    setRevisionsModal({ bill, revisions: revs });
  };

  const filtered = bills.filter((b) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      b.billNumber.toLowerCase().includes(q) ||
      b.participantName.toLowerCase().includes(q) ||
      b.eventName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Invoices</h1>
          <p className="text-sm text-slate-500">Create GST-compliant invoices with revision tracking</p>
        </div>
        <button
          onClick={() => {
            setError(null);
            setShowCreate(true);
          }}
          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg flex items-center gap-2 self-start"
        >
          <Plus className="w-4 h-4" /> Create Invoice
        </button>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by invoice #, participant, or event..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-slate-900 mb-4">New Tax Invoice</h2>
            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                {error}
              </div>
            )}
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-700">
                      Participant *
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowQuickParticipant(!showQuickParticipant)}
                      className="text-[11px] font-semibold text-red-600 hover:underline"
                    >
                      {showQuickParticipant ? 'Close' : '+ Quick Add'}
                    </button>
                  </div>
                  <select
                    required={!showQuickParticipant}
                    value={form.participantId}
                    onChange={(e) => setForm({ ...form, participantId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="">
                      {participants.length === 0
                        ? 'No participants — click + Quick Add'
                        : 'Select participant...'}
                    </option>
                    {participants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.type})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Invoice Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.billDate}
                    onChange={(e) => setForm({ ...form, billDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              {showQuickParticipant && (
                <div className="p-3 bg-red-50/60 border border-red-200 rounded-xl grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">Type</label>
                    <select
                      value={quickPart.type}
                      onChange={(e) =>
                        setQuickPart({ ...quickPart, type: e.target.value as 'individual' | 'academy' })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    >
                      <option value="individual">Individual</option>
                      <option value="academy">Academy</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">Name *</label>
                    <input
                      type="text"
                      placeholder="Participant / Academy"
                      value={quickPart.name}
                      onChange={(e) => setQuickPart({ ...quickPart, name: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">Phone *</label>
                    <input
                      type="text"
                      placeholder="Phone number"
                      value={quickPart.phone}
                      onChange={(e) => setQuickPart({ ...quickPart, phone: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!quickPart.name.trim() || !quickPart.phone.trim()) return;
                      const now = new Date().toISOString();
                      const id = crypto.randomUUID();
                      await db.participants.add({
                        id,
                        type: quickPart.type,
                        name: quickPart.name.trim(),
                        phone: quickPart.phone.trim(),
                        status: 'active',
                        createdAt: now,
                        updatedAt: now,
                      });
                      await load();
                      setForm((prev) => ({ ...prev, participantId: id }));
                      setQuickPart({ type: 'individual', name: '', phone: '' });
                      setShowQuickParticipant(false);
                    }}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg"
                  >
                    Add & Select
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Event Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.eventName}
                    onChange={(e) => setForm({ ...form, eventName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Event Type</label>
                  <input
                    type="text"
                    value={form.eventType}
                    onChange={(e) => setForm({ ...form, eventType: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Venue</label>
                  <input
                    type="text"
                    value={form.venue}
                    onChange={(e) => setForm({ ...form, venue: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-700 uppercase">
                    Line Items
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setItems([...items, { description: '', quantity: 1, rateRupees: '' }])
                    }
                    className="text-xs font-medium text-red-600 hover:underline"
                  >
                    + Add Line Item
                  </button>
                </div>
                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        required
                        placeholder="Service / Item description"
                        value={item.description}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx].description = e.target.value;
                          setItems(next);
                        }}
                        className="col-span-6 px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
                      />
                      <input
                        type="number"
                        min={1}
                        required
                        placeholder="Qty"
                        value={item.quantity}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx].quantity = Number(e.target.value);
                          setItems(next);
                        }}
                        className="col-span-2 px-2 py-1.5 border border-slate-300 rounded-lg text-sm"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        required
                        placeholder="Rate (INR)"
                        value={item.rateRupees}
                        onChange={(e) => {
                          const next = [...items];
                          next[idx].rateRupees = e.target.value;
                          setItems(next);
                        }}
                        className="col-span-3 px-2 py-1.5 border border-slate-300 rounded-lg text-sm"
                      />
                      <button
                        type="button"
                        disabled={items.length === 1}
                        onClick={() => setItems(items.filter((_, i) => i !== idx))}
                        className="col-span-1 p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Discounts & GST */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Discount Type
                  </label>
                  <select
                    value={form.discountType}
                    onChange={(e) =>
                      setForm({ ...form, discountType: e.target.value as DiscountType })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="none">None</option>
                    <option value="fixed">Fixed (INR)</option>
                    <option value="percentage">Percentage (%)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Discount Value
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    disabled={form.discountType === 'none'}
                    value={form.discountInput}
                    onChange={(e) => setForm({ ...form, discountInput: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Voucher Code
                  </label>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={form.voucherCode}
                    onChange={(e) => setForm({ ...form, voucherCode: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">GST Mode</label>
                  <select
                    value={form.gstMode}
                    onChange={(e) => setForm({ ...form, gstMode: e.target.value as GstMode })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="none">No GST</option>
                    <option value="cgst_sgst">
                      CGST ({form.cgstRate}%) + SGST ({form.sgstRate}%)
                    </option>
                    <option value="igst">IGST ({form.igstRate}%)</option>
                  </select>
                </div>
              </div>

              {/* Totals Preview */}
              <div className="flex justify-end">
                <div className="w-full sm:w-72 text-sm space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subtotal:</span>
                    <span className="font-medium">{formatINR(previewTotals.subtotalPaise)}</span>
                  </div>
                  {previewTotals.discountAmountPaise > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount:</span>
                      <span>- {formatINR(previewTotals.discountAmountPaise)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Tax:</span>
                    <span>{formatINR(previewTotals.totalTaxPaise)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-base border-t border-slate-200 pt-1.5">
                    <span>Grand Total:</span>
                    <span className="text-red-700">{formatINR(previewTotals.grandTotalPaise)}</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium"
                >
                  Save Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {revisionsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-3">
              Revision History — {revisionsModal.bill.billNumber}
            </h2>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {revisionsModal.revisions.map((r) => (
                <div key={r.id} className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs">
                  <div className="font-semibold text-slate-900">
                    Revision #{r.revisionNumber} — {r.reason}
                  </div>
                  <div className="text-slate-500 mt-0.5">{r.createdAt}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => setRevisionsModal(null)}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No invoices found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Participant</th>
                  <th className="px-4 py-3">Event</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {b.billNumber}
                      <div className="text-xs font-normal text-slate-400">{b.billDate}</div>
                    </td>
                    <td className="px-4 py-3">{b.participantName}</td>
                    <td className="px-4 py-3 text-slate-600">{b.eventName}</td>
                    <td className="px-4 py-3 text-right font-medium">
                      {formatINR(b.grandTotalPaise)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-amber-700">
                      {formatINR(b.balancePaise)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                          b.status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : b.status === 'partial'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {b.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => handleDownloadPdf(b, 'download')}
                        className="p-1.5 text-slate-600 hover:text-red-600 bg-slate-100 rounded"
                        title="Download PDF"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDownloadPdf(b, 'print')}
                        className="p-1.5 text-slate-600 hover:text-red-600 bg-slate-100 rounded"
                        title="Print"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => viewRevisions(b)}
                        className="p-1.5 text-slate-600 hover:text-red-600 bg-slate-100 rounded"
                        title="Revision History"
                      >
                        <History className="w-4 h-4" />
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
