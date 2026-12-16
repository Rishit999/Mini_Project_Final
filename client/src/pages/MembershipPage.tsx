import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Check, Star, Zap, Crown, Shield } from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import { membershipApi } from '../api/gym.api';
import { useAuthStore } from '../stores/authStore';
import PaymentCheckoutModal, { CheckoutSuccessData } from '../components/checkout/PaymentCheckoutModal';
import { gymMusic } from '../lib/gymMusic';
import toast from 'react-hot-toast';
import { getGymCalendarYmd } from '../../../shared/src/gymTime';
import { getGymPolicy } from '../../../shared/src/policyConfig';
import { buildMembershipReceiptQrPayload } from '../../../shared/src/qrPayload';

const PLANS = [
  { tier: 'BASIC', price: 999, icon: Shield, features: ['5 bookings/week', 'Cardio Zone access', 'Basic equipment', 'Mobile app'] },
  { tier: 'STANDARD', price: 1999, icon: Star, features: ['10 bookings/week', 'All sections access', 'Locker room', 'Nutrition guide', 'Group classes'] },
  { tier: 'PREMIUM', price: 2999, icon: Zap, popular: true, features: ['20 bookings/week', 'All sections access', 'Personal trainer (2/month)', 'Nutrition consultation', 'Priority booking', 'Guest passes (2/month)'] },
  { tier: 'VIP', price: 4999, icon: Crown, features: ['Unlimited bookings', 'All sections + exclusive', 'Dedicated personal trainer', 'Monthly health assessment', 'Concierge service', 'Unlimited guest passes', 'Sauna & spa access'] },
];

