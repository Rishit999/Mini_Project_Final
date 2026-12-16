import { Link } from 'react-router-dom';
import { Lock, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';

export default function AdminAccessSection() {
  const { user } = useAuthStore();
  const canAccessAdmin = Boolean(user?.canAccessAdmin);

  if (canAccessAdmin) {
    return (
      <section
        aria-label="Admin access"
        className="bg-[#1A1B1E] border border-[#FBBF24]/30 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#FBBF24]/15 border border-[#FBBF24]/30 flex items-center justify-center text-[#FBBF24] shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-white">Admin</h2>
            <p className="text-xs text-[#A3A6AB] mt-0.5">
              Authorized administrator access is active for your account.
            </p>
          </div>
        </div>
        <Link
          to="/admin"
          className="btn-primary text-xs py-2.5 px-4 inline-flex items-center justify-center gap-1.5 shrink-0"
        >
          Open Admin Dashboard
          <ArrowRight size={14} />
        </Link>
      </section>
    );
  }

  return (
    <section
      aria-label="Admin access"
      className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-4 flex items-center gap-3"
    >
      <div className="w-9 h-9 rounded-lg bg-[#101113] border border-[#2A2C30] flex items-center justify-center text-[#A3A6AB] shrink-0">
        <Lock size={16} />
      </div>
      <div>
        <h2 className="font-display text-xs font-bold text-white uppercase tracking-wider">Admin</h2>
        <p className="text-xs text-[#A3A6AB] mt-0.5">Restricted to authorized administrators.</p>
      </div>
    </section>
  );
}
