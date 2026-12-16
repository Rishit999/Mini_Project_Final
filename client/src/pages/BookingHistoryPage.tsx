import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar,
  Clock,
  XCircle,
  QrCode,
  CheckCircle,
  AlertTriangle,
  Eye,
  Lock,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import { bookingApi } from '../api/booking.api';
import { useNotificationStore } from '../stores/notificationStore';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import {
  formatTicketSessionDate,
  formatTicketTimestamp,
  getGymCalendarYmd,
  gymWallTimeToUtcMs,
  isTicketSessionExpired,
} from '../../../shared/src/gymTime';
import { getGymPolicy } from '../../../shared/src/policyConfig';
import { buildEntryPassQrValue } from '../../../shared/src/qrPayload';

const STATUS_CONFIG: Record<string, { color: string; label: string; shortLabel: string; badgeClass: string }> = {
  CONFIRMED: { color: '#34D399', label: 'Confirmed', shortLabel: 'Confirmed', badgeClass: 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30' },
  PENDING: { color: '#FBBF24', label: 'Pending', shortLabel: 'Pending', badgeClass: 'bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30' },
  CANCELLED: { color: '#A3A6AB', label: 'Cancelled', shortLabel: 'Cancelled', badgeClass: 'bg-[#2A2C30] text-[#A3A6AB] border border-[#2A2C30]' },
  COMPLETED: { color: '#F0323C', label: 'Used · Attended', shortLabel: 'Used', badgeClass: 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30' },
  EXPIRED: { color: '#FBBF24', label: 'Expired', shortLabel: 'Expired', badgeClass: 'bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30' },
  NO_SHOW: { color: '#FF7A80', label: 'No Show', shortLabel: 'No Show', badgeClass: 'bg-[#FF7A80]/15 text-[#FF7A80] border border-[#FF7A80]/30' },
};

const CANCELLATION_REASONS = [
  'Change of plans',
  'Health reasons',
  'Booked by mistake',
  'Found another time',
  'Other',
];

export default function BookingHistoryPage() {
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [qrBooking, setQrBooking] = useState<any>(null);
  const [filter, setFilter] = useState<string>('ALL');
  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  // Cancellation modal states
  const [cancellingBooking, setCancellingBooking] = useState<any>(null);
  const [selectedReason, setSelectedReason] = useState<string>('');
  const [customNotes, setCustomNotes] = useState<string>('');
  const [isCancelling, setIsCancelling] = useState(false);

  // Friendly sad emoji refund confirmation modal
  const [refundFeedback, setRefundFeedback] = useState<{
    amount: number;
    message: string;
    sectionName: string;
    bookingId: number;
  } | null>(null);

  const { addNotification } = useNotificationStore();

  useEffect(() => {
    bookingApi
      .getBookings()
      .then((res) => setBookings(res.data.data))
      .finally(() => setLoading(false));
  }, []);

  // Recompute relative labels cleanly at next gym-local midnight if page or ticket stays open
  useEffect(() => {
    const gymTz = getGymPolicy().gymTimeZone;
    const now = new Date();
    const todayYmd = getGymCalendarYmd(now, gymTz);
    const [y, m, d] = todayYmd.split('-').map(Number);
    const nextDate = new Date(Date.UTC(y, m - 1, d + 1));
    const tomorrowYmd = `${nextDate.getUTCFullYear()}-${String(nextDate.getUTCMonth() + 1).padStart(2, '0')}-${String(nextDate.getUTCDate()).padStart(2, '0')}`;
    const nextMidnightMs = gymWallTimeToUtcMs(tomorrowYmd, '00:00', gymTz);
    const delayMs = Math.max(1000, Math.min(86400_000, nextMidnightMs - now.getTime() + 250));
    const timer = setTimeout(() => {
      setNowTick(new Date());
    }, delayMs);
    return () => clearTimeout(timer);
  }, [nowTick]);

  const openTicketModal = (booking: any) => {
    setNowTick(new Date());
    setQrBooking(booking);
  };

  const getTicketStateKey = (booking: any): string => {
    const gymTz = getGymPolicy().gymTimeZone;
    if (isTicketSessionExpired(booking?.status, booking?.slot?.date, booking?.slot?.endTime, nowTick, gymTz)) {
      return 'EXPIRED';
    }
    return String(booking?.status || 'CONFIRMED').toUpperCase();
  };

  const isFutureBooking = (booking: any) => {
    if (booking.status !== 'CONFIRMED' && booking.status !== 'PENDING') return false;
    if (!booking.slot?.date || !booking.slot?.startTime) return true;
    try {
      const gymTz = getGymPolicy().gymTimeZone;
      const slotYmd = getGymCalendarYmd(new Date(booking.slot.date), gymTz);
      const slotStartMs = gymWallTimeToUtcMs(slotYmd, booking.slot.startTime, gymTz);
      const minutesUntilStart = (slotStartMs - Date.now()) / 60000;
      return minutesUntilStart >= 120;
    } catch {
      return false;
    }
  };

  const handleOpenCancelModal = (booking: any) => {
    if (!isFutureBooking(booking)) {
      toast.error('Only upcoming future bookings can be cancelled.');
      return;
    }
    setCancellingBooking(booking);
    setSelectedReason('');
    setCustomNotes('');
  };

  const handleConfirmCancel = async () => {
    if (!cancellingBooking || !selectedReason) return;
    setIsCancelling(true);
    try {
      const res = await bookingApi.cancelBooking(cancellingBooking.id, {
        reason: selectedReason,
        notes: customNotes,
      });

      const paymentInfo = cancellingBooking.payment || cancellingBooking.payments?.[0];
      const refundStatus = res.data?.refundStatus;
      const refundedAmount = Number(
        res.data?.refundedAmount ?? (refundStatus === 'REFUND_FAILED' ? 0 : paymentInfo?.finalAmount ?? 0)
      );

      // Update state immediately: mark CANCELLED; reflect REFUNDED or REFUND_FAILED accurately
      setBookings((prev) =>
        prev.map((b) => {
          if (b.id !== cancellingBooking.id) return b;
          const existingPayment = b.payment || b.payments?.[0];
          const nextPayStatus =
            refundStatus === 'REFUND_FAILED'
              ? 'REFUND_FAILED'
              : refundedAmount > 0
              ? 'REFUNDED'
              : existingPayment?.status;
          return {
            ...b,
            status: 'CANCELLED',
            cancelReason: selectedReason,
            payment: existingPayment
              ? { ...existingPayment, status: nextPayStatus }
              : undefined,
          };
        })
      );

      if (refundStatus === 'REFUND_FAILED') {
        toast.error(`Booking #${cancellingBooking.id} cancelled, but refund failed. Contact support.`);
      } else if (refundedAmount > 0) {
        addNotification({
          title: 'Refund Initiated',
          message: `Your booking #${cancellingBooking.id} (${cancellingBooking.slot?.section?.name || 'Gym Slot'}) is cancelled. Your payment of ₹${refundedAmount} will be refunded within 5 to 7 working days. 😢`,
          type: 'refund',
          amount: refundedAmount,
        });

        toast.success(
          `Booking #${cancellingBooking.id} cancelled. ₹${refundedAmount} refund initiated 😢`,
          { icon: '😢', duration: 4000 }
        );

        setRefundFeedback({
          amount: refundedAmount,
          sectionName: cancellingBooking.slot?.section?.name || 'Workout Session',
          bookingId: cancellingBooking.id,
          message: `Sorry to see you go 😢 Your booking is cancelled and your payment of Rs.${refundedAmount} will be refunded to your original payment method within 5 to 7 working days.`,
        });
      } else {
        toast.success(
          `Booking #${cancellingBooking.id} cancelled. Your weekly allowance has been restored.`
        );
      }

      // Close cancellation reason modal
      setCancellingBooking(null);
      setSelectedReason('');
      setCustomNotes('');
    } catch (err: any) {
      const errMsg = err?.response?.data?.error || 'Could not cancel booking';
      toast.error(errMsg);
    } finally {
      setIsCancelling(false);
    }
  };

  const filtered = filter === 'ALL' ? bookings : bookings.filter((b) => b.status === filter);

  if (loading) return (
    <div className="min-h-screen bg-[#101113] flex items-center justify-center">
      <div className="text-[#F0323C] font-display animate-pulse flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-[#F0323C] animate-ping" />
        Loading bookings...
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5]">
      <Navbar />
      <div className="pt-20 pb-12 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h1 className="font-display text-3xl font-bold mb-2 text-white">Booking History</h1>
          <p className="text-[#A3A6AB]">{bookings.length} total bookings recorded</p>
        </motion.div>

        {/* Filters */}
        <div className="flex gap-2 mb-6 flex-wrap">
          {['ALL', 'CONFIRMED', 'COMPLETED', 'EXPIRED', 'CANCELLED'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all border ${
                filter === f
                  ? 'border-[#F0323C] bg-[#F0323C] text-white shadow-sm'
                  : 'border-[#2A2C30] bg-[#1A1B1E] text-[#A3A6AB] hover:text-white'
              }`}
            >
              {f === 'COMPLETED' ? 'USED' : f}
            </button>
          ))}
        </div>

        {(() => {
          const visible = filter === 'ALL' ? bookings : bookings.filter((b) => getTicketStateKey(b) === filter);
          if (visible.length === 0) {
            return (
              <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl py-20 text-center text-[#A3A6AB]">
                <Calendar size={48} className="mx-auto mb-4 opacity-20" />
                <p>No bookings found.</p>
              </div>
            );
          }
          return (
            <div className="space-y-4">
              {visible.map((booking, i) => {
                const gymTz = getGymPolicy().gymTimeZone;
                const ticketState = getTicketStateKey(booking);
                const cfg = STATUS_CONFIG[ticketState] || STATUS_CONFIG.CONFIRMED;
                const canCancel = ticketState === 'CONFIRMED' && isFutureBooking(booking);
                const isCancelled = ticketState === 'CANCELLED';
                const isUsed = ticketState === 'COMPLETED';
                const isExpired = ticketState === 'EXPIRED';
                const isValidTicket = ticketState === 'CONFIRMED';

                const payment = booking.payment || booking.payments?.[0] || null;
                const isRefunded = payment?.status === 'REFUNDED';
                const isFreeMembership =
                  payment?.method === 'MEMBERSHIP' ||
                  (Boolean(payment?.membershipTier) && Number(payment?.finalAmount ?? 0) === 0);
                const isPayAsYouGo =
                  booking.bookingType === 'PAY_AS_YOU_GO' ||
                  Boolean(payment?.notes?.includes('Pay-as-you-go')) ||
                  Boolean(booking?.notes?.includes('Pay-as-you-go')) ||
                  Boolean(payment && !isFreeMembership && !payment.membershipTier);

                const sessionDisplay = formatTicketSessionDate(
                  booking.slot?.date,
                  booking.slot?.startTime,
                  booking.slot?.endTime,
                  nowTick,
                  gymTz
                );
                const bookedOnDisplay = formatTicketTimestamp(booking.bookedAt, nowTick, gymTz) || 'Date unavailable';
                const checkedInDisplay = formatTicketTimestamp(booking.checkedInAt, nowTick, gymTz);

                return (
                  <motion.div
                    key={booking.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 shadow-md hover:border-[#F0323C]/40 transition-all"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2 flex-wrap">
                          <span className="font-semibold text-white">
                            {booking.slot?.section?.name}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${cfg.badgeClass}`}>
                            {cfg.label}
                          </span>
                          {isPayAsYouGo && (
                            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-[#F0323C]/10 text-[#F0323C] border border-[#F0323C]/30">
                              Pay-as-you-go
                            </span>
                          )}
                          <span className="text-xs text-[#A3A6AB]">#{String(booking.id).padStart(5, '0')}</span>

                          {payment && (
                            <span
                              className={`text-xs px-2 py-0.5 rounded font-mono ${
                                isRefunded
                                  ? 'bg-[#FBBF24]/10 text-[#FBBF24] border border-[#FBBF24]/30'
                                  : 'bg-[#34D399]/10 text-[#34D399] border border-[#34D399]/30'
                              }`}
                            >
                              {isRefunded
                                ? `REFUNDED ₹${payment.finalAmount} (${payment.method})`
                                : isFreeMembership
                                ? 'Free - included in membership'
                                : `PAID ₹${payment.finalAmount} (${payment.method})`}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1 text-xs sm:text-sm text-[#A3A6AB]">
                          <div className="flex items-center gap-2">
                            <Calendar size={13} className="text-[#F0323C] shrink-0" />
                            <span>
                              <strong className="text-white/80 font-medium">Session:</strong> {sessionDisplay}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-[#A3A6AB]/80">
                            <Clock size={12} className="shrink-0" />
                            <span>
                              <strong className="text-white/70 font-medium">Booked on:</strong> {bookedOnDisplay}
                            </span>
                          </div>
                          {checkedInDisplay && (
                            <div className="flex items-center gap-2 text-xs text-[#34D399]">
                              <CheckCircle size={12} className="shrink-0" />
                              <span>
                                <strong className="font-medium">Checked in:</strong> {checkedInDisplay}
                              </span>
                            </div>
                          )}
                          {booking.slot?.trainer && (
                            <div className="text-xs text-[#A3A6AB]">
                              👤 {booking.slot.trainer.name}
                            </div>
                          )}
                        </div>

                        {isCancelled && (booking.cancelReason || booking.notes) && (
                          <p className="text-xs text-[#FF7A80] mt-2 italic flex items-center gap-1">
                            <span>Reason:</span> {booking.cancelReason || booking.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isValidTicket ? (
                          <>
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={() => openTicketModal(booking)}
                              className="bg-[#101113] border border-[#2A2C30] hover:border-[#F0323C] rounded-lg p-2.5 text-[#F0323C]"
                              title="Show QR Code"
                              aria-label="Show QR Code"
                            >
                              <QrCode size={18} />
                            </motion.button>

                            {canCancel && (
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={() => handleOpenCancelModal(booking)}
                                className="bg-[#101113] border border-[#FF7A80]/30 hover:bg-[#FF7A80]/15 hover:border-[#FF7A80] rounded-lg p-2.5 text-[#FF7A80] flex items-center gap-1.5 text-xs font-semibold transition-all"
                                title="Cancel Booking"
                              >
                                <XCircle size={17} />
                                <span className="hidden sm:inline">Cancel Booking</span>
                              </motion.button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openTicketModal(booking)}
                            className="bg-[#101113] border border-[#2A2C30] hover:border-[#F0323C]/50 rounded-lg px-3 py-2 text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5 transition-colors"
                          >
                            <Eye size={14} />
                            View ticket
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          );
        })()}

        {/* 1. "Why are you cancelling?" Modal */}
        <AnimatePresence>
          {cancellingBooking && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
              onClick={() => !isCancelling && setCancellingBooking(null)}
            >
              <motion.div
                initial={{ scale: 0.92, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.92, opacity: 0, y: 20 }}
                className="bg-[#1A1B1E] border border-[#2A2C30] rounded-2xl p-6 sm:p-7 max-w-md w-full shadow-2xl text-left"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-[#FF7A80]/10 border border-[#FF7A80]/20 flex items-center justify-center text-[#FF7A80]">
                      <AlertTriangle size={20} />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-white">Why are you cancelling?</h3>
                      <p className="text-xs text-[#A3A6AB]">
                        Booking #{cancellingBooking.id} • {cancellingBooking.slot?.section?.name}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => !isCancelling && setCancellingBooking(null)}
                    className="text-[#A3A6AB] hover:text-white p-1"
                  >
                    <XCircle size={20} />
                  </button>
                </div>

                <p className="text-xs text-[#A3A6AB] mb-4">
                  Please select a reason to cancel. Your slot will be freed and a refund will be initiated.
                </p>

                {/* Reason Radio Options */}
                <div className="space-y-2 mb-4">
                  {CANCELLATION_REASONS.map((reason) => {
                    const isSelected = selectedReason === reason;
                    return (
                      <label
                        key={reason}
                        onClick={() => setSelectedReason(reason)}
                        className={`flex items-center justify-between p-3 rounded-xl border text-sm cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-[#F0323C]/10 border-[#F0323C] text-white shadow-sm'
                            : 'bg-[#101113] border-[#2A2C30] text-[#A3A6AB] hover:border-[#A3A6AB]/50 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all ${
                              isSelected ? 'border-[#F0323C] bg-[#F0323C]' : 'border-[#A3A6AB]/50'
                            }`}
                          >
                            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>
                          <span className="font-medium text-xs sm:text-sm">{reason}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {/* Optional Text Box */}
                <div className="mb-6">
                  <label className="block text-xs font-medium text-[#A3A6AB] mb-1.5">
                    Additional notes / comments (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    placeholder="Tell us a little more about your cancellation..."
                    className="w-full bg-[#101113] border border-[#2A2C30] focus:border-[#F0323C] rounded-xl p-3 text-xs text-white placeholder-[#A3A6AB]/40 outline-none resize-none transition-colors"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3">
                  <button
                    onClick={() => setCancellingBooking(null)}
                    disabled={isCancelling}
                    className="btn-outline flex-1 py-2.5 text-xs font-semibold"
                  >
                    Keep Booking
                  </button>
                  <button
                    onClick={handleConfirmCancel}
                    disabled={!selectedReason || isCancelling}
                    className="btn-primary flex-1 py-2.5 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg"
                  >
                    {isCancelling ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Cancelling...
                      </>
                    ) : (
                      'Confirm Cancel'
                    )}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* 2. Sad Emoji Friendly Message Modal */}
        <AnimatePresence>
          {refundFeedback && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
              onClick={() => setRefundFeedback(null)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                className="bg-[#1A1B1E] border border-[#2A2C30] rounded-2xl p-7 max-w-md w-full text-center shadow-2xl relative"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="text-5xl mb-3 animate-bounce">😢</div>
                <h3 className="font-display text-2xl font-bold text-white mb-2">
                  Sorry to see you go 😢
                </h3>
                <p className="text-sm text-[#A3A6AB] leading-relaxed mb-6">
                  {refundFeedback.message}
                </p>

                <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-4 text-left mb-6 text-xs space-y-2">
                  <div className="flex justify-between text-[#A3A6AB]">
                    <span>Session</span>
                    <span className="text-white font-medium">{refundFeedback.sectionName}</span>
                  </div>
                  <div className="flex justify-between text-[#A3A6AB]">
                    <span>Refund Amount</span>
                    <span className="text-[#34D399] font-bold font-mono">₹{refundFeedback.amount}</span>
                  </div>
                  <div className="flex justify-between text-[#A3A6AB]">
                    <span>Expected Timeline</span>
                    <span className="text-white">5 - 7 Working Days</span>
                  </div>
                  <div className="flex justify-between text-[#A3A6AB]">
                    <span>Refund Status</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30">
                      PROCESSING
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setRefundFeedback(null)}
                  className="btn-primary w-full py-3 text-sm font-semibold"
                >
                  Understood
                </button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* 3. Ticket Details & Entry Pass Modal */}
        {qrBooking && (() => {
          const gymTz = getGymPolicy().gymTimeZone;
          const ticketState = getTicketStateKey(qrBooking);
          const cfg = STATUS_CONFIG[ticketState] || STATUS_CONFIG.CONFIRMED;
          const isValidEntry = ticketState === 'CONFIRMED';
          const sessionText = formatTicketSessionDate(
            qrBooking.slot?.date,
            qrBooking.slot?.startTime,
            qrBooking.slot?.endTime,
            nowTick,
            gymTz
          );
          const bookedOnText =
            formatTicketTimestamp(qrBooking.bookedAt, nowTick, gymTz) || 'Date unavailable';
          const checkedInText = formatTicketTimestamp(qrBooking.checkedInAt, nowTick, gymTz);

          return (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
              onClick={() => setQrBooking(null)}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Booking Ticket"
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-[#1A1B1E] border border-[#2A2C30] rounded-2xl p-6 sm:p-7 text-center max-w-sm w-full max-h-[90vh] overflow-y-auto shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-display text-base sm:text-lg font-bold text-white text-left">
                    {qrBooking.slot?.section?.name || 'Gym Session'} &middot; {cfg.shortLabel}
                  </h3>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${cfg.badgeClass}`}>
                    {cfg.label}
                  </span>
                </div>

                {/* Ticket Dates directly above QR / read-only section */}
                <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-3.5 text-left text-xs space-y-2 mb-4">
                  <div>
                    <span className="text-[#A3A6AB]">Session &mdash; </span>
                    <span className="text-white font-medium">{sessionText}</span>
                  </div>
                  <div>
                    <span className="text-[#A3A6AB]">Booked on &mdash; </span>
                    <span className="text-white font-medium">{bookedOnText}</span>
                  </div>
                  {checkedInText && (
                    <div>
                      <span className="text-[#A3A6AB]">Checked in &mdash; </span>
                      <span className="text-[#34D399] font-medium">{checkedInText}</span>
                    </div>
                  )}
                </div>

                {isValidEntry ? (
                  <>
                    <p className="text-xs text-[#A3A6AB] mb-3">Show this entry pass at the gym entrance</p>
                    <div className="bg-white rounded-xl p-4 inline-block mb-4 shadow-md">
                      <QRCodeSVG
                        value={
                          qrBooking.qrToken
                            ? buildEntryPassQrValue({
                                bookingId: Number(qrBooking.id),
                                qrToken: String(qrBooking.qrToken),
                                sectionName: qrBooking.slot?.section?.name,
                                date: qrBooking.slot?.date
                                  ? getGymCalendarYmd(new Date(qrBooking.slot.date), gymTz)
                                  : undefined,
                                startTime: qrBooking.slot?.startTime,
                                endTime: qrBooking.slot?.endTime,
                              })
                            : 'invalid'
                        }
                        size={180}
                      />
                    </div>
                  </>
                ) : (
                  <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-5 mb-4 text-center space-y-2">
                    <Lock size={22} className="mx-auto text-[#A3A6AB]" />
                    <p className="text-xs text-[#A3A6AB] leading-relaxed">
                      {ticketState === 'COMPLETED'
                        ? 'This used ticket is read-only.'
                        : ticketState === 'EXPIRED'
                        ? 'This expired ticket is read-only and cannot be scanned for entry.'
                        : ticketState === 'CANCELLED'
                        ? 'This cancelled ticket is read-only.'
                        : 'This ticket is read-only.'}
                    </p>
                  </div>
                )}

                <button onClick={() => setQrBooking(null)} className="btn-outline w-full text-sm py-2 px-6">
                  Close
                </button>
              </motion.div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
