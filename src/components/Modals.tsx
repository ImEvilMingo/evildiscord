import { Bell, Check, Copy, Crown, Hash, LogOut, MessageSquare, Music, Phone, Play, Square, Trash2, Upload, UserPlus, Volume2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  type BotGender,
  GENDER_META,
  loadBotPrefs,
  type NotificationStyle,
  saveBotPrefs,
  STYLE_META,
} from '../lib/botPersona';
import {
  AVATAR_COLORS,
  getInitials,
  SERVER_ICON_OPTIONS,
  STATUS_META,
} from '../lib/constants';
import { formatFriendlyError } from '../lib/firebase';
import { compressAvatarFile } from '../lib/imageUpload';
import type { BrowserNotificationState } from '../lib/notifications';
import { formatLastSeen, getEffectiveStatus, isOwnerProfile } from '../lib/presence';
import {
  clearCustomRingtone,
  loadRingtoneConfig,
  MAX_CUSTOM_RINGTONE_BYTES,
  previewRingtone,
  RINGTONE_PRESETS,
  type RingtonePreset,
  saveCustomRingtone,
  saveRingtonePreset,
  stopRingtone,
} from '../lib/sound';
import type {
  ChannelType,
  ServerDoc,
  ServerIconKey,
  UserProfile,
  UserStatus,
} from '../types/app';
import { Avatar } from './Avatar';

