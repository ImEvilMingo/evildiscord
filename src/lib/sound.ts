export type RingtonePreset = 'classic' | 'midnight' | 'arcade' | 'minimal' | 'alarm' | 'custom';

export const RINGTONE_PRESETS: Array<{ id: Exclude<RingtonePreset, 'custom'>; label: string; desc: string }> = [
  { id: 'classic', label: 'Evil Pulse', desc: 'Crisp double-pulse synth' },
  { id: 'midnight', label: 'Midnight Chime', desc: 'Deep minor arpeggio' },
  { id: 'arcade', label: 'Arcade Alert', desc: 'Fast retro 8-bit loop' },
  { id: 'minimal', label: 'Soft Bell', desc: 'Gentle harmonic chime' },
  { id: 'alarm', label: 'Red Alert', desc: 'Urgent double beep' },
];

const LS_PRESET_KEY = 'evil_ringtone_preset';
const LS_CUSTOM_DATA_KEY = 'evil_ringtone_custom_data';
const LS_CUSTOM_NAME_KEY = 'evil_ringtone_custom_name';
export const MAX_CUSTOM_RINGTONE_BYTES = 2.5 * 1024 * 1024;

export interface RingtoneConfig {
  preset: RingtonePreset;
  customName: string;
  customDataUrl: string;
}

export function loadRingtoneConfig(): RingtoneConfig {
  if (typeof window === 'undefined') {
    return { preset: 'classic', customName: '', customDataUrl: '' };
  }
  const rawPreset = window.localStorage.getItem(LS_PRESET_KEY) as RingtonePreset | null;
  const customDataUrl = window.localStorage.getItem(LS_CUSTOM_DATA_KEY) || '';
  const customName = window.localStorage.getItem(LS_CUSTOM_NAME_KEY) || '';
  const validPresets: RingtonePreset[] = ['classic', 'midnight', 'arcade', 'minimal', 'alarm', 'custom'];
  let preset: RingtonePreset = rawPreset && validPresets.includes(rawPreset) ? rawPreset : 'classic';
  if (preset === 'custom' && !customDataUrl) preset = 'classic';
  return { preset, customName, customDataUrl };
}

export function saveRingtonePreset(preset: RingtonePreset) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LS_PRESET_KEY, preset);
}

export function saveCustomRingtone(fileName: string, dataUrl: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LS_CUSTOM_DATA_KEY, dataUrl);
    window.localStorage.setItem(LS_CUSTOM_NAME_KEY, fileName);
    window.localStorage.setItem(LS_PRESET_KEY, 'custom');
  } catch {
    throw new Error('Audio file is too large to save in browser storage. Try a shorter clip under 1.5 MB.');
  }
}

export function clearCustomRingtone() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(LS_CUSTOM_DATA_KEY);
  window.localStorage.removeItem(LS_CUSTOM_NAME_KEY);
  const cur = window.localStorage.getItem(LS_PRESET_KEY);
  if (cur === 'custom') {
    window.localStorage.setItem(LS_PRESET_KEY, 'classic');
  }
}

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  return audioCtx;
}

export function unlockAudio() {
  try {
    const ctx = getCtx();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (ringtoneActive && ringtoneBlocked) {
          resumePendingRingtone();
        }
      }).catch(() => {});
    } else if (ringtoneActive && ringtoneBlocked) {
      resumePendingRingtone();
    }
  } catch {
    // Ignore audio context restriction errors
  }
}

function withRunningCtx(fn: (ctx: AudioContext) => void) {
  try {
    const ctx = getCtx();
    if (!ctx) return;
    if (ctx.state === 'running') {
      fn(ctx);
      return;
    }
    void ctx.resume().then(() => {
      if (ctx.state === 'running') {
        fn(ctx);
      }
    }).catch(() => {});
  } catch {
    // Ignore autoplay errors
  }
}

