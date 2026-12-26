import { isCheckInNotification } from '../services/checkInPolicy';
/**
 * AudioAlertPlayer
 *
 * Replaces the previous browser TTS pipeline (`speechSynthesis`) with the
 * project's own pre-recorded MP3 voice files.
 *
 * Sequence for every alert:
 *   1. Short "water sound" cue
 *   2. Voice clip matching the alert kind (climate severity OR reminder/checkin)
 *
 * Voice gender is selected from `localStorage.sweatsmart_voice_gender`
 * ('female' default). Male voices are wired up for what we have today;
 * missing male variants gracefully fall back to female so users always
 * hear an alert.
 *
 * To replace any audio file, just drop a new MP3 at the matching path
 * under /public/sounds/ — no code changes required.
 */

export type ClimateAlertKind = 'low' | 'moderate' | 'high' | 'extreme';
export type ReminderKind = 'reminder' | 'checkin';
export type AlertKind = ClimateAlertKind | ReminderKind | "missed-checkin";
export type VoiceGender = 'female' | 'male';

const WATER_SOUND_PATH = '/sounds/water-sound.mp3';

const FEMALE_VOICES: Record<AlertKind, string> = {
  low: '/sounds/voice-female-low.mp3',
  moderate: '/sounds/voice-female-moderate.mp3',
  high: '/sounds/voice-female-high.mp3',
  extreme: '/sounds/voice-female-extreme.mp3',
  reminder: '/sounds/voice-female-checkin.mp3',
  checkin: '/sounds/voice-female-checkin.mp3',
  'missed-checkin': '/sounds/voice-female-checkin.mp3',


};

// Male voices — we only have low/reminder/checkin uploaded today.
// Missing entries fall back to the female file of the same kind.
// Reminder and checkin use the female voice as it's the clinical standard.
const MALE_VOICES: Partial<Record<AlertKind, string>> = {
  low: '/sounds/voice-male-low.mp3',
  reminder: '/sounds/voice-female-checkin.mp3',
  checkin: '/sounds/voice-female-checkin.mp3',

};

const GENDER_STORAGE_KEY = 'sweatsmart_voice_gender';
const SOUND_ENABLED_KEY = 'sweatsmart_sound_enabled';

function getGender(): VoiceGender {
  try {
    const v = localStorage.getItem(GENDER_STORAGE_KEY);
    return v === 'male' ? 'male' : 'female';
  } catch {
    return 'female';
  }
}

function isSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_ENABLED_KEY);
    if (raw !== null && JSON.parse(raw) === false) return false;
    const climateRaw = localStorage.getItem('climateAppSettings');
    if (climateRaw) {
      const parsed = JSON.parse(climateRaw);
      if (parsed && parsed.soundAlerts === false) return false;
    }
    return true;
  } catch {
    return true;
  }
}

function resolveVoicePath(kind: AlertKind, gender: VoiceGender): string {
  const safeKind: AlertKind = kind in FEMALE_VOICES ? kind : 'reminder';
  if (gender === 'male') {
    return MALE_VOICES[safeKind] ?? FEMALE_VOICES[safeKind];
  }
  return FEMALE_VOICES[safeKind];
}

function vibrateForKind(kind: AlertKind) {
  // For foreground, we only keep it for extreme/high climate alerts.
  if (!('vibrate' in navigator)) return;

  if (kind !== 'extreme' && kind !== 'high') return;

  const pattern: number[] =
    kind === 'extreme'
      ? [800, 200, 800, 200, 800]
      : [600, 150, 600];
  try {
    navigator.vibrate(pattern);
  } catch {
    /* ignore */
  }
}

class AudioAlertPlayer {
  private static instance: AudioAlertPlayer;
  private sharedAudio: HTMLAudioElement | null = null;
  private unlocked = false;
  private isPlaying = false;
  private activeKind: AlertKind | null = null;
  private playbackToken = 0;
  private pendingKind: AlertKind | null = null;

  static getInstance(): AudioAlertPlayer {
    if (!AudioAlertPlayer.instance) {
      AudioAlertPlayer.instance = new AudioAlertPlayer();
    }
    return AudioAlertPlayer.instance;
  }

  private getAudio(): HTMLAudioElement {
    if (!this.sharedAudio) {
      this.sharedAudio = new Audio();
      this.sharedAudio.preload = 'auto';
      this.sharedAudio.volume = 1;
    }
    return this.sharedAudio;
  }

