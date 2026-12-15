import React, { useEffect, useState } from 'react';
import {
  HardDriveDownload,
  Upload,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { db } from '../db/database';
import {
  createEncryptedBackup,
  restoreFromValidatedBackup,
  validateAndPreviewBackup,
  type BackupPreview,
} from '../services/backup';
import type { BackupMetadata } from '../types/models';

export const BackupRestorePage: React.FC = () => {
  const [exportPassword, setExportPassword] = useState('');
  const [importPassword, setImportPassword] = useState('');
  const [fileText, setFileText] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [lastBackup, setLastBackup] = useState<BackupMetadata | undefined>();
  const [currentCounts, setCurrentCounts] = useState({ participants: 0, bills: 0, payments: 0 });
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadMeta = async () => {
    const [bkp, pCount, bCount, payCount] = await Promise.all([
      db.backup_metadata.orderBy('createdAt').reverse().first(),
      db.participants.count(),
      db.bills.count(),
      db.payments.count(),
    ]);
    setLastBackup(bkp);
    setCurrentCounts({ participants: pCount, bills: bCount, payments: payCount });
  };

  useEffect(() => {
    loadMeta();
  }, []);

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      const { envelope, fileName: outName, recordCount } = await createEncryptedBackup(exportPassword);
      const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = outName;
      a.click();
      URL.revokeObjectURL(url);
      setExportPassword('');
      setMsg({
        type: 'ok',
        text: `Encrypted backup (${outName}) exported with ${recordCount} core records.`,
      });
      await loadMeta();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Export failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setPreview(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setFileText(reader.result);
    };
    reader.readAsText(file);
  };

  const handleValidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileText) return;
    setMsg(null);
    setBusy(true);
    try {
      const prev = await validateAndPreviewBackup(fileText, importPassword);
      setPreview(prev);
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Validation failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!preview) return;
    setBusy(true);
    setMsg(null);
    try {
      await restoreFromValidatedBackup(preview.payload);
      setPreview(null);
      setFileText(null);
      setImportPassword('');
      setMsg({
        type: 'ok',
        text: 'Backup restored successfully! All local records have been updated.',
      });
      await loadMeta();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Restore failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Encrypted Backup & Restore</h1>
        <p className="text-sm text-slate-500">
          AES-256-GCM + PBKDF2-SHA-256 portable <code>.bsbackup</code> files for device transfer
        </p>
      </div>

      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <strong>Device Storage Notice:</strong> Each device maintains an independent local
          IndexedDB database. Clearing browser storage or uninstalling this PWA may erase local
          data. Always export an encrypted <code>.bsbackup</code> file before switching devices or
          clearing browser data.
        </div>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-lg text-sm flex items-center gap-2 ${
            msg.type === 'ok'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}
        >
          {msg.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Export */}
        <form
          onSubmit={handleExport}
          className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <HardDriveDownload className="w-4 h-4 text-red-600" />
            Export Encrypted Backup
          </h2>
          <div className="text-xs text-slate-600 space-y-1 bg-slate-50 p-3 rounded-lg">
            <div>
              Last Backup: <strong>{lastBackup ? lastBackup.createdAt.slice(0, 10) : 'Never'}</strong>
            </div>
            <div>
              Current Device: <strong>{currentCounts.participants}</strong> participants,{' '}
              <strong>{currentCounts.bills}</strong> invoices,{' '}
              <strong>{currentCounts.payments}</strong> payments
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Backup Encryption Password (min 6 chars) *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={exportPassword}
              onChange={(e) => setExportPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg text-sm transition disabled:opacity-50"
          >
            {busy ? 'Encrypting...' : 'Download .bsbackup File'}
          </button>
        </form>

        {/* Import */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Upload className="w-4 h-4 text-red-600" />
            Restore from Backup
          </h2>
          <form onSubmit={handleValidate} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Select <code>.bsbackup</code> File *
              </label>
              <input
                type="file"
                accept=".bsbackup,application/json"
                onChange={handleFileSelect}
                className="text-xs w-full"
              />
              {fileName && <div className="text-xs text-slate-500 mt-1">Selected: {fileName}</div>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Backup Password *
              </label>
              <input
                type="password"
                required
                value={importPassword}
                onChange={(e) => setImportPassword(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={!fileText || busy}
              className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-lg text-sm disabled:opacity-50"
            >
              Decrypt & Validate Backup
            </button>
          </form>

          {preview && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-2 text-xs">
              <div className="font-bold text-amber-900">Ready to Restore (Confirmation Required)</div>
              <div>Exported: {preview.exportedAt.slice(0, 10)}</div>
              <div>
                Contains: {preview.counts.participants} participants, {preview.counts.bills}{' '}
                invoices, {preview.counts.payments} payments, {preview.counts.receipts} receipts
              </div>
              <div className="text-red-700 font-medium">
                Warning: This will replace all current business records on this device.
              </div>
              <button
                onClick={handleConfirmRestore}
                disabled={busy}
                className="w-full py-2 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg"
              >
                Confirm & Replace Local Database
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
