import { Bell, BellOff, BellRing, MessageSquare, PhoneIncoming, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import type { BrowserNotificationState } from '../lib/notifications';
import type { AppNotification } from '../types/app';

function formatRelative(ms: number): string {
  const diff = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diff < 60) return 'now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

function notifIcon(kind: AppNotification['kind']) {
  if (kind === 'friend') return <UserPlus className="h-4 w-4 text-emerald-400" />;
  if (kind === 'call') return <PhoneIncoming className="h-4 w-4 text-amber-400" />;
  return <MessageSquare className="h-4 w-4 text-[#ff7373]" />;
}

interface NotificationBellProps {
  notifications: AppNotification[];
  permission: BrowserNotificationState;
  onRequestPermission: () => void;
  onSelectNotification: (n: AppNotification) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export function NotificationBell({
  notifications,
  permission,
  onRequestPermission,
  onSelectNotification,
  onMarkAllRead,
  onClearAll,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next && unreadCount > 0) onMarkAllRead();
        }}
        title="Notifications"
        className={`relative flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
          open
            ? 'bg-white/15 text-white'
            : 'text-[#b9b0bc] hover:bg-white/10 hover:text-white'
        }`}
      >
        {permission === 'denied' ? (
          <BellOff className="h-4 w-4 text-[#8a7f8e]" />
        ) : unreadCount > 0 ? (
          <BellRing className="h-4 w-4 text-[#ff7373]" />
        ) : (
          <Bell className="h-4 w-4" />
        )}
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#dc2626] px-1 text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-40 w-[330px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-white/10 bg-[#141116] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2.5">
              <span className="text-xs font-bold tracking-wider text-white">
                NOTIFICATIONS
              </span>
              <div className="flex items-center gap-2">
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="text-[11px] font-medium text-[#8a7f8e] hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="text-[#8a7f8e] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {permission === 'default' && (
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-red-950/25 px-3.5 py-2.5">
                <span className="text-xs text-[#e6dfe9]">
                  Enable desktop alerts for DMs, calls & requests.
                </span>
                <button
                  type="button"
                  onClick={onRequestPermission}
                  className="shrink-0 rounded-md bg-[#dc2626] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#ef4444] cursor-pointer"
                >
                  Enable
                </button>
              </div>
            )}

            {permission === 'denied' && (
              <div className="border-b border-white/[0.06] bg-white/[0.03] px-3.5 py-2 text-[11px] text-[#a79da9]">
                Browser alerts are blocked. Allow notifications in your browser site settings.
              </div>
            )}

            <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.05]">
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#8a7f8e]">
                  You are all caught up.
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      onSelectNotification(n);
                      setOpen(false);
                    }}
                    className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left hover:bg-white/[0.05] transition-colors cursor-pointer"
                  >
                    <div className="mt-0.5 shrink-0">{notifIcon(n.kind)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-white">
                          {n.title}
                        </span>
                        <span className="shrink-0 text-[10px] text-[#8a7f8e] tabular-nums">
                          {formatRelative(n.createdAtMs)}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#b9b0bc]">{n.body}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

interface NotificationBannerStackProps {
  banners: AppNotification[];
  onSelect: (n: AppNotification) => void;
  onDismiss: (id: string) => void;
}

export function NotificationBannerStack({
  banners,
  onSelect,
  onDismiss,
}: NotificationBannerStackProps) {
  if (banners.length === 0) return null;
  return (
    <div className="fixed bottom-16 right-4 z-40 flex w-[310px] max-w-[calc(100%-2rem)] flex-col gap-2">
      {banners.map((n) => (
        <div
          key={n.id}
          className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-[#161218]/95 p-3 shadow-2xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => {
              onSelect(n);
              onDismiss(n.id);
            }}
            className="flex min-w-0 flex-1 items-start gap-2.5 text-left cursor-pointer"
          >
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.06]">
              {notifIcon(n.kind)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold text-white">{n.title}</div>
              <div className="mt-0.5 line-clamp-2 text-xs text-[#b9b0bc]">{n.body}</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onDismiss(n.id)}
            aria-label="Dismiss notification"
            className="shrink-0 rounded p-0.5 text-[#8a7f8e] hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
