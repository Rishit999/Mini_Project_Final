import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar,
  Clock,
  Users,
  CheckCircle,
  XCircle,
  Loader,
  AlertTriangle,
  CreditCard,
  X,
  Tag,
  ShieldCheck,
  Check,
  Sparkles,
  ArrowRight,
  UserCheck,
  Smartphone,
  Building,
} from 'lucide-react';
import { format, addDays, startOfMonth, endOfMonth, startOfWeek, endOfWeek } from 'date-fns';
import Navbar from '../components/layout/Navbar';
import { slotApi, bookingApi } from '../api/booking.api';
import { gymApi, membershipApi } from '../api/gym.api';
import { useAuthStore } from '../stores/authStore';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import {
  calculateSlotPricing,
  formatSlotBenefitSummary,
  formatWeeklyAllowanceLine,
  getMembershipBenefits,
  isFreeTrainerCovered,
  isZoneAllowedForTier,
  normalizeTier,
} from '../../../shared/src/membershipBenefits';
import { getGymCalendarYmd, getGymNowParts, parseTimeHmToMinutes } from '../../../shared/src/gymTime';
import { getGymPolicy } from '../../../shared/src/policyConfig';
import { buildEntryPassQrValue } from '../../../shared/src/qrPayload';

const AVAILABLE_COUPONS = [
  { code: 'FIT10', label: '10% OFF', desc: '10% discount on slot booking' },
  { code: 'WELCOME100', label: '₹100 OFF', desc: 'Flat ₹100 discount' },
  { code: 'GYM20', label: '20% OFF', desc: '20% Mega Fitness Discount' },
];

const ZONE_KEY_TO_TYPE: Record<string, string> = {
  cardio: 'CARDIO',
  weights: 'WEIGHTS',
  yoga: 'YOGA',
  pt: 'PERSONAL_TRAINING',
  personal_training: 'PERSONAL_TRAINING',
  pool: 'POOL',
  sauna: 'SAUNA',
};

function ymdToLocalDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function resolveSectionParamToId(rawParam: string | null, sectionList: any[]): number | null {
  if (!rawParam || sectionList.length === 0) return null;
  const trimmed = rawParam.trim();
  const numericId = Number(trimmed);
  if (Number.isInteger(numericId) && numericId > 0) {
    const byId = sectionList.find((s) => s.id === numericId);
    if (byId) return byId.id;
  }
  const lower = trimmed.toLowerCase();
  const mappedType = ZONE_KEY_TO_TYPE[lower] || trimmed.toUpperCase();
  const byType = sectionList.find(
    (s) => String(s.type || '').toUpperCase() === mappedType
  );
  if (byType) return byType.id;
  const byName = sectionList.find((s) =>
    String(s.name || '').toLowerCase().includes(lower)
  );
  return byName ? byName.id : null;
}

