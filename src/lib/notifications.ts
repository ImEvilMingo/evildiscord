import markImg from '@/src/assets/images/evil_discord_mark_1798162873871.jpg';

export type BrowserNotificationState = NotificationPermission | 'unsupported';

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
  title: string;
  body: string;
  tag?: string;
  requireInteraction?: boolean;
  onClick?: () => void;
}

export function showBrowserNotification({
  title,
  body,
  tag,
  requireInteraction = false,
  onClick,
}: DesktopNotificationOptions): Notification | null {
  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  if (Notification.permission !== 'granted') return null;

  try {
    const notification = new Notification(title, {
      body,
      tag,
      icon: markImg,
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
