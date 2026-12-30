export const APK_AUTH_WEB_URL = 'https://evil-discord.ai.studio/?apkAuth=1';
const STORAGE_KEY = 'evil_apk_google_oauth';
const PREFIX = 'EVIL1.';

export interface ApkGoogleOAuthTokens {
  idToken?: string;
  accessToken?: string;
  savedAt: number;
}

interface EvilAndroidBridge {
  openInBrowser?: (url: string) => void;
  consumePendingAuthUrl?: () => string;
}

function getBridge(): EvilAndroidBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { EvilAndroidBridge?: EvilAndroidBridge };
  return w.EvilAndroidBridge || null;
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function saveGoogleOAuthToken(tokens: { idToken?: string | null; accessToken?: string | null }): string | null {
  const idToken = tokens.idToken?.trim() || undefined;
  const accessToken = tokens.accessToken?.trim() || undefined;
  if (!idToken && !accessToken) return null;

  const payload: ApkGoogleOAuthTokens = { idToken, accessToken, savedAt: Date.now() };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // sessionStorage unavailable
  }
  return encodeApkAuthToken(payload);
}

export function loadSavedGoogleOAuthToken(): ApkGoogleOAuthTokens | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ApkGoogleOAuthTokens;
    // Google OAuth ID/access tokens expire in ~1 hour; treat >50m as stale
    if (!parsed.savedAt || Date.now() - parsed.savedAt > 50 * 60 * 1000) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    if (!parsed.idToken && !parsed.accessToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedGoogleOAuthToken(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function encodeApkAuthToken(tokens: { idToken?: string; accessToken?: string }): string {
  const slim: { i?: string; a?: string } = {};
  if (tokens.idToken) slim.i = tokens.idToken;
  if (tokens.accessToken) slim.a = tokens.accessToken;
  return PREFIX + toBase64Url(JSON.stringify(slim));
}

export function parseApkAuthToken(raw: string): { idToken?: string; accessToken?: string } | null {
  let trimmed = raw.trim();
  if (!trimmed) return null;

  // Accept full evildiscord://auth#t=... deep link pasted directly
  if (trimmed.startsWith('evildiscord://')) {
    const hashIdx = trimmed.indexOf('#');
    if (hashIdx >= 0) {
      const params = new URLSearchParams(trimmed.slice(hashIdx + 1));
      const extracted = params.get('t');
      if (extracted) trimmed = extracted.trim();
    }
  }

  if (trimmed.startsWith(PREFIX)) {
    try {
      const parsed = JSON.parse(fromBase64Url(trimmed.slice(PREFIX.length))) as {
        i?: unknown;
        a?: unknown;
      };
      const idToken = typeof parsed.i === 'string' && parsed.i.trim() ? parsed.i.trim() : undefined;
      const accessToken = typeof parsed.a === 'string' && parsed.a.trim() ? parsed.a.trim() : undefined;
      if (!idToken && !accessToken) return null;
      return { idToken, accessToken };
    } catch {
      return null;
    }
  }

  // Also allow pasting a raw Google ID token JWT (three dot-separated parts)
  if (/^[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+$/.test(trimmed)) {
    return { idToken: trimmed };
  }

  return null;
}

export function buildApkDeepLink(encodedToken: string): string {
  return `evildiscord://auth#t=${encodeURIComponent(encodedToken)}`;
}

export function isApkAuthMode(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('apkAuth') === '1';
}

export function openBrowserForApkLogin(): boolean {
  const bridge = getBridge();
  if (bridge && typeof bridge.openInBrowser === 'function') {
    bridge.openInBrowser(APK_AUTH_WEB_URL);
    return true;
  }
  return false;
}

export function consumeNativePendingAuthUrl(): string | null {
  const bridge = getBridge();
  if (bridge && typeof bridge.consumePendingAuthUrl === 'function') {
    const val = bridge.consumePendingAuthUrl();
    return val ? val : null;
  }
  return null;
}
