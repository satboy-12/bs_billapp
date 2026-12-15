import React, { useState } from 'react';
import { Lock, ShieldAlert, KeyRound, Eye, EyeOff, ArrowRight } from 'lucide-react';
import {
  authenticateAdmin,
  recoverAdminPasswordWithCode,
  setupAdminAccount,
  verifyAdminPasswordOnly,
} from '../services/auth';
import type { Profile } from '../types/models';

interface AuthGateProps {
  hasAdmin: boolean;
  isLocked: boolean;
  adminProfile?: Profile;
  onAuthenticated: (profile: Profile) => void;
  onUnlocked: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  hasAdmin,
  isLocked,
  adminProfile,
  onAuthenticated,
  onUnlocked,
}) => {
  const [mode, setMode] = useState<'setup' | 'login' | 'recover'>(hasAdmin ? 'login' : 'setup');
  const [username, setUsername] = useState(adminProfile?.username || 'admin');
  const [displayName, setDisplayName] = useState('Administrator');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryHint, setRecoveryHint] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (recoveryCode.trim().length < 6) {
      setError('Recovery code must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const profile = await setupAdminAccount({
        username,
        displayName,
        password,
        recoveryHint,
        recoveryCode,
      });
      onAuthenticated(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isLocked) {
        const ok = await verifyAdminPasswordOnly(password);
        if (!ok) throw new Error('Incorrect password.');
        setPassword('');
        onUnlocked();
      } else {
        const profile = await authenticateAdmin(username, password);
        setPassword('');
        onAuthenticated(profile);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      await recoverAdminPasswordWithCode(recoveryCode, password);
      setInfo('Password reset successfully. You can now sign in.');
      setPassword('');
      setRecoveryCode('');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recovery failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-red-700 to-red-600 px-6 py-6 text-white text-center">
          <div className="inline-flex bg-white rounded-xl p-2 shadow-sm mb-3">
            <img
              src="/brand/bs-logo.jpg"
              alt="BS ROCKS CREATIONS"
              className="h-14 w-auto object-contain"
            />
          </div>
          <h1 className="text-xl font-bold tracking-tight">BS ROCKS CREATIONS</h1>
          <p className="text-xs font-semibold tracking-widest bg-yellow-400 text-slate-900 inline-block px-2.5 py-0.5 rounded mt-1">
            EVERYTHING IS POSSIBLE
          </p>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
              {info}
            </div>
          )}

          {mode === 'setup' && !hasAdmin && (
            <form onSubmit={handleSetup} className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Initial Admin Setup</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create your local administrator account. All data stays on this device.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Admin Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password (min 8 chars)</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm pr-10 focus:ring-2 focus:ring-red-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Recovery Code (save this safely)
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. BSR-2026-KEY"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password Hint (optional)</label>
                <input
                  type="text"
                  value={recoveryHint}
                  onChange={(e) => setRecoveryHint(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg text-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {loading ? 'Creating Account...' : 'Complete Setup'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === 'login' && hasAdmin && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-red-600" />
                <h2 className="text-lg font-semibold text-slate-900">
                  {isLocked ? 'Session Locked' : 'Admin Sign In'}
                </h2>
              </div>

              {!isLocked && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm pr-10 focus:ring-2 focus:ring-red-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg text-sm transition disabled:opacity-50"
              >
                {loading ? 'Verifying...' : isLocked ? 'Unlock Session' : 'Sign In'}
              </button>

              {!isLocked && (
                <button
                  type="button"
                  onClick={() => setMode('recover')}
                  className="w-full text-xs text-slate-600 hover:text-red-600 flex items-center justify-center gap-1 pt-1"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Forgot password? Use local recovery code
                </button>
              )}
            </form>
          )}

          {mode === 'recover' && hasAdmin && (
            <form onSubmit={handleRecover} className="space-y-4">
              <h2 className="text-lg font-semibold text-slate-900">Local Password Recovery</h2>
              {adminProfile?.recoveryHint && (
                <p className="text-xs text-slate-600 bg-slate-50 p-2 rounded border border-slate-200">
                  Hint: {adminProfile.recoveryHint}
                </p>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Recovery Code</label>
                <input
                  type="text"
                  required
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">New Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 outline-none"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="flex-1 py-2 px-3 border border-slate-300 rounded-lg text-sm text-slate-700 hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 px-3 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium"
                >
                  Reset Password
                </button>
              </div>
            </form>
          )}

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-start gap-2 text-[11px] text-slate-500">
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              <strong>Local-First Security Notice:</strong> Authentication runs locally on this device using
              PBKDF2-SHA-256. It protects against casual access, not physical device compromise or browser
              DevTools inspection. Always keep encrypted backups.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