export default function SlotBookingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sectionParam = searchParams.get('section');
  const { user, activeMembership, setActiveMembership } = useAuthStore();

  const [sections, setSections] = useState<any[]>([]);
  const [sectionsResolved, setSectionsResolved] = useState<boolean>(() => !sectionParam);
  const [selectedSection, setSelectedSection] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date>(() => ymdToLocalDate(getGymCalendarYmd()));
  const [slots, setSlots] = useState<any[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [slotsReloadTick, setSlotsReloadTick] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [eligibility, setEligibility] = useState<any>(null);
  const [benefitsStatus, setBenefitsStatus] = useState<any>(null);
  const [benefitsStatusError, setBenefitsStatusError] = useState(false);
  const [liveMembership, setLiveMembership] = useState<any | null>(null);
  const [liveMembershipLoaded, setLiveMembershipLoaded] = useState(false);
  const [fallbackBookings, setFallbackBookings] = useState<any[]>([]);

  // Checkout modal states
  const [showCheckout, setShowCheckout] = useState(false);
  const [trainers, setTrainers] = useState<any[]>([]);
  const [selectedTrainerId, setSelectedTrainerId] = useState<number | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<any | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'NET_BANKING'>('UPI');
  const [upiId] = useState('member@oksbi');
  const [isProcessing, setIsProcessing] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState<any | null>(null);
  const checkoutIdempotencyKeyRef = useRef<string | null>(null);

  const selectedDateYmd = useMemo(() => format(selectedDate, 'yyyy-MM-dd'), [selectedDate]);
  const gymTz = getGymPolicy().gymTimeZone;
  const gymNow = getGymNowParts(new Date(), gymTz);
  const todayGymYmd = gymNow.ymd;

  const refreshBenefitsStatus = useCallback((slotDateYmd?: string) => {
    let cancelled = false;

    membershipApi
      .getMemberships()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        const active = list.find((m: any) => String(m.status).toUpperCase() === 'ACTIVE') || null;
        setLiveMembership(active);
        setLiveMembershipLoaded(true);
        setActiveMembership(active);
      })
      .catch(() => {});

    bookingApi
      .getBenefitsStatus(slotDateYmd)
      .then((res) => {
        if (cancelled) return;
        if (res.data?.data) {
          setBenefitsStatus(res.data.data);
          setBenefitsStatusError(false);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setBenefitsStatus(null);
        setBenefitsStatusError(true);
        bookingApi
          .getBookings()
          .then((res) => {
            if (!cancelled && Array.isArray(res.data?.data)) {
              setFallbackBookings(res.data.data);
            }
          })
          .catch(() => {});
      });

    return () => {
      cancelled = true;
    };
  }, [setActiveMembership]);

  useEffect(() => {
    let cancelled = false;
    setSectionsResolved(!sectionParam);

    gymApi
      .getSections()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        setSections(list);
        if (sectionParam) {
          const mappedId = resolveSectionParamToId(sectionParam, list);
          if (mappedId !== null) {
            setSelectedSection(mappedId);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setSections([]);
      })
      .finally(() => {
        if (!cancelled) setSectionsResolved(true);
      });

    bookingApi
      .getTrainers()
      .then((res) => {
        if (cancelled) return;
        setTrainers(Array.isArray(res.data?.data) ? res.data.data : []);
      })
      .catch(() => {
        if (!cancelled) setTrainers([]);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.email, sectionParam]);

  useEffect(() => {
    return refreshBenefitsStatus(selectedDateYmd);
  }, [user?.email, selectedDateYmd, refreshBenefitsStatus]);

  useEffect(() => {
    if (!sectionsResolved) return;
    let cancelled = false;
    setSelectedSlot(null);
    setEligibility(null);
    setSlotsLoading(true);
    setSlotsError(null);

    slotApi
      .getSlotsByDate(selectedDateYmd, selectedSection ?? undefined)
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        if (selectedSection) {
          setSlots(
            list.filter((s: any) => s.sectionId === selectedSection || s.section?.id === selectedSection)
          );
        } else {
          setSlots(list);
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setSlots([]);
        setSlotsError(err?.response?.data?.error || 'Failed to load slots for this date.');
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDateYmd, selectedSection, slotsReloadTick, sectionsResolved]);

  // Guard against stale async responses when switching slots rapidly (U08)
  useEffect(() => {
    if (!selectedSlot) {
      setEligibility(null);
      return;
    }
    let cancelled = false;
    setEligibility(null);

    bookingApi
      .checkEligibility(selectedSlot)
      .then((res) => {
        if (!cancelled) {
          setEligibility(res.data?.data ?? null);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setEligibility({
            eligible: false,
            failedRule: err?.response?.data?.failedRule || 'EligibilityError',
            reason: err?.response?.data?.error || 'Could not verify slot eligibility.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSlot]);

  // Reset checkout idempotency key when selection changes
  useEffect(() => {
    checkoutIdempotencyKeyRef.current = null;
  }, [selectedSlot, selectedTrainerId, appliedCoupon?.code, paymentMethod]);

  const activeSlot = useMemo(() => {
    return slots.find((s) => s.id === selectedSlot) || null;
  }, [slots, selectedSlot]);

  // Effective membership state: never keep stale authStore membership when live getMemberships returned none (U09)
  const effectiveMembership = useMemo(() => {
    if (liveMembershipLoaded) return liveMembership;
    return liveMembership ?? activeMembership ?? null;
  }, [liveMembershipLoaded, liveMembership, activeMembership]);

  const storeHasActive = useMemo(() => {
    return Boolean(effectiveMembership && String(effectiveMembership.status).toUpperCase() === 'ACTIVE');
  }, [effectiveMembership]);

  const coverageCheckYmd =
    getGymPolicy().coverageEvaluationDate === 'SESSION_DATE' ? selectedDateYmd : todayGymYmd;

  const storeIsExpired = useMemo(() => {
    if (!effectiveMembership?.endDate) return false;
    const endYmd = getGymCalendarYmd(new Date(effectiveMembership.endDate), gymTz);
    return endYmd < coverageCheckYmd;
  }, [effectiveMembership, coverageCheckYmd, gymTz]);

  const storeIsFutureStart = useMemo(() => {
    if (!effectiveMembership?.startDate) return false;
    const startYmd = getGymCalendarYmd(new Date(effectiveMembership.startDate), gymTz);
    return startYmd > coverageCheckYmd;
  }, [effectiveMembership, coverageCheckYmd, gymTz]);

  const storeTier = useMemo(() => {
    return storeHasActive && !storeIsExpired && !storeIsFutureStart
      ? normalizeTier(effectiveMembership?.tier)
      : null;
  }, [storeHasActive, storeIsExpired, storeIsFutureStart, effectiveMembership]);

  const isMembershipExpired = useMemo(() => {
    if (!benefitsStatusError && benefitsStatus && benefitsStatus.hasActiveMembership === false) {
      return Boolean(benefitsStatus.isExpired);
    }
    if (effectiveMembership?.endDate) {
      return storeIsExpired;
    }
    return Boolean(benefitsStatus?.isExpired);
  }, [benefitsStatusError, benefitsStatus, effectiveMembership, storeIsExpired]);

  const useBenefitsFromStatus = Boolean(
    !benefitsStatusError &&
      !isMembershipExpired &&
      benefitsStatus?.hasActiveMembership &&
      !benefitsStatus?.isExpired &&
      normalizeTier(benefitsStatus.tier)
  );

  const hasActiveMembership = useMemo(() => {
    if (isMembershipExpired || storeIsFutureStart) return false;
    if (!benefitsStatusError && benefitsStatus && benefitsStatus.hasActiveMembership === false) {
      return false;
    }
    if (useBenefitsFromStatus) return true;
    return Boolean(storeHasActive && !storeIsExpired && !storeIsFutureStart && storeTier);
  }, [
    isMembershipExpired,
    storeIsFutureStart,
    benefitsStatusError,
    benefitsStatus,
    useBenefitsFromStatus,
    storeHasActive,
    storeIsExpired,
    storeTier,
  ]);

  const activeTier = useMemo(() => {
    if (!hasActiveMembership || isMembershipExpired) return null;
    if (useBenefitsFromStatus) {
      return normalizeTier(benefitsStatus.tier);
    }
    return storeTier;
  }, [hasActiveMembership, isMembershipExpired, useBenefitsFromStatus, benefitsStatus, storeTier]);

  const usedFreeTrainerThisMonth = useMemo(() => {
    if (useBenefitsFromStatus) {
      return Number(benefitsStatus.freeTrainerUsedThisMonth ?? 0);
    }
    const now = new Date();
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);
    return fallbackBookings.filter((b) => {
      const status = String(b?.status || '').toUpperCase();
      if (status !== 'CONFIRMED' && status !== 'PENDING' && status !== 'COMPLETED') return false;
      if (!b?.freeTrainerSessionUsed) return false;
      const d = b?.bookedAt ? new Date(b.bookedAt) : now;
      return d >= monthStart && d <= monthEnd;
    }).length;
  }, [useBenefitsFromStatus, benefitsStatus, fallbackBookings]);

  const effectiveAdvanceDays = useMemo(() => {
    if (benefitsStatus?.effectiveAdvanceDays && (!isMembershipExpired || !hasActiveMembership)) {
      return Number(benefitsStatus.effectiveAdvanceDays);
    }
    if (useBenefitsFromStatus && benefitsStatus?.effectiveAdvanceDays) {
      return Number(benefitsStatus.effectiveAdvanceDays);
    }
    return getMembershipBenefits(activeTier)?.advanceBookingDays ?? 7;
  }, [benefitsStatus, isMembershipExpired, hasActiveMembership, useBenefitsFromStatus, activeTier]);

  const weeklyPlanLimit = useMemo(() => {
    if (useBenefitsFromStatus && benefitsStatus?.weeklyBookingsLimit !== undefined) {
      return benefitsStatus.weeklyBookingsLimit;
    }
    return getMembershipBenefits(activeTier)?.includedBookingsPerWeek ?? 0;
  }, [useBenefitsFromStatus, benefitsStatus, activeTier]);

  const weeklyBookingsUsed = useMemo(() => {
    if (useBenefitsFromStatus && benefitsStatus?.weeklyBookingsUsed !== undefined) {
      return Number(benefitsStatus.weeklyBookingsUsed);
    }
    const now = new Date();
    const wStart = startOfWeek(now, { weekStartsOn: 1 });
    const wEnd = endOfWeek(now, { weekStartsOn: 1 });
    return fallbackBookings.filter((b) => {
      const status = String(b?.status || '').toUpperCase();
      if (status !== 'CONFIRMED' && status !== 'PENDING' && status !== 'COMPLETED') return false;
      const d = b?.slot?.date ? new Date(b.slot.date) : b?.bookedAt ? new Date(b.bookedAt) : now;
      return d >= wStart && d <= wEnd;
    }).length;
  }, [useBenefitsFromStatus, benefitsStatus, fallbackBookings]);

  const weeklyBookingsRemaining = useMemo(() => {
    if (weeklyPlanLimit === 'unlimited') return 'unlimited' as const;
    return Math.max(0, Number(weeklyPlanLimit || 0) - weeklyBookingsUsed);
  }, [weeklyPlanLimit, weeklyBookingsUsed]);

  const weeklyAllowanceLine = useMemo(() => {
    if (!hasActiveMembership || isMembershipExpired || !activeTier) return null;
    return formatWeeklyAllowanceLine(activeTier, weeklyBookingsRemaining, weeklyPlanLimit);
  }, [hasActiveMembership, isMembershipExpired, activeTier, weeklyBookingsRemaining, weeklyPlanLimit]);

  const trainerCoverage = useMemo(() => {
    return isFreeTrainerCovered({
      hasActiveMembership,
      isExpired: isMembershipExpired,
      tier: activeTier,
      usedFreeSessionsThisMonth: usedFreeTrainerThisMonth,
    });
  }, [hasActiveMembership, isMembershipExpired, activeTier, usedFreeTrainerThisMonth]);

  const isFreeTrainerYes = trainerCoverage.covered;
  const freeTrainerYesDetail =
    trainerCoverage.limit === 'unlimited'
      ? 'Yes (unlimited)'
      : `Yes (${trainerCoverage.remaining} of ${trainerCoverage.limit} left this month)`;

  const benefitLine = useMemo(() => {
    const base = formatSlotBenefitSummary(
      hasActiveMembership && !isMembershipExpired ? activeTier : null,
      effectiveAdvanceDays
    );
    if (activeTier === 'VIP' && getGymPolicy().vipSubjectToDailyLimit) {
      return `${base} (max 3 bookings/day capacity cap)`;
    }
    return base;
  }, [hasActiveMembership, isMembershipExpired, activeTier, effectiveAdvanceDays]);

  const selectedTrainer = useMemo(() => {
    return trainers.find((t) => t.id === selectedTrainerId) || null;
  }, [trainers, selectedTrainerId]);

  const baseSlotPrice = getGymPolicy().defaultSlotPrice;
  const trainerFee = selectedTrainer ? Number(selectedTrainer.pricePerSlot || 0) : 0;

  const pricing = useMemo(() => {
    return calculateSlotPricing({
      baseSlotPrice,
      trainerFee,
      hasActiveMembership,
      isExpired: isMembershipExpired,
      tier: activeTier,
      usedFreeTrainerSessionsThisMonth: usedFreeTrainerThisMonth,
      hasTrainerSelected: Boolean(selectedTrainer),
      coupon: appliedCoupon
        ? { discountType: appliedCoupon.discountType, value: Number(appliedCoupon.value) }
        : null,
    });
  }, [
    baseSlotPrice,
    trainerFee,
    hasActiveMembership,
    isMembershipExpired,
    activeTier,
    usedFreeTrainerThisMonth,
    selectedTrainer,
    appliedCoupon,
  ]);

  const discountAmount = pricing.couponDiscount;
  const finalPayable = pricing.finalAmount;

  const handleApplyCoupon = async (codeToApply?: string, overrideTrainerId?: number | null) => {
    const code = (codeToApply || couponCode).trim().toUpperCase();
    if (!code) return;
    if (!selectedSlot) return;

    setValidatingCoupon(true);
    setCouponError(null);

    try {
      const res = await bookingApi.validateCoupon({
        code,
        slotId: selectedSlot,
        trainerId: overrideTrainerId !== undefined ? overrideTrainerId : selectedTrainerId,
      });

      if (res.data?.data) {
        setAppliedCoupon(res.data.data);
        setCouponCode(code);
        toast.success(`Coupon ${code} applied successfully! 🎉`);
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || 'Invalid or expired coupon code';
      setCouponError(msg);
      setAppliedCoupon(null);
      toast.error(msg);
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponError(null);
  };

  const handlePay = async () => {
    if (!selectedSlot) return;

    setIsProcessing(true);
    try {
      if (!checkoutIdempotencyKeyRef.current) {
        checkoutIdempotencyKeyRef.current = `bk-${selectedSlot}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      }

      if (finalPayable > 0) {
        await new Promise((r) => setTimeout(r, 800));
      }

      const isFreeMembership =
        pricing.slotIncludedInMembership && pricing.effectiveTrainerFee === 0 && finalPayable === 0;

      const res = await bookingApi.checkout({
        slotId: selectedSlot,
        trainerId: selectedTrainerId,
        couponCode: appliedCoupon?.code || undefined,
        paymentMethod: isFreeMembership ? 'MEMBERSHIP' : paymentMethod,
        idempotencyKey: checkoutIdempotencyKeyRef.current,
      });

      const responseData = res.data?.data;
      checkoutIdempotencyKeyRef.current = null;
      setCheckoutSuccess(responseData);
      setShowCheckout(true);
      const serverFinal = Number(responseData?.payment?.finalAmount ?? finalPayable);
      toast.success(serverFinal === 0 ? 'Booking confirmed!' : 'Payment verified & slot booked!');

      setSlots((prev) =>
        prev.map((s) => (s.id === selectedSlot ? { ...s, bookedCount: s.bookedCount + 1 } : s))
      );
      refreshBenefitsStatus(selectedDateYmd);
    } catch (err: any) {
      const msg = err.response?.data?.error || err.response?.data?.reason || 'Booking failed. Please try again.';
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCloseCheckout = () => {
    setShowCheckout(false);
    setCheckoutSuccess(null);
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponError(null);
    setSelectedTrainerId(null);
    checkoutIdempotencyKeyRef.current = null;
  };

  // Date navigation: today (day 0) through day + effectiveAdvanceDays inclusive (8 buttons for 7-day window — U05)
  const dates = useMemo(() => {
    const base = ymdToLocalDate(todayGymYmd);
    return Array.from({ length: Math.max(1, effectiveAdvanceDays + 1) }, (_, i) => addDays(base, i));
  }, [todayGymYmd, effectiveAdvanceDays]);

  const successFinalAmount = Number(checkoutSuccess?.payment?.finalAmount ?? finalPayable);

  return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5]">
      <Navbar />
      <div className="pt-20 pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h1 className="font-display text-3xl font-bold mb-2 text-white">Book a Slot</h1>
          <p className="text-[#A3A6AB]">Select a section, date and time slot to reserve your spot.</p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Filters */}
          <div className="space-y-6">
            {/* Section filter */}
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-lg">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Users size={16} className="text-[#F0323C]" /> Gym Section
              </h3>
              <div className="space-y-2">
                <button
                  onClick={() => setSelectedSection(null)}
                  className={`w-full py-2.5 px-3.5 rounded-lg text-sm text-left transition-all border font-medium ${
                    !selectedSection
                      ? 'border-[#F0323C] bg-[#F0323C] text-white shadow-sm'
                      : 'border-[#2A2C30] bg-[#101113] text-[#A3A6AB] hover:text-white hover:border-[#F0323C]/40'
                  }`}
                >
                  All Sections
                </button>
                {sections.map((s) => {
                  const zoneAllowed = !hasActiveMembership || isMembershipExpired || isZoneAllowedForTier(activeTier, s);
                  const liveFreeSpots = Math.max(0, Number(s.capacity || 0) - Number(s.currentOccupancy || 0));
                  return (
                    <button
                      key={s.id}
                      onClick={() => zoneAllowed && setSelectedSection(s.id)}
                      disabled={!zoneAllowed}
                      className={`w-full py-2.5 px-3.5 rounded-lg text-sm text-left transition-all border font-medium ${
                        !zoneAllowed
                          ? 'border-[#2A2C30] bg-[#101113]/50 text-[#A3A6AB]/50 opacity-50 cursor-not-allowed'
                          : selectedSection === s.id
                          ? 'border-[#F0323C] bg-[#F0323C] text-white shadow-sm'
                          : 'border-[#2A2C30] bg-[#101113] text-[#A3A6AB] hover:text-white hover:border-[#F0323C]/40'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span>{s.name}</span>
                        <span className="ml-auto text-xs opacity-75">
                          {zoneAllowed ? `${liveFreeSpots} floor spots now` : 'Locked'}
                        </span>
                      </div>
                      {!zoneAllowed && (
                        <p className="text-[11px] text-[#FF7A80]/90 mt-1 font-normal">
                          Your {activeTier} plan includes Cardio Zone only. Upgrade to unlock.
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 pt-3 border-t border-[#2A2C30] text-xs text-[#A3A6AB]">
                {benefitLine}
              </p>
            </div>

            {/* Date selector */}
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-lg">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Calendar size={16} className="text-[#F0323C]" /> Date
                <span className="ml-auto text-[11px] text-[#A3A6AB] font-normal">
                  {effectiveAdvanceDays}d window
                </span>
              </h3>
              <div className="grid grid-cols-7 gap-1">
                {dates.map((d) => {
                  const ymd = format(d, 'yyyy-MM-dd');
                  const isToday = ymd === todayGymYmd;
                  const isSel = ymd === selectedDateYmd;
                  return (
                    <button
                      key={d.toISOString()}
                      onClick={() => setSelectedDate(d)}
                      className={`flex flex-col items-center p-2 rounded-lg text-xs transition-all border font-medium ${
                        isSel
                          ? 'border-[#F0323C] bg-[#F0323C] text-white shadow-sm'
                          : isToday
                          ? 'border-[#F0323C]/50 bg-[#101113] text-white'
                          : 'border-[#2A2C30] bg-[#101113] text-[#A3A6AB] hover:border-[#F0323C]/30 hover:text-white'
                      }`}
                    >
                      <span className="text-[11px] opacity-80">{format(d, 'EEE').charAt(0)}</span>
                      <span className="font-bold text-sm mt-0.5">{format(d, 'd')}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Center: Slots */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-lg">
              <h3 className="text-sm font-semibold text-white mb-1 flex items-center gap-2">
                <Clock size={16} className="text-[#F0323C]" /> Available Slots
                <span className="ml-auto text-xs text-[#A3A6AB]">{format(selectedDate, 'EEE, MMM d')}</span>
              </h3>

              {slotsLoading ? (
                <div className="py-16 text-center text-[#A3A6AB] flex flex-col items-center justify-center gap-3">
                  <Loader size={28} className="animate-spin text-[#F0323C]" />
                  <p className="text-sm">Loading slots...</p>
                </div>
              ) : slotsError ? (
                <div className="py-14 text-center text-[#A3A6AB] space-y-3">
                  <AlertTriangle size={36} className="mx-auto text-[#FF7A80]" />
                  <p className="text-sm text-[#FF7A80]">{slotsError}</p>
                  <button
                    type="button"
                    onClick={() => setSlotsReloadTick((t) => t + 1)}
                    className="btn-outline px-4 py-2 text-xs font-semibold"
                  >
                    Retry
                  </button>
                </div>
              ) : slots.length === 0 ? (
                <div className="py-16 text-center text-[#A3A6AB]">
                  <Calendar size={40} className="mx-auto mb-3 opacity-30" />
                  <p>No slots available for this date</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                  {slots.map((slot) => {
                    const isFull = slot.bookedCount >= slot.capacity;
                    const zoneAllowed = !hasActiveMembership || isMembershipExpired || isZoneAllowedForTier(activeTier, slot.section);
                    let isPastOrStarted = false;
                    try {
                      if (selectedDateYmd < todayGymYmd) {
                        isPastOrStarted = true;
                      } else if (selectedDateYmd === todayGymYmd && slot.startTime) {
                        isPastOrStarted =
                          parseTimeHmToMinutes(slot.startTime) <= gymNow.minutesSinceMidnight;
                      }
                    } catch {
                      isPastOrStarted = false;
                    }
                    const isDisabled = isFull || !zoneAllowed || isPastOrStarted;
                    const isSelected = selectedSlot === slot.id;
                    const pct = slot.capacity > 0 ? Math.round((slot.bookedCount / slot.capacity) * 100) : 100;
                    return (
                      <motion.button
                        key={slot.id}
                        whileHover={!isDisabled ? { scale: 1.01 } : {}}
                        whileTap={!isDisabled ? { scale: 0.99 } : {}}
                        onClick={() => !isDisabled && setSelectedSlot(isSelected ? null : slot.id)}
                        disabled={isDisabled}
                        className={`p-4 rounded-xl text-left transition-all border ${
                          isSelected
                            ? 'border-[#F0323C] bg-[#F0323C]/10 shadow-sm'
                            : isDisabled
                            ? 'border-[#2A2C30] bg-[#101113]/50 opacity-45 cursor-not-allowed'
                            : 'border-[#2A2C30] bg-[#101113] hover:border-[#F0323C]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-display text-sm font-bold text-white">
                            {slot.startTime} – {slot.endTime}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              !zoneAllowed || isFull || isPastOrStarted
                                ? 'bg-[#FF7A80]/15 text-[#FF7A80] border border-[#FF7A80]/30'
                                : 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30'
                            }`}
                          >
                            {!zoneAllowed
                              ? 'Upgrade'
                              : isPastOrStarted
                              ? 'Started'
                              : isFull
                              ? 'Full'
                              : `${slot.capacity - slot.bookedCount} left`}
                          </span>
                        </div>
                        <p className="text-xs text-[#A3A6AB] mb-1.5">{slot.section?.name}</p>
                        {!zoneAllowed && (
                          <p className="text-[11px] text-[#FF7A80] mb-1">
                            Your {activeTier} plan includes Cardio Zone only.
                          </p>
                        )}
                        {slot.trainer && <p className="text-xs text-[#A3A6AB]">👤 {slot.trainer.name}</p>}
                        <div className="mt-2 h-1.5 rounded-full overflow-hidden bg-[#2A2C30]">
                          <div
                            className={`h-full rounded-full ${pct >= 90 ? 'bg-[#FF7A80]' : 'bg-[#F0323C]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-[#A3A6AB] mt-1">{slot.bookedCount}/{slot.capacity} booked</p>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Eligibility panel */}
            <AnimatePresence>
              {selectedSlot && eligibility && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className={`bg-[#1A1B1E] rounded-xl p-5 border shadow-xl ${
                    eligibility.eligible ? 'border-[#34D399]/40' : 'border-[#FF7A80]/40'
                  }`}
                >
                  <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                    {eligibility.eligible ? (
                      <>
                        <CheckCircle size={16} className="text-[#34D399]" /> Eligible to Book
                      </>
                    ) : (
                      <>
                        <XCircle size={16} className="text-[#FF7A80]" /> Booking Not Allowed
                      </>
                    )}
                  </h3>

                  {eligibility.eligible ? (
                    <div>
                      <p className="text-sm text-[#A3A6AB] mb-4">
                        {pricing.slotIncludedInMembership
                          ? 'All booking rules passed. This slot is included in your membership.'
                          : 'All booking rules passed. Continue to checkout.'}
                      </p>
                      <div className="space-y-1.5 mb-4">
                        {(pricing.slotIncludedInMembership
                          ? ['Active Membership', 'Not Expired', 'No Outstanding Dues', 'Slot Available', 'No Conflict', 'Plan Benefits Verified']
                          : ['Pay-as-you-go (no membership)', 'No Outstanding Dues', 'Slot Available', 'No Conflict']
                        ).map((r) => (
                          <div key={r} className="flex items-center gap-2 text-xs text-[#A3A6AB]">
                            <CheckCircle size={12} className="text-[#34D399]" /> {r}
                          </div>
                        ))}
                      </div>

                      {!pricing.slotIncludedInMembership && (
                        <p className="text-xs text-[#A3A6AB] mb-4">
                          No membership - you pay per slot. Get a membership to include bookings free.{' '}
                          <Link to="/membership" className="text-[#F0323C] hover:underline font-medium">
                            View plans
                          </Link>
                        </p>
                      )}

                      {weeklyAllowanceLine && (
                        <p className="text-xs text-[#34D399] font-medium mb-4 bg-[#34D399]/10 border border-[#34D399]/30 rounded-lg px-3 py-2">
                          {weeklyAllowanceLine}
                        </p>
                      )}

                      {/* Optional Personal Trainer selection */}
                      <div className="mb-4">
                        <label className="block text-xs font-semibold text-[#A3A6AB] uppercase tracking-wider mb-1.5">
                          Personal Trainer <span className="text-[#A3A6AB]/60 font-normal lowercase">(optional)</span>
                        </label>
                        <select
                          aria-label="Personal Trainer"
                          value={selectedTrainerId ?? ''}
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : null;
                            setSelectedTrainerId(val);
                            setAppliedCoupon(null);
                            setCouponCode('');
                            setCouponError(null);
                          }}
                          className="input-field w-full py-2.5 px-3 text-sm cursor-pointer"
                        >
                          <option value="">
                            {trainers.length === 0 ? 'No Trainers Available (Self Workout)' : 'No Trainer (Self Workout)'}
                          </option>
                          {trainers.map((t) => (
                            <option key={t.id} value={t.id}>
                              {isFreeTrainerYes
                                ? `${t.name} — ${t.specialty} (Free with your membership)`
                                : `${t.name} — ${t.specialty} (+₹${t.pricePerSlot})`}
                            </option>
                          ))}
                        </select>
                        {selectedTrainer && (
                          <p className={`mt-1.5 text-xs font-medium ${isFreeTrainerYes ? 'text-[#34D399]' : 'text-[#A3A6AB]'}`}>
                            Free trainer with your membership: {isFreeTrainerYes ? freeTrainerYesDetail : 'No'}
                          </p>
                        )}
                        {pricing.slotIncludedInMembership && finalPayable > 0 && selectedTrainer && (
                          <p className="mt-1 text-xs text-[#A3A6AB]">
                            Slot is free (included in your {activeTier} plan). Only the trainer fee of ₹{pricing.effectiveTrainerFee} applies.
                          </p>
                        )}
                      </div>

                      {pricing.slotIncludedInMembership && finalPayable === 0 ? (
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={handlePay}
                          disabled={isProcessing}
                          className="btn-primary w-full py-3.5 flex items-center justify-center gap-2 font-bold shadow-lg disabled:opacity-50"
                        >
                          {isProcessing ? (
                            <>
                              <Loader size={18} className="animate-spin" /> Confirming Booking...
                            </>
                          ) : (
                            <>
                              <CheckCircle size={18} /> Confirm Free Booking
                            </>
                          )}
                        </motion.button>
                      ) : (
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => setShowCheckout(true)}
                          className="btn-primary w-full py-3.5 flex items-center justify-center gap-2 font-bold shadow-lg"
                        >
                          <CreditCard size={18} /> {pricing.slotIncludedInMembership ? `Proceed to Trainer Payment (₹${finalPayable})` : 'Proceed to Payment'}
                        </motion.button>
                      )}
                    </div>
                  ) : (
                    <div>
                      <div className="bg-[#101113] rounded-xl p-4 border border-[#FF7A80]/20 flex items-start gap-3">
                        <AlertTriangle size={18} className="text-[#FF7A80] mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-[#FF7A80] mb-1">
                            {eligibility.failedRule?.replace(/([A-Z])/g, ' $1').trim()}
                          </p>
                          <p className="text-xs text-[#A3A6AB]">{eligibility.reason}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* CHECKOUT MODAL & SUCCESS SCREEN */}
      <AnimatePresence>
        {showCheckout && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-[#1A1B1E] border border-[#2A2C30] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl my-8 relative"
            >
              {/* Top Banner */}
              <div className="p-5 border-b border-[#2A2C30] flex items-center justify-between bg-[#0C0D0F]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#F0323C] flex items-center justify-center text-white font-bold shadow-sm">
                    <CreditCard size={16} />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      {checkoutSuccess ? 'Booking Confirmed' : 'Slot Booking Checkout'}
                    </h2>
                    <p className="text-xs text-[#A3A6AB]">
                      {checkoutSuccess ? 'Payment verified and entry pass QR ready' : 'Review reservation and proceed with test payment'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleCloseCheckout}
                  className="w-8 h-8 rounded-lg bg-[#101113] border border-[#2A2C30] text-[#A3A6AB] hover:text-white flex items-center justify-center transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              {!checkoutSuccess ? (
                /* CHECKOUT FORM */
                <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
                  <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-4">
                    <p className="text-xs font-semibold text-[#A3A6AB] mb-2 uppercase tracking-wider">Slot Details</p>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h4 className="font-bold text-white text-base">{activeSlot?.section?.name || 'Selected Zone'}</h4>
                        <p className="text-xs text-[#A3A6AB] mt-0.5 flex items-center gap-2">
                          <Calendar size={13} className="text-[#F0323C]" />
                          <span>{format(selectedDate, 'EEEE, MMMM d, yyyy')}</span>
                        </p>
                        <p className="text-xs text-[#A3A6AB] mt-1 flex items-center gap-2">
                          <Clock size={13} className="text-[#F0323C]" />
                          <span>{activeSlot?.startTime} – {activeSlot?.endTime}</span>
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F0323C]/15 text-[#F0323C] border border-[#F0323C]/30 shrink-0">
                        Slot #{activeSlot?.id}
                      </span>
                    </div>

                    {selectedTrainer && (
                      <div className="mt-3 pt-3 border-t border-[#2A2C30] flex items-center justify-between text-xs">
                        <span className="text-[#A3A6AB] flex items-center gap-1.5">
                          <UserCheck size={14} className="text-[#34D399]" />
                          Trainer: <strong className="text-white">{selectedTrainer.name}</strong> ({selectedTrainer.specialty})
                        </span>
                        {isFreeTrainerYes ? (
                          <span className="text-[#34D399] font-semibold">Free with your membership</span>
                        ) : (
                          <span className="text-[#F0323C] font-semibold">+₹{selectedTrainer.pricePerSlot}</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#A3A6AB] uppercase tracking-wider mb-2">
                      Personal Trainer <span className="text-[#A3A6AB]/60 font-normal lowercase">(optional)</span>
                    </label>
                    <select
                      value={selectedTrainerId ?? ''}
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : null;
                        setSelectedTrainerId(val);
                        if (appliedCoupon) {
                          handleApplyCoupon(appliedCoupon.code, val);
                        }
                      }}
                      className="input-field w-full py-2.5 px-3 text-sm cursor-pointer"
                    >
                      <option value="">
                        {isFreeTrainerYes ? 'No Trainer (Self Workout)' : 'No Trainer (Self Workout) — ₹0'}
                      </option>
                      {trainers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {isFreeTrainerYes
                            ? `${t.name} — ${t.specialty} (Free with your membership)`
                            : `${t.name} — ${t.specialty} (+₹${t.pricePerSlot})`}
                        </option>
                      ))}
                    </select>
                    {selectedTrainer && (
                      <p className={`mt-2 text-xs font-medium ${isFreeTrainerYes ? 'text-[#34D399]' : 'text-[#A3A6AB]'}`}>
                        Free trainer with your membership: {isFreeTrainerYes ? freeTrainerYesDetail : 'No'}
                      </p>
                    )}
                  </div>

                  {!(pricing.slotIncludedInMembership && pricing.effectiveTrainerFee === 0) && (
                    <div>
                      <label className="block text-xs font-semibold text-[#A3A6AB] uppercase tracking-wider mb-2">
                        Promo / Coupon Code
                      </label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <Tag size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A3A6AB]" />
                          <input
                            type="text"
                            value={couponCode}
                            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                            placeholder="e.g. FIT10, WELCOME100"
                            disabled={!!appliedCoupon}
                            className="input-field w-full pl-10 pr-3 py-2.5 uppercase font-mono text-sm tracking-wider"
                          />
                        </div>
                        {appliedCoupon ? (
                          <button
                            type="button"
                            onClick={handleRemoveCoupon}
                            className="btn-outline px-4 py-2.5 text-xs text-[#FF7A80] border-[#FF7A80]/40 hover:bg-[#FF7A80]/10"
                          >
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleApplyCoupon()}
                            disabled={!couponCode.trim() || validatingCoupon}
                            className="btn-primary px-5 py-2.5 text-xs font-bold disabled:opacity-50 flex items-center gap-1.5"
                          >
                            {validatingCoupon ? <Loader size={14} className="animate-spin" /> : 'Apply'}
                          </button>
                        )}
                      </div>

                      {appliedCoupon && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="mt-2.5 text-xs text-[#34D399] flex items-center gap-1.5 bg-[#34D399]/10 border border-[#34D399]/30 rounded-lg p-2.5"
                        >
                          <Check size={14} className="shrink-0" />
                          <span>
                            Coupon <strong>{appliedCoupon.code}</strong> applied! You saved <strong>₹{discountAmount}</strong>.
                          </span>
                        </motion.div>
                      )}
                      {couponError && (
                        <p className="mt-2 text-xs text-[#FF7A80] flex items-center gap-1">
                          <AlertTriangle size={13} /> {couponError}
                        </p>
                      )}

                      {!appliedCoupon && (
                        <div className="mt-3">
                          <p className="text-[11px] text-[#A3A6AB] mb-1.5 flex items-center gap-1">
                            <Sparkles size={12} className="text-[#FBBF24]" /> Available Coupons (tap to apply):
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {AVAILABLE_COUPONS.map((c) => (
                              <button
                                key={c.code}
                                type="button"
                                onClick={() => {
                                  setCouponCode(c.code);
                                  handleApplyCoupon(c.code);
                                }}
                                className="px-2.5 py-1 rounded-md text-xs bg-[#101113] border border-[#2A2C30] hover:border-[#F0323C] text-white flex items-center gap-1.5 transition-colors"
                              >
                                <span className="font-mono text-[#F0323C] font-bold">{c.code}</span>
                                <span className="text-[10px] text-[#A3A6AB]">({c.label})</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-4 space-y-2.5 text-xs">
                    <p className="font-semibold text-[#A3A6AB] uppercase tracking-wider text-[11px] mb-2">Price Breakdown</p>
                    <div className="flex justify-between text-[#A3A6AB]">
                      <span>Slot Base Fee</span>
                      {pricing.slotIncludedInMembership ? (
                        <span className="text-[#34D399] font-semibold">Free (Included in {activeTier} plan)</span>
                      ) : (
                        <span className="text-white font-medium">₹{baseSlotPrice}</span>
                      )}
                    </div>
                    {selectedTrainer && (
                      isFreeTrainerYes ? (
                        <div className="space-y-1">
                          <div className="flex justify-between text-[#34D399]">
                            <span>Personal trainer</span>
                            <span className="font-semibold">Free (included in your membership)</span>
                          </div>
                          <p className="text-[11px] text-[#34D399]/80">Free trainer session used</p>
                        </div>
                      ) : (
                        <div className="flex justify-between text-[#A3A6AB]">
                          <span>Trainer Fee ({selectedTrainer.name})</span>
                          <span className="text-white font-medium">₹{pricing.trainerFee}</span>
                        </div>
                      )
                    )}
                    {appliedCoupon && (
                      <div className="flex justify-between text-[#34D399]">
                        <span>Discount ({appliedCoupon.code})</span>
                        <span className="font-semibold">-₹{discountAmount}</span>
                      </div>
                    )}
                    <div className="pt-2.5 border-t border-[#2A2C30] flex justify-between items-center text-sm">
                      <span className="font-bold text-white text-base">Total Payable</span>
                      <span className="font-display font-black text-xl text-[#F0323C]">
                        ₹{finalPayable}
                      </span>
                    </div>
                  </div>

                  {finalPayable === 0 ? (
                    <div className="bg-[#34D399]/10 border border-[#34D399]/30 rounded-xl p-4 flex items-center gap-3 text-xs">
                      <ShieldCheck size={18} className="text-[#34D399] shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-[#34D399]">
                          {pricing.slotIncludedInMembership ? 'Covered by membership' : '100% coupon applied'}
                        </p>
                        <p className="text-[#A3A6AB] mt-0.5">No card or UPI details required.</p>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-[#A3A6AB] uppercase tracking-wider mb-2">
                        Payment Method
                      </label>
                      <div className="grid grid-cols-3 gap-2 mb-3">
                        {[
                          { key: 'UPI', label: 'UPI / QR', icon: Smartphone },
                          { key: 'CARD', label: 'Card', icon: CreditCard },
                          { key: 'NET_BANKING', label: 'Net Banking', icon: Building },
                        ].map((m) => (
                          <button
                            key={m.key}
                            type="button"
                            onClick={() => setPaymentMethod(m.key as any)}
                            className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition-all ${
                              paymentMethod === m.key
                                ? 'border-[#F0323C] bg-[#F0323C] text-white shadow-sm'
                                : 'border-[#2A2C30] bg-[#101113] text-[#A3A6AB] hover:text-white hover:border-[#F0323C]/30'
                            }`}
                          >
                            <m.icon size={16} />
                            {m.label}
                          </button>
                        ))}
                      </div>

                      {paymentMethod === 'UPI' && (
                        <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-3 flex items-center justify-between text-xs">
                          <span className="text-[#A3A6AB]">Simulated VPA:</span>
                          <span className="font-mono text-white font-semibold">{upiId}</span>
                        </div>
                      )}
                      {paymentMethod === 'CARD' && (
                        <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-3 flex items-center justify-between text-xs">
                          <span className="text-[#A3A6AB]">Test Card:</span>
                          <span className="font-mono text-white font-semibold">•••• •••• •••• 4242</span>
                        </div>
                      )}
                      {paymentMethod === 'NET_BANKING' && (
                        <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-3 flex items-center justify-between text-xs">
                          <span className="text-[#A3A6AB]">Selected Bank:</span>
                          <span className="text-white font-semibold">HDFC Bank (Instant Sandbox)</span>
                        </div>
                      )}

                      <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#A3A6AB]/80">
                        <ShieldCheck size={14} className="text-[#34D399]" />
                        <span>Test Mode — Simulated payment gateway, no real money is charged.</span>
                      </div>
                    </div>
                  )}

                  <motion.button
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={handlePay}
                    disabled={isProcessing}
                    className="btn-primary w-full py-3.5 text-base font-bold shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isProcessing ? (
                      <>
                        <Loader size={18} className="animate-spin" />
                        {finalPayable === 0 ? 'Confirming Booking...' : 'Processing Payment...'}
                      </>
                    ) : finalPayable === 0 ? (
                      <>
                        Confirm Booking (₹0) <ArrowRight size={18} />
                      </>
                    ) : (
                      <>
                        Pay ₹{finalPayable} <ArrowRight size={18} />
                      </>
                    )}
                  </motion.button>
                </div>
              ) : (
                /* SUCCESS SCREEN */
                <motion.div
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="p-6 text-center space-y-6"
                >
                  <div className="w-16 h-16 rounded-full bg-[#34D399]/15 border-2 border-[#34D399] text-[#34D399] flex items-center justify-center mx-auto shadow-lg">
                    <Check size={36} strokeWidth={3} />
                  </div>

                  <div>
                    <h3 className="font-display text-2xl font-black text-white">
                      {successFinalAmount === 0 ? 'Booking Confirmed!' : 'Payment Successful!'}
                    </h3>
                    <p className="text-xs text-[#A3A6AB] mt-1">
                      Your slot reservation is confirmed. Present this Entry Pass QR at the gym entrance.
                    </p>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-[#101113] border border-[#2A2C30] text-[#A3A6AB] mt-3">
                      <span>Txn ID:</span>
                      <strong className="text-white">{checkoutSuccess.payment?.transactionId || 'TXN-SUCCESS'}</strong>
                    </div>
                  </div>

                  <div className="bg-white p-4 rounded-2xl w-48 h-48 mx-auto flex items-center justify-center shadow-xl border-4 border-[#2A2C30]">
                    <QRCodeSVG
                      value={buildEntryPassQrValue({
                        bookingId: Number(checkoutSuccess.booking?.id || 0),
                        qrToken: String(checkoutSuccess.qrToken || checkoutSuccess.booking?.qrToken || ''),
                        sectionName: activeSlot?.section?.name,
                        date: selectedDateYmd,
                        startTime: activeSlot?.startTime,
                        endTime: activeSlot?.endTime,
                      })}
                      size={152}
                      level="M"
                    />
                  </div>

                  <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-4 text-xs text-left space-y-2">
                    <div className="flex justify-between">
                      <span className="text-[#A3A6AB]">Zone:</span>
                      <span className="text-white font-medium">{activeSlot?.section?.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#A3A6AB]">Date & Time:</span>
                      <span className="text-white font-medium">
                        {format(selectedDate, 'MMM d, yyyy')} ({activeSlot?.startTime} - {activeSlot?.endTime})
                      </span>
                    </div>
                    {selectedTrainer && (
                      <div className="flex justify-between">
                        <span className="text-[#A3A6AB]">Trainer:</span>
                        <span className="text-white font-medium">{selectedTrainer.name}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-[#2A2C30]">
                      <span className="text-[#A3A6AB]">Amount Paid:</span>
                      <span className="text-[#34D399] font-bold">
                        {successFinalAmount === 0
                          ? pricing.slotIncludedInMembership
                            ? 'Rs. 0 — Covered by membership'
                            : 'Rs. 0 — Pay-as-you-go (Coupon applied)'
                          : `₹${successFinalAmount} (${checkoutSuccess.payment?.method || paymentMethod})`}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      onClick={() => navigate('/history')}
                      className="btn-primary flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2"
                    >
                      View in History
                    </button>
                    <button
                      onClick={handleCloseCheckout}
                      className="btn-outline flex-1 py-3 text-sm font-semibold"
                    >
                      Book Another Slot
                    </button>
                  </div>
                </motion.div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
