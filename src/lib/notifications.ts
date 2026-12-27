import type { NotificationKind } from '../types/app';
import { formatStyledAnnouncement, loadBotPrefs } from './botPersona';

export type BrowserNotificationState = NotificationPermission | 'unsupported';

const NOTIFICATION_ICON = '/assets/icons/icon-192.png';

export function getNotificationPermission(): BrowserNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<BrowserNotificationState> {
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

export function showBrowserNotification({
  kind = 'bot',
  title,
  body,
  tag,
  requireInteraction = false,
  skipStyleWrap = false,
  onClick,
}: DesktopNotificationOptions): Notification | null {
  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  if (Notification.permission !== 'granted') return null;

  const styled = skipStyleWrap
    ? { title, body, vibrate: loadBotPrefs().style === 'evil' ? [220, 70, 220] : [120, 60, 120] }
    : formatStyledAnnouncement(kind, title, body, loadBotPrefs());

  // Prefer Service Worker showNotification so installed PWAs and background mobile tabs display real OS alerts
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker.getRegistration().then((reg) => {
      if (reg && typeof reg.showNotification === 'function') {
        const swOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
          body: styled.body,
          tag,
          icon: NOTIFICATION_ICON,
          badge: NOTIFICATION_ICON,
          requireInteraction,
          renotify: Boolean(tag),
          vibrate: styled.vibrate,
        };
        void reg.showNotification(styled.title, swOptions).catch(() => {});
      } else {
        try {
          const fallback = new Notification(styled.title, {
            body: styled.body,
            tag,
            icon: NOTIFICATION_ICON,
            requireInteraction,
          });
          fallback.onclick = () => {
            try {
              window.focus();
            } catch {
              // Restricted inside iframe
            }
            onClick?.();
            fallback.close();
          };
        } catch {
          // Ignore notification errors
        }
      }
    });
    return null;
  }

  try {
    const notification = new Notification(styled.title, {
      body: styled.body,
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

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
