import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CreditCard,
  X,
  Tag,
  ShieldCheck,
  Check,
  Sparkles,
  ArrowRight,
  Smartphone,
  Building,
  Loader,
  AlertTriangle,
  Calendar,
  Dumbbell,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { membershipApi } from '../../api/gym.api';
import toast from 'react-hot-toast';

const AVAILABLE_COUPONS = [
  { code: 'FIT10', label: '10% OFF', desc: '10% discount on booking & plans' },
  { code: 'WELCOME100', label: '₹100 OFF', desc: 'Flat ₹100 discount' },
  { code: 'GYM20', label: '20% OFF', desc: '20% Mega Fitness Discount' },
];

export interface CheckoutSuccessData {
  transactionId: string;
  title: string;
  subtitle?: string;
  qrPayload: object | string;
  details: { label: string; value: string }[];
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  gymActionLabel?: string;
  onGymAction?: () => void;
}

interface PaymentCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  modalTitle: string;
  itemTitle: string;
  itemSubtitle: string;
  badgeText?: string;
  basePrice: number;
  membershipTier?: string;
  durationMonths?: number;
  addonFee?: number;
  addonLabel?: string;
  onPay: (paymentMethod: 'UPI' | 'CARD' | 'NET_BANKING', couponCode?: string) => Promise<void>;
  isProcessing: boolean;
  successData: CheckoutSuccessData | null;
}

