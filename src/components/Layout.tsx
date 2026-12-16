import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Building2,
  FileText,
  CreditCard,
  Receipt,
  TicketPercent,
  BarChart3,
  History,
  Settings,
  HardDriveDownload,
  HelpCircle,
  Lock,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
  Download,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';

export type NavTab =
  | 'dashboard'
  | 'participants'
  | 'vendors'
  | 'invoices'
  | 'payments'
  | 'receipts'
  | 'vouchers'
  | 'reports'
  | 'activity'
  | 'settings'
  | 'backup'
  | 'help';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onLock: () => void;
  onLogout: () => void;
  isOnline: boolean;
  canInstall: boolean;
  onInstall: () => void;
  needsUpdate: boolean;
  onUpdateApp: () => void;
  backupDue: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'participants', label: 'Participants & Customers', icon: Users },
  { id: 'vendors', label: 'Vendors', icon: Building2 },
  { id: 'invoices', label: 'Invoices', icon: FileText },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'receipts', label: 'Receipts', icon: Receipt },
  { id: 'vouchers', label: 'Vouchers', icon: TicketPercent },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'activity', label: 'Activity Log', icon: History },
  { id: 'backup', label: 'Backup & Restore', icon: HardDriveDownload },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'help', label: 'Help & About', icon: HelpCircle },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  onLock,
  onLogout,
  isOnline,
  canInstall,
  onInstall,
  needsUpdate,
  onUpdateApp,
  backupDue,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (id: NavTab) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-white border-r border-slate-200 shrink-0 no-print">
        <div className="p-4 border-b border-slate-200 flex items-center gap-3">
          <img
            src="/brand/bs-logo.jpg"
            alt="BS ROCKS CREATIONS"
            className="h-10 w-auto object-contain rounded"
          />
          <div className="min-w-0">
            <div className="font-bold text-sm text-slate-900 truncate">BS ROCKS CREATIONS</div>
            <div className="text-[10px] font-bold tracking-wider bg-yellow-400 text-slate-900 px-1.5 py-0.5 rounded inline-block mt-0.5">
              EVERYTHING IS POSSIBLE
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition ${
                  active
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-red-600' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="flex items-center justify-between px-2 py-1 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              {isOnline ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-600" />
              )}
              {isOnline ? 'Online' : 'Offline Mode'}
            </span>
            <span className="text-[10px] uppercase font-semibold text-slate-400">Local DB</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onLock}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <Lock className="w-3.5 h-3.5" />
              Lock
            </button>
            <button
              onClick={onLogout}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-30 no-print">
        <div className="flex items-center gap-2.5">
          <img src="/brand/bs-logo.jpg" alt="BS ROCKS" className="h-8 w-auto object-contain" />
          <div>
            <div className="font-bold text-sm text-slate-900 leading-tight">BS ROCKS CREATIONS</div>
            <div className="text-[9px] font-bold bg-yellow-400 text-slate-900 px-1 rounded inline-block">
              EVERYTHING IS POSSIBLE
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">
            {isOnline ? <Wifi className="w-4 h-4 text-emerald-600" /> : <WifiOff className="w-4 h-4 text-amber-600" />}
          </span>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="w-72 h-full bg-white p-4 flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <span className="font-bold text-slate-900">Menu</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNav(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active ? 'bg-red-50 text-red-700' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="pt-3 border-t border-slate-200 flex gap-2">
              <button
                onClick={onLock}
                className="flex-1 py-2 text-xs font-medium bg-slate-100 rounded-lg flex items-center justify-center gap-1"
              >
                <Lock className="w-3.5 h-3.5" /> Lock
              </button>
              <button
                onClick={onLogout}
                className="flex-1 py-2 text-xs font-medium bg-red-50 text-red-700 rounded-lg flex items-center justify-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" /> Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Global Banners */}
        <div className="no-print">
          {needsUpdate && (
            <div className="bg-blue-600 text-white px-4 py-2 text-xs flex items-center justify-between">
              <span>A new version of BS ROCKS CREATIONS is available.</span>
              <button
                onClick={onUpdateApp}
                className="bg-white text-blue-700 px-2.5 py-1 rounded font-semibold flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Update Now
              </button>
            </div>
          )}
          {canInstall && (
            <div className="bg-slate-900 text-white px-4 py-2 text-xs flex items-center justify-between">
              <span>Install BS ROCKS CREATIONS on this device for offline access.</span>
              <button
                onClick={onInstall}
                className="bg-yellow-400 text-slate-900 px-2.5 py-1 rounded font-semibold flex items-center gap-1"
              >
                <Download className="w-3 h-3" /> Install App
              </button>
            </div>
          )}
          {backupDue && activeTab !== 'backup' && (
            <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Backup reminder: Please export an encrypted <code>.bsbackup</code> file to protect your local data.
              </span>
              <button
                onClick={() => handleNav('backup')}
                className="text-amber-900 underline font-semibold shrink-0 ml-2"
              >
                Backup Now
              </button>
            </div>
          )}
        </div>

        <div className="p-4 md:p-6 max-w-7xl w-full mx-auto flex-1">{children}</div>
      </main>
    </div>
  );
};
