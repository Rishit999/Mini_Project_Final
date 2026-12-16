import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Dumbbell, Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../api/auth.api';
import { useAuthStore } from '../stores/authStore';
import PasswordStrengthIndicator from '../components/auth/PasswordStrengthIndicator';
import { validateNewPassword } from '../../../shared/src/passwordPolicy';

function getSafeRedirect(raw: string | null, fallback: string): string {
  if (!raw) return fallback;
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  return fallback;
}

export default function AuthPage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const statusBanner = (location.state as { notice?: string } | null)?.notice || null;

  const [tab, setTab] = useState<'login' | 'register'>(
    params.get('tab') === 'register' ? 'register' : 'login'
  );
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [showRegPass, setShowRegPass] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { setAuth, isAuthenticated, user, member, trainer } = useAuthStore();
  const manualRedirectRef = useRef(false);
  const rawRedirect = params.get('redirect');
  const redirectTarget = getSafeRedirect(rawRedirect, '/dashboard');

  const computePostAuthDestination = (nextUser: { canAccessAdmin?: boolean; role?: string }, hasDashboard: boolean) => {
    const canAdmin = Boolean(nextUser?.canAccessAdmin);
    if (redirectTarget.startsWith('/admin')) {
      return canAdmin ? redirectTarget : '/dashboard';
    }
    if (rawRedirect) {
      return redirectTarget;
    }
    if (canAdmin && !hasDashboard) {
      return '/admin';
    }
    return '/dashboard';
  };

  useEffect(() => {
    if (isAuthenticated && user && !manualRedirectRef.current) {
      const hasDashboard = Boolean(member || trainer || !user.canAccessAdmin);
      navigate(computePostAuthDestination(user, hasDashboard), { replace: true });
    }
  }, [isAuthenticated, user, member, trainer, navigate]);

  const [loginData, setLoginData] = useState({ email: '', password: '', rememberMe: false });
  const [regData, setRegData] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    phone: '',
    dateOfBirth: '',
    gender: 'MALE',
  });

  const extractErrorMessage = (err: any, fallback: string) => {
    if (!err?.response || err?.code === 'ERR_NETWORK' || err?.code === 'ECONNABORTED') {
      return 'Service unavailable — server not reachable';
    }
    if (err.response?.status === 503 || err.response?.data?.code === 'DB_UNAVAILABLE') {
      return 'Service unavailable — please try again shortly';
    }
    return err.response?.data?.error || fallback;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setLoginError(null);
    try {
      const { data } = await authApi.login(
        loginData.email,
        loginData.password,
        loginData.rememberMe
      );
      const nextUser = data.data.user;
      const nextMember = data.data.member || null;
      const nextTrainer = data.data.trainer || null;
      manualRedirectRef.current = true;
      setAuth(nextUser, nextMember, nextTrainer);
      setLoginData({ email: '', password: '', rememberMe: false });
      toast.success(
        `Welcome back, ${nextMember?.firstName || nextTrainer?.name || 'User'}!`
      );
      const hasDashboard = Boolean(nextMember || nextTrainer);
      navigate(computePostAuthDestination(nextUser, hasDashboard), { replace: true });
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Login failed');
      setLoginError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegisterError(null);

    const pwValidation = validateNewPassword(regData.password);
    if (!pwValidation.valid) {
      setRegisterError(pwValidation.errors[0]);
      return;
    }

    setLoading(true);
    try {
      const { data } = await authApi.register(regData);
      manualRedirectRef.current = true;
      setAuth(data.data.user, data.data.member, null);
      setRegData((prev) => ({ ...prev, password: '' }));
      toast.success('Welcome to GYMVERSE!');
      navigate(rawRedirect ? redirectTarget : '/membership', { replace: true });
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Registration failed');
      setRegisterError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#101113] flex items-center justify-center px-4 py-20 text-[#F5F5F5]">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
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
          <p className="text-[#A3A6AB] text-sm">Sign in to your GymVerse account</p>
        </div>

        <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-8 shadow-xl">
          {statusBanner && (
            <div
              role="status"
              className="mb-5 bg-[#34D399]/10 border border-[#34D399]/30 text-[#34D399] text-xs rounded-lg p-3 flex items-center gap-2"
            >
              <CheckCircle2 size={15} className="shrink-0" />
              <span>{statusBanner}</span>
            </div>
          )}

          {/* Tabs */}
          <div className="flex rounded-lg overflow-hidden mb-8 bg-[#101113] border border-[#2A2C30] p-1">
            {(['login', 'register'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTab(t);
                  setLoginError(null);
                  setRegisterError(null);
                }}
                className={`flex-1 py-2.5 text-sm font-semibold transition-all duration-200 rounded-md capitalize ${
                  tab === t ? 'bg-[#F0323C] text-white shadow-sm' : 'text-[#A3A6AB] hover:text-white'
                }`}
              >
                {t === 'login' ? 'Sign In' : 'Register'}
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
                  <label htmlFor="login-email" className="block text-xs text-[#A3A6AB] mb-2 font-medium">
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                    className="input-field"
                    placeholder="you@example.com"
                    value={loginData.email}
                    onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label htmlFor="login-password" className="block text-xs text-[#A3A6AB] font-medium">
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-xs text-[#F0323C] hover:underline font-medium"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      name="password"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      className="input-field pr-10"
                      placeholder="••••••••"
                      value={loginData.password}
                      onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                    />
                    <button
                      type="button"
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-3 top-3 text-[#A3A6AB] hover:text-white"
                    >
                      {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-2 text-xs text-[#F5F5F5] cursor-pointer select-none">
                    <input
                      id="remember-me"
                      name="rememberMe"
                      type="checkbox"
                      checked={loginData.rememberMe}
                      onChange={(e) => setLoginData({ ...loginData, rememberMe: e.target.checked })}
                      className="rounded border-[#2A2C30] bg-[#101113] text-[#F0323C] focus:ring-[#F0323C]"
                    />
                    <span>Remember me on this device</span>
                  </label>
                  <p className="text-[11px] text-[#A3A6AB] pl-5">
                    Leave unchecked on shared or public computers.
                  </p>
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
                    <label htmlFor="reg-first-name" className="block text-xs text-[#A3A6AB] mb-1">
                      First Name
                    </label>
                    <input
                      id="reg-first-name"
                      name="firstName"
                      type="text"
                      autoComplete="given-name"
                      required
                      className="input-field"
                      placeholder="John"
                      value={regData.firstName}
                      onChange={(e) => setRegData({ ...regData, firstName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-last-name" className="block text-xs text-[#A3A6AB] mb-1">
                      Last Name
                    </label>
                    <input
                      id="reg-last-name"
                      name="lastName"
                      type="text"
                      autoComplete="family-name"
                      required
                      className="input-field"
                      placeholder="Doe"
                      value={regData.lastName}
                      onChange={(e) => setRegData({ ...regData, lastName: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-xs text-[#A3A6AB] mb-1">
                    Email
                  </label>
                  <input
                    id="reg-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                    className="input-field"
                    placeholder="you@example.com"
                    value={regData.email}
                    onChange={(e) => setRegData({ ...regData, email: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="reg-password" className="block text-xs text-[#A3A6AB] mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      name="password"
                      type={showRegPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      className="input-field pr-10"
                      placeholder="Create a strong password"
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
                  <PasswordStrengthIndicator password={regData.password} />
                </div>
                <div>
                  <label htmlFor="reg-phone" className="block text-xs text-[#A3A6AB] mb-1">
                    Phone
                  </label>
                  <input
                    id="reg-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    required
                    className="input-field"
                    placeholder="+91-9876543210"
                    value={regData.phone}
                    onChange={(e) => setRegData({ ...regData, phone: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-dob" className="block text-xs text-[#A3A6AB] mb-1">
                      Date of Birth
                    </label>
                    <input
                      id="reg-dob"
                      name="dateOfBirth"
                      type="date"
                      required
                      className="input-field"
                      value={regData.dateOfBirth}
                      onChange={(e) => setRegData({ ...regData, dateOfBirth: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-gender" className="block text-xs text-[#A3A6AB] mb-1">
                      Gender
                    </label>
                    <select
                      id="reg-gender"
                      name="gender"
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
        </div>
      </motion.div>
    </div>
  );
}