export default function MembershipPage() {
  const navigate = useNavigate();
  const { user, member, activeMembership, setActiveMembership } = useAuthStore();
  const [current, setCurrent] = useState<any>(activeMembership || null);
  const [duration, setDuration] = useState(1);

  // Checkout modal states
  const [selectedPlan, setSelectedPlan] = useState<any | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [successData, setSuccessData] = useState<CheckoutSuccessData | null>(null);

  useEffect(() => {
    const gymTz = getGymPolicy().gymTimeZone;
    const todayYmd = getGymCalendarYmd(new Date(), gymTz);
    membershipApi.getMemberships().then((res) => {
      const active = (res.data?.data || []).find((m: any) => {
        if (String(m.status).toUpperCase() !== 'ACTIVE') return false;
        if (!m.endDate) return true;
        return getGymCalendarYmd(new Date(m.endDate), gymTz) >= todayYmd;
      });
      if (active) {
        setCurrent(active);
        setActiveMembership(active);
      } else {
        setCurrent(null);
        setActiveMembership(null);
      }
    }).catch(() => {
      setCurrent(null);
      setActiveMembership(null);
    });
  }, [user?.email, setActiveMembership]);

  // Helper to extract durationMonths safely
  const getCurrentDurationMonths = (mem: any): number => {
    if (!mem) return 0;
    if (mem.durationMonths) return Number(mem.durationMonths);
    if (mem.startDate && mem.endDate) {
      const diff = new Date(mem.endDate).getTime() - new Date(mem.startDate).getTime();
      const approxMonths = Math.round(diff / (30 * 24 * 60 * 60 * 1000));
      return approxMonths > 0 ? approxMonths : 1;
    }
    return 12; // fallback
  };

  const currentDurationMonths = getCurrentDurationMonths(current);

  const handleOpenCheckout = (plan: any) => {
    // 5. Prevent paying twice for the exact same active plan (both tier AND duration match)
    const isExactCurrentActive =
      current &&
      current.status === 'ACTIVE' &&
      current.tier === plan.tier &&
      currentDurationMonths === duration;

    if (isExactCurrentActive) {
      toast.error(`You already have an active ${plan.tier} (${duration} month${duration > 1 ? 's' : ''}) membership!`);
      return;
    }

    setSelectedPlan(plan);
    setSuccessData(null);
    setIsCheckoutOpen(true);
  };

  const handlePayMembership = async (
    paymentMethod: 'UPI' | 'CARD' | 'NET_BANKING',
    couponCode?: string
  ) => {
    if (!selectedPlan) return;

    setIsProcessing(true);
    try {
      // Simulate real-time payment gateway latency
      await new Promise((r) => setTimeout(r, 1200));

      const res = await membershipApi.create({
        tier: selectedPlan.tier,
        durationMonths: duration,
        couponCode,
        paymentMethod,
        autoRenew: false,
      });

      const responseData = res.data?.data;
      const newMembership = responseData?.membership || responseData;
      const paymentInfo = responseData?.payment;
      const qrToken = responseData?.qrToken || `GYMVERSE-MEM-${selectedPlan.tier}`;

      // 3. Update active membership in Zustand store immediately so MemberDashboard updates with zero refresh
      if (newMembership) {
        setCurrent(newMembership);
        setActiveMembership(newMembership);
      }

      toast.success(`${selectedPlan.tier} membership activated! 🎉`);

      const txnId = paymentInfo?.transactionId || `TXN-MEM-${Date.now()}`;

      // 2. Show green tick success screen with transaction ID, QR code, and "Go to Gym" button
      setSuccessData({
        transactionId: txnId,
        title: 'Membership Activated!',
        subtitle: `Receipt only (not a slot entry pass). Your ${selectedPlan.tier} membership is now active.`,
        qrPayload: buildMembershipReceiptQrPayload({
          memberId: member?.id || 1,
          tier: selectedPlan.tier,
          validTill: newMembership?.endDate,
          transactionId: paymentInfo?.transactionId,
          qrToken,
        }),
        details: [
          { label: 'Plan Tier', value: selectedPlan.tier },
          { label: 'Duration', value: `${duration} ${duration === 1 ? 'Month' : 'Months'}` },
          { label: 'Status', value: 'ACTIVE (Paid)' },
          {
            label: 'Amount Paid',
            value: `₹${paymentInfo?.finalAmount ?? calculatedPlanPrice} (${paymentInfo?.method || paymentMethod})`,
          },
          {
            label: 'Valid Until',
            value: newMembership?.endDate ? new Date(newMembership.endDate).toLocaleDateString() : 'Active',
          },
        ],
        gymActionLabel: 'Go to Gym',
        onGymAction: () => {
          setIsCheckoutOpen(false);
          setSuccessData(null);
          // Pass celebration flag via sessionStorage and router state
          const celebrationPayload = {
            transactionId: txnId,
            tier: selectedPlan.tier,
            durationMonths: duration,
            userEmail: user?.email,
          };
          const payloadJson = JSON.stringify(celebrationPayload);
          sessionStorage.setItem('gymverse_pending_celebration', payloadJson);
          if (user?.email) {
            sessionStorage.setItem(`gymverse_pending_celebration_${user.email.trim().toLowerCase()}`, payloadJson);
          }
          gymMusic.start();
          navigate('/explore', { state: { welcomeGift: celebrationPayload } });
        },
        primaryActionLabel: 'Go to Dashboard',
        onPrimaryAction: () => navigate('/dashboard'),
        secondaryActionLabel: 'Close',
        onSecondaryAction: () => {
          setIsCheckoutOpen(false);
          setSuccessData(null);
        },
      });
    } catch (err: any) {
      const msg = err.response?.data?.error || 'Payment failed. Please try again.';
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const discountRate = duration >= 12 ? 0.8 : duration >= 6 ? 0.85 : duration >= 3 ? 0.9 : 1;
  const calculatedPlanPrice = selectedPlan ? Math.round(selectedPlan.price * duration * discountRate) : 0;
  const discountPercent = duration >= 12 ? 20 : duration >= 6 ? 15 : duration >= 3 ? 10 : 0;

  return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5]">
      <Navbar />
      <div className="pt-20 pb-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-12">
          <h1 className="font-display text-4xl font-bold mb-4 text-white">Membership Plans</h1>
          <p className="text-[#A3A6AB] max-w-xl mx-auto">Choose the plan that fits your fitness goals. Upgrade or change anytime.</p>
          {current && current.status === 'ACTIVE' && current.tier && (
            <div className="mt-4 inline-flex items-center gap-2 bg-[#1A1B1E] border border-[#2A2C30] rounded-full px-4 py-2 text-sm shadow-md">
              <div className="w-2 h-2 rounded-full bg-[#34D399] animate-pulse" />
              Active: <strong className="text-[#F0323C]">{current.tier}</strong> plan
              {current.endDate && (
                <span className="text-xs text-[#A3A6AB] ml-1">
                  (Exp: {new Date(current.endDate).toLocaleDateString()})
                </span>
              )}
            </div>
          )}
        </motion.div>

        {/* Duration selector */}
        <div className="flex justify-center gap-3 mb-10">
          {[1, 3, 6, 12].map((d) => (
            <button
              key={d}
              onClick={() => setDuration(d)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all border ${duration === d
                  ? 'border-[#F0323C] bg-[#F0323C] text-white shadow-sm'
                  : 'border-[#2A2C30] bg-[#1A1B1E] text-[#A3A6AB] hover:text-white'
                }`}
            >
              {d} {d === 1 ? 'Month' : 'Months'}
              {d >= 3 && <span className="ml-1 text-xs text-[#34D399]">-{d >= 12 ? '20' : d >= 6 ? '15' : '10'}%</span>}
            </button>
          ))}
        </div>

        {/* Plans */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {PLANS.map((plan, i) => {
            const isSameTier = current?.tier === plan.tier && current?.status === 'ACTIVE';
            const isCurrentPlan = isSameTier && currentDurationMonths === duration;
            const discount = duration >= 12 ? 0.8 : duration >= 6 ? 0.85 : duration >= 3 ? 0.9 : 1;
            const finalPrice = Math.round(plan.price * duration * discount);

            return (
              <motion.div
                key={plan.tier}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className={`bg-[#1A1B1E] rounded-xl p-6 relative overflow-hidden border transition-all ${isCurrentPlan ? 'border-[#F0323C]' : 'border-[#2A2C30]'
                  } ${plan.popular ? 'ring-1 ring-[#F0323C]' : ''}`}
              >
                {plan.popular && (
                  <div className="absolute top-0 left-0 right-0 py-1.5 text-center text-xs font-bold bg-[#F0323C] text-white">
                    MOST POPULAR
                  </div>
                )}

                <div className={`${plan.popular ? 'mt-5' : ''}`}>
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 bg-[#F0323C]/10 border border-[#F0323C]/20">
                    <plan.icon size={24} className="text-[#F0323C]" />
                  </div>
                  <h3 className="font-display text-lg font-bold mb-1 text-white">{plan.tier}</h3>
                  <div className="mb-4">
                    <span className="text-3xl font-bold text-white">₹{finalPrice.toLocaleString()}</span>
                    <span className="text-[#A3A6AB] text-sm"> / {duration} mo{duration > 1 ? 's' : ''}</span>
                  </div>

                  <ul className="space-y-2 mb-6">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-xs text-[#A3A6AB]">
                        <Check size={14} className="text-[#F0323C] shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>

                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleOpenCheckout(plan)}
                    disabled={isCurrentPlan}
                    className={`w-full py-2.5 rounded-lg text-sm font-bold transition-all disabled:opacity-50 ${isCurrentPlan
                        ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30 cursor-default'
                        : 'btn-primary'
                      }`}
                  >
                    {isCurrentPlan ? '✓ Current Plan' : `Subscribe ${plan.tier}`}
                  </motion.button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* REUSABLE PAYMENT CHECKOUT MODAL */}
      {selectedPlan && (
        <PaymentCheckoutModal
          isOpen={isCheckoutOpen}
          onClose={() => {
            setIsCheckoutOpen(false);
            setSuccessData(null);
          }}
          modalTitle="Membership Plan Checkout"
          itemTitle={`${selectedPlan.tier} Membership`}
          itemSubtitle={`${duration} ${duration === 1 ? 'Month' : 'Months'}${discountPercent > 0 ? ` (${discountPercent}% Duration Discount)` : ''}`}
          badgeText={selectedPlan.popular ? 'MOST POPULAR' : 'FULL ACCESS'}
          basePrice={calculatedPlanPrice}
          membershipTier={selectedPlan.tier}
          durationMonths={duration}
          onPay={handlePayMembership}
          isProcessing={isProcessing}
          successData={successData}
        />
      )}
    </div>
  );
}