export default function PaymentCheckoutModal({
  isOpen,
  onClose,
  modalTitle,
  itemTitle,
  itemSubtitle,
  badgeText,
  basePrice,
  membershipTier,
  durationMonths = 1,
  addonFee = 0,
  addonLabel,
  onPay,
  isProcessing,
  successData,
}: PaymentCheckoutModalProps) {
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<any | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'NET_BANKING'>('UPI');
  const [upiId] = useState('member@oksbi');

  useEffect(() => {
    if (!isOpen) {
      setAppliedCoupon(null);
      setCouponCode('');
      setCouponError(null);
    }
  }, [isOpen, itemTitle, basePrice]);

  const subtotal = basePrice + (addonFee || 0);

  const discountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (appliedCoupon.discountType === 'PERCENT') {
      return Math.round((subtotal * Number(appliedCoupon.value)) / 100);
    }
    return Math.min(subtotal, Number(appliedCoupon.value));
  }, [appliedCoupon, subtotal]);

  const finalPayable = Math.max(0, subtotal - discountAmount);

  const handleApplyCoupon = async (codeToApply?: string) => {
    const code = (codeToApply || couponCode).trim().toUpperCase();
    if (!code) return;

    setValidatingCoupon(true);
    setCouponError(null);

    try {
      const tierToValidate = membershipTier || itemTitle.replace(/\s+Membership$/i, '').trim().toUpperCase();
      const res = await membershipApi.validateCoupon({
        code,
        tier: tierToValidate,
        durationMonths,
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

  const handleSubmitPay = async () => {
    await onPay(paymentMethod, appliedCoupon?.code);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="bg-[#1A1B1E] border border-[#2A2C30] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl my-8 relative text-[#F5F5F5]"
      >
        {/* Top Banner */}
        <div className="p-5 border-b border-[#2A2C30] flex items-center justify-between bg-[#0C0D0F]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F0323C] flex items-center justify-center text-white font-bold shadow-sm">
              <CreditCard size={16} />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {successData ? 'Payment Confirmed' : modalTitle}
              </h2>
              <p className="text-xs text-[#A3A6AB]">
                {successData ? 'Receipt generated & verified on the server' : 'Review details & complete test-mode checkout'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#101113] border border-[#2A2C30] text-[#A3A6AB] hover:text-white flex items-center justify-center transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {!successData ? (
          /* CHECKOUT FORM */
          <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
            {/* 1. Item Summary */}
            <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h4 className="font-bold text-white text-base">{itemTitle}</h4>
                  <p className="text-xs text-[#A3A6AB] mt-1 flex items-center gap-2">
                    <Calendar size={13} className="text-[#F0323C]" />
                    <span>{itemSubtitle}</span>
                  </p>
                </div>
                {badgeText && (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F0323C]/15 text-[#F0323C] border border-[#F0323C]/30 shrink-0">
                    {badgeText}
                  </span>
                )}
              </div>

              {addonFee > 0 && addonLabel && (
                <div className="mt-3 pt-3 border-t border-[#2A2C30] flex items-center justify-between text-xs">
                  <span className="text-[#A3A6AB]">{addonLabel}</span>
                  <span className="text-[#F0323C] font-semibold">+₹{addonFee}</span>
                </div>
              )}
            </div>

            {/* 2. Promo / Coupon Code */}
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

            {/* 3. Price Breakdown */}
            <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-4 space-y-2.5 text-xs">
              <p className="font-semibold text-[#A3A6AB] uppercase tracking-wider text-[11px] mb-2">Price Breakdown</p>
              <div className="flex justify-between text-[#A3A6AB]">
                <span>Base Price</span>
                <span className="text-white font-medium">₹{basePrice.toLocaleString()}</span>
              </div>
              {addonFee > 0 && addonLabel && (
                <div className="flex justify-between text-[#A3A6AB]">
                  <span>{addonLabel}</span>
                  <span className="text-white font-medium">₹{addonFee.toLocaleString()}</span>
                </div>
              )}
              {appliedCoupon && (
                <div className="flex justify-between text-[#34D399]">
                  <span>Discount ({appliedCoupon.code})</span>
                  <span className="font-semibold">-₹{discountAmount.toLocaleString()}</span>
                </div>
              )}
              <div className="pt-2.5 border-t border-[#2A2C30] flex justify-between items-center text-sm">
                <span className="font-bold text-white text-base">Total Payable</span>
                <span className="font-display font-black text-xl text-[#F0323C]">
                  ₹{finalPayable.toLocaleString()}
                </span>
              </div>
            </div>

            {/* 4. Payment Method */}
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
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition-all ${paymentMethod === m.key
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

            {/* Pay Button */}
            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              onClick={handleSubmitPay}
              disabled={isProcessing}
              className="btn-primary w-full py-3.5 text-base font-bold shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isProcessing ? (
                <>
                  <Loader size={18} className="animate-spin" />
                  Processing Payment...
                </>
              ) : (
                <>
                  Pay ₹{finalPayable.toLocaleString()} <ArrowRight size={18} />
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
              <h3 className="font-display text-2xl font-black text-white">{successData.title}</h3>
              <p className="text-xs text-[#A3A6AB] mt-1">{successData.subtitle || 'Your transaction has been confirmed on the server.'}</p>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-[#101113] border border-[#2A2C30] text-[#A3A6AB] mt-3">
                <span>Txn ID:</span>
                <strong className="text-white">{successData.transactionId}</strong>
              </div>
            </div>

            {/* QR Code */}
            <div className="bg-white p-4 rounded-2xl w-48 h-48 mx-auto flex items-center justify-center shadow-xl border-4 border-[#2A2C30]">
              <QRCodeSVG
                value={typeof successData.qrPayload === 'string' ? successData.qrPayload : JSON.stringify(successData.qrPayload)}
                size={152}
                level="M"
              />
            </div>

            {/* Receipt Summary */}
            <div className="bg-[#101113] border border-[#2A2C30] rounded-xl p-4 text-xs text-left space-y-2">
              {successData.details.map((d, i) => (
                <div key={i} className="flex justify-between">
                  <span className="text-[#A3A6AB]">{d.label}:</span>
                  <span className="text-white font-medium">{d.value}</span>
                </div>
              ))}
            </div>

            {/* Actions */}
            <div className="space-y-3">
              {successData.onGymAction && (
                <button
                  onClick={successData.onGymAction}
                  className="btn-primary w-full py-3.5 text-base font-bold flex items-center justify-center gap-2 shadow-lg"
                >
                  <Dumbbell size={18} /> {successData.gymActionLabel || 'Go to Gym'}
                </button>
              )}
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={successData.onPrimaryAction}
                  className={`${successData.onGymAction ? 'btn-outline' : 'btn-primary'} flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2`}
                >
                  {successData.primaryActionLabel}
                </button>
                {successData.onSecondaryAction && (
                  <button
                    onClick={successData.onSecondaryAction}
                    className="btn-outline flex-1 py-3 text-sm font-semibold"
                  >
                    {successData.secondaryActionLabel || 'Close'}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