export function playMessageSound() {
  withRunningCtx((ctx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(760, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  });
}

export function playNotificationChime(kind: 'dm' | 'friend' | 'mention' = 'dm') {
  withRunningCtx((ctx) => {
    const now = ctx.currentTime;
    const notes =
      kind === 'friend'
        ? [523.25, 659.25, 783.99]
        : kind === 'mention'
          ? [659.25, 880.0]
          : [587.33, 783.99];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'friend' ? 'triangle' : 'sine';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  });
}

export function playVoiceChime(joining: boolean) {
  withRunningCtx((ctx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    if (joining) {
      osc.frequency.setValueAtTime(380, ctx.currentTime);
      osc.frequency.setValueAtTime(540, ctx.currentTime + 0.07);
    } else {
      osc.frequency.setValueAtTime(480, ctx.currentTime);
      osc.frequency.setValueAtTime(310, ctx.currentTime + 0.07);
    }
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
  });
}

let ringtoneTimer: number | null = null;
let vibrateTimer: number | null = null;
let ringtoneActive = false;
let ringtoneIncoming = false;
let ringtoneBlocked = false;
let customAudioEl: HTMLAudioElement | null = null;
const ringtoneBlockedListeners = new Set<(blocked: boolean) => void>();

function pulseVibrate() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([260, 120, 260]);
    }
  } catch {
    // Ignore unsupported vibration APIs
  }
}

function setRingtoneBlocked(val: boolean) {
  if (ringtoneBlocked === val) return;
  ringtoneBlocked = val;
  ringtoneBlockedListeners.forEach((cb) => cb(val));
}

export function onRingtoneBlockedChange(cb: (blocked: boolean) => void): () => void {
  ringtoneBlockedListeners.add(cb);
  cb(ringtoneBlocked);
  return () => {
    ringtoneBlockedListeners.delete(cb);
  };
}

function playPresetBurst(preset: Exclude<RingtonePreset, 'custom'>) {
  try {
    const ctx = getCtx();
    if (!ctx) return;

    const trigger = () => {
      if (!ringtoneActive && preset !== 'classic') {
        // Still allow one-shot previews
      }
      setRingtoneBlocked(false);
      const now = ctx.currentTime;

      if (preset === 'midnight') {
        const notes = [
          { t: 0, f: 293.66 }, // D4
          { t: 0.18, f: 349.23 }, // F4
          { t: 0.36, f: 440.0 }, // A4
          { t: 0.54, f: 523.25 }, // C5
          { t: 0.8, f: 440.0 }, // A4
        ];
        notes.forEach(({ t, f }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now + t);
          gain.gain.setValueAtTime(0.0001, now + t);
          gain.gain.linearRampToValueAtTime(0.26, now + t + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.38);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + t);
          osc.stop(now + t + 0.4);
        });
      } else if (preset === 'arcade') {
        const notes = [
          { t: 0, f: 523.25 },
          { t: 0.08, f: 659.25 },
          { t: 0.16, f: 783.99 },
          { t: 0.24, f: 1046.5 },
          { t: 0.4, f: 783.99 },
          { t: 0.48, f: 1046.5 },
        ];
        notes.forEach(({ t, f }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(f, now + t);
          gain.gain.setValueAtTime(0.0001, now + t);
          gain.gain.linearRampToValueAtTime(0.14, now + t + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.09);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + t);
          osc.stop(now + t + 0.1);
        });
      } else if (preset === 'minimal') {
        [587.33, 880].forEach((f, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const t = now + i * 0.22;
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.24, t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.68);
        });
      } else if (preset === 'alarm') {
        [0, 0.2, 0.55, 0.75].forEach((t) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(740, now + t);
          osc.frequency.setValueAtTime(580, now + t + 0.07);
          gain.gain.setValueAtTime(0.0001, now + t);
          gain.gain.linearRampToValueAtTime(0.16, now + t + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.16);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + t);
          osc.stop(now + t + 0.17);
        });
      } else {
        // classic
        const pattern = [
          { t: 0, f: 523.25 },
          { t: 0.12, f: 659.25 },
          { t: 0.24, f: 783.99 },
          { t: 0.36, f: 659.25 },
          { t: 0.56, f: 523.25 },
          { t: 0.68, f: 659.25 },
        ];
        pattern.forEach(({ t, f }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, now + t);
          gain.gain.setValueAtTime(0.0001, now + t);
          gain.gain.linearRampToValueAtTime(0.28, now + t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.14);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + t);
          osc.stop(now + t + 0.16);
        });
      }
    };

    if (ctx.state === 'running') {
      trigger();
    } else {
      setRingtoneBlocked(true);
      void ctx.resume().then(() => {
        if (ctx.state === 'running') {
          trigger();
        }
      }).catch(() => {
        setRingtoneBlocked(true);
      });
    }
  } catch {
    setRingtoneBlocked(true);
  }
}

