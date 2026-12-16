import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Calendar, Info, ChevronRight, Eye, Volume2, VolumeX, Sparkles } from 'lucide-react';
import GymInterior, { SECTIONS } from '../components/three/GymInterior';
import Navbar from '../components/layout/Navbar';
import { gymMusic } from '../lib/gymMusic';
import {
  isEligibleForWelcomeGift,
  parseDurationMonths,
  hasCelebratedPayment,
  markPaymentCelebrated,
} from '../config/celebrationConfig';
import { gymApi, membershipApi } from '../api/gym.api';
import { isExplicitDemoModeEnabled } from '../api/client';
import { useAuthStore } from '../stores/authStore';

const SECTION_ID_TO_TYPE: Record<string, string> = {
  cardio: 'CARDIO',
  weights: 'WEIGHTS',
  yoga: 'YOGA',
  pt: 'PERSONAL_TRAINING',
};

export default function GymExplorerPage() {
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(gymMusic.getIsMuted());
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated } = useAuthStore();

  const [occupancyByType, setOccupancyByType] = useState<Record<string, { currentOccupancy: number; capacity: number }> | null>(null);

  // STEP 1 - Check preview parameter: /explore?giftPreview=1 (restricted to dev or explicit demo mode)
  const isPreviewMode = (() => {
    try {
      const params = new URLSearchParams(location.search);
      const isDev = Boolean((import.meta as any).env?.DEV);
      return params.get('giftPreview') === '1' && (isDev || isExplicitDemoModeEnabled());
    } catch {
      return false;
    }
  })();

  // Synchronously initialize celebration data (pure initializer — no side effects so React StrictMode never drops it)
  const [celebrationData, setCelebrationData] = useState<{
    tier: string;
    durationMonths: number;
    transactionId?: string;
    userEmail?: string;
  } | null>(() => {
    // If preview mode, start immediately without checking payment or marking celebrated
    if (isPreviewMode) {
      return {
        tier: 'PREMIUM',
        durationMonths: 12,
      };
    }

    let payload: any = (location.state as any)?.welcomeGift;
    let userEmail: string | undefined = payload?.userEmail || user?.email;

    if (!userEmail) {
      try {
        const rawAuth = localStorage.getItem('gymverse-auth');
        if (rawAuth) {
          const parsed = JSON.parse(rawAuth);
          userEmail = parsed?.state?.user?.email?.trim().toLowerCase();
        }
      } catch { }
    }

    if (!payload) {
      try {
        if (userEmail) {
          const userStored = sessionStorage.getItem(`gymverse_pending_celebration_${userEmail.trim().toLowerCase()}`);
          if (userStored) {
            payload = JSON.parse(userStored);
          }
        }
        if (!payload) {
          const stored = sessionStorage.getItem('gymverse_pending_celebration');
          if (stored) {
            payload = JSON.parse(stored);
          }
        }
      } catch { }
    }

    if (payload) {
      const txnId = payload.transactionId || `TXN-MEM-${Date.now()}`;
      const emailToUse = payload.userEmail || userEmail;
      if (
        isEligibleForWelcomeGift(payload.tier, payload.durationMonths) &&
        !hasCelebratedPayment(txnId, emailToUse)
      ) {
        return {
          tier: payload.tier,
          durationMonths: parseDurationMonths(payload.durationMonths) || 12,
          transactionId: txnId,
          userEmail: emailToUse,
        };
      }
    }
    return null;
  });

  const [showToast, setShowToast] = useState(() => Boolean(celebrationData));
  const toastDismissedRef = useRef(false);
  const [overviewTrigger, setOverviewTrigger] = useState(0);

  // Clear pending sessionStorage flags and mark non-preview celebration as celebrated after mount
  useEffect(() => {
    if (isPreviewMode) return;

    let emailToClean = celebrationData?.userEmail || user?.email;
    if (!emailToClean) {
      try {
        const rawAuth = localStorage.getItem('gymverse-auth');
        if (rawAuth) {
          const parsed = JSON.parse(rawAuth);
          emailToClean = parsed?.state?.user?.email;
        }
      } catch { }
    }

    sessionStorage.removeItem('gymverse_pending_celebration');
    if (emailToClean) {
      sessionStorage.removeItem(`gymverse_pending_celebration_${emailToClean.trim().toLowerCase()}`);
    }

    if (celebrationData?.transactionId) {
      markPaymentCelebrated(celebrationData.transactionId, emailToClean);
    }
  }, [celebrationData, isPreviewMode, user?.email]);

  // STEP 2 - Record-based trigger check:
  // If not already celebrating and not in preview mode, inspect the logged-in user's active membership record
  useEffect(() => {
    if (celebrationData || isPreviewMode || !isAuthenticated) return;

    let isMounted = true;
    membershipApi
      .getMemberships()
      .then((res) => {
        if (!isMounted) return;
        const memberships: any[] = res.data?.data || [];
        const active = memberships.find((m: any) => String(m.status || '').toUpperCase() === 'ACTIVE');
        if (!active) return;

        const tier = active.tier || '';
        const dur =
          active.durationMonths ??
          (active.startDate && active.endDate
            ? Math.round(
              (new Date(active.endDate).getTime() - new Date(active.startDate).getTime()) /
              (30 * 24 * 60 * 60 * 1000)
            )
            : 0);

        // Check plan eligibility (PREMIUM + 12 months)
        if (!isEligibleForWelcomeGift(tier, dur)) return;

        // Check recent activation (within last 30 minutes).
        // Prefer full payment/creation timestamps because Prisma startDate uses @db.Date (midnight UTC).
        const activatedAt =
          active.payments?.[0]?.paidAt ||
          active.payments?.[0]?.createdAt ||
          active.payment?.createdAt ||
          active.createdAt ||
          active.startDate;
        const activatedMillis = activatedAt ? new Date(activatedAt).getTime() : 0;
        const now = Date.now();
        const ageMs = now - activatedMillis;
        const isRecent = activatedMillis > 0 && ageMs >= -60_000 && ageMs <= 30 * 60 * 1000;
        if (!isRecent) return;

        // Check if transaction ID has already been celebrated for this user
        const txnId =
          active.payments?.[0]?.transactionId ||
          active.payment?.transactionId ||
          active.transactionId ||
          `TXN-MEM-${active.id}`;
        const userEmail = user?.email || (active as any).user?.email;

        if (!hasCelebratedPayment(txnId, userEmail)) {
          markPaymentCelebrated(txnId, userEmail);
          setCelebrationData({
            tier,
            durationMonths: parseDurationMonths(dur) || 12,
            transactionId: txnId,
            userEmail,
          });
          if (!toastDismissedRef.current) {
            setShowToast(true);
          }
        }
      })
      .catch(() => { });

    return () => {
      isMounted = false;
    };
  }, [celebrationData, isPreviewMode, isAuthenticated, user?.email]);

  useEffect(() => {
    gymMusic.start();
    const unsubscribe = gymMusic.subscribe(() => {
      setIsMuted(gymMusic.getIsMuted());
    });
    return () => {
      unsubscribe();
      gymMusic.stop();
    };
  }, []);

  useEffect(() => {
    if (!showToast) return;
    // Welcome gift toast stays visible for 10 seconds, then fades out and never returns
    const timer = setTimeout(() => {
      toastDismissedRef.current = true;
      setShowToast(false);
    }, 10000);
    return () => clearTimeout(timer);
  }, [showToast]);

  useEffect(() => {
    if (!isAuthenticated) {
      setOccupancyByType(null);
      return;
    }
    let cancelled = false;
    gymApi
      .getOccupancy()
      .then((res) => {
        if (cancelled) return;
        const secs = res.data?.data?.sections;
        if (Array.isArray(secs)) {
          const map: Record<string, { currentOccupancy: number; capacity: number }> = {};
          for (const s of secs) {
            map[String(s.type).toUpperCase()] = {
              currentOccupancy: Number(s.currentOccupancy ?? 0),
              capacity: Number(s.capacity ?? 0),
            };
          }
          setOccupancyByType(map);
        }
      })
      .catch(() => {
        if (!cancelled) setOccupancyByType(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const section = SECTIONS.find((s) => s.id === selectedSection);
  const sectionTypeKey = section ? SECTION_ID_TO_TYPE[section.id] : undefined;
  const liveOccupancy = sectionTypeKey && occupancyByType ? occupancyByType[sectionTypeKey] : null;
  const liveOccupancyPct =
    liveOccupancy && liveOccupancy.capacity > 0
      ? Math.min(100, Math.round((liveOccupancy.currentOccupancy / liveOccupancy.capacity) * 100))
      : null;

  return (
    <div className="min-h-screen bg-[#101113] flex flex-col select-none overflow-hidden">
      <Navbar />

      <div className="flex-1 pt-16 relative">
        {/* 3D Scene */}
        <div className="w-full h-[calc(100vh-64px)]">
          <GymInterior
            onSectionSelect={setSelectedSection}
            selectedSection={selectedSection}
            celebrationData={celebrationData}
            overviewTrigger={overviewTrigger}
          />
        </div>

        {/* Top Instructions Hint */}
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="bg-[#1A1B1E]/95 rounded-full px-5 py-2 text-xs text-[#A3A6AB] flex items-center gap-2 border border-[#2A2C30] shadow-md backdrop-blur-sm"
          >
            <Info size={14} className="text-[#F0323C]" />
            <span>
              Click any equipment to inspect · Select sections below to focus · Drag to orbit
            </span>
          </motion.div>
        </div>

        {/* Celebration Toast (fades out after 10 seconds) */}
        <AnimatePresence>
          {showToast && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              transition={{ duration: 0.4 }}
              className="absolute top-32 left-1/2 -translate-x-1/2 z-20 pointer-events-none max-w-[calc(100vw-2rem)]"
            >
              <div className="bg-[#1A1B1E]/95 rounded-full px-5 py-2.5 text-xs font-semibold text-white flex items-center gap-2 border border-[#F0323C]/50 shadow-2xl backdrop-blur-md">
                <Sparkles size={14} className="text-[#FBBF24] shrink-0" />
                <span>Welcome gift unlocked! Your protein gift box is on its way. 🎁</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Top Controls: Back button & Mute button */}
        <div className="absolute top-20 left-4 z-10 flex items-center gap-2">
          <button
            onClick={() => navigate('/')}
            className="bg-[#1A1B1E] rounded-xl px-3.5 py-2 flex items-center gap-2 text-xs font-semibold text-[#A3A6AB] hover:text-white hover:border-[#F0323C]/50 transition-all border border-[#2A2C30] shadow-md"
          >
            <ArrowLeft size={15} /> Back to Entrance
          </button>
          <button
            onClick={() => gymMusic.toggleMute()}
            className="bg-[#1A1B1E] rounded-xl p-2 flex items-center justify-center text-xs text-[#A3A6AB] hover:text-white hover:border-[#F0323C]/50 transition-all border border-[#2A2C30] shadow-md"
            title={isMuted ? 'Unmute Background Music' : 'Mute Background Music'}
          >
            {isMuted ? <VolumeX size={15} className="text-[#FF7A80]" /> : <Volume2 size={15} className="text-[#34D399]" />}
          </button>
        </div>

        {/* Active Section Info Panel */}
        <AnimatePresence>
          {section && (
            <motion.div
              key={section.id}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              className="absolute right-4 top-24 z-10 w-80 max-w-[calc(100vw-2rem)]"
            >
              <div className="bg-[#1A1B1E] rounded-xl p-6 border border-[#2A2C30] shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-3xl">{section.icon}</span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F0323C]/15 text-[#F0323C] border border-[#F0323C]/30">
                    {section.equipmentCount}
                  </span>
                </div>

                <h2 className="font-display text-lg font-bold mb-1.5 text-white">
                  {section.label}
                </h2>
                <p className="text-[#A3A6AB] text-xs leading-relaxed mb-4">{section.desc}</p>

                {/* Live Occupancy Bar (real DB data when signed in; illustrative label for visitors) */}
                <div className="mb-5 bg-[#101113] p-3 rounded-xl border border-[#2A2C30]">
                  <div className="flex justify-between text-xs text-[#A3A6AB] mb-1.5">
                    <span>{liveOccupancy ? 'Live Floor Occupancy' : 'Zone Floor Status'}</span>
                    <span className="text-[#34D399] font-semibold">
                      {liveOccupancy
                        ? `${liveOccupancy.currentOccupancy}/${liveOccupancy.capacity} present (${liveOccupancyPct ?? 0}%)`
                        : isAuthenticated
                        ? 'Unavailable'
                        : 'Sign in for live count'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden bg-[#2A2C30]">
                    <div
                      className="h-full rounded-full transition-all duration-500 bg-[#F0323C]"
                      style={{ width: `${liveOccupancyPct ?? 0}%` }}
                    />
                  </div>
                </div>

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => navigate(`/book?section=${section.id}`)}
                  className="btn-primary w-full py-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all"
                >
                  <Calendar size={15} />
                  Book a Slot in this Zone
                  <ChevronRight size={14} />
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Section Navigation Buttons (Bottom Bar) */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 flex gap-2 flex-wrap justify-center px-4 max-w-full">
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              setSelectedSection(null);
              setOverviewTrigger((prev) => prev + 1);
            }}
            className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 transition-all border ${selectedSection === null
              ? 'bg-[#F0323C] text-white border-[#F0323C] shadow-md'
              : 'bg-[#1A1B1E] text-[#A3A6AB] border-[#2A2C30] hover:text-white hover:border-[#F0323C]/40'
              }`}
          >
            <Eye size={14} />
            <span>Full Gym Overview</span>
          </motion.button>

          {SECTIONS.map((s) => (
            <motion.button
              key={s.id}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setSelectedSection(selectedSection === s.id ? null : s.id)}
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2 transition-all border ${selectedSection === s.id
                ? 'bg-[#F0323C] text-white border-[#F0323C] shadow-md'
                : 'bg-[#1A1B1E] text-[#A3A6AB] border-[#2A2C30] hover:text-white hover:border-[#F0323C]/40'
                }`}
            >
              <span>{s.icon}</span>
              <span>{s.label}</span>
            </motion.button>
          ))}
        </div>
      </div>
    </div>
  );
}
