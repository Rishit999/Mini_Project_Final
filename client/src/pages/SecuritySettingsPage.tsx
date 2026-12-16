import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Shield, KeyRound, LogOut, Eye, EyeOff, AlertCircle, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import Navbar from '../components/layout/Navbar';
import PasswordStrengthIndicator from '../components/auth/PasswordStrengthIndicator';
import { authApi } from '../api/auth.api';
import { useAuthStore } from '../stores/authStore';
import { validateNewPassword } from '../../../shared/src/passwordPolicy';

export default function SecuritySettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const isChangeRoute = location.pathname.endsWith('/change-password');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [confirmGlobalLogout, setConfirmGlobalLogout] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!currentPassword) {
      setError('Current password is required.');
      return;
    }
    const pwCheck = validateNewPassword(newPassword);
    if (!pwCheck.valid) {
      setError(pwCheck.errors[0]);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      await authApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      logout({ broadcast: true });
      toast.success('Password updated. Please sign in again.');
      navigate('/auth', {
        replace: true,
        state: { notice: 'Password updated. Sign in with your new password.' },
      });
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Could not update password.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleLogoutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      await authApi.logoutAll();
      logout({ broadcast: true });
      toast.success('Signed out from all devices.');
      navigate('/auth', { replace: true });
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to sign out of all devices.');
    } finally {
      setLoggingOutAll(false);
      setConfirmGlobalLogout(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5]">
      <Navbar />
      <div className="pt-20 pb-12 px-4 sm:px-6 lg:px-8 max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Link
              to={user?.canAccessAdmin && location.state?.fromAdmin ? '/admin' : '/dashboard'}
              className="inline-flex items-center gap-1.5 text-xs text-[#A3A6AB] hover:text-white mb-2"
            >
              <ArrowLeft size={14} />
              Back to dashboard
            </Link>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
              <Shield size={24} className="text-[#F0323C]" />
              Account Settings &rarr; Security
            </h1>
            <p className="text-xs text-[#A3A6AB] mt-1">
              Signed in as <span className="text-white font-medium">{user?.email}</span>
            </p>
          </div>
        </div>

        {/* Navigation pills */}
        <div className="flex gap-2">
          <Link
            to="/settings/security"
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              !isChangeRoute
                ? 'bg-[#F0323C] border-[#F0323C] text-white'
                : 'bg-[#1A1B1E] border-[#2A2C30] text-[#A3A6AB] hover:text-white'
            }`}
          >
            Security Overview
          </Link>
          <Link
            to="/settings/security/change-password"
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              isChangeRoute
                ? 'bg-[#F0323C] border-[#F0323C] text-white'
                : 'bg-[#1A1B1E] border-[#2A2C30] text-[#A3A6AB] hover:text-white'
            }`}
          >
            Change password
          </Link>
        </div>

        {/* Change Password Panel */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-6 shadow-md"
        >
          <div className="flex items-center gap-2.5 mb-4">
            <KeyRound size={18} className="text-[#F0323C]" />
            <h2 className="font-display text-lg font-bold text-white">Change password</h2>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="bg-[#FF7A80]/10 border border-[#FF7A80]/30 text-[#FF7A80] text-xs rounded-lg p-3 flex items-center gap-2"
              >
                <AlertCircle size={15} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="sec-current-password" className="block text-xs text-[#A3A6AB] mb-1.5">
                Current Password
              </label>
              <div className="relative">
                <input
                  id="sec-current-password"
                  name="currentPassword"
                  type={showCurrent ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  className="input-field pr-10"
                  placeholder="Enter current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  onClick={() => setShowCurrent(!showCurrent)}
                  className="absolute right-3 top-3 text-[#A3A6AB] hover:text-white"
                >
                  {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="sec-new-password" className="block text-xs text-[#A3A6AB] mb-1.5">
                New Password
              </label>
              <div className="relative">
                <input
                  id="sec-new-password"
                  name="newPassword"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  className="input-field pr-10"
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={showNew ? 'Hide new password' : 'Show new password'}
                  onClick={() => setShowNew(!showNew)}
                  className="absolute right-3 top-3 text-[#A3A6AB] hover:text-white"
                >
                  {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <PasswordStrengthIndicator password={newPassword} />
            </div>

            <div>
              <label htmlFor="sec-confirm-password" className="block text-xs text-[#A3A6AB] mb-1.5">
                Confirm New Password
              </label>
              <input
                id="sec-confirm-password"
                name="confirmPassword"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                required
                className="input-field"
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="btn-primary py-2.5 px-6 text-sm disabled:opacity-50"
            >
              {saving ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </motion.section>

        {/* Log out of all devices */}
        {!isChangeRoute && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-6 shadow-md"
          >
            <div className="flex items-start justify-between gap-4 flex-col sm:flex-row">
              <div>
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <LogOut size={18} className="text-[#FF7A80]" />
                  Log out of all devices
                </h2>
                <p className="text-xs text-[#A3A6AB] mt-1 leading-relaxed">
                  Ends all active and remembered sessions for your account across every browser and device, including this browser.
                </p>
              </div>

              {!confirmGlobalLogout ? (
                <button
                  type="button"
                  onClick={() => setConfirmGlobalLogout(true)}
                  className="btn-outline border-[#FF7A80]/40 text-[#FF7A80] hover:bg-[#FF7A80]/10 py-2.5 px-4 text-xs font-semibold shrink-0"
                >
                  Log out of all devices
                </button>
              ) : (
                <div className="bg-[#101113] border border-[#FF7A80]/30 rounded-lg p-3 space-y-2.5 w-full sm:w-auto">
                  <p className="text-xs text-[#F5F5F5]">
                    Confirm signing out everywhere, including this current browser session?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleLogoutAllDevices}
                      disabled={loggingOutAll}
                      className="btn-primary py-1.5 px-3 text-xs"
                    >
                      {loggingOutAll ? 'Signing out...' : 'Confirm Log Out All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmGlobalLogout(false)}
                      className="btn-outline py-1.5 px-3 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.section>
        )}
      </div>
    </div>
  );
}