function ModalFrame({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#181519] p-4 sm:p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-white truncate">{title}</h2>
            {subtitle && <p className="mt-1 text-xs text-[#b9b0bc] break-words">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-md p-1 text-[#8a7f8e] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 sm:mt-5">{children}</div>
      </div>
    </div>
  );
}

export function CreateServerModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    description: string;
    iconKey: ServerIconKey;
    accentColor: string;
    seedWelcomeLinks: boolean;
  }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [iconKey, setIconKey] = useState<ServerIconKey>('syndicate');
  const [accentColor, setAccentColor] = useState('#dc2626');
  const [seedWelcome, setSeedWelcome] = useState(true);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSubmit({ name, description, iconKey, accentColor, seedWelcomeLinks: seedWelcome });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame
      title="Create a Server"
      subtitle="Build a community with text channels, voice rooms, and shareable invite links."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
            Server Icon
          </label>
          <div className="grid grid-cols-4 gap-2">
            {SERVER_ICON_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setIconKey(opt.key)}
                className={`flex flex-col items-center gap-1.5 rounded-lg border p-2 transition-colors cursor-pointer ${
                  iconKey === opt.key
                    ? 'border-[#dc2626] bg-red-600/15'
                    : 'border-white/10 bg-[#141116] hover:border-white/25'
                }`}
              >
                {opt.src ? (
                  <img
                    src={opt.src}
                    alt={opt.label}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-lg object-cover"
                  />
                ) : (
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-lg font-display text-sm font-bold text-white"
                    style={{ backgroundColor: accentColor }}
                  >
                    {getInitials(name || 'EV')}
                  </div>
                )}
                <span className="text-[11px] text-[#e6dfe9]">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
            Server Name
          </label>
          <input
            type="text"
            required
            maxLength={50}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="The Obsidian Lounge"
            className="w-full rounded-lg border border-white/10 bg-[#141116] px-3.5 py-2.5 text-sm text-white placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
            Description (optional)
          </label>
          <input
            type="text"
            maxLength={200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Late-night chats, links, and gaming."
            className="w-full rounded-lg border border-white/10 bg-[#141116] px-3.5 py-2.5 text-sm text-white placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-[#b9b0bc] cursor-pointer">
          <input
            type="checkbox"
            checked={seedWelcome}
            onChange={(e) => setSeedWelcome(e.target.checked)}
            className="accent-[#dc2626]"
          />
          Include starter messages with working clickable links
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm text-[#b9b0bc] hover:bg-white/10 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="rounded-lg bg-[#dc2626] px-5 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Creating...' : 'Create Server'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function JoinServerModal({
  initialCode = '',
  onClose,
  onJoin,
}: {
  initialCode?: string;
  onClose: () => void;
  onJoin: (code: string) => Promise<void>;
}) {
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      await onJoin(code);
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not join server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame
      title="Join a Server"
      subtitle="Enter an invite code like SYND-4A2B or paste an invite link."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          type="text"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="SYND-4A2B or invite:SYND-4A2B"
          className="w-full rounded-lg border border-white/10 bg-[#141116] px-3.5 py-2.5 text-sm text-white font-mono-code placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
        />
        {err && <p className="text-xs text-red-400">{err}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm text-[#b9b0bc] hover:bg-white/10 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !code.trim()}
            className="rounded-lg bg-[#dc2626] px-5 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Joining...' : 'Join Server'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function CreateChannelModal({
  defaultType,
  onClose,
  onSubmit,
}: {
  defaultType: ChannelType;
  onClose: () => void;
  onSubmit: (data: { name: string; type: ChannelType; topic: string }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<ChannelType>(defaultType);
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSubmit({ name, type, topic });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Create Channel" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {(['text', 'voice'] as ChannelType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                type === t
                  ? 'border-[#dc2626] bg-red-600/15 text-white'
                  : 'border-white/10 bg-[#141116] text-[#b9b0bc] hover:text-white'
              }`}
            >
              {t === 'text' ? <Hash className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {t === 'text' ? 'Text' : 'Voice'}
            </button>
          ))}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
            Channel Name
          </label>
          <input
            type="text"
            required
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={type === 'text' ? 'new-channel' : 'chill-voice'}
            className="w-full rounded-lg border border-white/10 bg-[#141116] px-3.5 py-2.5 text-sm text-white placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
          />
        </div>

        {type === 'text' && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
              Topic (optional)
            </label>
            <input
              type="text"
              maxLength={160}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="What is this channel about?"
              className="w-full rounded-lg border border-white/10 bg-[#141116] px-3.5 py-2.5 text-sm text-white placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
            />
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-sm text-[#b9b0bc] hover:bg-white/10 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="rounded-lg bg-[#dc2626] px-5 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Creating...' : 'Create Channel'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function InviteModal({
  server,
  onClose,
  onToast,
}: {
  server: ServerDoc;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const clickableToken = `invite:${server.inviteCode}`;

  const copy = async (text: string, kind: 'code' | 'link') => {
    await navigator.clipboard.writeText(text);
    setCopied(kind);
    onToast(kind === 'code' ? `Copied ${server.inviteCode}` : 'Copied clickable invite token');
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <ModalFrame
      title={`Invite friends to ${server.name}`}
      subtitle="Friends can join using the code below, or paste the clickable invite token into any DM or channel."
      onClose={onClose}
    >
      <div className="space-y-4">
        <div>
          <div className="mb-1 text-xs font-semibold text-[#b9b0bc]">Invite Code</div>
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#141116] p-1.5 pl-3.5">
            <span className="flex-1 font-mono-code text-base font-semibold text-white">
              {server.inviteCode}
            </span>
            <button
              type="button"
              onClick={() => void copy(server.inviteCode, 'code')}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#dc2626] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#ef4444] cursor-pointer"
            >
              {copied === 'code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === 'code' ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        <div>
          <div className="mb-1 text-xs font-semibold text-[#b9b0bc]">
            In-Chat Clickable Invite Token
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#141116] p-1.5 pl-3.5">
            <span className="flex-1 truncate font-mono-code text-xs text-[#ff8787]">
              {clickableToken}
            </span>
            <button
              type="button"
              onClick={() => void copy(clickableToken, 'link')}
              className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
            >
              {copied === 'link' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              Copy
            </button>
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}

export function ServerSettingsModal({
  server,
  onClose,
  onSave,
}: {
  server: ServerDoc;
  onClose: () => void;
  onSave: (data: {
    name: string;
    description: string;
    iconKey: ServerIconKey;
    accentColor: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState(server.name);
  const [description, setDescription] = useState(server.description);
  const [iconKey, setIconKey] = useState<ServerIconKey>(server.iconKey);
  const [accentColor, setAccentColor] = useState(server.accentColor);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSave({ name, description, iconKey, accentColor });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame title="Server Settings" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-4 gap-2">
          {SERVER_ICON_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setIconKey(opt.key)}
              className={`flex flex-col items-center gap-1.5 rounded-lg border p-2 cursor-pointer ${
                iconKey === opt.key ? 'border-[#dc2626] bg-red-600/15' : 'border-white/10 bg-[#141116]'
              }`}
            >
              {opt.src ? (
                <img src={opt.src} alt={opt.label} referrerPolicy="no-referrer" className="h-9 w-9 rounded-lg object-cover" />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold text-white" style={{ backgroundColor: accentColor }}>
                  {getInitials(name || 'EV')}
                </div>
              )}
              <span className="text-[11px] text-[#e6dfe9]">{opt.label}</span>
            </button>
          ))}
        </div>

        <input
          type="text"
          maxLength={50}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Server name"
          className="w-full rounded-lg border border-white/10 bg-[#141116] px-3.5 py-2.5 text-sm text-white focus:border-red-500/60 focus:outline-none"
        />
        <input
          type="text"
          maxLength={200}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description"
          className="w-full rounded-lg border border-white/10 bg-[#141116] px-3.5 py-2.5 text-sm text-white focus:border-red-500/60 focus:outline-none"
        />
        <div className="flex items-center gap-2">
          {AVATAR_COLORS.slice(0, 6).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setAccentColor(c)}
              className={`h-6 w-6 rounded-full cursor-pointer ${
                accentColor === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#181519]' : ''
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-[#b9b0bc] hover:bg-white/10 cursor-pointer">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-lg bg-[#dc2626] px-5 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] cursor-pointer">
            {busy ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function UserSettingsModal({
  profile,
  soundsEnabled,
  notificationPermission,
  onRequestNotifications,
  onTestNotification,
  onToggleSounds,
  onSave,
  onSignOut,
  onClose,
}: {
  profile: UserProfile;
  soundsEnabled: boolean;
  notificationPermission: BrowserNotificationState;
  onRequestNotifications: () => Promise<void>;
  onTestNotification: () => void;
  onToggleSounds: () => void;
  onSave: (data: {
    displayName: string;
    username: string;
    bio: string;
    avatarColor: string;
    photoURL?: string;
    status: UserStatus;
    customStatus: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [avatarColor, setAvatarColor] = useState(profile.avatarColor);
  const [photoURL, setPhotoURL] = useState(profile.photoURL);
  const [uploadingPfp, setUploadingPfp] = useState(false);
  const pfpInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<UserStatus>(profile.status);
  const [customStatus, setCustomStatus] = useState(profile.customStatus);
  const [busy, setBusy] = useState(false);

  // Ringtone state
  const [ringCfg, setRingCfg] = useState(() => loadRingtoneConfig());
  const [ringError, setRingError] = useState<string | null>(null);
  const [previewingRing, setPreviewingRing] = useState(false);
  const ringInputRef = useRef<HTMLInputElement | null>(null);
  const [botPrefs, setBotPrefs] = useState(() => loadBotPrefs());

  const handleClose = () => {
    stopRingtone();
    onClose();
  };

  const handlePickPreset = (preset: RingtonePreset) => {
    saveRingtonePreset(preset);
    setRingCfg((prev) => ({ ...prev, preset }));
    setRingError(null);
    previewRingtone({ preset, customDataUrl: ringCfg.customDataUrl });
    setPreviewingRing(true);
    window.setTimeout(() => setPreviewingRing(false), 1800);
  };

  const handleUploadRingtone = (file: File | undefined | null) => {
    if (!file) return;
    setRingError(null);
    if (!file.type.startsWith('audio/')) {
      setRingError('Please select an audio file (MP3, WAV, OGG, M4A, or WebM).');
      return;
    }
    if (file.size > MAX_CUSTOM_RINGTONE_BYTES) {
      setRingError('Audio file is too large. Please keep ringtones under 2.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setRingError('Could not read audio file.');
        return;
      }
      try {
        saveCustomRingtone(file.name, dataUrl);
        setRingCfg({ preset: 'custom', customName: file.name, customDataUrl: dataUrl });
        previewRingtone({ preset: 'custom', customDataUrl: dataUrl });
        setPreviewingRing(true);
      } catch (err) {
        setRingError(err instanceof Error ? err.message : 'Could not save ringtone.');
      }
    };
    reader.onerror = () => setRingError('Failed to read audio file.');
    reader.readAsDataURL(file);
    if (ringInputRef.current) ringInputRef.current.value = '';
  };

  const handlePfpFile = async (file: File | undefined | null) => {
    if (!file) return;
    setUploadingPfp(true);
    try {
      const dataUrl = await compressAvatarFile(file);
      setPhotoURL(dataUrl);
    } catch (err) {
      setRingError(err instanceof Error ? err.message : 'Could not load photo.');
    } finally {
      setUploadingPfp(false);
      if (pfpInputRef.current) pfpInputRef.current.value = '';
    }
  };

  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setBusy(true);
    try {
      await onSave({ displayName, username, bio, avatarColor, photoURL, status, customStatus });
      handleClose();
    } catch (err) {
      setSaveError(formatFriendlyError(err, 'Could not save profile settings.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalFrame
      title="User Settings"
      subtitle={`Friend Code: ${profile.friendCode}`}
      onClose={handleClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[75dvh] overflow-y-auto pr-1">
        {saveError && (
          <div className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            {saveError}
          </div>
        )}
        <div className="flex items-center gap-3">
          <Avatar
            name={displayName || profile.displayName}
            color={avatarColor}
            photoURL={photoURL}
            size="lg"
            status={status}
            showStatus
          />
          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <input
                ref={pfpInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handlePfpFile(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploadingPfp}
                onClick={() => pfpInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadingPfp ? 'Loading...' : 'Upload Photo'}
              </button>
              {photoURL && (
                <button
                  type="button"
                  onClick={() => setPhotoURL('')}
                  className="text-[11px] text-[#8a7f8e] hover:text-white cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAvatarColor(c)}
                  className={`h-5 w-5 rounded-full cursor-pointer ${
                    avatarColor === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#181519]' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#b9b0bc]">Display Name</label>
            <input
              type="text"
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#141116] px-3 py-2 text-sm text-white focus:border-red-500/60 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#b9b0bc]">Username</label>
            <input
              type="text"
              maxLength={32}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#141116] px-3 py-2 text-sm text-white focus:border-red-500/60 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#b9b0bc]">Status</label>
          <div className="grid grid-cols-2 gap-2">
            {(['online', 'idle', 'dnd', 'invisible'] as UserStatus[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                  status === s
                    ? 'border-[#dc2626] bg-red-600/15 text-white'
                    : 'border-white/10 bg-[#141116] text-[#b9b0bc]'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: STATUS_META[s].dotColor }} />
                {STATUS_META[s].label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#b9b0bc]">Custom Status</label>
          <input
            type="text"
            maxLength={80}
            value={customStatus}
            onChange={(e) => setCustomStatus(e.target.value)}
            placeholder="Playing something evil..."
            className="w-full rounded-lg border border-white/10 bg-[#141116] px-3 py-2 text-sm text-white focus:border-red-500/60 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#b9b0bc]">About Me</label>
          <textarea
            rows={2}
            maxLength={240}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#141116] px-3 py-2 text-sm text-white focus:border-red-500/60 focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          <label className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#141116] px-3 py-2.5 text-xs text-[#e6dfe9] cursor-pointer">
            <span>Sound notifications & ringtone</span>
            <input
              type="checkbox"
              checked={soundsEnabled}
              onChange={onToggleSounds}
              className="accent-[#dc2626]"
            />
          </label>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#141116] px-3 py-2.5 text-xs text-[#e6dfe9]">
            <span className="inline-flex items-center gap-2">
              <Bell className="h-3.5 w-3.5 text-[#ff7373]" />
              <span>App &amp; background alerts</span>
            </span>
            {notificationPermission === 'granted' ? (
              <span className="font-semibold text-emerald-400">Enabled</span>
            ) : notificationPermission === 'denied' ? (
              <span className="font-medium text-amber-400">Blocked in browser</span>
            ) : notificationPermission === 'unsupported' ? (
              <span className="text-[#8a7f8e]">Not supported</span>
            ) : (
              <button
                type="button"
                onClick={() => void onRequestNotifications()}
                className="rounded-md bg-[#dc2626] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#ef4444] cursor-pointer"
              >
                Enable
              </button>
            )}
          </div>

          {/* Notification Announcement Style & Evil Discord Bot Gender */}
          <div className="space-y-2.5 rounded-lg border border-white/[0.07] bg-[#141116] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#e6dfe9]">
                <Bell className="h-3.5 w-3.5 text-[#ff7373]" />
                Announcement Style &amp; Bot Voice
              </span>
              <button
                type="button"
                onClick={onTestNotification}
                className="rounded bg-white/10 px-2 py-1 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                Test Alert
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(['normal', 'evil', 'kawaii', 'tsundere'] as NotificationStyle[]).map((s) => {
                const active = botPrefs.style === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setBotPrefs(saveBotPrefs({ style: s }))}
                    className={`rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                      active
                        ? STYLE_META[s].badgeClass
                        : 'border-white/10 bg-[#1a161e] text-[#b9b0bc] hover:text-white'
                    }`}
                  >
                    <div className="truncate text-[11px] font-semibold">{STYLE_META[s].label}</div>
                    <div className="truncate text-[9px] opacity-80">{STYLE_META[s].desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
              <span className="text-[11px] text-[#b9b0bc]">Evil Discord Bot Gender:</span>
              <div className="flex items-center gap-1">
                {(['neutral', 'female', 'male'] as BotGender[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setBotPrefs(saveBotPrefs({ gender: g }))}
                    className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      botPrefs.gender === g
                        ? 'bg-[#dc2626] text-white'
                        : 'bg-white/5 text-[#b9b0bc] hover:text-white'
                    }`}
                  >
                    {GENDER_META[g].label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[10px] leading-relaxed text-[#8a7f8e]">
              Works for foreground &amp; background tabs / installed PWA. Push alerts while the app is completely closed require a push server (FCM).
            </p>
          </div>

          {/* Call Ringtone Picker & Custom Upload */}
          <div className="space-y-2.5 rounded-lg border border-white/[0.07] bg-[#141116] p-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#e6dfe9]">
                <Music className="h-3.5 w-3.5 text-[#ff7373]" />
                Incoming Call Ringtone
              </span>
              <button
                type="button"
                onClick={() => {
                  if (previewingRing) {
                    stopRingtone();
                    setPreviewingRing(false);
                  } else {
                    previewRingtone({ preset: ringCfg.preset, customDataUrl: ringCfg.customDataUrl });
                    setPreviewingRing(true);
                  }
                }}
                className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-[11px] font-medium text-white hover:bg-white/20 cursor-pointer"
              >
                {previewingRing ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
                {previewingRing ? 'Stop' : 'Test'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {RINGTONE_PRESETS.map((p) => {
                const active = ringCfg.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePickPreset(p.id)}
                    className={`rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#dc2626] bg-red-600/15 text-white'
                        : 'border-white/10 bg-[#1a161e] text-[#b9b0bc] hover:text-white'
                    }`}
                  >
                    <div className="truncate text-[11px] font-semibold">{p.label}</div>
                    <div className="truncate text-[10px] text-[#8a7f8e]">{p.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
              <input
                ref={ringInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => handleUploadRingtone(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => ringInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Audio File
              </button>

              {ringCfg.customDataUrl && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => handlePickPreset('custom')}
                    className={`max-w-[140px] truncate rounded px-2 py-1 text-[11px] font-medium cursor-pointer ${
                      ringCfg.preset === 'custom'
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-white/5 text-[#b9b0bc] hover:text-white'
                    }`}
                    title={ringCfg.customName || 'Custom ringtone'}
                  >
                    {ringCfg.customName || 'Custom audio'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopRingtone();
                      clearCustomRingtone();
                      setRingCfg({ preset: 'classic', customName: '', customDataUrl: '' });
                    }}
                    title="Remove custom ringtone"
                    className="rounded p-1 text-[#8a7f8e] hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
            {ringError && <p className="text-[11px] text-red-400">{ringError}</p>}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-red-400 hover:bg-red-600/20 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-[#b9b0bc] hover:bg-white/10 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="rounded-lg bg-[#dc2626] px-5 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] cursor-pointer">
              {busy ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </form>
    </ModalFrame>
  );
}

export function ProfileCardModal({
  profile,
  isSelf,
  isAppOwner = false,
  relationship,
  onClose,
  onSendDm,
  onStartCall,
  onAddFriend,
  onOpenFullProfile,
}: {
  profile: UserProfile;
  isSelf: boolean;
  isAppOwner?: boolean;
  relationship: 'friend' | 'pending' | 'none';
  onClose: () => void;
  onSendDm: () => void;
  onStartCall?: () => void;
  onAddFriend: () => void;
  onOpenFullProfile: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-[#181519] shadow-2xl">
        <div
          className="relative h-20 w-full"
          style={{
            background: `linear-gradient(135deg, ${profile.bannerColor || '#7f1d1d'}, #100e11)`,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 rounded-full bg-black/40 p-1.5 text-white hover:bg-black/60 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pb-5">
          <div className="-mt-9 mb-3 inline-flex rounded-full border-4 border-[#181519]">
            <Avatar
              name={profile.displayName}
              color={profile.avatarColor}
              photoURL={profile.photoURL}
              size="xl"
              status={isSelf ? profile.status : getEffectiveStatus(profile)}
              showStatus
              borderColor="#181519"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold text-white">{profile.displayName}</h2>
            {isOwnerProfile(profile) && (
              <span className="inline-flex items-center gap-1 rounded bg-red-600/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300 border border-red-500/30">
                <Crown className="h-2.5 w-2.5" />
                Owner
              </span>
            )}
          </div>
          <div className="text-xs text-[#b9b0bc]">
            @{profile.username}
            {profile.pronouns ? ` · ${profile.pronouns}` : ''}
            {` · ${isSelf ? STATUS_META[profile.status].label : formatLastSeen(profile)}`}
          </div>
          {profile.customStatus && (
            <div className="mt-2 text-sm text-white">{profile.customStatus}</div>
          )}
          {profile.bio && (
            <div className="mt-3 rounded-lg border border-white/[0.07] bg-[#141116] p-3 text-sm text-[#d9d1dd]">
              {profile.bio}
            </div>
          )}

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullProfile();
              }}
              className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                !isSelf && isAppOwner
                  ? 'border border-red-500/40 bg-[#dc2626]/20 text-[#ffb0b0] hover:bg-[#dc2626]/35 hover:text-white'
                  : 'border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12]'
              }`}
            >
              {!isSelf && isAppOwner && <Crown className="h-3.5 w-3.5" />}
              {isSelf
                ? 'Customize Full Profile & PFP'
                : isAppOwner
                  ? 'Edit Profile & PFP (Owner)'
                  : 'View Full Profile'}
            </button>

            {!isSelf && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSendDm();
                  }}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] cursor-pointer"
                >
                  <MessageSquare className="h-4 w-4" />
                  Message
                </button>
                {onStartCall && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartCall();
                    }}
                    title="Start voice call"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                  >
                    <Phone className="h-4 w-4" />
                  </button>
                )}
                {relationship === 'none' && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddFriend();
                      onClose();
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3.5 py-2 text-sm font-medium text-white hover:bg-white/20 cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" />
                    Add
                  </button>
                )}
                {relationship === 'pending' && (
                  <span className="px-2 text-xs text-amber-400">Pending</span>
                )}
                {relationship === 'friend' && (
                  <span className="px-2 text-xs text-emerald-400">Friends</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
