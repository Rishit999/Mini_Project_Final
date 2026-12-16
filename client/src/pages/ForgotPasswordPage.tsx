import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Dumbbell, ArrowLeft, AlertCircle, Mail } from 'lucide-react';
import { authApi } from '../api/auth.api';

export default function ForgotPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const expiredNotice = (location.state as { error?: string } | null)?.error || null;

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(expiredNotice);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await authApi.forgotPassword(cleanEmail);
      try {
        sessionStorage.setItem('gymverse_reset_email', cleanEmail);
      } catch {}
      navigate('/check-email', { state: { email: cleanEmail } });
    } catch (err: any) {
      if (err?.response?.status === 429) {
        setError(err.response?.data?.error || 'Too many requests. Please wait before trying again.');
      } else if (!err?.response || err?.response?.status >= 500) {
        setError('Service unavailable — please try again shortly.');
      } else {
        setError(err.response?.data?.error || 'Could not process recovery request.');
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
          <h1 className="font-display text-xl font-bold text-white mt-2">Forgot password</h1>
          <p className="text-[#A3A6AB] text-sm mt-1">
            Enter your registered email to receive a password reset link
          </p>
        </div>

        <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-8 shadow-xl">
          <form onSubmit={handleSubmit} className="space-y-5">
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
              <label htmlFor="forgot-email" className="block text-xs text-[#A3A6AB] mb-2 font-medium">
                Registered Email Address
              </label>
              <div className="relative">
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  className="input-field pl-10"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Mail size={16} className="absolute left-3 top-3.5 text-[#A3A6AB]" />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-3 disabled:opacity-50"
            >
              {submitting ? 'Sending...' : 'Send reset link'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#2A2C30] text-center">
            <Link
              to="/auth"
              className="inline-flex items-center gap-1.5 text-xs text-[#A3A6AB] hover:text-white transition-colors"
            >
              <ArrowLeft size={14} />
              Back to sign in
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
