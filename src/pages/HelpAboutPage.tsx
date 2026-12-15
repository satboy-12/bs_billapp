import React from 'react';
import { Smartphone, Monitor, WifiOff, Shield } from 'lucide-react';

export const HelpAboutPage: React.FC = () => {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
        <img src="/brand/bs-logo.jpg" alt="BS ROCKS CREATIONS" className="h-16 w-auto rounded" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">BS ROCKS CREATIONS</h1>
          <p className="text-xs font-bold tracking-widest bg-yellow-400 text-slate-900 inline-block px-2 py-0.5 rounded mt-1">
            EVERYTHING IS POSSIBLE
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Local-First Offline Billing & Business Management PWA
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-2">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-red-600" />
            Install on Android (Chrome)
          </h2>
          <ol className="text-xs text-slate-600 list-decimal pl-4 space-y-1">
            <li>Open the app URL in Google Chrome on Android.</li>
            <li>Tap the three-dot menu (⋮) in the top-right corner.</li>
            <li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
            <li>Launch from your home screen for full-screen offline use.</li>
          </ol>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-2">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <Monitor className="w-4 h-4 text-red-600" />
            Install on Windows (Chrome / Edge)
          </h2>
          <ol className="text-xs text-slate-600 list-decimal pl-4 space-y-1">
            <li>Open the app URL in Chrome or Microsoft Edge.</li>
            <li>Click the <strong>Install</strong> icon in the address bar.</li>
            <li>Confirm installation to add BS ROCKS CREATIONS to your Start Menu / Desktop.</li>
          </ol>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-2">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-red-600" />
            Offline Operation
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            After initial installation and asset caching, all invoicing, payment recording,
            receipt PDF generation, and encrypted backups work 100% offline using IndexedDB.
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-2">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-red-600" />
            Local Security & Limitations
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            This app stores no data on cloud servers. Local admin authentication uses
            PBKDF2-SHA-256 to protect against casual access, but cannot provide server-level
            security against physical device compromise. Always maintain encrypted{' '}
            <code>.bsbackup</code> exports.
          </p>
        </div>
      </div>
    </div>
  );
};
