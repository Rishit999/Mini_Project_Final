import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MailCheck, ArrowLeft, RefreshCw, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../api/auth.api';

const RESEND_COOLDOWN_SECONDS = 30;

export default function CheckEmailPage() {
  const location = useLocation();
  const stateEmail = (location.state as { email?: string } | null)?.email || '';
  let storedEmail = '';
  try {
    storedEmail = sessionStorage.getItem('gymverse_reset_email') || '';
  } catch {}

  const targetEmail = stateEmail || storedEmail;
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  if (!targetEmail) {
    return <Navigate to="/forgot-password" replace />;
  }

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setError(null);
    try {
      await authApi.forgotPassword(targetEmail);
      toast.success('If eligible, another reset email has been sent.');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Could not resend email right now.';
      setError(msg);
      toast.error(msg);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#101113] flex items-center justify-center px-4 py-20 text-[#F5F5F5]">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-8 shadow-xl text-center"
      >
        <div className="w-12 h-12 rounded-full bg-[#34D399]/15 border border-[#34D399]/30 text-[#34D399] flex items-center justify-center mx-auto mb-4">
          <MailCheck size={24} />
        </div>
        <h1 className="font-display text-xl font-bold text-white mb-2">Check your email</h1>
        <p className="text-sm text-[#A3A6AB] leading-relaxed mb-6">
          If this address is eligible, we&rsquo;ll send a reset link. Check your inbox and spam folder.
        </p>

        {error && (
          <div
            role="alert"
            className="mb-4 bg-[#FF7A80]/10 border border-[#FF7A80]/30 text-[#FF7A80] text-xs rounded-lg p-3 flex items-center gap-2 text-left"
          >
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={handleResend}
            disabled={cooldown > 0 || resending}
            className="btn-outline w-full py-2.5 text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <RefreshCw size={14} className={resending ? 'animate-spin' : ''} />
            {cooldown > 0 ? `Resend email (${cooldown}s)` : resending ? 'Resending...' : 'Resend email'}
          </button>

          <Link
            to="/auth"
            className="inline-flex items-center justify-center gap-1.5 text-xs text-[#A3A6AB] hover:text-white transition-colors py-2"
          >
            <ArrowLeft size={14} />
            Back to sign in
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
