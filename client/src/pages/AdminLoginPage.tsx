import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Dumbbell, Shield, Eye, EyeOff, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../api/auth.api';
import { useAuthStore } from '../stores/authStore';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { setAuth, isAuthenticated, user } = useAuthStore();
  const manualRedirectRef = useRef(false);

  useEffect(() => {
    if (isAuthenticated && !manualRedirectRef.current) {
      navigate(user?.role === 'ADMIN' ? '/admin' : '/dashboard', { replace: true });
    }
  }, [isAuthenticated, user?.role, navigate]);

  const extractErrorMessage = (err: any, fallback: string) => {
    if (!err?.response || err?.code === 'ERR_NETWORK' || err?.code === 'ECONNABORTED') {
      return 'Server not reachable';
    }
    return err.response?.data?.error || fallback;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { data } = await authApi.adminLogin(email, password);
      manualRedirectRef.current = true;
      setAuth(data.data.token, data.data.user, data.data.member);
      toast.success('Welcome back, Admin!');
      navigate('/admin');
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Sign in failed');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#101113] flex items-center justify-center px-4 py-20 text-[#F5F5F5]">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2.5 mb-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#F0323C] shadow-sm">
              <Dumbbell size={22} className="text-white" />
            </div>
            <span className="font-display text-2xl font-bold text-white tracking-wider">GYMVERSE</span>
            <span className="text-xs font-display text-[#F0323C] font-semibold">3D</span>
          </div>
          <div className="mt-2 flex justify-center">
            <div className="w-11 h-11 rounded-xl bg-[#FBBF24]/10 border border-[#FBBF24]/20 flex items-center justify-center text-[#FBBF24]">
              <Shield size={22} />
            </div>
          </div>
          <h1 className="font-display text-xl font-bold text-white mt-3">Admin Sign In</h1>
          <p className="text-[#A3A6AB] text-sm mt-1">Authorized staff only</p>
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
              <label className="block text-xs text-[#A3A6AB] mb-2 font-medium">Email Address</label>
              <input
                type="email"
                required
                className="input-field"
                placeholder="staff@gymverse.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs text-[#A3A6AB] mb-2 font-medium">Password</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  className="input-field pr-10"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-3 text-[#A3A6AB] hover:text-white"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            {import.meta.env.DEV && (
              <div className="bg-[#101113] rounded-lg p-3 text-xs text-[#A3A6AB] border border-[#2A2C30]">
                <strong className="text-[#FBBF24]">Dev admin credentials:</strong>
                <br />
                admin@gymverse.com / admin123
              </div>
            )}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3 disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </motion.button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
