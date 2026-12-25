import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'refund' | 'booking' | 'membership' | 'info';
  amount?: number;
  read: boolean;
  createdAt: string;
}

const DEMO_EMAIL = 'demo@gymverse.com';

function getActiveEmail(): string {
  try {
    const rawAuth = localStorage.getItem('gymverse-auth');
    if (rawAuth) {
      const parsed = JSON.parse(rawAuth);
      const email = parsed?.state?.user?.email?.trim().toLowerCase();
      if (email) return email;
    }
  } catch {}
  return DEMO_EMAIL;
}

// One-time safe migration of old global notifications to demo@gymverse.com only
function getMigratedInitialNotificationsByUser(): Record<string, NotificationItem[]> {
  const initialMap: Record<string, NotificationItem[]> = {
    [DEMO_EMAIL]: [
      {
        id: 'welcome-notif',
        title: 'Welcome to GYMVERSE 3D',
        message: 'Explore zones, book slots with top trainers, and track your fitness progress.',
        type: 'info',
        read: false,
        createdAt: new Date().toISOString(),
      },
    ],
  };

  try {
    const oldShared = localStorage.getItem('gymverse_notifications');
    if (oldShared) {
      try {
        const parsed = JSON.parse(oldShared);
        if (parsed?.state?.notifications && Array.isArray(parsed.state.notifications)) {
          initialMap[DEMO_EMAIL] = parsed.state.notifications;
        }
      } catch {}
      localStorage.removeItem('gymverse_notifications');
    }
  } catch {}

  return initialMap;
}

interface NotificationState {
  notificationsByUser: Record<string, NotificationItem[]>;
  notifications: NotificationItem[];
  refreshForUser: (email?: string) => void;
  addNotification: (
    item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'> & { id?: string; createdAt?: string }
  ) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  clearAll: () => void;
}

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set, get) => ({
      notificationsByUser: getMigratedInitialNotificationsByUser(),
      notifications: [],
      refreshForUser: (email) => {
        const targetEmail = (email || getActiveEmail()).toLowerCase();
        const list = get().notificationsByUser[targetEmail] || [];
        set({ notifications: list });
      },
      addNotification: (item) => {
        const targetEmail = getActiveEmail();
        const newNotif: NotificationItem = {
          id: item.id || `notif-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          title: item.title,
          message: item.message,
          type: item.type,
          amount: item.amount,
          read: false,
          createdAt: item.createdAt || new Date().toISOString(),
        };
        set((state) => {
          const userList = state.notificationsByUser[targetEmail] || [];
          const updated = [newNotif, ...userList];
          return {
            notificationsByUser: {
              ...state.notificationsByUser,
              [targetEmail]: updated,
            },
            notifications: updated,
          };
        });
      },
      markAsRead: (id) => {
        const targetEmail = getActiveEmail();
        set((state) => {
          const userList = state.notificationsByUser[targetEmail] || [];
          const updated = userList.map((n) => (n.id === id ? { ...n, read: true } : n));
          return {
            notificationsByUser: {
              ...state.notificationsByUser,
              [targetEmail]: updated,
            },
            notifications: updated,
          };
        });
      },
      markAllAsRead: () => {
        const targetEmail = getActiveEmail();
        set((state) => {
          const userList = state.notificationsByUser[targetEmail] || [];
          const updated = userList.map((n) => ({ ...n, read: true }));
          return {
            notificationsByUser: {
              ...state.notificationsByUser,
              [targetEmail]: updated,
            },
            notifications: updated,
          };
        });
      },
      clearAll: () => {
        const targetEmail = getActiveEmail();
        set((state) => ({
          notificationsByUser: {
            ...state.notificationsByUser,
            [targetEmail]: [],
          },
          notifications: [],
        }));
      },
    }),
    {
      name: 'gymverse_user_notifications_v2',
      partialize: (state) => ({ notificationsByUser: state.notificationsByUser }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          const email = getActiveEmail();
          state.notifications = state.notificationsByUser[email] || [];
        }
      },
    }
  )
);
