import { create } from 'zustand';

export interface AuthUser {
  id: number;
  email: string;
  role: string;
  canAccessAdmin?: boolean;
}

export interface AuthMember {
  id: number;
  firstName: string;
  lastName: string;
  phone: string;
}

export interface AuthTrainer {
  id: number;
  name: string;
  specialty: string;
  isActive?: boolean;
}

const SESSION_SYNC_KEY = 'gymverse_session_sync';
const LEGACY_STORAGE_KEY = 'gymverse-auth';

// Clean up any obsolete persisted bearer token from prior releases without disturbing unrelated preferences
try {
  if (typeof localStorage !== 'undefined' && localStorage.getItem(LEGACY_STORAGE_KEY) !== null) {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  }
} catch {}

export function broadcastSessionSync(reason: 'login' | 'logout' | 'refresh'): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SESSION_SYNC_KEY, `${reason}:${Date.now()}`);
    }
  } catch {}
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  member: AuthMember | null;
  trainer: AuthTrainer | null;
  activeMembership: any | null;
  isAuthenticated: boolean;
  authChecked: boolean;
  setAuth: (
    userOrToken: AuthUser | string | null,
    userOrMember?: AuthUser | AuthMember | null,
    memberArg?: AuthMember | null,
    trainerArg?: AuthTrainer | null
  ) => void;
  setActiveMembership: (membership: any) => void;
  setAuthChecked: (checked: boolean) => void;
  logout: (options?: { broadcast?: boolean }) => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  token: null,
  user: null,
  member: null,
  trainer: null,
  activeMembership: null,
  isAuthenticated: false,
  authChecked: false,

  setAuth: (userOrToken, userOrMember, memberArg, trainerArg) => {
    // Support both cookie-first setAuth(user, member, trainer) and legacy test signature setAuth(token, user, member)
    if (typeof userOrToken === 'string' || userOrToken === null) {
      const token = userOrToken;
      const user = (userOrMember as AuthUser) || null;
      const member = memberArg || null;
      const trainer = trainerArg || null;
      set({
        token,
        user,
        member,
        trainer,
        activeMembership: null,
        isAuthenticated: Boolean(user),
        authChecked: true,
      });
      broadcastSessionSync('login');
      return;
    }

    const user = userOrToken;
    const member = (userOrMember as AuthMember) || null;
    const trainer = (memberArg as unknown as AuthTrainer) || null;
    set({
      token: null,
      user,
      member,
      trainer,
      activeMembership: null,
      isAuthenticated: Boolean(user),
      authChecked: true,
    });
    broadcastSessionSync('login');
  },

  setActiveMembership: (activeMembership) => set({ activeMembership }),

  setAuthChecked: (authChecked) => set({ authChecked }),

  logout: (options) => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('gymverse_demo_mode');
        sessionStorage.removeItem('gymverse_reset_email');
      }
    } catch {}
    set({
      token: null,
      user: null,
      member: null,
      trainer: null,
      activeMembership: null,
      isAuthenticated: false,
      authChecked: true,
    });
    if (options?.broadcast !== false) {
      broadcastSessionSync('logout');
    }
  },
}));
