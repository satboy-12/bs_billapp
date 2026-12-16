import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Download, Printer, History, Search } from 'lucide-react';
import { db, ensureDefaultSettings } from '../db/database';
import { calculateInvoiceTotals, formatINR, rupeesToPaise } from '../lib/money';
import { createBillTransactional, recordPaymentTransactional } from '../services/billing';
import { createVendor, updateVendor } from '../services/vendors';
import { generateInvoicePdf } from '../services/pdf';
import type {
  Bill,
  BillRevision,
  DiscountType,
  GstMode,
  Participant,
  PaymentMethod,
  RecipientType,
  Vendor,
} from '../types/models';

export const InvoicesPage: React.FC = () => {
  const [bills, setBills] = useState<Bill[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showQuickParticipant, setShowQuickParticipant] = useState(false);
  const [showQuickVendor, setShowQuickVendor] = useState(false);
  const [editingVendorInInvoice, setEditingVendorInInvoice] = useState(false);
  const [vendorSearch, setVendorSearch] = useState('');
  const [quickVendor, setQuickVendor] = useState({
    businessName: '',
    contactPerson: '',
    phone: '',
    whatsapp: '',
    email: '',
    address: '',
    gstin: '',
    category: '',
    notes: '',
    status: 'active' as 'active' | 'inactive',
  });
  const [initialPaymentMode, setInitialPaymentMode] = useState<'unpaid' | 'advance' | 'full'>('unpaid');
  const [advanceRupees, setAdvanceRupees] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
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
    recipientType: 'PARTICIPANT' as RecipientType,
    participantId: '',
    vendorId: '',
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
    const [b, p, v, settings] = await Promise.all([
      db.bills.orderBy('createdAt').reverse().toArray(),
      db.participants.where('status').equals('active').toArray(),
      db.vendors.where('status').equals('active').toArray(),
      ensureDefaultSettings(),
    ]);
    setBills(b);
    setParticipants(p);
    setVendors(v);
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
      let targetVendorId = form.vendorId;

      if (form.recipientType === 'VENDOR') {
        if (!targetVendorId) {
          setError('Please select a vendor or register a new vendor.');
          return;
        }
      } else {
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
          setError('Please select a participant/academy or fill in Quick Add (Name & Phone).');
          return;
        }
      }

      const createdBill = await createBillTransactional({
        recipientType: form.recipientType,
        participantId: targetParticipantId,
        vendorId: form.recipientType === 'VENDOR' ? targetVendorId : null,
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

      if (initialPaymentMode === 'full' && createdBill.grandTotalPaise > 0) {
        await recordPaymentTransactional({
          billId: createdBill.id,
          paymentDate: form.billDate,
          amountPaise: createdBill.grandTotalPaise,
          method: paymentMethod,
          notes: 'Full payment recorded at invoice creation',
          idempotencyKey: crypto.randomUUID(),
        });
      } else if (initialPaymentMode === 'advance') {
        const advPaise = rupeesToPaise(advanceRupees || '0');
        if (advPaise > 0) {
          await recordPaymentTransactional({
            billId: createdBill.id,
            paymentDate: form.billDate,
            amountPaise: Math.min(advPaise, createdBill.grandTotalPaise),
            method: paymentMethod,
            notes: 'Advance payment recorded at invoice creation',
            idempotencyKey: crypto.randomUUID(),
          });
        }
      }

      setShowCreate(false);
      setItems([{ description: '', quantity: 1, rateRupees: '' }]);
      setInitialPaymentMode('unpaid');
      setAdvanceRupees('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invoice.');
    }
  };

  const handleDownloadPdf = async (bill: Bill, mode: 'download' | 'print') => {
    const [billItems, participant, vendor, settings] = await Promise.all([
      db.bill_items.where('billId').equals(bill.id).sortBy('sortOrder'),
      bill.participantId ? db.participants.get(bill.participantId) : Promise.resolve(undefined),
      bill.recipientType === 'VENDOR' && bill.vendorId
        ? db.vendors.get(bill.vendorId)
        : Promise.resolve(undefined),
      ensureDefaultSettings(),
    ]);
    const doc = await generateInvoicePdf(bill, billItems, participant, settings, vendor);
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
              {/* Recipient Type Selection */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Recipient Type *
                </label>
                <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
                  {(
                    [
                      { value: 'PARTICIPANT', label: 'Participant' },
                      { value: 'ACADEMY', label: 'Academy' },
                      { value: 'VENDOR', label: 'Vendor' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({
                          ...prev,
                          recipientType: opt.value,
                          participantId: '',
                          vendorId: '',
                        }));
                        setShowQuickParticipant(false);
                        setShowQuickVendor(false);
                        setEditingVendorInInvoice(false);
                        setQuickPart((qp) => ({
                          ...qp,
                          type: opt.value === 'ACADEMY' ? 'academy' : 'individual',
                        }));
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                        form.recipientType === opt.value
                          ? 'bg-white text-red-600 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {form.recipientType === 'VENDOR' ? (
                  <div className="sm:col-span-1">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700">
                        Vendor *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVendorInInvoice(false);
                          setQuickVendor({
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
                          });
                          setShowQuickVendor(!showQuickVendor);
                        }}
                        className="text-[11px] font-semibold text-red-600 hover:underline"
                      >
                        {showQuickVendor && !editingVendorInInvoice ? 'Close' : '+ New Vendor'}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={vendorSearch}
                      onChange={(e) => setVendorSearch(e.target.value)}
                      placeholder="Search vendor name, ID, phone..."
                      className="w-full px-3 py-1.5 mb-1.5 border border-slate-200 rounded-lg text-xs"
                    />
                    <select
                      required={!showQuickVendor}
                      value={form.vendorId}
                      onChange={(e) => {
                        setForm({ ...form, vendorId: e.target.value });
                        setEditingVendorInInvoice(false);
                      }}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    >
                      <option value="">
                        {vendors.length === 0
                          ? 'No vendors — click + New Vendor'
                          : 'Select vendor...'}
                      </option>
                      {vendors
                        .filter((v) => {
                          const q = vendorSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            v.businessName.toLowerCase().includes(q) ||
                            v.vendorCode.toLowerCase().includes(q) ||
                            v.phone.toLowerCase().includes(q) ||
                            (v.gstin ?? '').toLowerCase().includes(q)
                          );
                        })
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.businessName} ({v.vendorCode})
                          </option>
                        ))}
                    </select>
                  </div>
                ) : (
                  <div className="sm:col-span-1">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700">
                        {form.recipientType === 'ACADEMY' ? 'Academy *' : 'Participant *'}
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
                        {participants.filter((p) =>
                          form.recipientType === 'ACADEMY'
                            ? p.type === 'academy'
                            : p.type === 'individual'
                        ).length === 0
                          ? `No ${form.recipientType === 'ACADEMY' ? 'academies' : 'participants'} — click + Quick Add`
                          : `Select ${form.recipientType === 'ACADEMY' ? 'academy' : 'participant'}...`}
                      </option>
                      {participants
                        .filter((p) =>
                          form.recipientType === 'ACADEMY'
                            ? p.type === 'academy'
                            : p.type === 'individual'
                        )
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.type})
                          </option>
                        ))}
                    </select>
                  </div>
                )}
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

              {/* Selected Vendor Summary */}
              {form.recipientType === 'VENDOR' &&
                form.vendorId &&
                !showQuickVendor &&
                (() => {
                  const sel = vendors.find((v) => v.id === form.vendorId);
                  if (!sel) return null;
                  return (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-slate-900">
                          {sel.businessName}{' '}
                          <span className="font-mono text-slate-500">({sel.vendorCode})</span>
                        </div>
                        <div className="text-slate-600">
                          {sel.contactPerson ? `${sel.contactPerson} • ` : ''}
                          {sel.phone}
                          {sel.email ? ` • ${sel.email}` : ''}
                        </div>
                        {sel.address && <div className="text-slate-500">{sel.address}</div>}
                        {sel.gstin && (
                          <div className="font-mono text-slate-600">GSTIN: {sel.gstin}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingVendorInInvoice(true);
                          setQuickVendor({
                            businessName: sel.businessName,
                            contactPerson: sel.contactPerson ?? '',
                            phone: sel.phone,
                            whatsapp: sel.whatsapp ?? '',
                            email: sel.email ?? '',
                            address: sel.address ?? '',
                            gstin: sel.gstin ?? '',
                            category: sel.category ?? '',
                            notes: sel.notes ?? '',
                            status: sel.status,
                          });
                          setShowQuickVendor(true);
                        }}
                        className="text-xs font-semibold text-red-600 hover:underline"
                      >
                        Edit Vendor
                      </button>
                    </div>
                  );
                })()}

              {/* Inline Register / Edit Vendor */}
              {form.recipientType === 'VENDOR' && showQuickVendor && (
                <div className="rounded-xl border border-red-200 bg-red-50/40 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      {editingVendorInInvoice ? 'Edit Vendor Details' : 'Register New Vendor'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickVendor(false);
                        setEditingVendorInInvoice(false);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      placeholder="Business / Vendor Name *"
                      value={quickVendor.businessName}
                      onChange={(e) =>
                        setQuickVendor({ ...quickVendor, businessName: e.target.value })
                      }
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                    <input
                      type="text"
                      placeholder="Mobile Number *"
                      value={quickVendor.phone}
                      onChange={(e) => setQuickVendor({ ...quickVendor, phone: e.target.value })}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                    <input
                      type="text"
                      placeholder="Contact Person"
                      value={quickVendor.contactPerson}
                      onChange={(e) =>
                        setQuickVendor({ ...quickVendor, contactPerson: e.target.value })
                      }
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                    <input
                      type="text"
                      placeholder="WhatsApp Number"
                      value={quickVendor.whatsapp}
                      onChange={(e) =>
                        setQuickVendor({ ...quickVendor, whatsapp: e.target.value })
                      }
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                    <input
                      type="email"
                      placeholder="Mail ID"
                      value={quickVendor.email}
                      onChange={(e) => setQuickVendor({ ...quickVendor, email: e.target.value })}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                    <input
                      type="text"
                      placeholder="GST Number (Optional)"
                      value={quickVendor.gstin}
                      onChange={(e) =>
                        setQuickVendor({ ...quickVendor, gstin: e.target.value.toUpperCase() })
                      }
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white font-mono uppercase"
                    />
                    <input
                      type="text"
                      placeholder="Location / Address (Optional)"
                      value={quickVendor.address}
                      onChange={(e) =>
                        setQuickVendor({ ...quickVendor, address: e.target.value })
                      }
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white sm:col-span-3"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        try {
                          if (editingVendorInInvoice && form.vendorId) {
                            const updated = await updateVendor(form.vendorId, quickVendor);
                            setVendors((prev) =>
                              prev.map((v) => (v.id === updated.id ? updated : v))
                            );
                          } else {
                            const created = await createVendor(quickVendor);
                            setVendors((prev) => [created, ...prev]);
                            setForm((prev) => ({ ...prev, vendorId: created.id }));
                          }
                          setShowQuickVendor(false);
                          setEditingVendorInInvoice(false);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Failed to save vendor.');
                        }
                      }}
                      className="px-4 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                    >
                      {editingVendorInInvoice ? 'Update Vendor' : 'Save & Select Vendor'}
                    </button>
                  </div>
                </div>
              )}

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

              {/* Payment Status (Unpaid / Advance / Fully Paid) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">Payment</span>
                  <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 gap-1">
                    {(
                      [
                        { value: 'unpaid', label: 'Unpaid' },
                        { value: 'advance', label: 'Advance Payment' },
                        { value: 'full', label: 'Fully Paid' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setInitialPaymentMode(opt.value)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                          initialPaymentMode === opt.value
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {initialPaymentMode !== 'unpaid' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center pt-1">
                    {initialPaymentMode === 'advance' && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                          Advance Amount (INR)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={advanceRupees}
                          onChange={(e) => setAdvanceRupees(e.target.value)}
                          placeholder="0.00"
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                        Payment Method
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                      >
                        <option value="upi">UPI</option>
                        <option value="cash">Cash</option>
                        <option value="cheque">Cheque</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div className="text-xs font-semibold text-slate-700">
                      Balance:{' '}
                      <span className="text-amber-700">
                        {formatINR(
                          initialPaymentMode === 'full'
                            ? 0
                            : Math.max(
                                0,
                                previewTotals.grandTotalPaise -
                                  rupeesToPaise(advanceRupees || '0')
                              )
                        )}
                      </span>
                    </div>
                  </div>
                )}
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
