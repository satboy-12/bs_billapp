import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  IndianRupee,
  Users,
  FileText,
  AlertCircle,
  HardDrive,
  ShieldCheck,
} from 'lucide-react';
import { db } from '../db/database';
import { formatINR } from '../lib/money';
import type { Bill, Participant, Payment, BackupMetadata } from '../types/models';
import type { NavTab } from '../components/Layout';

interface DashboardPageProps {
  onNavigate: (tab: NavTab) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const [bills, setBills] = useState<Bill[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [lastBackup, setLastBackup] = useState<BackupMetadata | undefined>();
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);

  useEffect(() => {
    const load = async () => {
      const [b, p, pay, bkp] = await Promise.all([
        db.bills.orderBy('createdAt').reverse().toArray(),
        db.participants.toArray(),
        db.payments.toArray(),
        db.backup_metadata.orderBy('createdAt').reverse().first(),
      ]);
      setBills(b);
      setParticipants(p);
      setPayments(pay);
      setLastBackup(bkp);

      if (navigator.storage && navigator.storage.persisted) {
        const persisted = await navigator.storage.persisted();
        setStoragePersisted(persisted);
      }
    };
    load();
  }, []);

  const totalBilledPaise = bills
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + b.grandTotalPaise, 0);
  const totalCollectedPaise = payments.reduce((sum, p) => sum + p.amountPaise, 0);
  const totalOutstandingPaise = bills
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + b.balancePaise, 0);
  const activeParticipants = participants.filter((p) => p.status === 'active').length;

  // Monthly chart data (last 6 months)
  const monthlyMap = new Map<string, { month: string; billed: number; collected: number }>();
  bills
    .filter((b) => b.status !== 'cancelled')
    .forEach((b) => {
      const m = b.billDate.slice(0, 7);
      const entry = monthlyMap.get(m) || { month: m, billed: 0, collected: 0 };
      entry.billed += Math.round(b.grandTotalPaise / 100);
      monthlyMap.set(m, entry);
    });
  payments.forEach((p) => {
    const m = p.paymentDate.slice(0, 7);
    const entry = monthlyMap.get(m) || { month: m, billed: 0, collected: 0 };
    entry.collected += Math.round(p.amountPaise / 100);
    monthlyMap.set(m, entry);
  });
  const chartData = Array.from(monthlyMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            Local-first business overview for BS ROCKS CREATIONS
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onNavigate('invoices')}
            className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg transition"
          >
            + New Invoice
          </button>
          <button
            onClick={() => onNavigate('payments')}
            className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition"
          >
            Record Payment
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Billed</span>
            <IndianRupee className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{formatINR(totalBilledPaise)}</div>
          <div className="text-xs text-slate-500 mt-1">{bills.length} total invoices</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Collected</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-2">
            {formatINR(totalCollectedPaise)}
          </div>
          <div className="text-xs text-slate-500 mt-1">{payments.length} payments recorded</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Outstanding Balance</span>
            <AlertCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-2">
            {formatINR(totalOutstandingPaise)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {bills.filter((b) => b.balancePaise > 0 && b.status !== 'cancelled').length} pending
            invoices
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Active Participants</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{activeParticipants}</div>
          <div className="text-xs text-slate-500 mt-1">{participants.length} total registered</div>
        </div>
      </div>

      {/* Chart + Storage Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Billed vs Collected (Monthly, INR)
          </h2>
          {chartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              Create your first invoice to see monthly financial trends.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="billed" name="Billed (INR)" fill="#C81E1E" radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey="collected"
                    name="Collected (INR)"
                    fill="#059669"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-red-600" />
            Device Storage & Backup
          </h2>
          <div className="text-xs space-y-2.5 text-slate-600">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span>Database Engine</span>
              <span className="font-semibold text-slate-900">IndexedDB (Local)</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span>Persistent Storage</span>
              <span
                className={`font-semibold ${
                  storagePersisted ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {storagePersisted === null
                  ? 'Checking...'
                  : storagePersisted
                    ? 'Granted'
                    : 'Not Guaranteed'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span>Last Encrypted Backup</span>
              <span className="font-semibold text-slate-900">
                {lastBackup ? lastBackup.createdAt.slice(0, 10) : 'Never'}
              </span>
            </div>
          </div>
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
            Clearing browser data or uninstalling this PWA may permanently erase local records.
            Export an encrypted <code>.bsbackup</code> file regularly.
          </div>
          <button
            onClick={() => onNavigate('backup')}
            className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg transition"
          >
            Manage Encrypted Backups
          </button>
        </div>
      </div>

      {/* Recent Invoices */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-red-600" />
            Recent Invoices
          </h2>
          <button
            onClick={() => onNavigate('invoices')}
            className="text-xs font-medium text-red-600 hover:underline"
          >
            View All
          </button>
        </div>
        {bills.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No invoices yet. Add a participant and create your first invoice.
          </div>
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
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bills.slice(0, 5).map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{b.billNumber}</td>
                    <td className="px-4 py-3 text-slate-700">{b.participantName}</td>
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
