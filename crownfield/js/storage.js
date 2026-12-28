// Tiny persistence layer: localStorage when available, in-memory otherwise
// (private browsing / sandboxed frames can throw on access).
const PREFIX = 'crownfield.';
const memory = new Map();
let ls = null;
try {
  const t = globalThis.localStorage;
  t.setItem(PREFIX + 't', '1'); t.removeItem(PREFIX + 't');
  ls = t;
} catch { ls = null; }

export const store = {
  get(key, fallback) {
    try {
      const raw = ls ? ls.getItem(PREFIX + key) : memory.get(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch { return fallback; }
  },
  set(key, value) {
    const raw = JSON.stringify(value);
    try { if (ls) ls.setItem(PREFIX + key, raw); else memory.set(key, raw); } catch { memory.set(key, raw); }
  },
  remove(key) { try { if (ls) ls.removeItem(PREFIX + key); } catch { /* ignore */ } memory.delete(key); },
  persistent: !!ls,
};

const DEFAULT_SETTINGS = {
  music: 0.55, sfx: 0.8, ambient: 0.5, muted: false,
  quality: 'auto', cameraMotion: true, landAffinity: true, landPowers: true, fastAnimations: false, difficulty: 'normal',
};
const DEFAULT_PROFILE = {
  name: 'Player', avatar: 'golden_knight',
  stats: { games: 0, wins: 0, losses: 0, streak: 0, bestStreak: 0, cardsPlayed: 0, damageDealt: 0 },
};

export const settings = { ...DEFAULT_SETTINGS, ...store.get('settings', {}) };
export const saveSettings = () => store.set('settings', settings);

const savedProfile = store.get('profile', {});
export const profile = { ...DEFAULT_PROFILE, ...savedProfile, stats: { ...DEFAULT_PROFILE.stats, ...(savedProfile.stats || {}) } };
export const saveProfile = () => store.set('profile', profile);

export function resetProgress() {
  Object.assign(profile, JSON.parse(JSON.stringify(DEFAULT_PROFILE)));
  saveProfile();
}
