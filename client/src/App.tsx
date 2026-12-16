import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { Lock } from 'lucide-react';
import { useAuthStore } from './stores/authStore';
import { authApi } from './api/auth.api';

import LandingPage from './pages/LandingPage';
import GymExplorerPage from './pages/GymExplorerPage';
import AuthPage from './pages/AuthPage';
import AdminLoginPage from './pages/AdminLoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import CheckEmailPage from './pages/CheckEmailPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import SecuritySettingsPage from './pages/SecuritySettingsPage';
import MemberDashboard from './pages/MemberDashboard';
import MembershipPage from './pages/MembershipPage';
import SlotBookingPage from './pages/SlotBookingPage';
import BookingHistoryPage from './pages/BookingHistoryPage';
import OccupancyPage from './pages/OccupancyPage';
import AdminDashboard from './pages/AdminDashboard';
import GymRulesPage from './pages/GymRulesPage';
import Navbar from './components/layout/Navbar';

function AdminRestrictedView() {
  return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5] flex flex-col">
      <Navbar />
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-2xl p-8 max-w-md w-full text-center shadow-xl">
          <div className="w-12 h-12 rounded-full bg-[#2A2C30] text-[#A3A6AB] flex items-center justify-center mx-auto mb-4">
            <Lock size={22} />
          </div>
          <h1 className="font-display text-xl font-bold text-white mb-2">Admin</h1>
          <p className="text-sm text-[#A3A6AB] mb-6">
            Restricted to authorized administrators.
          </p>
          <Link to="/dashboard" className="btn-primary inline-block w-full py-2.5 text-sm">
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

function ProtectedRoute({
  children,
  adminOnly = false,
  memberOnly = false,
}: {
  children: React.ReactNode;
  adminOnly?: boolean;
  memberOnly?: boolean;
}) {
  const { isAuthenticated, authChecked, user, member } = useAuthStore();
  const location = useLocation();

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#101113] flex items-center justify-center text-[#A3A6AB] text-sm">
        Verifying session...
      </div>
    );
  }

  if (!isAuthenticated) {
    const target = `${location.pathname}${location.search || ''}`;
    const redirectParam = target && target !== '/' ? `?redirect=${encodeURIComponent(target)}` : '';
    return <Navigate to={`/auth${redirectParam}`} replace />;
  }

  if (adminOnly && !user?.canAccessAdmin) {
    return <AdminRestrictedView />;
  }

  if (memberOnly && !member) {
    return <Navigate to={user?.canAccessAdmin ? '/admin' : '/dashboard'} replace />;
  }

  return <>{children}</>;
}

function DashboardDispatcher() {
  const { user, member, trainer } = useAuthStore();
  if (user?.canAccessAdmin && !member && !trainer) {
    return <Navigate to="/admin" replace />;
  }
  return <MemberDashboard />;
}

export default function App() {
  const { authChecked, setAuth, logout, setAuthChecked } = useAuthStore();

  useEffect(() => {
    const hydrateSession = async () => {
      try {
        const res = await authApi.getMe();
        const u = res.data?.data;
        if (u?.id) {
          setAuth(
            {
              id: u.id,
              email: u.email,
              role: u.role,
              canAccessAdmin: Boolean(u.canAccessAdmin),
            },
            u.member || null,
            u.trainer || null
          );
        } else {
          logout({ broadcast: false });
        }
      } catch (err: any) {
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          logout({ broadcast: false });
        } else {
          setAuthChecked(true);
        }
      }
    };

    if (!authChecked) {
      hydrateSession();
    }

    const onFocus = () => {
      if (useAuthStore.getState().isAuthenticated) {
        hydrateSession();
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'gymverse_session_sync') {
        hydrateSession();
      }
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onStorage);
    };
  }, [authChecked, setAuth, logout, setAuthChecked]);

  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: { background: '#1A1B1E', color: '#F5F5F5', border: '1px solid #2A2C30' },
          success: { iconTheme: { primary: '#34D399', secondary: '#1A1B1E' } },
          error: { iconTheme: { primary: '#FF7A80', secondary: '#1A1B1E' } },
        }}
      />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/explore" element={<GymExplorerPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/check-email" element={<CheckEmailPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/rules" element={<GymRulesPage />} />
        <Route
          path="/settings/security"
          element={
            <ProtectedRoute>
              <SecuritySettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings/security/change-password"
          element={
            <ProtectedRoute>
              <SecuritySettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardDispatcher />
            </ProtectedRoute>
          }
        />
        <Route
          path="/membership"
          element={
            <ProtectedRoute>
              <MembershipPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/book"
          element={
            <ProtectedRoute memberOnly>
              <SlotBookingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/history"
          element={
            <ProtectedRoute>
              <BookingHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/occupancy"
          element={
            <ProtectedRoute>
              <OccupancyPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute adminOnly>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
