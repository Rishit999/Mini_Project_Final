import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface User { id: number; email: string; role: string; }
interface Member { id: number; firstName: string; lastName: string; phone: string; }

interface AuthState {
  token: string | null;
  user: User | null;
  member: Member | null;
  activeMembership: any | null;
  isAuthenticated: boolean;
  setAuth: (token: string, user: User, member?: Member) => void;
  setActiveMembership: (membership: any) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      member: null,
      activeMembership: null,
      isAuthenticated: false,
      setAuth: (token, user, member) => set({ token, user, member, activeMembership: null, isAuthenticated: true }),
      setActiveMembership: (activeMembership) => set({ activeMembership }),
      logout: () => set({ token: null, user: null, member: null, activeMembership: null, isAuthenticated: false }),
    }),
    {
      name: 'gymverse-auth',
      partialize: (s) => ({
        token: s.token,
        user: s.user,
        member: s.member,
        activeMembership: s.activeMembership,
        isAuthenticated: s.isAuthenticated,
      }),
    }
  )
);