  /**
   * Call from a user gesture (pointerdown/touchstart/keydown) so mobile and
   * desktop browsers permit later timer- or push-triggered alert audio.
   */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (this.unlocked) {
      if (this.pendingKind) {
        const queued = this.pendingKind;
        this.pendingKind = null;
        void this.playAlert(queued);
      }
      return;
    }
    try {
      const audio = this.getAudio();
      const prevMuted = audio.muted;
      audio.muted = true;
      audio.src = WATER_SOUND_PATH;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            audio.pause();
            audio.currentTime = 0;
            audio.muted = prevMuted;
            this.unlocked = true;
            if (this.pendingKind) {
              const queued = this.pendingKind;
              this.pendingKind = null;
              void this.playAlert(queued);
            }
          })
          .catch(() => {
            audio.muted = prevMuted;
          });
      } else {
        audio.muted = prevMuted;
        this.unlocked = true;
      }
    } catch {
      /* ignore unlock failures */
    }
  }

  setGender(gender: VoiceGender): void {
    try {
      localStorage.setItem(GENDER_STORAGE_KEY, gender);
    } catch {
      /* ignore */
    }
  }

  getGender(): VoiceGender {
    return getGender();
  }

  setSoundEnabled(enabled: boolean): void {
    try {
      localStorage.setItem(SOUND_ENABLED_KEY, JSON.stringify(enabled));
    } catch {
      /* ignore */
    }
    if (!enabled) this.stop();
  }

  isSoundEnabled(): boolean {
    return isSoundEnabled();
  }

  stop(): void {
    this.playbackToken += 1;
    this.isPlaying = false;
    this.activeKind = null;
    if (this.sharedAudio) {
      try {
        this.sharedAudio.pause();
        this.sharedAudio.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
  }

  /**
   * Play a single same-origin audio file on the shared unlocked element and
   * resolve when it ends, errors, stalls, or is canceled.
   */
  private playClip(src: string, token: number, maxMs = 15000): Promise<'ok' | 'blocked' | 'error'> {
    return new Promise((resolve) => {
      if (token !== this.playbackToken) {
        resolve('ok');
        return;
      }
      try {
        const audio = this.getAudio();
        audio.muted = false;
        audio.volume = 1;
        if (audio.getAttribute('src') !== src) {
          audio.src = src;
          audio.load();
        }
        try {
          audio.currentTime = 0;
        } catch {
          /* ignore before metadata ready */
        }

        let settled = false;
        let timer = 0;
        const cleanup = () => {
          audio.removeEventListener('ended', onEnded);
          audio.removeEventListener('error', onError);
          if (timer) window.clearTimeout(timer);
        };
        const finish = (outcome: 'ok' | 'blocked' | 'error') => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(outcome);
        };
        const onEnded = () => finish('ok');
        const onError = () => finish('error');

        audio.addEventListener('ended', onEnded, { once: true });
        audio.addEventListener('error', onError, { once: true });
        timer = window.setTimeout(() => finish('ok'), maxMs);

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch((err: unknown) => {
            const name = err instanceof Error ? err.name : '';
            console.warn('🔊 audio play blocked/failed for', src, err);
            finish(name === 'NotAllowedError' ? 'blocked' : 'error');
          });
        }
      } catch (err) {
        console.warn('🔊 audio init failed for', src, err);
        resolve('error');
      }
    });
  }

  /**
   * Play the full alert sequence: short water cue, then the matching voice clip.
   * Fire-and-forget safe — never throws.
   */
  async playAlert(kind: AlertKind): Promise<void> {
    if (isCheckInNotification({ kind })) return;

    if (!isSoundEnabled()) {
      console.log('🔊 Audio suppressed: sound is disabled in settings');
      return;
    }

    // Avoid cutting off an identical voice clip that is already mid-sentence.
    if (this.isPlaying && this.activeKind === kind) {
      return;
    }

    this.stop();
    const token = this.playbackToken;
    this.isPlaying = true;
    this.activeKind = kind;

    try {
      console.log(`🔊 Playing alert sequence for kind: ${kind}`);
      vibrateForKind(kind);

      const voicePath = resolveVoicePath(kind, getGender());
      console.log(`🔊 Playing water cue then voice clip: ${WATER_SOUND_PATH} & ${voicePath} (Gender: ${getGender()})`);

      const waterOutcome = await this.playClip(WATER_SOUND_PATH, token, 2200);
      if (token !== this.playbackToken) return;
      if (waterOutcome === 'blocked') {
        // Queue one retry for the user's next tap instead of dropping the voice silently.
        this.pendingKind = kind;
        return;
      }
      const voiceOutcome = await this.playClip(voicePath, token, 18000);
      if (voiceOutcome === 'blocked' && token === this.playbackToken) {
        this.pendingKind = kind;
      } else if (voiceOutcome === 'ok') {
        this.pendingKind = null;
      }
    } finally {
      if (token === this.playbackToken) {
        this.isPlaying = false;
        this.activeKind = null;
      }
    }
  }
}

export const audioAlertPlayer = AudioAlertPlayer.getInstance();
