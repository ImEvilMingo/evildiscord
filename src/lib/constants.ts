import type { ServerIconKey, UserStatus } from '../types/app';

export const BRAND_IMAGES = {
  mark: '/assets/aistudio/253_Sem_T_tulo_20261227003414_8af8130a.png',
  signinBackdrop: '/src/assets/images/evil_signin_backdrop_1798162872961.jpg',
  syndicate: '/src/assets/images/server_syndicate_1798162874054.jpg',
  vault: '/src/assets/images/server_vault_1798162873814.jpg',
  arcade: '/src/assets/images/server_arcade_1798162874463.jpg',
} as const;

export const SERVER_ICON_OPTIONS: { key: ServerIconKey; label: string; src?: string }[] = [
  { key: 'syndicate', label: 'Crown', src: BRAND_IMAGES.syndicate },
  { key: 'vault', label: 'Vault', src: BRAND_IMAGES.vault },
  { key: 'arcade', label: 'Arcade', src: BRAND_IMAGES.arcade },
  { key: 'monogram', label: 'Initials' },
];

export const AVATAR_COLORS = [
  '#dc2626',
  '#b91c1c',
  '#ea580c',
  '#d97706',
  '#9333ea',
  '#7c3aed',
  '#2563eb',
  '#0d9488',
  '#475569',
];

export const BANNER_COLORS = [
  '#7f1d1d',
  '#dc2626',
  '#9a3412',
  '#3b0764',
  '#1e1b4b',
  '#0f172a',
  '#134e4a',
  '#1c1917',
  '#27272a',
];

export const PRESET_AVATARS: { key: string; label: string; src: string }[] = [
  { key: 'evil_mark', label: 'Demon', src: BRAND_IMAGES.mark },
  { key: 'crown', label: 'Crown', src: BRAND_IMAGES.syndicate },
  { key: 'vault', label: 'Vault', src: BRAND_IMAGES.vault },
  { key: 'arcade', label: 'Arcade', src: BRAND_IMAGES.arcade },
];

export const QUICK_EMOJIS = ['🔥', '💀', '😈', '👍', '❤️', '😂', '👀', '⚡'];

export const STATUS_META: Record<UserStatus, { label: string; dotColor: string }> = {
  online: { label: 'Online', dotColor: '#22c55e' },
  idle: { label: 'Idle', dotColor: '#f59e0b' },
  dnd: { label: 'Do Not Disturb', dotColor: '#ef4444' },
  invisible: { label: 'Invisible', dotColor: '#6b7280' },
};

export function getServerIconSrc(key: ServerIconKey): string | null {
  if (key === 'syndicate') return BRAND_IMAGES.syndicate;
  if (key === 'vault') return BRAND_IMAGES.vault;
  if (key === 'arcade') return BRAND_IMAGES.arcade;
  return null;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
