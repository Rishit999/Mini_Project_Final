import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Suspense, useState } from 'react';
import { ChevronRight, Zap, Shield, Users, Star } from 'lucide-react';
import GymScene from '../components/three/GymScene';
import Navbar from '../components/layout/Navbar';
import { gymMusic } from '../lib/gymMusic';

const FEATURES = [
  { icon: Zap, title: '3D Virtual Tour', desc: 'Explore the gym in an immersive 3D environment before you book.' },
  { icon: Shield, title: 'Smart Booking Rules', desc: '5-layer eligibility checks ensure fair and reliable slot booking.' },
  { icon: Users, title: 'Live Occupancy', desc: 'See real-time gym section occupancy before you arrive.' },
  { icon: Star, title: 'Achievement System', desc: 'Earn badges and XP for your fitness milestones.' },
];

// 2D fallback if WebGL not available
function HeroFallback() {
  return (
    <div className="w-full h-full flex items-center justify-center">
      <motion.div animate={{ rotate: 360 }} transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
        className="w-64 h-64 rounded-full border-2 border-[#2A2C30] flex items-center justify-center">
        <motion.div animate={{ rotate: -360 }} transition={{ duration: 10, repeat: Infinity, ease: 'linear' }}
          className="w-44 h-44 rounded-full border-2 border-[#F0323C]/40 flex items-center justify-center">
          <div className="text-6xl">🏋️</div>
        </motion.div>
      </motion.div>
    </div>
  );
}

export default function LandingPage() {
  const navigate = useNavigate();
  const [webGLError, setWebGLError] = useState(false);

  return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5]">
      <Navbar />

      {/* Hero */}
      <section className="relative h-screen flex items-center overflow-hidden">
        {/* 3D Scene background */}
        <div className="absolute inset-0 z-0">
          {webGLError ? (
            <HeroFallback />
          ) : (
            <Suspense fallback={<HeroFallback />}>
              <div onError={() => setWebGLError(true)} className="w-full h-full">
                <GymScene onEnter={() => {
                  gymMusic.start();
                  navigate('/explore');
                }} />
              </div>
            </Suspense>
          )}
        </div>

        {/* Gradient overlay — left side text (pointer-events-none so 3D canvas is fully interactive) */}
        <div className="absolute inset-0 z-10 bg-gradient-to-r from-[#101113]/95 via-[#101113]/55 to-transparent pointer-events-none" />

        {/* Hero text */}
        <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pointer-events-none">
          <motion.div initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8 }}
            className="max-w-xl pointer-events-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#F0323C]/15 text-[#F0323C] border border-[#F0323C]/30 mb-5">
              <span className="w-2 h-2 rounded-full bg-[#34D399] animate-pulse" />
              Now Open — Commercial Fitness Club
            </div>
            <h1 className="font-display text-5xl sm:text-6xl font-black tracking-wider leading-tight mb-4">
              <span className="text-white">ENTER THE</span><br />
              <span className="text-[#F0323C]">GYMVERSE</span>
            </h1>
            <p className="text-[#A3A6AB] text-lg leading-relaxed mb-8">
              Step inside a realistic 3D fitness center. Explore professional equipment, check real-time zone availability, and reserve your training slot.
            </p>
            <div className="flex flex-wrap gap-4">
              <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                onClick={() => {
                  gymMusic.start();
                  navigate('/explore');
                }}
                className="btn-primary flex items-center gap-2 text-base py-4 px-8 shadow-md">
                Enter the Gym <ChevronRight size={18} />
              </motion.button>
              <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                onClick={() => navigate('/auth')}
                className="btn-outline flex items-center gap-2 text-base py-4 px-8">
                Join Now
              </motion.button>
            </div>
            <p className="mt-4 text-xs text-[#A3A6AB]">
              🏛️ Realistic Entrance · Click doors to walk in · Drag to look around
            </p>
          </motion.div>
        </div>

        {/* Scroll indicator */}
        <motion.div animate={{ y: [0, 10, 0] }} transition={{ repeat: Infinity, duration: 2 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 text-[#A3A6AB] text-xs text-center">
          <div className="w-5 h-8 border border-[#2A2C30] rounded-full mx-auto mb-1 flex items-start justify-center pt-1">
            <div className="w-1 h-2 bg-[#F0323C] rounded-full" />
          </div>
          Scroll
        </motion.div>
      </section>

      {/* Features */}
      <section className="py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          className="text-center mb-16">
          <h2 className="font-display text-4xl font-bold mb-4 text-[#F5F5F5]">Why GYMVERSE 3D?</h2>
          <p className="text-[#A3A6AB] text-lg max-w-2xl mx-auto">
            Not just a booking system. A complete digital fitness ecosystem.
          </p>
        </motion.div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {FEATURES.map((f, i) => (
            <motion.div key={f.title} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }} transition={{ delay: i * 0.1 }}
              className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-6 transition-all duration-200 hover:border-[#F0323C]/50">
              <div className="w-12 h-12 rounded-xl mb-4 flex items-center justify-center bg-[#F0323C]/10 border border-[#F0323C]/20">
                <f.icon size={22} className="text-[#F0323C]" />
              </div>
              <h3 className="font-semibold text-white mb-2">{f.title}</h3>
              <p className="text-[#A3A6AB] text-sm leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-4">
        <motion.div initial={{ opacity: 0, scale: 0.95 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}
          className="max-w-3xl mx-auto bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-12 text-center">
          <h2 className="font-display text-3xl font-bold text-white mb-4">Ready to Start Training?</h2>
          <p className="text-[#A3A6AB] mb-8">Join hundreds of members who have already stepped into the future of fitness.</p>
          <motion.button whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
            onClick={() => navigate('/auth?tab=register')}
            className="btn-primary text-lg py-4 px-10">
            Get Started Free
          </motion.button>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#2A2C30] py-8 text-center">
        <p className="text-[#A3A6AB] text-sm font-display tracking-wider">GYMVERSE 3D · College Project · Built with React Three Fiber & Node.js</p>
      </footer>
    </div>
  );
}
