import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from './stores/authStore';

import LandingPage from './pages/LandingPage';
import GymExplorerPage from './pages/GymExplorerPage';
import AuthPage from './pages/AuthPage';
import AdminLoginPage from './pages/AdminLoginPage';
import MemberDashboard from './pages/MemberDashboard';
import MembershipPage from './pages/MembershipPage';
import SlotBookingPage from './pages/SlotBookingPage';
import BookingHistoryPage from './pages/BookingHistoryPage';
import OccupancyPage from './pages/OccupancyPage';
import AdminDashboard from './pages/AdminDashboard';
import GymRulesPage from './pages/GymRulesPage';

function ProtectedRoute({
  children,
  adminOnly = false,
  memberOnly = false,
}: {
  children: React.ReactNode;
  adminOnly?: boolean;
  memberOnly?: boolean;
}) {
  const { isAuthenticated, user } = useAuthStore();
  if (!isAuthenticated) return <Navigate to={adminOnly ? '/admin/login' : '/auth'} replace />;
  if (adminOnly && user?.role !== 'ADMIN') return <Navigate to="/dashboard" replace />;
  if (memberOnly && user?.role === 'ADMIN') return <Navigate to="/admin" replace />;
  return <>{children}</>;
}

function DashboardDispatcher() {
  const { user } = useAuthStore();
  if (user?.role === 'ADMIN') {
    return <Navigate to="/admin" replace />;
  }
  return <MemberDashboard />;
}

export default function App() {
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
        <Route path="/rules" element={<GymRulesPage />} />
        <Route path="/dashboard" element={<ProtectedRoute><DashboardDispatcher /></ProtectedRoute>} />
        <Route path="/membership" element={<ProtectedRoute><MembershipPage /></ProtectedRoute>} />
        <Route path="/book" element={<ProtectedRoute memberOnly><SlotBookingPage /></ProtectedRoute>} />
        <Route path="/history" element={<ProtectedRoute><BookingHistoryPage /></ProtectedRoute>} />
        <Route path="/occupancy" element={<ProtectedRoute><OccupancyPage /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute adminOnly><AdminDashboard /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
