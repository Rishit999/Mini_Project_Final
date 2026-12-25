export const OCCUPANCY_CHANGED_EVENT = 'occupancy:changed';
const OCCUPANCY_SYNC_STORAGE_KEY = 'gymverse_occupancy_changed_at';
const OCCUPANCY_CHANNEL_NAME = 'gymverse-occupancy-sync';
const TAB_ID = `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function notifyOccupancyChanged(): void {
  if (typeof window === 'undefined') return;

  const eventId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  window.dispatchEvent(new CustomEvent(OCCUPANCY_CHANGED_EVENT, { detail: { eventId } }));

  try {
    localStorage.setItem(OCCUPANCY_SYNC_STORAGE_KEY, eventId);
  } catch {
    // Ignore storage errors (e.g. private mode / quota)
  }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(OCCUPANCY_CHANNEL_NAME);
      channel.postMessage({ type: OCCUPANCY_CHANGED_EVENT, eventId, senderId: TAB_ID });
      channel.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
}

export function subscribeOccupancyChanged(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let lastEventId = '';
  const triggerOnce = (eventId?: string) => {
    if (eventId && eventId === lastEventId) return;
    if (eventId) lastEventId = eventId;
    onChange();
  };

  const handleCustomEvent = (e: Event) => {
    const custom = e as CustomEvent<{ eventId?: string }>;
    triggerOnce(custom.detail?.eventId);
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === OCCUPANCY_SYNC_STORAGE_KEY && e.newValue) {
      triggerOnce(e.newValue);
    }
  };

  window.addEventListener(OCCUPANCY_CHANGED_EVENT, handleCustomEvent);
  window.addEventListener('storage', handleStorage);

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(OCCUPANCY_CHANNEL_NAME);
      channel.onmessage = (msg: MessageEvent<{ senderId?: string; eventId?: string }>) => {
        if (msg.data?.senderId === TAB_ID) return;
        triggerOnce(msg.data?.eventId);
      };
    }
  } catch {
    // Ignore BroadcastChannel errors
  }

  return () => {
    window.removeEventListener(OCCUPANCY_CHANGED_EVENT, handleCustomEvent);
    window.removeEventListener('storage', handleStorage);
    try {
      channel?.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  };
}
