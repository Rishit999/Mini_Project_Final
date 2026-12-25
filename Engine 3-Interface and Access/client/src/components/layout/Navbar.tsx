import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useNotificationStore } from '../../stores/notificationStore';
import {
  Dumbbell,
  LogOut,
  Menu,
  X,
  LayoutDashboard,
  Calendar,
  History,
  Activity,
  Shield,
  BookOpen,
  Bell,
  Check,
  CheckCheck,
  Trash2,
} from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function Navbar() {
  const { isAuthenticated, user, logout } = useAuthStore();
  const { notifications, markAsRead, markAllAsRead, clearAll, refreshForUser } = useNotificationStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    refreshForUser(user?.email);
  }, [user?.email, refreshForUser]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleLogout = () => {
    const isAdmin = user?.role === 'ADMIN';
    logout();
    navigate(isAdmin ? '/auth?mode=admin' : '/');
  };
  const isActive = (path: string) => location.pathname === path;

  // Close notifications on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifs(false);
      }
    }
    if (showNotifs) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showNotifs]);

  const links = isAuthenticated
    ? [
        { to: user?.role === 'ADMIN' ? '/admin' : '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        ...(user?.role === 'ADMIN' ? [] : [{ to: '/book', label: 'Book Slot', icon: Calendar }]),
        { to: '/history', label: 'History', icon: History },
        { to: '/occupancy', label: 'Live Gym', icon: Activity },
      ]
    : [
        { to: '/explore', label: 'Explore', icon: Dumbbell },
        { to: '/rules', label: 'Rules', icon: BookOpen },
      ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-[#0C0D0F]/95 backdrop-blur-md border-b border-[#2A2C30]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-[#F0323C] shadow-sm">
              <Dumbbell size={18} className="text-white" />
            </div>
            <span className="font-display text-lg font-bold text-white tracking-wider">GYMVERSE</span>
            <span className="text-xs font-display text-[#F0323C] font-semibold">3D</span>
          </Link>

          {/* Desktop links */}
          <div className="hidden md:flex items-center gap-6">
            {links.map((link) => (
              <Link key={link.to} to={link.to}
                className={`nav-link flex items-center gap-1.5 ${isActive(link.to) ? 'active' : ''}`}>
                <link.icon size={15} />
                {link.label}
              </Link>
            ))}
          </div>

          {/* Auth & Notification buttons */}
          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                {/* Notification Bell */}
                <div className="relative" ref={notifRef}>
                  <button
                    onClick={() => setShowNotifs(!showNotifs)}
                    className="relative p-2 rounded-lg text-[#A3A6AB] hover:text-white hover:bg-[#1A1B1E] border border-transparent hover:border-[#2A2C30] transition-colors"
                    title="Notifications"
                    aria-label="Notifications"
                  >
                    <Bell size={18} />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F0323C] text-white text-[10px] font-bold flex items-center justify-center shadow-md animate-pulse">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {/* Dropdown panel */}
                  <AnimatePresence>
                    {showNotifs && (
                      <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#1A1B1E] border border-[#2A2C30] rounded-2xl shadow-2xl overflow-hidden z-50 text-left"
                      >
                        <div className="p-4 border-b border-[#2A2C30] flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white text-sm">Notifications</span>
                            {unreadCount > 0 && (
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F0323C]/15 text-[#F0323C] border border-[#F0323C]/30">
                                {unreadCount} new
                              </span>
                            )}
                          </div>
                          {notifications.length > 0 && (
                            <div className="flex items-center gap-2">
                              {unreadCount > 0 && (
                                <button
                                  onClick={markAllAsRead}
                                  className="text-xs text-[#A3A6AB] hover:text-[#34D399] transition-colors flex items-center gap-1"
                                  title="Mark all as read"
                                >
                                  <CheckCheck size={14} /> Read all
                                </button>
                              )}
                              <button
                                onClick={clearAll}
                                className="text-xs text-[#A3A6AB] hover:text-[#FF7A80] transition-colors"
                                title="Clear all"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="max-h-80 overflow-y-auto divide-y divide-[#2A2C30]">
                          {notifications.length === 0 ? (
                            <div className="p-8 text-center text-[#A3A6AB] text-xs">
                              <Bell size={24} className="mx-auto mb-2 opacity-30 text-[#A3A6AB]" />
                              No notifications yet
                            </div>
                          ) : (
                            notifications.map((n) => (
                              <div
                                key={n.id}
                                className={`p-3.5 transition-colors flex items-start gap-3 ${
                                  n.read ? 'bg-transparent opacity-75' : 'bg-[#101113]/60'
                                } hover:bg-[#101113]`}
                              >
                                <div className="text-lg shrink-0 mt-0.5">
                                  {n.type === 'refund' ? '😢' : n.type === 'booking' ? '🎟️' : '🔔'}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-1 mb-1">
                                    <p className="text-xs font-semibold text-white truncate">{n.title}</p>
                                    {!n.read && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#F0323C] shrink-0" />
                                    )}
                                  </div>
                                  <p className="text-xs text-[#A3A6AB] leading-relaxed break-words">{n.message}</p>
                                  <div className="flex items-center justify-between mt-2 text-[10px] text-[#A3A6AB]/70">
                                    <span>
                                      {new Date(n.createdAt).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </span>
                                    {!n.read && (
                                      <button
                                        onClick={() => markAsRead(n.id)}
                                        className="text-[#F0323C] hover:underline font-medium"
                                      >
                                        Mark as read
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <span className="text-xs text-[#A3A6AB]">{user?.email}</span>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  user?.role === 'ADMIN'
                    ? 'bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30'
                    : 'bg-[#F0323C] text-white shadow-sm'
                }`}>
                  {user?.role}
                </span>
                <button onClick={handleLogout} className="flex items-center gap-1.5 text-sm text-[#A3A6AB] hover:text-[#FF7A80] transition-colors">
                  <LogOut size={15} /> Logout
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/auth" className="btn-outline text-sm py-2 px-4">Login</Link>
                <Link to="/auth?tab=register" className="btn-primary text-sm py-2 px-4">Join Now</Link>
                <Link
                  to="/auth?mode=admin"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30 hover:bg-[#FBBF24]/25 transition-colors"
                >
                  <Shield size={13} />
                  Admin
                </Link>
              </div>
            )}
          </div>

          {/* Mobile toggle & notification bell */}
          <div className="md:hidden flex items-center gap-2">
            {isAuthenticated && (
              <button
                onClick={() => setShowNotifs(!showNotifs)}
                className="relative p-2 rounded-lg text-[#A3A6AB] hover:text-white"
                title="Notifications"
              >
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute 1 top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F0323C] text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}
            <button className="text-[#A3A6AB] hover:text-white p-1" onClick={() => setMobileOpen(!mobileOpen)}>
              {mobileOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className="md:hidden bg-[#0C0D0F] border-t border-[#2A2C30] px-4 py-4 flex flex-col gap-3">
            {links.map((link) => (
              <Link key={link.to} to={link.to} onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2 py-2 text-sm ${isActive(link.to) ? 'text-[#F0323C] font-semibold' : 'text-[#A3A6AB]'}`}>
                <link.icon size={16} /> {link.label}
              </Link>
            ))}
            {isAuthenticated
              ? <button onClick={() => { handleLogout(); setMobileOpen(false); }} className="flex items-center gap-2 py-2 text-sm text-[#FF7A80]"><LogOut size={16} /> Logout</button>
              : (
                <div className="flex flex-col gap-2">
                  <Link to="/auth" onClick={() => setMobileOpen(false)} className="btn-primary text-center text-sm py-2">Login / Register</Link>
                  <Link
                    to="/auth?mode=admin"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#FBBF24]/15 text-[#FBBF24] border border-[#FBBF24]/30"
                  >
                    <Shield size={13} /> Admin
                  </Link>
                </div>
              )}
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
