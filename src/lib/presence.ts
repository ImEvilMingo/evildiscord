import type { UserProfile, UserStatus } from '../types/app';

export const APP_OWNER_EMAIL = 'iamevilslingmingo@gmail.com';
export const APP_OWNER_USERNAME = 'iamevilslingmingo';

/**
 * Returns true only when the signed-in Firebase Auth user is the verified owner account.
 * Security rules enforce the exact same verified email check server-side.
 */
export function isVerifiedOwnerEmail(email: string | null | undefined, emailVerified?: boolean): boolean {
  if (!email || !emailVerified) return false;
  return email.trim().toLowerCase() === APP_OWNER_EMAIL;
}

/**
 * Identifies whether a public profile belongs to the app owner handle for badge display.
 */
export function isOwnerProfile(profile: Pick<UserProfile, 'usernameLower'> | null | undefined): boolean {
  if (!profile) return false;
  return profile.usernameLower === APP_OWNER_USERNAME;
}

// Consider a user actively online if their heartbeat was updated within the last 95 seconds
export const PRESENCE_STALE_MS = 95_000;

export function isUserEffectivelyOnline(
  profile: Pick<UserProfile, 'status' | 'isOnline' | 'lastSeenAt'> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!profile) return false;
  if (profile.status === 'invisible') return false;
  if (profile.isOnline === false) return false;
  const seenMs =
    profile.lastSeenAt && typeof profile.lastSeenAt.toMillis === 'function'
      ? profile.lastSeenAt.toMillis()
      : 0;
  if (!seenMs) return false;
  return nowMs - seenMs < PRESENCE_STALE_MS;
}

export function getEffectiveStatus(
  profile: Pick<UserProfile, 'status' | 'isOnline' | 'lastSeenAt'> | null | undefined,
  nowMs = Date.now()
): UserStatus {
  if (!isUserEffectivelyOnline(profile, nowMs)) return 'invisible';
  return profile!.status;
}

export function formatLastSeen(
  profile: Pick<UserProfile, 'status' | 'isOnline' | 'lastSeenAt'> | null | undefined,
  nowMs = Date.now()
): string {
  if (!profile) return 'Offline';
  if (isUserEffectivelyOnline(profile, nowMs)) {
    if (profile.status === 'idle') return 'Idle';
    if (profile.status === 'dnd') return 'Do Not Disturb';
    return 'Online';
  }
  const seenMs =
    profile.lastSeenAt && typeof profile.lastSeenAt.toMillis === 'function'
      ? profile.lastSeenAt.toMillis()
      : 0;
  if (!seenMs) return 'Offline';
  const diffSec = Math.max(0, Math.floor((nowMs - seenMs) / 1000));
  if (diffSec < 60) return 'Offline';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Last seen ${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `Last seen ${diffDay}d ago`;
}
