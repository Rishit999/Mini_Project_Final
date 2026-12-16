import { motion } from 'framer-motion';
import { Shield, CheckCircle, XCircle, AlertTriangle, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import { getGymPolicy } from '../../../shared/src/policyConfig';

export default function GymRulesPage() {
  const navigate = useNavigate();
  const policy = getGymPolicy();

  const RULES = [
    {
      num: 1,
      title: policy.allowPayAsYouGoForNoOrExpiredPlan
        ? 'Membership or Pay-As-You-Go Access'
        : 'Active Membership Required',
      desc: policy.allowPayAsYouGoForNoOrExpiredPlan
        ? `Active non-suspended members book included zones at ₹0. Members with no plan or an expired plan can still book any standard zone at ₹${policy.defaultSlotPrice}/slot (pay-as-you-go). Suspended accounts are blocked.`
        : 'You must have an active (non-cancelled, non-suspended, non-expired) membership plan to book any gym slot.',
      pass: policy.allowPayAsYouGoForNoOrExpiredPlan
        ? 'Active plan (₹0) or eligible pay-as-you-go (₹200/slot).'
        : 'Active, non-expired membership.',
      fail: policy.blockSuspendedMembershipBookings
        ? 'Membership or account is suspended.'
        : 'No active membership found.',
      icon: '💳',
    },
    {
      num: 2,
      title: 'Coverage & Zone Eligibility on Session Date',
      desc: 'Plan coverage, expiry, and zone access are evaluated on the scheduled session date in gym time (IST). BASIC covers Cardio Zone; STANDARD/PREMIUM cover all standard zones; VIP includes exclusive zones.',
      pass: 'Session date within plan dates & allowed zone.',
      fail: 'Zone locked for tier or plan expired before session date.',
      icon: '📅',
    },
    {
      num: 3,
      title: 'No Outstanding Dues',
      desc: 'All membership dues must be fully cleared. Any outstanding balance above the allowed threshold blocks new slot bookings and plan changes.',
      pass: 'Outstanding dues = ₹0.',
      fail: 'Outstanding balance on account.',
      icon: '💰',
    },
    {
      num: 4,
      title: 'Slot Capacity, Active Zone & Trainer Availability',
      desc: 'The zone must be active, the slot must not be cancelled or full (booked < capacity), and the session must not have already started. Optional personal trainers cannot be double-booked.',
      pass: 'Active zone, open seats & future start time.',
      fail: 'Slot full, cancelled, started, or zone closed.',
      icon: '👥',
    },
    {
      num: 5,
      title: 'No Overlapping Bookings, Quotas & 2h Cancellation Cutoff',
      desc: 'Overlapping time intervals are blocked (back-to-back sessions are allowed). Daily and weekly caps apply (max 3/day across plans). Free cancellations require at least 2 hours (120 minutes) notice before start.',
      pass: 'No time overlap, within limits, ≥120 min to cancel.',
      fail: 'Overlapping session, limit reached, or <120 min cutoff.',
      icon: '⚠️',
    },
  ];

  const TIERS = [
    { tier: 'BASIC', price: '₹999/mo', bookings: '5 bookings/week (Cardio)' },
    { tier: 'STANDARD', price: '₹1,999/mo', bookings: '10 bookings/week (All standard)' },
    { tier: 'PREMIUM', price: '₹2,999/mo', bookings: '20/wk + 2 free trainers/mo' },
    { tier: 'VIP', price: '₹4,999/mo', bookings: 'Unlimited/wk (max 3/day) + Exclusive' },
  ];

  return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5]">
      <Navbar />
      <div className="pt-20 pb-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 bg-[#F0323C]/10 border border-[#F0323C]/20 shadow-sm">
            <Shield size={32} className="text-[#F0323C]" />
          </div>
          <h1 className="font-display text-4xl font-bold mb-4 text-white">Booking Rules & Eligibility</h1>
          <p className="text-[#A3A6AB] max-w-xl mx-auto">
            GYMVERSE 3D enforces server-side booking rules atomically inside database transactions in IST (Asia/Kolkata).
          </p>
        </motion.div>

        <div className="space-y-4 mb-12">
          {RULES.map((rule, i) => (
            <motion.div key={rule.num} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1 }}
              className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-6 shadow-md">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-xl font-display font-bold text-[#F0323C] bg-[#F0323C]/10 border border-[#F0323C]/20">
                  {rule.num}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span className="text-lg">{rule.icon}</span>
                    <h3 className="font-semibold text-white">{rule.title}</h3>
                  </div>
                  <p className="text-sm text-[#A3A6AB] leading-relaxed mb-3">{rule.desc}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="flex items-center gap-2 text-xs bg-[#101113] border border-[#34D399]/30 rounded-lg p-2.5">
                      <CheckCircle size={14} className="text-[#34D399] shrink-0" />
                      <span className="text-[#F5F5F5]"><strong className="text-[#34D399]">PASS:</strong> {rule.pass}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs bg-[#101113] border border-[#FF7A80]/30 rounded-lg p-2.5">
                      <XCircle size={14} className="text-[#FF7A80] shrink-0" />
                      <span className="text-[#F5F5F5]"><strong className="text-[#FF7A80]">FAIL:</strong> {rule.fail}</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-6 mb-12 shadow-md">
          <h2 className="font-semibold text-white mb-4 flex items-center gap-2"><AlertTriangle size={18} className="text-[#FBBF24]" /> Rule Engine Flow</h2>
          <div className="flex flex-col items-center gap-2">
            {['Booking Request', ...RULES.map((r) => `Rule ${r.num}: ${r.title}`), '✅ Booking Confirmed'].map((step, i) => (
              <div key={step} className="flex flex-col items-center w-full max-w-md">
                <div className={`w-full px-4 py-2.5 rounded-lg text-xs text-center font-medium ${
                  i === 0
                    ? 'bg-[#101113] text-[#A3A6AB] border border-[#2A2C30]'
                    : i === RULES.length + 1
                    ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30'
                    : 'bg-[#101113] text-white border border-[#F0323C]/30'
                }`}>
                  {step}
                </div>
                {i < RULES.length + 1 && <div className="w-0.5 h-4 bg-[#F0323C]/30" />}
              </div>
            ))}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
          <h2 className="font-semibold text-white mb-4 text-center">Membership Tier Booking Limits</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            {TIERS.map((t) => (
              <div key={t.tier} className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-4 text-center shadow-md">
                <div className="font-display font-bold mb-1 text-[#F0323C]">{t.tier}</div>
                <div className="text-xs text-[#A3A6AB] mb-2">{t.price}</div>
                <div className="text-xs font-semibold text-white">{t.bookings}</div>
              </div>
            ))}
          </div>
          <div className="text-center">
            <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
              onClick={() => navigate('/auth')}
              className="btn-primary flex items-center gap-2 mx-auto">
              Join GYMVERSE 3D <ChevronRight size={16} />
            </motion.button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
