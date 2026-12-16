/// <reference types="vite-plugin-pwa/client" />
import { useEffect, useState, useCallback } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { db, ensureDefaultSettings } from './db/database';
import { getAdminProfile, hasAdminProfile } from './services/auth';
import { AuthGate } from './components/AuthGate';
import { Layout, type NavTab } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { ParticipantsPage } from './pages/ParticipantsPage';
import { VendorsPage } from './pages/VendorsPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ReceiptsPage } from './pages/ReceiptsPage';
import { VouchersPage } from './pages/VouchersPage';
import { ReportsPage } from './pages/ReportsPage';
import { ActivityLogPage } from './pages/ActivityLogPage';
import { SettingsPage } from './pages/SettingsPage';
import { BackupRestorePage } from './pages/BackupRestorePage';
import { HelpAboutPage } from './pages/HelpAboutPage';
import type { Profile } from './types/models';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [loading, setLoading] = useState(true);
  const [hasAdmin, setHasAdmin] = useState(false);
  const [adminProfile, setAdminProfile] = useState<Profile | undefined>();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [needsUpdate, setNeedsUpdate] = useState(false);
  const [updateSwFn, setUpdateSwFn] = useState<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const [backupDue, setBackupDue] = useState(false);

  const checkBackupDue = useCallback(async () => {
    const [settings, lastBackup, billCount] = await Promise.all([
      ensureDefaultSettings(),
      db.backup_metadata.orderBy('createdAt').reverse().first(),
      db.bills.count(),
    ]);
    if (billCount === 0) {
      setBackupDue(false);
      return;
    }
    if (!lastBackup) {
      setBackupDue(true);
      return;
    }
    const daysSince =
      (Date.now() - new Date(lastBackup.createdAt).getTime()) / (1000 * 60 * 60 * 24);
    setBackupDue(daysSince >= (settings.backupReminderDays || 7));
  }, []);

  useEffect(() => {
    const init = async () => {
      await ensureDefaultSettings();
      if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(() => {});
      }
      const exists = await hasAdminProfile();
      setHasAdmin(exists);
      if (exists) {
        const prof = await getAdminProfile();
        setAdminProfile(prof);
      }
      await checkBackupDue();
      setLoading(false);
    };
    init();

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    const updateSW = registerSW({
      onNeedRefresh() {
        setNeedsUpdate(true);
      },
    });
    setUpdateSwFn(() => updateSW);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, [checkBackupDue]);

  // Inactivity lock
  useEffect(() => {
    if (!isAuthenticated || isLocked) return;
    const timeoutMs = (adminProfile?.inactivityTimeoutMinutes || 15) * 60 * 1000;
    let timer = window.setTimeout(() => setIsLocked(true), timeoutMs);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIsLocked(true), timeoutMs);
    };
    window.addEventListener('pointerdown', reset);
    window.addEventListener('keydown', reset);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('keydown', reset);
    };
  }, [isAuthenticated, isLocked, adminProfile]);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        Loading BS ROCKS CREATIONS...
      </div>
    );
  }

  if (!isAuthenticated || isLocked) {
    return (
      <AuthGate
        hasAdmin={hasAdmin}
        isLocked={isLocked}
        adminProfile={adminProfile}
        onAuthenticated={(prof) => {
          setAdminProfile(prof);
          setHasAdmin(true);
          setIsAuthenticated(true);
          setIsLocked(false);
        }}
        onUnlocked={() => setIsLocked(false)}
      />
    );
  }

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab);
        checkBackupDue();
      }}
      onLock={() => setIsLocked(true)}
      onLogout={() => {
        setIsAuthenticated(false);
        setIsLocked(false);
      }}
      isOnline={isOnline}
      canInstall={Boolean(installPrompt)}
      onInstall={handleInstall}
      needsUpdate={needsUpdate}
      onUpdateApp={() => updateSwFn?.(true)}
      backupDue={backupDue}
    >
      {activeTab === 'dashboard' && <DashboardPage onNavigate={setActiveTab} />}
      {activeTab === 'participants' && <ParticipantsPage />}
      {activeTab === 'vendors' && <VendorsPage />}
      {activeTab === 'invoices' && <InvoicesPage />}
      {activeTab === 'payments' && <PaymentsPage />}
      {activeTab === 'receipts' && <ReceiptsPage />}
      {activeTab === 'vouchers' && <VouchersPage />}
      {activeTab === 'reports' && <ReportsPage />}
      {activeTab === 'activity' && <ActivityLogPage />}
      {activeTab === 'backup' && <BackupRestorePage />}
      {activeTab === 'settings' && <SettingsPage />}
      {activeTab === 'help' && <HelpAboutPage />}
    </Layout>
  );
}

export default App;