function playRingbackBurst() {
  try {
    const ctx = getCtx();
    if (!ctx) return;

    const trigger = () => {
      setRingtoneBlocked(false);
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.04);
      gain.gain.setValueAtTime(0.18, now + 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.86);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.9);
    };

    if (ctx.state === 'running') {
      trigger();
    } else {
      void ctx.resume().then(() => {
        if (ctx.state === 'running') trigger();
      }).catch(() => {});
    }
  } catch {
    // Ignore
  }
}

export function previewRingtone(override?: { preset: RingtonePreset; customDataUrl?: string }) {
  stopRingtone();
  unlockAudio();
  const cfg = loadRingtoneConfig();
  const preset = override?.preset ?? cfg.preset;
  const customUrl = override?.customDataUrl ?? cfg.customDataUrl;

  if (preset === 'custom' && customUrl) {
    try {
      const el = new Audio(customUrl);
      el.loop = false;
      el.volume = 0.85;
      customAudioEl = el;
      void el.play().catch(() => {
        playPresetBurst('classic');
      });
      return;
    } catch {
      playPresetBurst('classic');
      return;
    }
  }

  playPresetBurst(preset === 'custom' ? 'classic' : preset);
}

export function resumePendingRingtone() {
  if (!ringtoneActive) return;
  if (customAudioEl) {
    void customAudioEl.play().then(() => {
      setRingtoneBlocked(false);
    }).catch(() => {
      const cfg = loadRingtoneConfig();
      playPresetBurst(cfg.preset === 'custom' ? 'classic' : cfg.preset);
    });
    return;
  }
  if (!ringtoneIncoming) {
    playRingbackBurst();
    return;
  }
  const cfg = loadRingtoneConfig();
  playPresetBurst(cfg.preset === 'custom' ? 'classic' : cfg.preset);
}

export function startRingtone(incoming: boolean) {
  stopRingtone();
  ringtoneActive = true;
  ringtoneIncoming = incoming;
  setRingtoneBlocked(false);

  if (!incoming) {
    playRingbackBurst();
    ringtoneTimer = window.setInterval(() => {
      if (!ringtoneActive) return;
      playRingbackBurst();
    }, 2600);
    return;
  }

  const cfg = loadRingtoneConfig();
  pulseVibrate();
  vibrateTimer = window.setInterval(() => {
    if (ringtoneActive) pulseVibrate();
  }, 1900);

  if (cfg.preset === 'custom' && cfg.customDataUrl) {
    try {
      const el = new Audio(cfg.customDataUrl);
      el.loop = true;
      el.volume = 0.9;
      customAudioEl = el;
      void el.play().then(() => {
        setRingtoneBlocked(false);
      }).catch((err: unknown) => {
        if (!ringtoneActive) return;
        const isNotAllowed =
          err instanceof DOMException && err.name === 'NotAllowedError';
        if (isNotAllowed) {
          // Keep customAudioEl so user gesture retries the exact custom ringtone!
          setRingtoneBlocked(true);
          return;
        }
        // Decode error: fall back to built-in synth preset
        customAudioEl = null;
        playPresetBurst('classic');
        ringtoneTimer = window.setInterval(() => {
          if (ringtoneActive) playPresetBurst('classic');
        }, 1900);
      });
      return;
    } catch {
      // Fallback below
    }
  }

  const chosen = cfg.preset === 'custom' ? 'classic' : cfg.preset;
  const intervalMs = chosen === 'arcade' ? 1400 : chosen === 'alarm' ? 1500 : 1950;
  playPresetBurst(chosen);
  ringtoneTimer = window.setInterval(() => {
    if (!ringtoneActive) return;
    playPresetBurst(chosen);
  }, intervalMs);
}

export function stopRingtone() {
  ringtoneActive = false;
  setRingtoneBlocked(false);
  if (ringtoneTimer !== null) {
    window.clearInterval(ringtoneTimer);
    ringtoneTimer = null;
  }
  if (vibrateTimer !== null) {
    window.clearInterval(vibrateTimer);
    vibrateTimer = null;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {
    // Ignore
  }
  if (customAudioEl) {
    try {
      customAudioEl.pause();
      customAudioEl.currentTime = 0;
    } catch {
      // Ignore
    }
    customAudioEl = null;
  }
}

export function playCallEndTone() {
  withRunningCtx((ctx) => {
    const now = ctx.currentTime;
    [420, 310].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.18, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.18);
    });
  });
}
