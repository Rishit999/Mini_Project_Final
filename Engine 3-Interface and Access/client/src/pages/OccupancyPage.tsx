import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, Users, Zap } from 'lucide-react';
import { RadialBarChart, RadialBar, ResponsiveContainer, Tooltip } from 'recharts';
import Navbar from '../components/layout/Navbar';
import { gymApi } from '../api/gym.api';
import { formatLocalHms } from '../../../shared/src/occupancy';
import { subscribeOccupancyChanged } from '../lib/occupancySync';

export default function OccupancyPage() {
  const [data, setData] = useState<any>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const fetchOccupancy = useCallback(() => {
    return gymApi
      .getOccupancy()
      .then((res) => {
        setData(res.data.data);
        setLastUpdated(formatLocalHms(new Date()));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchOccupancy();
    const id = setInterval(() => {
      fetchOccupancy();
    }, 15000);

    const handleFocus = () => {
      fetchOccupancy();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchOccupancy();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const unsubscribeOccupancy = subscribeOccupancyChanged(fetchOccupancy);

    return () => {
      clearInterval(id);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      unsubscribeOccupancy();
    };
  }, [fetchOccupancy]);

  if (!data) return (
    <div className="min-h-screen bg-[#101113] flex items-center justify-center">
      <div className="text-[#F0323C] font-display animate-pulse">Loading live data...</div>
    </div>
  );

  const chartData = data.sections.map((s: any) => ({
    name: s.name,
    value: s.capacity > 0 ? Math.round((s.currentOccupancy / s.capacity) * 100) : 0,
    fill: '#F0323C',
  }));

  return (
    <div className="min-h-screen bg-[#101113] text-[#F5F5F5]">
      <Navbar />
      <div className="pt-20 pb-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8 flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold mb-1 text-white">Live Gym Occupancy</h1>
            <p className="text-[#A3A6AB] text-sm flex items-center gap-2 flex-wrap">
              <span className="w-2 h-2 rounded-full bg-[#34D399] animate-pulse" />
              <span>Auto-refreshes every 15 seconds</span>
              {lastUpdated && (
                <span className="text-xs text-[#A3A6AB]/80">· Updated {lastUpdated}</span>
              )}
            </p>
          </div>
          <div className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl px-5 py-3 text-center shadow-md">
            <div className="text-3xl font-display font-bold text-[#F0323C]">{data.occupancyRate}%</div>
            <div className="text-xs text-[#A3A6AB]">Total Occupancy</div>
          </div>
        </motion.div>

        {/* Totals */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          {[
            { label: 'Currently In Gym', value: data.totalOccupancy, icon: Users },
            { label: 'Total Capacity', value: data.totalCapacity, icon: Activity },
            { label: 'Spots Available', value: data.totalCapacity - data.totalOccupancy, icon: Zap },
          ].map((s) => (
            <motion.div key={s.label} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-5 text-center shadow-md">
              <s.icon size={22} className="mx-auto mb-2 text-[#F0323C]" />
              <div className="text-2xl font-bold font-display text-white">{s.value}</div>
              <div className="text-xs text-[#A3A6AB] mt-1">{s.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Section cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {data.sections.map((section: any, i: number) => {
            const pct = section.capacity > 0 ? Math.round((section.currentOccupancy / section.capacity) * 100) : 0;
            const status =
              section.currentOccupancy === 0
                ? 'Quiet'
                : pct >= 90
                ? 'Packed'
                : pct >= 70
                ? 'Busy'
                : pct >= 40
                ? 'Moderate'
                : 'Open';
            const badgeClass =
              section.currentOccupancy === 0
                ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30'
                : pct >= 90
                ? 'bg-[#FF7A80]/15 text-[#FF7A80] border border-[#FF7A80]/30'
                : pct >= 70
                ? 'bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30'
                : 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/30';

            return (
              <motion.div key={section.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}
                className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-6 shadow-md">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-semibold text-white mb-1.5">{section.name}</h3>
                    <div className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${badgeClass}`}>{status}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold font-display text-white">{pct}%</div>
                    <div className="text-xs text-[#A3A6AB]">{section.currentOccupancy}/{section.capacity}</div>
                  </div>
                </div>

                {/* Occupancy bar */}
                <div className="h-2 rounded-full overflow-hidden bg-[#2A2C30] mb-2">
                  <motion.div className={`h-full rounded-full transition-all duration-500 ${pct >= 90 ? 'bg-[#FF7A80]' : 'bg-[#F0323C]'}`}
                    initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1, ease: 'easeOut' }} />
                </div>
                <div className="flex justify-between text-xs text-[#A3A6AB]">
                  <span>0</span><span>{section.capacity} max</span>
                </div>
                <p className="text-xs text-[#A3A6AB] mt-2">{section.upcomingBooked ?? 0} upcoming</p>

                {/* People dots visualization */}
                <div className="mt-4 flex flex-wrap gap-1">
                  {Array.from({ length: Math.min(section.capacity, 30) }, (_, idx) => (
                    <div key={idx} className="w-3 h-3 rounded-full transition-all duration-500"
                      style={{ background: idx < Math.min(section.currentOccupancy, 30) ? '#F0323C' : '#2A2C30' }} />
                  ))}
                  {section.capacity > 30 && <span className="text-xs text-[#A3A6AB] ml-1">+{section.capacity - 30} more</span>}
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Radial chart */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="bg-[#1A1B1E] border border-[#2A2C30] rounded-xl p-6 shadow-md">
          <h3 className="font-semibold text-white mb-4 text-center">Section Occupancy Overview</h3>
          <ResponsiveContainer width="100%" height={260}>
            <RadialBarChart cx="50%" cy="50%" innerRadius="30%" outerRadius="90%" data={chartData}>
              <RadialBar dataKey="value" cornerRadius={6} />
              <Tooltip formatter={(v) => [`${v}%`, 'Occupancy']}
                contentStyle={{ background: '#1A1B1E', border: '1px solid #2A2C30', borderRadius: 8, color: '#F5F5F5' }} />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="flex justify-center flex-wrap gap-4 mt-2">
            {chartData.map((d: any) => (
              <div key={d.name} className="flex items-center gap-1.5 text-xs text-[#A3A6AB]">
                <span className="w-3 h-3 rounded-full bg-[#F0323C]" />
                {d.name} ({d.value}%)
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
