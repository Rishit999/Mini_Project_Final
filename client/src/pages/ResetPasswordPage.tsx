import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Dumbbell, Eye, EyeOff, AlertCircle, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../api/auth.api';
import PasswordStrengthIndicator from '../components/auth/PasswordStrengthIndicator';
import { validateNewPassword } from '../../../shared/src/passwordPolicy';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const [capturedToken] = useState<string>(() => params.get('token')?.trim() || '');
  const [checking, setChecking] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [expiresInMinutes, setExpiresInMinutes] = useState<number>(15);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Enforce Referrer-Policy: no-referrer on reset screen and remove ?token= from URL bar
    let meta = document.querySelector('meta[name="referrer"]') as HTMLMetaElement | null;
    const createdMeta = !meta;
    const prevContent = meta?.content;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'referrer';
      document.head.appendChild(meta);
    }
    meta.content = 'no-referrer';

    if (typeof window !== 'undefined' && window.location.search.includes('token=')) {
      window.history.replaceState({}, '', '/reset-password');
    }

    return () => {
      if (createdMeta && meta?.parentNode) {
        meta.parentNode.removeChild(meta);
      } else if (meta && prevContent !== undefined) {
        meta.content = prevContent;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!capturedToken) {
      setTokenValid(false);
      setChecking(false);
      return;
    }

    authApi
      .validateResetToken(capturedToken)
      .then((res) => {
        if (!active) return;
        setTokenValid(Boolean(res.data?.valid));
        if (res.data?.expiresInMinutes) {
          setExpiresInMinutes(Number(res.data.expiresInMinutes));
        }
      })
      .catch(() => {
        if (!active) return;
        setTokenValid(false);
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [capturedToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const pwCheck = validateNewPassword(newPassword);
    if (!pwCheck.valid) {
      setError(pwCheck.errors[0]);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPassword({
        token: capturedToken,
        newPassword,
        confirmPassword,
      });
      setNewPassword('');
      setConfirmPassword('');
      try {
        sessionStorage.removeItem('gymverse_reset_email');
      } catch {}
      toast.success('Password updated. Sign in with your new password.');
      navigate('/auth', {
        replace: true,
        state: { notice: 'Password updated. Sign in with your new password.' },
      });
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Reset link is no longer valid.';
      setError(msg);
      if (msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('invalid') || msg.toLowerCase().includes('used')) {
        setTokenValid(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#101113] flex items-center justify-center px-4 py-20 text-[#F5F5F5]">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md"
      >
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2.5 mb-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#F0323C] shadow-sm">
              <Dumbbell size={22} className="text-white" />
            </div>
            <span className="font-display text-2xl font-bold text-white tracking-wider">GYMVERSE</span>
            <span className="text-xs font-display text-[#F0323C] font-semibold">3D</span>
          </div>
          <h1 className="font-display text-xl font-bold text-white mt-2">Reset Password</h1>
        </div>

        <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-8 shadow-xl">
          {checking ? (
            <p className="text-sm text-[#A3A6AB] text-center py-6">Verifying reset link...</p>
          ) : !tokenValid ? (
            <div className="text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#FF7A80]/15 border border-[#FF7A80]/30 text-[#FF7A80] flex items-center justify-center mx-auto">
                <ShieldAlert size={22} />
              </div>
              <h2 className="font-display text-lg font-bold text-white">Link is no longer valid</h2>
              <p className="text-xs text-[#A3A6AB] leading-relaxed">
                {error || 'This password reset link is invalid, already used, or expired.'}
              </p>
              <Link to="/forgot-password" className="btn-primary inline-block w-full py-2.5 text-sm">
                Request a new link
              </Link>
              <Link to="/auth" className="block text-xs text-[#A3A6AB] hover:text-white pt-1">
                Back to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-[#A3A6AB]">
                Enter a new password for your account (link expires in about {expiresInMinutes} min).
              </p>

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
                <label htmlFor="reset-new-password" className="block text-xs text-[#A3A6AB] mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="reset-new-password"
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
                    aria-label={showNew ? 'Hide password' : 'Show password'}
                    onClick={() => setShowNew(!showNew)}
                    className="absolute right-3 top-3 text-[#A3A6AB] hover:text-white"
                  >
                    {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <PasswordStrengthIndicator password={newPassword} />
              </div>

              <div>
                <label htmlFor="reset-confirm-password" className="block text-xs text-[#A3A6AB] mb-1.5">
                  Confirm New Password
                </label>
                <input
                  id="reset-confirm-password"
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
                disabled={submitting}
                className="btn-primary w-full py-3 disabled:opacity-50"
              >
                {submitting ? 'Updating...' : 'Reset password'}
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
