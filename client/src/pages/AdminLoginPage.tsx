import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';

/**
 * Legacy /admin/login route (Section 3):
 * - Signed-out visitors go to the unified /auth sign-in with redirect=/admin.
 * - Signed-in visitors go to /admin where server-verified admin access controls apply.
 */
export default function AdminLoginPage() {
  const { isAuthenticated, authChecked } = useAuthStore();

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#101113] flex items-center justify-center text-[#A3A6AB] text-sm">
        Checking session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth?redirect=%2Fadmin" replace />;
  }

  return <Navigate to="/admin" replace />;
}
