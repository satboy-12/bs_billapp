import React, { useEffect, useState } from 'react';
import { Download, Printer, Share2, Search } from 'lucide-react';
import { db, ensureDefaultSettings } from '../db/database';
import { formatINR } from '../lib/money';
import { generateReceiptPdf } from '../services/pdf';
import type { Receipt } from '../types/models';

export const ReceiptsPage: React.FC = () => {
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    db.receipts.orderBy('createdAt').reverse().toArray().then(setReceipts);
  }, []);

  const handleAction = async (receipt: Receipt, mode: 'download' | 'print' | 'share') => {
    const settings = await ensureDefaultSettings();
    const doc = await generateReceiptPdf(receipt, settings);

    if (mode === 'download') {
      doc.save(`${receipt.receiptNumber.replace(/\//g, '-')}.pdf`);
    } else if (mode === 'print') {
      doc.autoPrint();
      window.open(doc.output('bloburl'), '_blank');
    } else if (mode === 'share' && navigator.share) {
      const blob = doc.output('blob');
      const file = new File([blob], `${receipt.receiptNumber.replace(/\//g, '-')}.pdf`, {
        type: 'application/pdf',
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Receipt ${receipt.receiptNumber}`,
          text: `Payment Receipt from BS ROCKS CREATIONS`,
          files: [file],
        });
      } else {
        await navigator.share({
          title: `Receipt ${receipt.receiptNumber}`,
          text: `Payment Receipt ${receipt.receiptNumber} for ${formatINR(
            receipt.amountReceivedPaise
          )} (${receipt.billNumber})`,
        });
      }
    }

    await db.share_logs.add({
      id: crypto.randomUUID(),
      entityType: 'receipt',
      entityId: receipt.id,
      channel: mode === 'download' ? 'pdf_download' : mode === 'print' ? 'print' : 'web_share',
      createdAt: new Date().toISOString(),
    });
  };

  const filtered = receipts.filter((r) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      r.receiptNumber.toLowerCase().includes(q) ||
      r.billNumber.toLowerCase().includes(q) ||
      r.participantName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Receipts</h1>
        <p className="text-sm text-slate-500">
          View, print, download PDF, and share official payment receipts
        </p>
      </div>

      <div className="bg-white p-4 rounded-xl border border-slate-200">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by receipt #, invoice #, or participant..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No receipts found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Participant</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Received</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {r.receiptNumber}
                      <div className="text-xs font-normal text-slate-400">{r.paymentDate}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.billNumber}</td>
                    <td className="px-4 py-3 text-slate-700">{r.participantName}</td>
                    <td className="px-4 py-3 uppercase text-xs font-medium text-slate-600">
                      {r.paymentMethod}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatINR(r.amountReceivedPaise)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {formatINR(r.remainingBalancePaise)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => handleAction(r, 'download')}
                        className="p-1.5 text-slate-600 hover:text-red-600 bg-slate-100 rounded"
                        title="Download PDF"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleAction(r, 'print')}
                        className="p-1.5 text-slate-600 hover:text-red-600 bg-slate-100 rounded"
                        title="Print"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      {typeof navigator.share === 'function' && (
                        <button
                          onClick={() => handleAction(r, 'share')}
                          className="p-1.5 text-slate-600 hover:text-red-600 bg-slate-100 rounded"
                          title="Share"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      )}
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
