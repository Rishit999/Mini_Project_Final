// Background music manager for GYMVERSE-3D
// - Single Audio instance (no overlapping audio)
// - Random starting track from playlist, continuous rotation
// - Smooth 1s fade-in (volume ~0.3) and 0.5s fade-out
// - Silent fallback on missing/broken audio files
// - Auto pause/resume on browser tab visibility changes

const TRACKS = [
  '/audio/gym-music-1.mp3',
  '/audio/gym-music-2.mp3',
  '/audio/gym-music-3.mp3',
];

const TARGET_VOLUME = 0.3;
const FADE_IN_MS = 1000;
const FADE_OUT_MS = 500;
const FADE_INTERVAL = 40;

class GymMusicManager {
  private audio: HTMLAudioElement | null = null;
  private currentTrackIndex = 0;
  private isMuted = false;
  private isOnGymPage = false;
  private fadeTimer: any = null;
  private listeners: Set<() => void> = new Set();
  private isTabHidden = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.initAudio();
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private initAudio() {
    if (this.audio) return;
    this.audio = new Audio();
    this.audio.preload = 'auto';

    this.audio.addEventListener('ended', () => {
      this.playNextTrack();
    });

    this.audio.addEventListener('error', (e) => {
      console.warn('[GymMusic] Failed to load track:', TRACKS[this.currentTrackIndex], e);
      // Skip silently to next track
      if (this.isOnGymPage) {
        this.playNextTrack();
      }
    });
  }

  private handleVisibilityChange = () => {
    if (typeof document === 'undefined' || !this.audio) return;
    this.isTabHidden = document.hidden;

    if (this.isTabHidden) {
      // Tab hidden: pause if playing
      if (!this.audio.paused) {
        this.audio.pause();
      }
    } else {
      // Tab restored: resume only if user is still on the gym page and not muted
      if (this.isOnGymPage && !this.isMuted) {
        this.audio.play().catch(() => {});
      }
    }
  };

  private clearFade() {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (!this.audio) return this.isMuted;

    if (this.isMuted) {
      this.clearFade();
      this.audio.volume = 0;
    } else {
      if (this.isOnGymPage) {
        this.audio.volume = TARGET_VOLUME;
        if (this.audio.paused && !this.isTabHidden) {
          this.audio.play().catch(() => {});
        }
      }
    }
    this.notify();
    return this.isMuted;
  }

  private playNextTrack() {
    if (!this.audio || !this.isOnGymPage) return;
    this.currentTrackIndex = (this.currentTrackIndex + 1) % TRACKS.length;
    this.audio.src = TRACKS[this.currentTrackIndex];
    this.audio.volume = this.isMuted ? 0 : TARGET_VOLUME;
    if (!this.isTabHidden) {
      this.audio.play().catch(() => {});
    }
  }

  public start() {
    this.isOnGymPage = true;
    this.initAudio();
    if (!this.audio) return;

    // If already playing the gym playlist, keep playing without restarting track
    if (!this.audio.paused && this.audio.src) {
      if (!this.isMuted) {
        this.fadeIn();
      }
      return;
    }

    // Pick a random track on first entry/session
    this.currentTrackIndex = Math.floor(Math.random() * TRACKS.length);
    this.audio.src = TRACKS[this.currentTrackIndex];
    this.audio.volume = 0;

    if (!this.isTabHidden) {
      const playPromise = this.audio.play();
      if (playPromise) {
        playPromise
          .then(() => {
            if (!this.isMuted && this.isOnGymPage) {
              this.fadeIn();
            }
          })
          .catch((err) => {
            console.warn('[GymMusic] Autoplay policy prevented playback until user interaction:', err);
          });
      }
    }
  }

  public stop() {
    this.isOnGymPage = false;
    if (!this.audio) return;

    this.clearFade();
    // Smooth 0.5s fade-out before pausing
    const startVol = this.audio.volume;
    if (startVol <= 0.01 || this.audio.paused) {
      if (this.audio) {
        this.audio.pause();
        this.audio.volume = 0;
      }
      return;
    }

    const step = startVol / (FADE_OUT_MS / FADE_INTERVAL);
    this.fadeTimer = setInterval(() => {
      if (!this.audio) {
        this.clearFade();
        return;
      }
      if (this.audio.volume > step) {
        this.audio.volume = Math.max(0, this.audio.volume - step);
      } else {
        this.audio.volume = 0;
        this.audio.pause();
        this.clearFade();
      }
    }, FADE_INTERVAL);
  }

  private fadeIn() {
    this.clearFade();
    if (!this.audio) return;

    const target = this.isMuted ? 0 : TARGET_VOLUME;
    const step = target / (FADE_IN_MS / FADE_INTERVAL);
    this.audio.volume = 0;

    this.fadeTimer = setInterval(() => {
      if (!this.audio) {
        this.clearFade();
        return;
      }
      if (this.audio.volume + step < target) {
        this.audio.volume = Math.min(target, this.audio.volume + step);
      } else {
        this.audio.volume = target;
        this.clearFade();
      }
    }, FADE_INTERVAL);
  }
}

export const gymMusic = new GymMusicManager();
