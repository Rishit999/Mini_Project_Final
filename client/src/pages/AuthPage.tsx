import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Dumbbell, Eye, EyeOff, Shield, Users, ArrowLeft, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../api/auth.api';
import { useAuthStore } from '../stores/authStore';

export default function AuthPage() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<'login' | 'register'>(params.get('tab') === 'register' ? 'register' : 'login');
  const [regRole, setRegRole] = useState<'MEMBER' | 'ADMIN' | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { setAuth, isAuthenticated, user } = useAuthStore();
  const manualRedirectRef = useRef(false);

  useEffect(() => {
    if (isAuthenticated && !manualRedirectRef.current) {
      navigate(user?.role === 'ADMIN' ? '/admin' : '/dashboard');
    }
  }, [isAuthenticated, user?.role, navigate]);

  // Form state (preserved on validation/server errors)
  const [loginData, setLoginData] = useState({ email: '', password: '' });
  const [regData, setRegData] = useState({ email: '', password: '', firstName: '', lastName: '', phone: '', dateOfBirth: '', gender: 'MALE' });
  const [adminRegData, setAdminRegData] = useState({ name: '', email: '', password: '' });

  const extractErrorMessage = (err: any, fallback: string) => {
    if (!err?.response || err?.code === 'ERR_NETWORK' || err?.code === 'ECONNABORTED') {
      return 'Server not reachable';
    }
    return err.response?.data?.error || fallback;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setLoginError(null);
    try {
      const { data } = await authApi.login(loginData.email, loginData.password);
      manualRedirectRef.current = true;
      setAuth(data.data.token, data.data.user, data.data.member);
      toast.success(`Welcome back, ${data.data.member?.firstName || data.data.user?.name || 'User'}!`);
      navigate(data.data.user.role === 'ADMIN' ? '/admin' : '/dashboard');
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Login failed');
      setLoginError(msg);
      toast.error(msg);
    } finally { setLoading(false); }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regRole) return;
    setLoading(true);
    setRegisterError(null);
    try {
      const payload =
        regRole === 'ADMIN'
          ? { role: 'ADMIN' as const, ...adminRegData }
          : { role: 'MEMBER' as const, ...regData };
      const { data } = await authApi.register(payload);
      manualRedirectRef.current = true;
      setAuth(data.data.token, data.data.user, data.data.member);
      toast.success('Welcome to GYMVERSE! 🏋️');
      navigate(data.data.user?.role === 'ADMIN' ? '/admin' : '/membership');
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Registration failed');
      setRegisterError(msg);
      toast.error(msg);
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-[#101113] flex items-center justify-center px-4 py-20 text-[#F5F5F5]">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2.5 mb-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#F0323C] shadow-sm">
              <Dumbbell size={22} className="text-white" />
            </div>
            <span className="font-display text-2xl font-bold text-white tracking-wider">GYMVERSE</span>
            <span className="text-xs font-display text-[#F0323C] font-semibold">3D</span>
          </div>
          <p className="text-[#A3A6AB] text-sm">Your fitness journey starts here</p>
        </div>

        <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-8 shadow-xl">
          {/* Tabs */}
          <div className="flex rounded-lg overflow-hidden mb-8 bg-[#101113] border border-[#2A2C30] p-1">
            {(['login', 'register'] as const).map((t) => (
              <button key={t} type="button" onClick={() => { setTab(t); setLoginError(null); setRegisterError(null); }}
                className={`flex-1 py-2.5 text-sm font-semibold transition-all duration-200 rounded-md capitalize ${tab === t
                    ? 'bg-[#F0323C] text-white shadow-sm'
                    : 'text-[#A3A6AB] hover:text-white'
                  }`}>
                {t === 'login' ? 'Login' : 'Register'}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            {tab === 'login' ? (
              <motion.form key="login" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}
                onSubmit={handleLogin} className="space-y-5">
                {loginError && (
                  <div role="alert" className="bg-[#FF7A80]/10 border border-[#FF7A80]/30 text-[#FF7A80] text-xs rounded-lg p-3 flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{loginError}</span>
                  </div>
                )}
                <div>
                  <label className="block text-xs text-[#A3A6AB] mb-2 font-medium">Email Address</label>
                  <input type="email" required className="input-field" placeholder="you@example.com"
                    value={loginData.email} onChange={(e) => setLoginData({ ...loginData, email: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#A3A6AB] mb-2 font-medium">Password</label>
                  <div className="relative">
                    <input type={showPass ? 'text' : 'password'} required className="input-field pr-10" placeholder="••••••••"
                      value={loginData.password} onChange={(e) => setLoginData({ ...loginData, password: e.target.value })} />
                    <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-3 top-3 text-[#A3A6AB] hover:text-white">
                      {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <div className="bg-[#101113] rounded-lg p-3 text-xs text-[#A3A6AB] border border-[#2A2C30]">
                  <strong className="text-[#F0323C]">Demo credentials:</strong><br />
                  Member: demo@gymverse.com / member123<br />
                  Admin: admin@gymverse.com / admin123
                </div>
                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                  type="submit" disabled={loading} className="btn-primary w-full py-3 disabled:opacity-50">
                  {loading ? 'Logging in...' : 'Login to GYMVERSE'}
                </motion.button>
              </motion.form>
            ) : regRole === null ? (
              <motion.div key="register-role" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
                className="space-y-4">
                <p className="text-xs text-[#A3A6AB] text-center mb-2">Choose your account type to continue</p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => { setRegRole('MEMBER'); setRegisterError(null); }}
                    className="bg-[#101113] border border-[#2A2C30] hover:border-[#F0323C] rounded-xl p-5 text-left transition-all group"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#F0323C]/10 border border-[#F0323C]/20 flex items-center justify-center mb-3 text-[#F0323C]">
                      <Users size={20} />
                    </div>
                    <p className="font-semibold text-white text-sm group-hover:text-[#F0323C] transition-colors">Member</p>
                    <p className="text-[11px] text-[#A3A6AB] mt-1">Book gym slots, trainers & memberships</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setRegRole('ADMIN'); setRegisterError(null); }}
                    className="bg-[#101113] border border-[#2A2C30] hover:border-[#F0323C] rounded-xl p-5 text-left transition-all group"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#FBBF24]/10 border border-[#FBBF24]/20 flex items-center justify-center mb-3 text-[#FBBF24]">
                      <Shield size={20} />
                    </div>
                    <p className="font-semibold text-white text-sm group-hover:text-[#F0323C] transition-colors">Admin</p>
                    <p className="text-[11px] text-[#A3A6AB] mt-1">Manage gym operations, rules & staff</p>
                  </button>
                </div>
              </motion.div>
            ) : regRole === 'ADMIN' ? (
              <motion.form key="register-admin" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
                onSubmit={handleRegister} className="space-y-4">
                <button
                  type="button"
                  onClick={() => { setRegRole(null); setRegisterError(null); }}
                  className="inline-flex items-center gap-1.5 text-xs text-[#A3A6AB] hover:text-white transition-colors"
                >
                  <ArrowLeft size={14} /> Back
                </button>
                {registerError && (
                  <div role="alert" className="bg-[#FF7A80]/10 border border-[#FF7A80]/30 text-[#FF7A80] text-xs rounded-lg p-3 flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{registerError}</span>
                  </div>
                )}
                <div>
                  <label className="block text-xs text-[#A3A6AB] mb-1">Name</label>
                  <input type="text" required className="input-field" placeholder="Admin Name"
                    value={adminRegData.name} onChange={(e) => setAdminRegData({ ...adminRegData, name: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#A3A6AB] mb-1">Email</label>
                  <input type="email" required className="input-field" placeholder="admin@example.com"
                    value={adminRegData.email} onChange={(e) => setAdminRegData({ ...adminRegData, email: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#A3A6AB] mb-1">Password</label>
                  <input type="password" required minLength={6} className="input-field" placeholder="Min. 6 characters"
                    value={adminRegData.password} onChange={(e) => setAdminRegData({ ...adminRegData, password: e.target.value })} />
                </div>
                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                  type="submit" disabled={loading} className="btn-primary w-full py-3 disabled:opacity-50">
                  {loading ? 'Creating Account...' : 'Create Admin Account'}
                </motion.button>
              </motion.form>
            ) : (
              <motion.form key="register-member" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
                onSubmit={handleRegister} className="space-y-4">
                <button
                  type="button"
                  onClick={() => { setRegRole(null); setRegisterError(null); }}
                  className="inline-flex items-center gap-1.5 text-xs text-[#A3A6AB] hover:text-white transition-colors"
                >
                  <ArrowLeft size={14} /> Back
                </button>
                {registerError && (
                  <div role="alert" className="bg-[#FF7A80]/10 border border-[#FF7A80]/30 text-[#FF7A80] text-xs rounded-lg p-3 flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{registerError}</span>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#A3A6AB] mb-1">First Name</label>
                    <input type="text" required className="input-field" placeholder="John"
                      value={regData.firstName} onChange={(e) => setRegData({ ...regData, firstName: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A3A6AB] mb-1">Last Name</label>
                    <input type="text" required className="input-field" placeholder="Doe"
                      value={regData.lastName} onChange={(e) => setRegData({ ...regData, lastName: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#A3A6AB] mb-1">Email</label>
                  <input type="email" required className="input-field" placeholder="you@example.com"
                    value={regData.email} onChange={(e) => setRegData({ ...regData, email: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#A3A6AB] mb-1">Password</label>
                  <input type="password" required minLength={6} className="input-field" placeholder="Min. 6 characters"
                    value={regData.password} onChange={(e) => setRegData({ ...regData, password: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs text-[#A3A6AB] mb-1">Phone</label>
                  <input type="tel" required className="input-field" placeholder="+91-9876543210"
                    value={regData.phone} onChange={(e) => setRegData({ ...regData, phone: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#A3A6AB] mb-1">Date of Birth</label>
                    <input type="date" required className="input-field"
                      value={regData.dateOfBirth} onChange={(e) => setRegData({ ...regData, dateOfBirth: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A3A6AB] mb-1">Gender</label>
                    <select className="input-field" value={regData.gender} onChange={(e) => setRegData({ ...regData, gender: e.target.value })}>
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                </div>
                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                  type="submit" disabled={loading} className="btn-primary w-full py-3 disabled:opacity-50">
                  {loading ? 'Creating Account...' : 'Create Account'}
                </motion.button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
