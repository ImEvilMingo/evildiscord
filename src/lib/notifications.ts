import type { NotificationKind } from '../types/app';
import { formatStyledAnnouncement, loadBotPrefs } from './botPersona';

export type BrowserNotificationState = NotificationPermission | 'unsupported';

const NOTIFICATION_ICON = '/assets/icons/icon-192.png';

interface EvilAndroidNotifBridge {
  showNativeNotification?: (title: string, body: string, tag: string, isCall: boolean) => void;
  getNotificationStatus?: () => string;
  requestNotificationPermission?: () => void;
}

function getNativeNotifBridge(): EvilAndroidNotifBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { EvilAndroidBridge?: EvilAndroidNotifBridge };
  return w.EvilAndroidBridge || null;
}

export function getNotificationPermission(): BrowserNotificationState {
  const bridge = getNativeNotifBridge();
  if (bridge && typeof bridge.getNotificationStatus === 'function') {
    const status = bridge.getNotificationStatus();
    if (status === 'granted' || status === 'denied') return status;
    return 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<BrowserNotificationState> {
  const bridge = getNativeNotifBridge();
  if (bridge && typeof bridge.requestNotificationPermission === 'function') {
    bridge.requestNotificationPermission();
    // Android's runtime permission prompt completes asynchronously
    await new Promise((r) => window.setTimeout(r, 1200));
    if (typeof bridge.getNotificationStatus === 'function') {
      const status = bridge.getNotificationStatus();
      if (status === 'granted' || status === 'denied') return status;
    }
    return 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

interface DesktopNotificationOptions {
  kind?: NotificationKind;
  title: string;
  body: string;
  tag?: string;
  requireInteraction?: boolean;
  skipStyleWrap?: boolean;
  onClick?: () => void;
}

function triggerLegacyNotification(
  title: string,
  body: string,
  tag: string | undefined,
  requireInteraction: boolean,
  onClick?: () => void
): Notification | null {
  try {
    const notification = new Notification(title, {
      body,
      tag,
      icon: NOTIFICATION_ICON,
      requireInteraction,
    });
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Focus may be restricted inside an iframe
      }
      onClick?.();
      notification.close();
    };
    return notification;
  } catch {
    return null;
  }
}

export function showBrowserNotification({
  kind = 'bot',
  title,
  body,
  tag,
  requireInteraction = false,
  skipStyleWrap = false,
  onClick,
}: DesktopNotificationOptions): Notification | null {
  const styled = skipStyleWrap
    ? { title, body, vibrate: loadBotPrefs().style === 'evil' ? [220, 70, 220] : [120, 60, 120] }
    : formatStyledAnnouncement(kind, title, body, loadBotPrefs());

  // Inside the Android APK, post a real native OS heads-up notification
  const bridge = getNativeNotifBridge();
  if (bridge && typeof bridge.showNativeNotification === 'function') {
    try {
      bridge.showNativeNotification(
        styled.title,
        styled.body,
        tag || kind,
        kind === 'call'
      );
      return null;
    } catch {
      // Fall through to web notifications if bridge fails
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  if (Notification.permission !== 'granted') return null;

  // Prefer Service Worker showNotification so installed PWAs and background mobile tabs display real OS alerts
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg && typeof reg.showNotification === 'function') {
          const swOptions: NotificationOptions & {
            vibrate?: number[];
            renotify?: boolean;
            silent?: boolean;
          } = {
            body: styled.body,
            tag,
            icon: NOTIFICATION_ICON,
            badge: NOTIFICATION_ICON,
            requireInteraction,
            renotify: Boolean(tag),
            silent: false,
            vibrate: styled.vibrate,
          };
          return reg.showNotification(styled.title, swOptions).catch(() => {
            triggerLegacyNotification(styled.title, styled.body, tag, requireInteraction, onClick);
          });
        }
        triggerLegacyNotification(styled.title, styled.body, tag, requireInteraction, onClick);
        return undefined;
      })
      .catch(() => {
        triggerLegacyNotification(styled.title, styled.body, tag, requireInteraction, onClick);
      });
    return null;
  }

  return triggerLegacyNotification(styled.title, styled.body, tag, requireInteraction, onClick);
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
