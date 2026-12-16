import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Calendar, Trophy, Flame, Zap, ChevronRight, Clock, AlertCircle, RotateCw } from 'lucide-react';
import { format, differenceInCalendarDays } from 'date-fns';
import Navbar from '../components/layout/Navbar';
import AdminAccessSection from '../components/dashboard/AdminAccessSection';
import { useAuthStore } from '../stores/authStore';
import { memberApi, membershipApi, achievementApi } from '../api/gym.api';
import { bookingApi } from '../api/booking.api';
import toast from 'react-hot-toast';
import { getMembershipBenefits } from '../../../shared/src/membershipBenefits';
import { getGymCalendarYmd, gymWallTimeToUtcMs } from '../../../shared/src/gymTime';
import { getGymPolicy } from '../../../shared/src/policyConfig';

function parseYmdAsUtcDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export default function MemberDashboard() {
  const { member, trainer, user, activeMembership, setActiveMembership } = useAuthStore();
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [membership, setMembership] = useState<any>(activeMembership || null);
  const [achievements, setAchievements] = useState<any[]>([]);
  const [allAchievements, setAllAchievements] = useState<any[]>([]);
  const [showAllAchievements, setShowAllAchievements] = useState(false);
  const [upcomingBookings, setUpcomingBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(() => {
    if (user?.canAccessAdmin && !member && !trainer) {
      navigate('/admin', { replace: true });
      return;
    }

    if (!member?.id) {
      if (trainer?.id) {
        setLoading(true);
        setError(null);
        bookingApi
          .getBookings()
          .then((res) => {
            const gymTz = getGymPolicy().gymTimeZone;
            const nowMs = Date.now();
            const list = res.data?.data || [];
            setUpcomingBookings(
              list.filter((b: any) => {
                if (b.status !== 'CONFIRMED') return false;
                if (!b.slot?.date || !b.slot?.endTime) return true;
                try {
                  const slotYmd = getGymCalendarYmd(new Date(b.slot.date), gymTz);
                  return gymWallTimeToUtcMs(slotYmd, b.slot.endTime, gymTz) > nowMs;
                } catch {
                  return false;
                }
              })
            );
          })
          .catch(() => {})
          .finally(() => setLoading(false));
        return;
      }
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    Promise.all([
      memberApi.getStats(member.id),
      membershipApi.getMemberships(),
      achievementApi.getMember(member.id),
      bookingApi.getBookings(),
    ]).then(([statsRes, memRes, achRes, bookingsRes]) => {
      setStats(statsRes.data.data);
      const memList = memRes.data.data || [];
      const gymTz = getGymPolicy().gymTimeZone;
      const todayYmd = getGymCalendarYmd(new Date(), gymTz);
      const active = memList.find((m: any) => {
        if (String(m.status).toUpperCase() !== 'ACTIVE') return false;
        if (!m.endDate) return true;
        return getGymCalendarYmd(new Date(m.endDate), gymTz) >= todayYmd;
      }) || null;
      setMembership(active);
      setActiveMembership(active);
      setAchievements(achRes.data.data || []);

      const allBookings = bookingsRes.data.data || [];
      const nowMs = Date.now();
      const confirmed = allBookings.filter((b: any) => {
        if (b.status !== 'CONFIRMED') return false;
        if (!b.slot?.date || !b.slot?.endTime) return true;
        try {
          const slotYmd = getGymCalendarYmd(new Date(b.slot.date), gymTz);
          return gymWallTimeToUtcMs(slotYmd, b.slot.endTime, gymTz) > nowMs;
        } catch {
          return false;
        }
      });
      setUpcomingBookings(confirmed);
    }).catch((err: any) => {
      const errMsg = err?.response?.data?.error || 'Failed to load member dashboard';
      setError(errMsg);
      toast.error(errMsg);
    }).finally(() => setLoading(false));
  }, [member?.id, trainer?.id, user?.canAccessAdmin, navigate, setActiveMembership]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentMembership = membership ?? activeMembership;
  const gymTz = getGymPolicy().gymTimeZone;
  const todayYmd = getGymCalendarYmd(new Date(), gymTz);
  const endYmd = currentMembership?.endDate
    ? getGymCalendarYmd(new Date(currentMembership.endDate), gymTz)
    : null;
  const startYmd = currentMembership?.startDate
    ? getGymCalendarYmd(new Date(currentMembership.startDate), gymTz)
    : null;
  const daysLeft = endYmd
    ? differenceInCalendarDays(parseYmdAsUtcDate(endYmd), parseYmdAsUtcDate(todayYmd))
    : 0;
  const isFutureStart = Boolean(startYmd && startYmd > todayYmd);
  const isExpiringSoon = !isFutureStart && daysLeft <= 7 && daysLeft >= 0;
  const isExpired = Boolean(currentMembership && endYmd && daysLeft < 0);

  const fallbackBenefits = currentMembership && !isExpired ? getMembershipBenefits(currentMembership.tier) : null;
  const benefitsSummary = stats?.benefitsSummary;
  const weeklyUsed = benefitsSummary?.weeklyBookingsUsed ?? 0;
  const weeklyRemaining = benefitsSummary?.weeklyBookingsRemaining ?? fallbackBenefits?.includedBookingsPerWeek ?? 0;
  const weeklyLimit = benefitsSummary?.weeklyBookingsLimit ?? fallbackBenefits?.includedBookingsPerWeek ?? 0;
  const trainerRemaining = benefitsSummary?.freeTrainerRemainingThisMonth ?? fallbackBenefits?.freeTrainerSessionsPerMonth ?? 0;
  const trainerLimit = benefitsSummary?.freeTrainerLimitPerMonth ?? fallbackBenefits?.freeTrainerSessionsPerMonth ?? 0;

  if (loading) return (
    <div className="min-h-screen bg-[#101113] flex items-center justify-center">
      <div className="text-[#F0323C] font-display animate-pulse flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-[#F0323C] animate-ping" />
        Loading Dashboard...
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
          <h2 className="text-xl font-bold text-white mb-2 font-display">Dashboard Unavailable</h2>
          <p className="text-sm text-[#A3A6AB] mb-6">{error}</p>
          <button onClick={loadData} className="btn-primary w-full py-3 flex items-center justify-center gap-2">
            <RotateCw size={16} /> Try Again
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5]">
      <Navbar />
      <div className="pt-20 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        {/* Welcome */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">
              Welcome back, <span className="text-[#F0323C]">{member?.firstName || trainer?.name || user?.email}</span>
            </h1>
            <p className="text-[#A3A6AB] mt-1">{format(new Date(), "EEEE, MMMM d, yyyy")}</p>
          </div>
          <AdminAccessSection />
        </motion.div>

        {/* Membership expiry warning */}
        {isExpiringSoon && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="mb-6 bg-[#1A1B1E] rounded-xl p-4 border border-[#FBBF24]/30 flex items-center gap-3">
            <AlertCircle className="text-[#FBBF24] shrink-0" size={20} />
            <div>
              <p className="text-[#FBBF24] font-semibold text-sm">
                {daysLeft === 0 ? 'Membership Expires Today' : 'Membership Expiring Soon'}
              </p>
              <p className="text-[#A3A6AB] text-xs">
                {daysLeft === 0
                  ? `Your ${currentMembership?.tier} membership is active through today.`
                  : `Your ${currentMembership?.tier} membership expires in ${daysLeft} day${daysLeft !== 1 ? 's' : ''}.`}
              </p>
            </div>
            <button onClick={() => navigate('/membership')} className="ml-auto btn-outline text-xs py-1.5 px-3">Renew</button>
          </motion.div>
        )}

        {/* Stats grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Upcoming Sessions', value: upcomingBookings.length, icon: Calendar },
            { label: 'Workouts Done', value: stats?.completedWorkouts ?? 0, icon: Zap },
            { label: 'Workout Streak', value: `${stats?.workoutStreak ?? 0} days`, icon: Flame },
            { label: 'Total XP', value: stats?.totalXp ?? 0, icon: Trophy },
          ].map((stat, i) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}
              className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-md hover:border-[#F0323C]/40 transition-all">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-[#A3A6AB] font-medium">{stat.label}</span>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F0323C]/10 border border-[#F0323C]/20">
                  <stat.icon size={16} className="text-[#F0323C]" />
                </div>
              </div>
              <div className="text-2xl font-bold font-display text-white">{stat.value}</div>
            </motion.div>
          ))}
        </div>

        {/* Upcoming Sessions Card (if any active future bookings) */}
        {upcomingBookings.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-md">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#34D399] animate-pulse" />
                  <h2 className="font-semibold text-white text-sm">Upcoming Booked Sessions</h2>
                </div>
                <button
                  onClick={() => navigate('/history')}
                  className="text-xs text-[#F0323C] hover:underline flex items-center gap-1 font-medium"
                >
                  Manage in History <ChevronRight size={13} />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {upcomingBookings.slice(0, 3).map((b: any) => (
                  <div
                    key={b.id}
                    className="bg-[#101113] border border-[#2A2C30] rounded-xl p-3.5 flex items-center justify-between hover:border-[#F0323C]/30 transition-all"
                  >
                    <div>
                      <p className="font-semibold text-white text-xs mb-1">
                        {b.slot?.section?.name || 'Workout Slot'}
                      </p>
                      <p className="text-[11px] text-[#A3A6AB] flex items-center gap-1.5">
                        <Clock size={11} className="text-[#F0323C]" />
                        {b.slot?.date ? `${getGymCalendarYmd(new Date(b.slot.date), gymTz)} · ` : ''}
                        {b.slot?.startTime} – {b.slot?.endTime}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30">
                      Confirmed
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Membership card */}
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="lg:col-span-2">
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-6 h-full shadow-lg">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-semibold text-white">Membership Card</h2>
                {currentMembership && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#F0323C]/15 text-[#F0323C] border border-[#F0323C]/30">
                    {currentMembership.tier}
                  </span>
                )}
              </div>

              {currentMembership ? (
                <>
                  <div className="grid grid-cols-2 gap-6 mb-6">
                    <div>
                      <p className="text-xs text-[#A3A6AB] mb-1">Member Name</p>
                      <p className="font-semibold text-white">{member?.firstName} {member?.lastName}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#A3A6AB] mb-1">Member ID</p>
                      <p className="font-semibold text-[#F0323C] font-display">GV-{String(member?.id).padStart(5, '0')}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#A3A6AB] mb-1">Valid Until</p>
                      <p className={`font-semibold ${isExpired ? 'text-[#FF7A80]' : isExpiringSoon ? 'text-[#FBBF24]' : 'text-[#34D399]'}`}>
                        {format(new Date(currentMembership.endDate), 'dd MMM yyyy')}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#A3A6AB] mb-1">Monthly Fee</p>
                      <p className="font-semibold text-white">₹{currentMembership.monthlyFee}</p>
                    </div>
                  </div>

                  <div className="mb-2 flex justify-between text-xs text-[#A3A6AB]">
                    <span>Membership Duration</span>
                    <span>
                      {isExpired
                        ? 'Expired'
                        : isFutureStart
                        ? `Starts ${startYmd}`
                        : daysLeft === 0
                        ? 'Active through today (last day)'
                        : `${daysLeft} days left`}
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden bg-[#2A2C30]">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${isExpired ? 'bg-[#FF7A80]' : 'bg-[#F0323C]'}`}
                      style={{ width: `${Math.max(0, Math.min(100, (daysLeft / 90) * 100))}%` }}
                    />
                  </div>

                  {/* Weekly & monthly plan benefits */}
                  <div className="grid grid-cols-3 gap-3 mt-5 pt-5 border-t border-[#2A2C30]">
                    <div className="bg-[#101113] border border-[#2A2C30] rounded-lg p-3">
                      <p className="text-[11px] text-[#A3A6AB] mb-1">Bookings Used This Week</p>
                      <p className="font-display text-sm font-bold text-white">
                        {weeklyLimit === 'unlimited' ? `${weeklyUsed} used` : `${weeklyUsed} / ${weeklyLimit}`}
                      </p>
                    </div>
                    <div className="bg-[#101113] border border-[#2A2C30] rounded-lg p-3">
                      <p className="text-[11px] text-[#A3A6AB] mb-1">Bookings Left This Week</p>
                      <p className="font-display text-sm font-bold text-white">
                        {weeklyRemaining === 'unlimited' ? 'Unlimited' : `${weeklyRemaining} left`}
                      </p>
                    </div>
                    <div className="bg-[#101113] border border-[#2A2C30] rounded-lg p-3">
                      <p className="text-[11px] text-[#A3A6AB] mb-1">Free Trainer Left (Month)</p>
                      <p className="font-display text-sm font-bold text-white">
                        {trainerRemaining === 'unlimited' ? 'Unlimited' : `${trainerRemaining} / ${trainerLimit}`}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-8">
                  <p className="text-[#A3A6AB] mb-1.5">No active membership</p>
                  <p className="text-xs text-[#A3A6AB]/80 mb-4">You can still book slots and pay per session.</p>
                  <button onClick={() => navigate('/membership')} className="btn-primary">Get Membership</button>
                </div>
              )}
            </div>
          </motion.div>

          {/* Quick actions */}
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
            <h2 className="font-semibold text-white">Quick Actions</h2>
            {[
              { label: 'Book a Slot', desc: 'Reserve your spot now', path: '/book', icon: Calendar },
              { label: 'View History', desc: 'Past bookings', path: '/history', icon: Clock },
              { label: 'Live Occupancy', desc: 'See gym in real-time', path: '/occupancy', icon: Zap },
              { label: 'Manage Membership', desc: 'Plans & renewal', path: '/membership', icon: Trophy },
            ].map((action) => (
              <motion.button key={action.path} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                onClick={() => navigate(action.path)}
                className="w-full bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-4 flex items-center gap-3 text-left hover:border-[#F0323C]/50 transition-all shadow-md">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-[#F0323C]/10 border border-[#F0323C]/20">
                  <action.icon size={18} className="text-[#F0323C]" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-white">{action.label}</p>
                  <p className="text-xs text-[#A3A6AB]">{action.desc}</p>
                </div>
                <ChevronRight size={16} className="text-[#A3A6AB]" />
              </motion.button>
            ))}
          </motion.div>
        </div>

        {/* Achievements */}
        {achievements.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="mt-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-white flex items-center gap-2">
                <Trophy size={18} className="text-[#FBBF24]" /> Recent Achievements
              </h2>
              <button
                type="button"
                onClick={() => {
                  const next = !showAllAchievements;
                  setShowAllAchievements(next);
                  if (next && allAchievements.length === 0) {
                    achievementApi.getAll().then((r) => setAllAchievements(r.data?.data || [])).catch(() => {});
                  }
                }}
                className="text-xs text-[#F0323C] hover:underline"
              >
                {showAllAchievements ? 'Show Recent' : 'View All'}
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {(showAllAchievements ? achievements : achievements.slice(0, 4)).map((ma) => (
                <div key={ma.id} className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-4 text-center shadow-md">
                  <div className="text-3xl mb-2">{ma.achievement.icon}</div>
                  <p className="text-xs font-semibold text-white mb-1">{ma.achievement.name}</p>
                  <p className="text-xs text-[#A3A6AB]">{ma.achievement.description}</p>
                  <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30">
                    +{ma.achievement.xpReward} XP
                  </div>
                </div>
              ))}
            </div>
            {showAllAchievements && allAchievements.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[#2A2C30]">
                <p className="text-xs text-[#A3A6AB] mb-3">All Available Badges</p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {allAchievements.map((ach: any) => {
                    const earned = achievements.some((ma) => ma.achievementId === ach.id || ma.achievement?.id === ach.id);
                    return (
                      <div key={ach.id} className={`bg-[#101113] border rounded-xl p-3 text-center ${earned ? 'border-[#34D399]/40' : 'border-[#2A2C30] opacity-60'}`}>
                        <div className="text-2xl mb-1">{ach.icon}</div>
                        <p className="text-xs font-semibold text-white">{ach.name}</p>
                        <p className="text-[11px] text-[#A3A6AB] mt-0.5">{ach.description}</p>
                        <p className="text-[10px] mt-1 font-semibold text-[#FBBF24]">
                          {earned ? 'Earned' : `+${ach.xpReward} XP`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
