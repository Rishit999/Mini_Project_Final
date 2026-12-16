import { useEffect, useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  TrendingUp,
  Settings,
  Shield,
  Edit2,
  Check,
  X,
  Calendar,
  RotateCw,
  AlertCircle,
  Clock,
  MapPin,
  CreditCard,
  Tag,
  Award,
  Search,
  Filter,
  Plus,
  Power,
  DollarSign,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import { adminApi } from '../api/gym.api';
import { bookingApi } from '../api/booking.api';
import { authApi } from '../api/auth.api';
import { useAuthStore } from '../stores/authStore';
import toast from 'react-hot-toast';

export default function AdminDashboard() {
  const { user, member, trainer, setAuth, logout } = useAuthStore();
  const [stats, setStats] = useState<any>(null);
  const [rules, setRules] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [paymentSummary, setPaymentSummary] = useState<any>(null);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [trainers, setTrainers] = useState<any[]>([]);

  const [tab, setTab] = useState<'overview' | 'payments' | 'bookings' | 'members' | 'coupons' | 'trainers' | 'rules'>('overview');
  const [editingRule, setEditingRule] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Payments filtering
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('ALL');

  // Coupon management form state
  const [showAddCoupon, setShowAddCoupon] = useState(false);
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [newCouponValue, setNewCouponValue] = useState('');
  const [newCouponLimit, setNewCouponLimit] = useState('100');
  const [editingCouponId, setEditingCouponId] = useState<number | null>(null);
  const [editCouponValue, setEditCouponValue] = useState('');

  // Trainer management form state
  const [showAddTrainer, setShowAddTrainer] = useState(false);
  const [newTrainerName, setNewTrainerName] = useState('');
  const [newTrainerSpecialty, setNewTrainerSpecialty] = useState('');
  const [newTrainerPrice, setNewTrainerPrice] = useState('299');
  const [newTrainerExp, setNewTrainerExp] = useState('3');
  const [editingTrainerId, setEditingTrainerId] = useState<number | null>(null);
  const [editTrainerPrice, setEditTrainerPrice] = useState('');

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [
        statsRes,
        rulesRes,
        membersRes,
        bookingsRes,
        paymentsRes,
        summaryRes,
        couponsRes,
        trainersRes,
      ] = await Promise.all([
        adminApi.getDashboard(),
        adminApi.getRules(),
        adminApi.getMembers(),
        bookingApi.getBookings(),
        adminApi.getPayments(),
        adminApi.getPaymentSummary(),
        adminApi.getCoupons(),
        adminApi.getTrainers(),
      ]);

      setStats(statsRes.data?.data || null);
      setRules(rulesRes.data?.data || []);
      setMembers(membersRes.data?.data || []);
      setBookings(bookingsRes.data?.data || []);
      setPayments(paymentsRes.data?.data || []);
      setPaymentSummary(summaryRes.data?.data || null);
      setCoupons(couponsRes.data?.data || []);
      setTrainers(trainersRes.data?.data || []);
    } catch (err: any) {
      console.error('[AdminDashboard] Load error:', err);
      if (err?.response?.status === 403 || err?.response?.status === 401) {
        setStats(null);
        setRules([]);
        setMembers([]);
        setBookings([]);
        setPayments([]);
        setPaymentSummary(null);
        setCoupons([]);
        setTrainers([]);
        if (err?.response?.status === 403) {
          authApi.getMe().then((me) => {
            const u = me.data?.data;
            if (u) setAuth({ id: u.id, email: u.email, role: u.role, canAccessAdmin: Boolean(u.canAccessAdmin) }, u.member || null, u.trainer || null);
          }).catch(() => logout({ broadcast: false }));
        }
      }
      const errMsg = err?.response?.data?.error || err?.message || 'Failed to load admin dashboard data';
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setLoading(false);
    }
  }, [setAuth, logout]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  // Rule Update
  const saveRule = async (id: number) => {
    try {
      await adminApi.updateRule(id, { ruleValue: editValue });
      setRules((prev) => prev.map((r) => r.id === id ? { ...r, ruleValue: editValue } : r));
      toast.success('Rule updated!');
      setEditingRule(null);
    } catch {
      toast.error('Failed to update rule');
    }
  };

  // Coupon CRUD
  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCouponCode.trim() || !newCouponValue) {
      toast.error('Please enter coupon code and discount value');
      return;
    }
    try {
      const res = await adminApi.createCoupon({
        code: newCouponCode.trim().toUpperCase(),
        discountType: newCouponType,
        value: Number(newCouponValue),
        usageLimit: Number(newCouponLimit) || 100,
        active: true,
      });
      const created = res.data?.data;
      if (created) {
        setCoupons((prev) => [created, ...prev]);
      }
      toast.success('Coupon created successfully! 🎉');
      setNewCouponCode('');
      setNewCouponValue('');
      setShowAddCoupon(false);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create coupon');
    }
  };

  const handleToggleCoupon = async (id: number, currentActive: boolean) => {
    try {
      await adminApi.updateCoupon(id, { active: !currentActive });
      setCoupons((prev) => prev.map((c) => c.id === id ? { ...c, active: !currentActive } : c));
      toast.success(`Coupon ${!currentActive ? 'enabled' : 'disabled'}!`);
    } catch {
      toast.error('Failed to update coupon status');
    }
  };

  const handleSaveCouponEdit = async (id: number) => {
    try {
      await adminApi.updateCoupon(id, { value: Number(editCouponValue) });
      setCoupons((prev) => prev.map((c) => c.id === id ? { ...c, value: Number(editCouponValue) } : c));
      toast.success('Coupon discount updated!');
      setEditingCouponId(null);
    } catch {
      toast.error('Failed to update coupon');
    }
  };

  // Trainer CRUD
  const handleCreateTrainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTrainerName.trim() || !newTrainerSpecialty.trim()) {
      toast.error('Please enter trainer name and specialty');
      return;
    }
    try {
      const res = await adminApi.createTrainer({
        name: newTrainerName.trim(),
        specialty: newTrainerSpecialty.trim(),
        pricePerSlot: Number(newTrainerPrice) || 299,
        experience: Number(newTrainerExp) || 3,
        rating: 5.0,
      });
      const created = res.data?.data;
      if (created) {
        setTrainers((prev) => [created, ...prev]);
      }
      toast.success('Trainer added successfully! 🏋️');
      setNewTrainerName('');
      setNewTrainerSpecialty('');
      setShowAddTrainer(false);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to add trainer');
    }
  };

  const handleToggleTrainer = async (id: number, currentActive: boolean) => {
    try {
      await adminApi.updateTrainer(id, { isActive: !currentActive });
      setTrainers((prev) => prev.map((t) => t.id === id ? { ...t, isActive: !currentActive } : t));
      toast.success(`Trainer ${!currentActive ? 'activated' : 'deactivated'}!`);
    } catch {
      toast.error('Failed to update trainer status');
    }
  };

  const handleSaveTrainerPrice = async (id: number) => {
    try {
      await adminApi.updateTrainer(id, { pricePerSlot: Number(editTrainerPrice) });
      setTrainers((prev) => prev.map((t) => t.id === id ? { ...t, pricePerSlot: Number(editTrainerPrice) } : t));
      toast.success('Trainer price updated!');
      setEditingTrainerId(null);
    } catch {
      toast.error('Failed to update trainer price');
    }
  };

  const handleToggleMemberStatus = async (memberId: number, currentActive: boolean) => {
    try {
      await adminApi.updateMemberStatus(memberId, !currentActive);
      setMembers((prev) =>
        prev.map((m) =>
          m.id === memberId && m.user ? { ...m, user: { ...m.user, isActive: !currentActive } } : m
        )
      );
      toast.success(`Member ${!currentActive ? 'activated' : 'suspended'}!`);
    } catch {
      toast.error('Failed to update member status');
    }
  };

  const handleReconcileOccupancy = async () => {
    try {
      const res = await adminApi.reconcileOccupancy();
      toast.success(res.data?.message || 'Occupancy reconciled');
      loadAdminData();
    } catch {
      toast.error('Failed to reconcile occupancy');
    }
  };

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const query = paymentSearch.toLowerCase();
      const matchesSearch =
        paymentSearch === '' ||
        p.transactionId?.toLowerCase().includes(query) ||
        p.member?.firstName?.toLowerCase().includes(query) ||
        p.member?.lastName?.toLowerCase().includes(query) ||
        p.member?.user?.email?.toLowerCase().includes(query) ||
        p.couponCode?.toLowerCase().includes(query) ||
        p.method?.toLowerCase().includes(query) ||
        p.notes?.toLowerCase().includes(query) ||
        p.type?.toLowerCase().includes(query);

      const isPaid = p.status === 'PAID' || p.status === 'COMPLETED';
      const isMembershipCovered = p.method === 'MEMBERSHIP';
      const matchesStatus =
        paymentStatusFilter === 'ALL' ||
        (paymentStatusFilter === 'PAID' && isPaid && !isMembershipCovered) ||
        (paymentStatusFilter === 'MEMBERSHIP' && isMembershipCovered) ||
        p.status?.toUpperCase() === paymentStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [payments, paymentSearch, paymentStatusFilter]);

  if (loading) return (
    <div className="min-h-screen bg-[#101113] flex items-center justify-center">
      <div className="text-[#F0323C] font-display animate-pulse flex items-center gap-3">
        <span className="w-2.5 h-2.5 rounded-full bg-[#F0323C] animate-ping" />
        Loading Admin Dashboard...
      </div>
    </div>
  );

  if (error && !stats) return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5] flex flex-col">
      <Navbar />
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-2xl p-8 max-w-md w-full text-center shadow-xl">
          <div className="w-12 h-12 rounded-full bg-[#FF7A80]/15 text-[#FF7A80] border border-[#FF7A80]/30 flex items-center justify-center mx-auto mb-4">
            <AlertCircle size={24} />
          </div>
          <h2 className="text-xl font-bold text-white mb-2 font-display">Dashboard Error</h2>
          <p className="text-sm text-[#A3A6AB] mb-6">{error}</p>
          <button onClick={loadAdminData} className="btn-primary w-full py-3 flex items-center justify-center gap-2">
            <RotateCw size={16} /> Retry
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5]">
      <Navbar />
      <div className="pt-20 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold mb-1 text-white">Admin Dashboard</h1>
            <p className="text-[#A3A6AB] text-sm">GYMVERSE 3D Control Center</p>
          </div>
          <div className="flex items-center gap-3">
            {(member || trainer) && (
              <Link
                to="/dashboard"
                className="btn-outline text-xs py-1.5 px-3"
              >
                Return to My Dashboard
              </Link>
            )}
            <div className="px-3 py-1 rounded-full text-xs font-semibold bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30 flex items-center gap-1.5">
              <Shield size={12} /> {user?.role === 'ADMIN' ? 'ADMIN' : 'AUTHORIZED ADMIN'}
            </div>
          </div>
        </motion.div>

        {/* Tabs */}
        <div className="flex gap-2 mb-8 flex-wrap">
          {[
            { key: 'overview', label: 'Overview', icon: TrendingUp },
            { key: 'payments', label: `Payments (${payments.length})`, icon: CreditCard },
            { key: 'bookings', label: `Bookings (${bookings.length})`, icon: Calendar },
            { key: 'members', label: `Members (${members.length})`, icon: Users },
            { key: 'coupons', label: `Coupons (${coupons.length})`, icon: Tag },
            { key: 'trainers', label: `Trainers (${trainers.length})`, icon: Award },
            { key: 'rules', label: 'Gym Rules', icon: Settings },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as typeof tab)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all border ${tab === t.key
                ? 'border-[#F0323C] bg-[#F0323C] text-white shadow-sm'
                : 'border-[#2A2C30] bg-[#1A1B1E] text-[#A3A6AB] hover:text-white hover:border-[#F0323C]/40'
                }`}
            >
              <t.icon size={15} /> {t.label}
            </button>
          ))}
        </div>

        {/* 1. OVERVIEW TAB */}
        {tab === 'overview' && stats && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
            {/* KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Total Members', value: stats.totalMembers },
                { label: 'Active Plans', value: stats.activeMembers },
                { label: 'Created Today', value: stats.todayBookingsCreated ?? stats.todayBookings },
                { label: 'Sessions Today', value: stats.todaySessionsScheduled ?? 0 },
                { label: 'Present Now', value: stats.currentOccupancy ?? 0 },
                { label: 'Visits Completed', value: stats.completedVisitsToday ?? 0 },
                {
                  label: 'Cancelled',
                  value: stats.cancelledBookings ?? bookings.filter((b: any) => b.status === 'CANCELLED').length,
                  badge: 'Free Slot',
                },
                {
                  label: 'Refunds Total',
                  value: `₹${Number(paymentSummary?.refunds ?? stats.refunds ?? 0).toLocaleString()}`,
                },
                { label: 'Net Collected', value: `₹${Number(stats.totalRevenue ?? 0).toLocaleString()}` },
              ].map((kpi, i) => (
                <motion.div
                  key={kpi.label}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-4 shadow-md"
                >
                  <div className="text-[11px] text-[#A3A6AB] mb-1.5 flex items-center justify-between">
                    <span>{kpi.label}</span>
                    {kpi.badge && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#FF7A80]/15 text-[#FF7A80] border border-[#FF7A80]/30 font-semibold">
                        {kpi.badge}
                      </span>
                    )}
                  </div>
                  <div className="text-xl font-bold font-display text-white">{kpi.value}</div>
                </motion.div>
              ))}
            </div>

              {/* Section occupancy */}
              <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-6 shadow-md">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-white">Section Occupancy</h3>
                  <button
                    type="button"
                    onClick={handleReconcileOccupancy}
                    className="btn-outline py-1 px-2.5 text-xs flex items-center gap-1"
                  >
                    <RotateCw size={12} /> Reconcile
                  </button>
                </div>
                <div className="space-y-3">
                  {stats.sections?.map((s: any) => {
                    const pct = s.capacity > 0 ? Math.round((s.currentOccupancy / s.capacity) * 100) : 0;
                    return (
                      <div key={s.name}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-[#A3A6AB]">{s.name}</span>
                          <span className="text-white font-medium">{s.currentOccupancy}/{s.capacity}</span>
                        </div>
                        <div className="h-2 rounded-full overflow-hidden bg-[#2A2C30]">
                          <div className="h-full rounded-full transition-all duration-500 bg-[#F0323C]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
          </motion.div>
        )}

        {/* 2. PAYMENTS TAB */}
        {tab === 'payments' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
            {/* Payment Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-md">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-[#A3A6AB]">Total Revenue</span>
                  <div className="w-8 h-8 rounded-lg bg-[#34D399]/10 border border-[#34D399]/20 flex items-center justify-center text-[#34D399]">
                    <TrendingUp size={16} />
                  </div>
                </div>
                <div className="text-2xl font-bold font-display text-white">
                  {paymentSummary ? `₹${Number(paymentSummary.totalRevenue).toLocaleString()}` : 'Unavailable'}
                </div>
                <p className="text-[11px] text-[#A3A6AB] mt-1">Lifetime verified earnings</p>
              </div>

              <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-md">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-[#A3A6AB]">Today's Revenue</span>
                  <div className="w-8 h-8 rounded-lg bg-[#F0323C]/10 border border-[#F0323C]/20 flex items-center justify-center text-[#F0323C]">
                    <Calendar size={16} />
                  </div>
                </div>
                <div className="text-2xl font-bold font-display text-white">
                  {paymentSummary ? `₹${Number(paymentSummary.todayRevenue).toLocaleString()}` : 'Unavailable'}
                </div>
                <p className="text-[11px] text-[#A3A6AB] mt-1">Processed today (IST)</p>
              </div>

              <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-md">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-[#A3A6AB]">Refunds</span>
                  <div className="w-8 h-8 rounded-lg bg-[#FBBF24]/10 border border-[#FBBF24]/20 flex items-center justify-center text-[#FBBF24]">
                    <RotateCw size={16} />
                  </div>
                </div>
                <div className="text-2xl font-bold font-display text-white">
                  {paymentSummary ? `₹${Number(paymentSummary.refunds).toLocaleString()}` : 'Unavailable'}
                </div>
                <p className="text-[11px] text-[#A3A6AB] mt-1">Cancelled slot refunds</p>
              </div>

              <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-md">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-[#A3A6AB]">Paid Memberships</span>
                  <div className="w-8 h-8 rounded-lg bg-[#F0323C]/10 border border-[#F0323C]/20 flex items-center justify-center text-[#F0323C]">
                    <Shield size={16} />
                  </div>
                </div>
                <div className="text-2xl font-bold font-display text-white">
                  {paymentSummary ? paymentSummary.paidMemberships : 'Unavailable'}
                </div>
                <p className="text-[11px] text-[#A3A6AB] mt-1">Active subscriptions</p>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-center justify-between shadow-md">
              <div className="relative w-full sm:w-80">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A3A6AB]" />
                <input
                  type="text"
                  value={paymentSearch}
                  onChange={(e) => setPaymentSearch(e.target.value)}
                  placeholder="Search Txn ID, member, coupon..."
                  className="input-field w-full pl-10 pr-3 py-2 text-xs"
                />
              </div>

              <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                <Filter size={14} className="text-[#A3A6AB] mr-1 shrink-0" />
                {['ALL', 'PAID', 'MEMBERSHIP', 'REFUNDED', 'PENDING'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setPaymentStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${paymentStatusFilter === st
                      ? 'border-[#F0323C] bg-[#F0323C] text-white shadow-sm'
                      : 'border-[#2A2C30] bg-[#101113] text-[#A3A6AB] hover:text-white'
                      }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Payments Table */}
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl overflow-hidden shadow-md">
              <div className="p-5 border-b border-[#2A2C30] flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-white">Payment Transactions</h3>
                  <p className="text-xs text-[#A3A6AB] mt-0.5">Real-time ledger of slot and membership receipts</p>
                </div>
                <span className="text-xs text-[#A3A6AB] font-mono">{filteredPayments.length} transactions</span>
              </div>

              {filteredPayments.length === 0 ? (
                <div className="p-12 text-center text-[#A3A6AB]">
                  <CreditCard size={36} className="mx-auto mb-3 opacity-30" />
                  <p className="text-sm">No payment records found matching criteria.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#101113] text-[#A3A6AB] uppercase tracking-wider text-[11px] border-b border-[#2A2C30]">
                      <tr>
                        <th className="py-3.5 px-4 font-semibold">Txn ID</th>
                        <th className="py-3.5 px-4 font-semibold">Member</th>
                        <th className="py-3.5 px-4 font-semibold">Type</th>
                        <th className="py-3.5 px-4 font-semibold">Amount</th>
                        <th className="py-3.5 px-4 font-semibold">Method / Plan</th>
                        <th className="py-3.5 px-4 font-semibold">Coupon</th>
                        <th className="py-3.5 px-4 font-semibold">Status</th>
                        <th className="py-3.5 px-4 font-semibold">Date & Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2A2C30]">
                      {filteredPayments.map((p) => {
                        const memberName = p.member
                          ? `${p.member.firstName} ${p.member.lastName}`
                          : 'Member';
                        const typeLabel = p.type || (p.membershipId || p.membership ? 'Membership Plan' : 'Slot Booking');
                        const isPayAsYouGo =
                          !p.membershipId &&
                          !p.membership &&
                          p.method !== 'MEMBERSHIP' &&
                          (p.bookingType === 'PAY_AS_YOU_GO' ||
                            Boolean(p.notes?.includes('Pay-as-you-go')) ||
                            !p.membershipTier);
                        const isPaid = p.status === 'PAID' || p.status === 'COMPLETED';
                        const isRefunded = p.status === 'REFUNDED';

                        return (
                          <tr key={p.id || p.transactionId} className="hover:bg-[#101113]/50 transition-colors">
                            <td className="py-3.5 px-4 font-mono font-semibold text-white">
                              {p.transactionId || `TXN-${p.id}`}
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-white">{memberName}</p>
                              <p className="text-[11px] text-[#A3A6AB]">{p.member?.user?.email || 'member@gymverse.com'}</p>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#101113] border border-[#2A2C30] text-[#A3A6AB]">
                                  {typeLabel}
                                </span>
                                {isPayAsYouGo && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F0323C]/10 text-[#F0323C] border border-[#F0323C]/20">
                                    Pay-as-you-go
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="font-bold text-white font-mono">₹{p.finalAmount ?? p.amount}</span>
                              {p.discount > 0 && (
                                <span className="text-[10px] text-[#34D399] ml-1.5">(-₹{p.discount})</span>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              {p.method === 'MEMBERSHIP' ? (
                                <span className="text-[11px] px-2 py-0.5 rounded font-semibold bg-[#34D399]/10 text-[#34D399] border border-[#34D399]/30">
                                  MEMBERSHIP{p.membershipTier ? ` (${p.membershipTier})` : ''}
                                </span>
                              ) : Number(p.membershipDiscount) > 0 ? (
                                <span className="text-xs font-mono text-[#34D399]">
                                  -₹{Number(p.membershipDiscount)}
                                  {p.membershipTier ? ` (${p.membershipTier})` : ''}
                                </span>
                              ) : (
                                <span className="text-xs font-mono text-[#A3A6AB]">
                                  {p.method || 'UPI'}
                                  {p.membershipTier ? ` (${p.membershipTier})` : ''}
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              {p.couponCode ? (
                                <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#F0323C]/10 text-[#F0323C] border border-[#F0323C]/20">
                                  {p.couponCode}
                                </span>
                              ) : (
                                <span className="text-[#A3A6AB]/50">—</span>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${isPaid
                                ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30'
                                : isRefunded
                                  ? 'bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30'
                                  : 'bg-[#FF7A80]/15 text-[#FF7A80] border border-[#FF7A80]/30'
                                }`}>
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-[#A3A6AB]">
                              {p.createdAt ? new Date(p.createdAt).toLocaleString() : 'Just now'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* 3. BOOKINGS TAB */}
        {tab === 'bookings' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl overflow-hidden shadow-md">
              <div className="p-5 border-b border-[#2A2C30] flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-white">All Bookings</h3>
                  <p className="text-xs text-[#A3A6AB] mt-0.5">Real-time slot reservations across all gym zones</p>
                </div>
                <span className="text-xs text-[#A3A6AB] font-mono">{bookings.length} reservations</span>
              </div>
              {bookings.length === 0 ? (
                <div className="p-12 text-center text-[#A3A6AB]">
                  <Calendar size={32} className="mx-auto mb-3 opacity-40" />
                  <p className="text-sm">No bookings recorded yet.</p>
                </div>
              ) : (
                <div className="divide-y divide-[#2A2C30]">
                  {bookings.map((b: any) => {
                    const memberName = b.member
                      ? `${b.member.firstName} ${b.member.lastName}`
                      : 'Member';
                    const sectionName = b.slot?.section?.name || 'Gym Section';
                    const timeRange = b.slot ? `${b.slot.startTime} - ${b.slot.endTime}` : 'Time Slot';
                    const isConfirmed = b.status === 'CONFIRMED';
                    const isCompleted = b.status === 'COMPLETED';

                    return (
                      <div key={b.id} className="p-4 flex items-center justify-between gap-4 hover:bg-[#101113]/40 transition-colors flex-wrap sm:flex-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[#F0323C]/10 border border-[#F0323C]/20 flex items-center justify-center font-bold text-[#F0323C] shrink-0">
                            <Clock size={18} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-white">{sectionName}</p>
                              <span className="text-xs font-mono text-[#A3A6AB]">#{b.id}</span>
                            </div>
                            <p className="text-xs text-[#A3A6AB] mt-0.5 flex items-center gap-2">
                              <span>{memberName}</span>
                              <span>•</span>
                              <span>{timeRange}</span>
                              {b.slot?.trainer?.name && (
                                <>
                                  <span>•</span>
                                  <span>Trainer: {b.slot.trainer.name}</span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {b.cancelReason && (
                            <span className="text-[11px] text-[#A3A6AB] italic hidden sm:inline">
                              Reason: {b.cancelReason}
                            </span>
                          )}
                          {b.payment && (
                            <span
                              className={`text-xs font-mono font-semibold px-2.5 py-0.5 rounded border ${b.payment.status === 'REFUNDED'
                                ? 'text-[#FBBF24] bg-[#FBBF24]/10 border-[#FBBF24]/30'
                                : 'text-[#34D399] bg-[#34D399]/10 border-[#34D399]/20'
                                }`}
                            >
                              {b.payment.status === 'REFUNDED' ? 'REFUNDED ' : ''}₹{b.payment.finalAmount} ({b.payment.method})
                            </span>
                          )}
                              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${isConfirmed
                                ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30'
                                : isCompleted
                                  ? 'bg-[#A3A6AB]/15 text-[#A3A6AB] border border-[#2A2C30]'
                                  : 'bg-[#FF7A80]/15 text-[#FF7A80] border border-[#FF7A80]/30'
                                }`}>
                                {b.status}
                              </span>
                            </div>
                      </div>
                        );
                  })}
                      </div>
                    )
                  }
            </div>
          </motion.div>
        )}

        {/* 4. MEMBERS TAB */}
        {tab === 'members' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl overflow-hidden shadow-md">
              <div className="p-5 border-b border-[#2A2C30] flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-white">Registered Members</h3>
                  <p className="text-xs text-[#A3A6AB] mt-0.5">Membership tier, validity, and latest transaction record</p>
                </div>
                <span className="text-xs text-[#A3A6AB] font-mono">{members.length} Members</span>
              </div>
              <div className="divide-y divide-[#2A2C30]">
                {members.map((m) => {
                  const active = m.memberships?.[0];
                  return (
                    <div key={m.id} className="p-4 flex items-center justify-between gap-4 hover:bg-[#101113]/40 transition-colors flex-wrap sm:flex-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#F0323C]/15 border border-[#F0323C]/30 flex items-center justify-center font-bold text-[#F0323C]">
                          {m.firstName?.charAt(0) || 'M'}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white">{m.firstName} {m.lastName}</p>
                          <p className="text-xs text-[#A3A6AB]">{m.user?.email}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {active ? (
                          <div className="text-right">
                            <div className="flex items-center gap-1.5 justify-end">
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
                                {active.tier}
                              </span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#34D399]/10 text-[#34D399] border border-[#34D399]/20">
                                PAID
                              </span>
                            </div>
                            {active.endDate && (
                              <p className="text-[10px] text-[#A3A6AB] mt-0.5">
                                Exp: {new Date(active.endDate).toLocaleDateString()}
                              </p>
                            )}
                            {m.lastPayment && (
                              <p className="text-[10px] text-[#34D399] mt-0.5 font-mono">
                                Last: ₹{m.lastPayment.amount} ({m.lastPayment.method})
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FF7A80]/15 text-[#FF7A80] border border-[#FF7A80]/30">
                            No Plan
                          </span>
                        )}
                        <span className="text-xs text-[#A3A6AB] font-mono">GV-{String(m.id).padStart(5, '0')}</span>
                        {m.user && typeof m.user.isActive === 'boolean' && (
                          <button
                            type="button"
                            onClick={() => handleToggleMemberStatus(m.id, m.user.isActive)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                              m.user.isActive
                                ? 'bg-[#FF7A80]/10 text-[#FF7A80] border-[#FF7A80]/30 hover:bg-[#FF7A80]/20'
                                : 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/30 hover:bg-[#34D399]/20'
                            }`}
                          >
                            {m.user.isActive ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {/* 5. COUPONS TAB */}
        {tab === 'coupons' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-md flex items-center justify-between flex-wrap gap-4">
              <div>
                <h3 className="font-semibold text-white flex items-center gap-2">
                  <Tag size={16} className="text-[#F0323C]" /> Discount Coupons
                </h3>
                <p className="text-xs text-[#A3A6AB] mt-0.5">Create, edit discount values, and disable/enable promotional codes</p>
              </div>
              <button
                onClick={() => setShowAddCoupon(!showAddCoupon)}
                className="btn-primary py-2 px-4 text-xs font-bold flex items-center gap-1.5"
              >
                {showAddCoupon ? <X size={14} /> : <Plus size={14} />}
                {showAddCoupon ? 'Cancel' : 'Add Coupon'}
              </button>
            </div>

            {/* Add Coupon Form */}
            <AnimatePresence>
              {showAddCoupon && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleCreateCoupon}
                  className="bg-[#1A1B1E] border border-[#F0323C]/30 rounded-xl p-5 shadow-lg space-y-4"
                >
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Plus size={16} className="text-[#F0323C]" /> Create New Promotional Coupon
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="text-[#A3A6AB] block mb-1">Coupon Code</label>
                      <input
                        type="text"
                        value={newCouponCode}
                        onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                        placeholder="e.g. FLASH30"
                        className="input-field w-full py-2 uppercase font-mono"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[#A3A6AB] block mb-1">Discount Type</label>
                      <select
                        value={newCouponType}
                        onChange={(e: any) => setNewCouponType(e.target.value)}
                        className="input-field w-full py-2"
                      >
                        <option value="PERCENT">Percentage (%)</option>
                        <option value="FLAT">Flat Amount (₹)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[#A3A6AB] block mb-1">Value ({newCouponType === 'PERCENT' ? '%' : '₹'})</label>
                      <input
                        type="number"
                        value={newCouponValue}
                        onChange={(e) => setNewCouponValue(e.target.value)}
                        placeholder="e.g. 25"
                        className="input-field w-full py-2"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[#A3A6AB] block mb-1">Usage Limit</label>
                      <input
                        type="number"
                        value={newCouponLimit}
                        onChange={(e) => setNewCouponLimit(e.target.value)}
                        placeholder="e.g. 100"
                        className="input-field w-full py-2"
                        required
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddCoupon(false)}
                      className="btn-outline py-1.5 px-3 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn-primary py-1.5 px-4 text-xs font-bold"
                    >
                      Save Coupon
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Coupons List */}
            <div className="space-y-3">
              {coupons.map((coupon) => (
                <div
                  key={coupon.id}
                  className={`bg-[#1A1B1E] border rounded-xl p-4 shadow-md transition-all flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap ${coupon.active ? 'border-[#2A2C30]' : 'border-[#FF7A80]/30 opacity-60'
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F0323C]/10 border border-[#F0323C]/20 flex items-center justify-center font-mono font-bold text-[#F0323C]">
                      <Tag size={16} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-white tracking-wider text-sm">{coupon.code}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${coupon.active
                          ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30'
                          : 'bg-[#FF7A80]/15 text-[#FF7A80] border border-[#FF7A80]/30'
                          }`}>
                          {coupon.active ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                      <p className="text-xs text-[#A3A6AB] mt-0.5">
                        {coupon.discountType === 'PERCENT' ? `${coupon.value}% OFF` : `Flat ₹${coupon.value} OFF`} · Usage: {coupon.usedCount ?? 0}/{coupon.usageLimit ?? 100}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {editingCouponId === coupon.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          value={editCouponValue}
                          onChange={(e) => setEditCouponValue(e.target.value)}
                          className="input-field w-20 py-1 text-xs"
                          placeholder="Value"
                        />
                        <button
                          onClick={() => handleSaveCouponEdit(coupon.id)}
                          className="text-[#34D399] p-1.5 hover:opacity-80"
                          title="Save"
                        >
                          <Check size={16} />
                        </button>
                        <button
                          onClick={() => setEditingCouponId(null)}
                          className="text-[#FF7A80] p-1.5 hover:opacity-80"
                          title="Cancel"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setEditingCouponId(coupon.id);
                            setEditCouponValue(String(coupon.value));
                          }}
                          className="p-1.5 rounded-lg bg-[#101113] border border-[#2A2C30] hover:border-[#F0323C] text-[#A3A6AB] hover:text-white"
                          title="Edit discount value"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          onClick={() => handleToggleCoupon(coupon.id, coupon.active)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${coupon.active
                            ? 'bg-[#FF7A80]/10 text-[#FF7A80] border-[#FF7A80]/30 hover:bg-[#FF7A80]/20'
                            : 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/30 hover:bg-[#34D399]/20'
                            }`}
                        >
                          {coupon.active ? 'Disable' : 'Enable'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* 6. TRAINERS TAB */}
        {tab === 'trainers' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-md flex items-center justify-between flex-wrap gap-4">
              <div>
                <h3 className="font-semibold text-white flex items-center gap-2">
                  <Award size={16} className="text-[#F0323C]" /> Fitness Coaches & Trainers
                </h3>
                <p className="text-xs text-[#A3A6AB] mt-0.5">Manage personal training roster, specialty areas, and per-slot pricing</p>
              </div>
              <button
                onClick={() => setShowAddTrainer(!showAddTrainer)}
                className="btn-primary py-2 px-4 text-xs font-bold flex items-center gap-1.5"
              >
                {showAddTrainer ? <X size={14} /> : <Plus size={14} />}
                {showAddTrainer ? 'Cancel' : 'Add Trainer'}
              </button>
            </div>

            {/* Add Trainer Form */}
            <AnimatePresence>
              {showAddTrainer && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleCreateTrainer}
                  className="bg-[#1A1B1E] border border-[#F0323C]/30 rounded-xl p-5 shadow-lg space-y-4"
                >
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Plus size={16} className="text-[#F0323C]" /> Register New Coach
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="text-[#A3A6AB] block mb-1">Coach Full Name</label>
                      <input
                        type="text"
                        value={newTrainerName}
                        onChange={(e) => setNewTrainerName(e.target.value)}
                        placeholder="e.g. Vikram Sethi"
                        className="input-field w-full py-2"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[#A3A6AB] block mb-1">Specialty Area</label>
                      <input
                        type="text"
                        value={newTrainerSpecialty}
                        onChange={(e) => setNewTrainerSpecialty(e.target.value)}
                        placeholder="e.g. CrossFit & Calisthenics"
                        className="input-field w-full py-2"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[#A3A6AB] block mb-1">Price Per Slot (₹)</label>
                      <input
                        type="number"
                        value={newTrainerPrice}
                        onChange={(e) => setNewTrainerPrice(e.target.value)}
                        placeholder="e.g. 299"
                        className="input-field w-full py-2"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[#A3A6AB] block mb-1">Experience (Years)</label>
                      <input
                        type="number"
                        value={newTrainerExp}
                        onChange={(e) => setNewTrainerExp(e.target.value)}
                        placeholder="e.g. 5"
                        className="input-field w-full py-2"
                        required
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddTrainer(false)}
                      className="btn-outline py-1.5 px-3 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn-primary py-1.5 px-4 text-xs font-bold"
                    >
                      Add Trainer
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Trainers List */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {trainers.map((t) => (
                <div
                  key={t.id}
                  className={`bg-[#1A1B1E] border rounded-xl p-5 shadow-md transition-all flex items-start justify-between gap-4 ${t.isActive !== false ? 'border-[#2A2C30]' : 'border-[#FF7A80]/30 opacity-60'
                    }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#F0323C]/10 border border-[#F0323C]/20 flex items-center justify-center font-bold text-[#F0323C] shrink-0 text-base">
                      {t.name?.charAt(0) || 'T'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-white text-sm">{t.name}</h4>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${t.isActive !== false
                          ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30'
                          : 'bg-[#FF7A80]/15 text-[#FF7A80] border border-[#FF7A80]/30'
                          }`}>
                          {t.isActive !== false ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-xs text-[#A3A6AB] mt-0.5">{t.specialty}</p>
                      <p className="text-[11px] text-[#A3A6AB]/80 mt-1">
                        ⭐ {t.rating || '5.0'} · {t.experience || 3} yrs exp
                      </p>
                    </div>
                  </div>

                  <div className="text-right space-y-2">
                    {editingTrainerId === t.id ? (
                      <div className="flex items-center gap-1.5 justify-end">
                        <input
                          type="number"
                          value={editTrainerPrice}
                          onChange={(e) => setEditTrainerPrice(e.target.value)}
                          className="input-field w-20 py-1 text-xs"
                          placeholder="Price"
                        />
                        <button
                          onClick={() => handleSaveTrainerPrice(t.id)}
                          className="text-[#34D399] p-1 hover:opacity-80"
                        >
                          <Check size={16} />
                        </button>
                        <button
                          onClick={() => setEditingTrainerId(null)}
                          className="text-[#FF7A80] p-1 hover:opacity-80"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 justify-end">
                        <span className="font-mono font-bold text-white text-sm">₹{t.pricePerSlot}</span>
                        <span className="text-[10px] text-[#A3A6AB]">/slot</span>
                        <button
                          onClick={() => {
                            setEditingTrainerId(t.id);
                            setEditTrainerPrice(String(t.pricePerSlot));
                          }}
                          className="p-1 text-[#A3A6AB] hover:text-white"
                          title="Edit slot price"
                        >
                          <Edit2 size={12} />
                        </button>
                      </div>
                    )}

                    <div>
                      <button
                        onClick={() => handleToggleTrainer(t.id, t.isActive !== false)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition-all ${t.isActive !== false
                          ? 'bg-[#FF7A80]/10 text-[#FF7A80] border-[#FF7A80]/30 hover:bg-[#FF7A80]/20'
                          : 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/30 hover:bg-[#34D399]/20'
                          }`}
                      >
                        {t.isActive !== false ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* 7. RULES TAB */}
        {tab === 'rules' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-6 mb-4 shadow-md">
              <div className="flex items-center gap-2 mb-2">
                <Shield size={16} className="text-[#F0323C]" />
                <h3 className="font-semibold text-white">ENGINE 2 — Configurable Booking Rules</h3>
              </div>
              <p className="text-xs text-[#A3A6AB]">These values are stored in the database and read by the booking rule engine. Changes take effect immediately.</p>
            </div>
            <div className="space-y-3">
              {rules.map((rule) => (
                <motion.div key={rule.id} layout className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-md">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex-1">
                      <p className="font-mono text-sm text-[#F0323C] mb-0.5">{rule.ruleKey}</p>
                      <p className="text-xs text-[#A3A6AB]">{rule.description}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {editingRule === rule.id ? (
                        <>
                          <input value={editValue} onChange={(e) => setEditValue(e.target.value)}
                            className="input-field w-32 py-1.5 text-sm font-mono" />
                          <button onClick={() => saveRule(rule.id)} className="text-[#34D399] hover:opacity-80"><Check size={16} /></button>
                          <button onClick={() => setEditingRule(null)} className="text-[#FF7A80] hover:opacity-80"><X size={16} /></button>
                        </>
                      ) : (
                        <>
                          <span className="font-mono font-bold text-lg text-white">{rule.ruleValue}</span>
                          <button onClick={() => { setEditingRule(rule.id); setEditValue(rule.ruleValue); }}
                            className="bg-[#101113] border border-[#2A2C30] hover:border-[#F0323C] rounded-lg p-1.5 text-[#F0323C]">
                            <Edit2 size={14} />
                          </button>
                        </>
                      )}
                      <div className={`w-2 h-2 rounded-full ${rule.isActive ? 'bg-[#34D399]' : 'bg-[#2A2C30]'}`} title={rule.isActive ? 'Active' : 'Inactive'} />
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
