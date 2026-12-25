import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Dumbbell, Eye, EyeOff, AlertCircle, Shield, ArrowLeft, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../api/auth.api';
import { useAuthStore } from '../stores/authStore';

export default function AuthPage() {
  const [params, setParams] = useSearchParams();
  const [mode, setMode] = useState<'member' | 'admin'>(params.get('mode') === 'admin' ? 'admin' : 'member');
  const [tab, setTab] = useState<'login' | 'register'>(params.get('tab') === 'register' ? 'register' : 'login');
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [showRegPass, setShowRegPass] = useState(false);
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { setAuth, logout, isAuthenticated, user } = useAuthStore();
  const manualRedirectRef = useRef(false);

  const supportsWebkitTextSecurity = (() => {
    if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
      return CSS.supports('-webkit-text-security', 'disc');
    }
    return false;
  })();

  useEffect(() => {
    const paramMode = params.get('mode') === 'admin' ? 'admin' : 'member';
    setMode(paramMode);
    if (paramMode === 'member' && params.get('tab') === 'register') {
      setTab('register');
    }
  }, [params]);

  useEffect(() => {
    if (isAuthenticated && !manualRedirectRef.current) {
      navigate(user?.role === 'ADMIN' ? '/admin' : '/dashboard');
    }
  }, [isAuthenticated, user?.role, navigate]);

  const EMPTY_REG_DATA = {
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    phone: '',
    dateOfBirth: '',
    gender: 'MALE',
  };

  // Form state (preserved on validation/server errors)
  const [loginData, setLoginData] = useState({ email: '', password: '' });
  const [adminData, setAdminData] = useState({ email: '', password: '' });
  const [regData, setRegData] = useState(EMPTY_REG_DATA);

  const extractErrorMessage = (err: any, fallback: string) => {
    if (!err?.response || err?.code === 'ERR_NETWORK' || err?.code === 'ECONNABORTED') {
      return 'Server not reachable';
    }
    return err.response?.data?.error || fallback;
  };

  const switchToAdminMode = () => {
    setMode('admin');
    setLoginError(null);
    setLoginNotice(null);
    setRegisterError(null);
    setAdminError(null);
    setParams({ mode: 'admin' }, { replace: true });
  };

  const switchToMemberMode = () => {
    setMode('member');
    setTab('login');
    setLoginError(null);
    setLoginNotice(null);
    setRegisterError(null);
    setAdminError(null);
    setParams({}, { replace: true });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setLoginError(null);
    setLoginNotice(null);
    try {
      const { data } = await authApi.login(loginData.email, loginData.password);
      manualRedirectRef.current = true;
      setAuth(data.data.token, data.data.user, data.data.member);
      toast.success(`Welcome back, ${data.data.member?.firstName || 'Member'}!`);
      navigate('/dashboard');
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Login failed');
      setLoginError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAdminError(null);
    try {
      const { data } = await authApi.adminLogin(adminData.email, adminData.password);
      manualRedirectRef.current = true;
      setAuth(data.data.token, data.data.user, data.data.member);
      toast.success('Welcome back, Admin!');
      navigate('/admin');
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Sign in failed');
      setAdminError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setRegisterError(null);
    setLoginNotice(null);
    try {
      const submittedEmail = regData.email.trim();
      await authApi.register(regData);
      // Do NOT keep any token or user session from registration
      logout();
      setRegData(EMPTY_REG_DATA);
      setShowRegPass(false);
      setLoginError(null);
      setLoginNotice('Account created. Please log in.');
      setLoginData({ email: submittedEmail, password: '' });
      setTab('login');
      if (params.get('tab') === 'register') {
        setParams({}, { replace: true });
      }
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Registration failed');
      setRegisterError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#101113] flex items-center justify-center px-4 py-20 text-[#F5F5F5]">
      {mode === 'member' && (
        <button
          type="button"
          onClick={switchToAdminMode}
          className="absolute top-6 right-6 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30 hover:bg-[#FBBF24]/25 transition-colors"
        >
          <Shield size={13} />
          Admin
        </button>
      )}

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
          {mode === 'admin' ? (
            <>
              <div className="mt-2 flex justify-center">
                <div className="w-11 h-11 rounded-xl bg-[#FBBF24]/10 border border-[#FBBF24]/20 flex items-center justify-center text-[#FBBF24]">
                  <Shield size={22} />
                </div>
              </div>
              <h1 className="font-display text-xl font-bold text-white mt-3">Admin Sign In</h1>
              <p className="text-[#A3A6AB] text-sm mt-1">Authorized staff only</p>
            </>
          ) : (
            <p className="text-[#A3A6AB] text-sm">Your fitness journey starts here</p>
          )}
        </div>

        <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-8 shadow-xl">
          {mode === 'admin' ? (
            <div className="space-y-5">
              <form onSubmit={handleAdminLogin} className="space-y-5">
                {adminError && (
                  <div
                    role="alert"
                    className="bg-[#FF7A80]/10 border border-[#FF7A80]/30 text-[#FF7A80] text-xs rounded-lg p-3 flex items-center gap-2"
                  >
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{adminError}</span>
                  </div>
                )}
                <div>
                  <label className="block text-xs text-[#A3A6AB] mb-2 font-medium">Email Address</label>
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    className="input-field"
                    placeholder="staff@gymverse.com"
                    value={adminData.email}
                    onChange={(e) => setAdminData({ ...adminData, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#A3A6AB] mb-2 font-medium">Password</label>
                  <div className="relative">
                    <input
                      type={showAdminPass ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      className="input-field pr-10"
                      placeholder="••••••••"
                      value={adminData.password}
                      onChange={(e) => setAdminData({ ...adminData, password: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPass(!showAdminPass)}
                      className="absolute right-3 top-3 text-[#A3A6AB] hover:text-white"
                    >
                      {showAdminPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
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
              <div className="pt-2 text-center border-t border-[#2A2C30]">
                <button
                  type="button"
                  onClick={switchToMemberMode}
                  className="inline-flex items-center gap-1.5 text-xs text-[#A3A6AB] hover:text-white transition-colors"
                >
                  <ArrowLeft size={14} /> Back to Member Login
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Tabs */}
              <div className="flex rounded-lg overflow-hidden mb-8 bg-[#101113] border border-[#2A2C30] p-1">
                {(['login', 'register'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setTab(t);
                      setLoginError(null);
                      setLoginNotice(null);
                      setRegisterError(null);
                    }}
                    className={`flex-1 py-2.5 text-sm font-semibold transition-all duration-200 rounded-md capitalize ${
                      tab === t ? 'bg-[#F0323C] text-white shadow-sm' : 'text-[#A3A6AB] hover:text-white'
                    }`}
                  >
                    {t === 'login' ? 'Login' : 'Register'}
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait">
                {tab === 'login' ? (
                  <motion.form
                    key="login"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    onSubmit={handleLogin}
                    className="space-y-5"
                  >
                    {loginNotice && (
                      <div
                        role="status"
                        className="bg-[#34D399]/10 border border-[#34D399]/30 text-[#34D399] text-xs rounded-lg p-3 flex items-center gap-2"
                      >
                        <CheckCircle2 size={15} className="shrink-0" />
                        <span>{loginNotice}</span>
                      </div>
                    )}
                    {loginError && (
                      <div
                        role="alert"
                        className="bg-[#FF7A80]/10 border border-[#FF7A80]/30 text-[#FF7A80] text-xs rounded-lg p-3 flex items-center gap-2"
                      >
                        <AlertCircle size={15} className="shrink-0" />
                        <span>{loginError}</span>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs text-[#A3A6AB] mb-2 font-medium">Email Address</label>
                      <input
                        type="email"
                        required
                        autoComplete="username"
                        className="input-field"
                        placeholder="you@example.com"
                        value={loginData.email}
                        onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#A3A6AB] mb-2 font-medium">Password</label>
                      <div className="relative">
                        <input
                          type={showPass ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          className="input-field pr-10"
                          placeholder="••••••••"
                          value={loginData.password}
                          onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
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
                    <div className="bg-[#101113] rounded-lg p-3 text-xs text-[#A3A6AB] border border-[#2A2C30]">
                      <strong className="text-[#F0323C]">Demo member credentials:</strong>
                      <br />
                      demo@gymverse.com / member123
                    </div>
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      type="submit"
                      disabled={loading}
                      className="btn-primary w-full py-3 disabled:opacity-50"
                    >
                      {loading ? 'Logging in...' : 'Login to GYMVERSE'}
                    </motion.button>
                  </motion.form>
                ) : (
                  <motion.form
                    key="register-member"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    onSubmit={handleRegister}
                    className="space-y-4"
                  >
                    {registerError && (
                      <div
                        role="alert"
                        className="bg-[#FF7A80]/10 border border-[#FF7A80]/30 text-[#FF7A80] text-xs rounded-lg p-3 flex items-center gap-2"
                      >
                        <AlertCircle size={15} className="shrink-0" />
                        <span>{registerError}</span>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#A3A6AB] mb-1">First Name</label>
                        <input
                          type="text"
                          required
                          autoComplete="off"
                          className="input-field"
                          placeholder="John"
                          value={regData.firstName}
                          onChange={(e) => setRegData({ ...regData, firstName: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#A3A6AB] mb-1">Last Name</label>
                        <input
                          type="text"
                          required
                          autoComplete="off"
                          className="input-field"
                          placeholder="Doe"
                          value={regData.lastName}
                          onChange={(e) => setRegData({ ...regData, lastName: e.target.value })}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-[#A3A6AB] mb-1">Email</label>
                      <input
                        type="email"
                        required
                        autoComplete="off"
                        className="input-field"
                        placeholder="you@example.com"
                        value={regData.email}
                        onChange={(e) => setRegData({ ...regData, email: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#A3A6AB] mb-1">Password</label>
                      <div className="relative">
                        <input
                          type={supportsWebkitTextSecurity ? 'text' : showRegPass ? 'text' : 'password'}
                          name="new-secret"
                          required
                          minLength={6}
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          style={
                            supportsWebkitTextSecurity
                              ? ({
                                  WebkitTextSecurity: showRegPass ? 'none' : 'disc',
                                } as React.CSSProperties)
                              : undefined
                          }
                          className="input-field pr-10"
                          placeholder="Min. 6 characters"
                          value={regData.password}
                          onChange={(e) => setRegData({ ...regData, password: e.target.value })}
                        />
                        <button
                          type="button"
                          aria-label={showRegPass ? 'Hide password' : 'Show password'}
                          onClick={() => setShowRegPass(!showRegPass)}
                          className="absolute right-3 top-3 text-[#A3A6AB] hover:text-white"
                        >
                          {showRegPass ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-[#A3A6AB] mb-1">Phone</label>
                      <input
                        type="tel"
                        required
                        autoComplete="off"
                        className="input-field"
                        placeholder="+91-9876543210"
                        value={regData.phone}
                        onChange={(e) => setRegData({ ...regData, phone: e.target.value })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#A3A6AB] mb-1">Date of Birth</label>
                        <input
                          type="date"
                          required
                          className="input-field"
                          value={regData.dateOfBirth}
                          onChange={(e) => setRegData({ ...regData, dateOfBirth: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#A3A6AB] mb-1">Gender</label>
                        <select
                          className="input-field"
                          value={regData.gender}
                          onChange={(e) => setRegData({ ...regData, gender: e.target.value })}
                        >
                          <option value="MALE">Male</option>
                          <option value="FEMALE">Female</option>
                          <option value="OTHER">Other</option>
                        </select>
                      </div>
                    </div>
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      type="submit"
                      disabled={loading}
                      className="btn-primary w-full py-3 disabled:opacity-50"
                    >
                      {loading ? 'Creating Account...' : 'Create Account'}
                    </motion.button>
                  </motion.form>
                )}
              </AnimatePresence>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
