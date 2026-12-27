import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Image as ImageIcon,
  LogOut,
  Menu,
  MessageSquare,
  Phone,
  RotateCcw,
  Save,
  Upload,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  AVATAR_COLORS,
  BANNER_COLORS,
  PRESET_AVATARS,
  STATUS_META,
} from '../lib/constants';
import { formatFriendlyError } from '../lib/firebase';
import { compressAvatarFile } from '../lib/imageUpload';
import { formatLastSeen, getEffectiveStatus, isOwnerProfile } from '../lib/presence';
import { sanitizePhotoUrl } from '../services/discordService';
import type { UserProfile, UserStatus } from '../types/app';
import { Avatar } from './Avatar';

interface ProfilePageProps {
  target: UserProfile;
  isSelf: boolean;
  isAppOwner?: boolean;
  googlePhotoURL?: string;
  relationship: 'friend' | 'pending-in' | 'pending-out' | 'none';
  onBack: () => void;
  onSaveProfile: (updates: {
    displayName: string;
    username: string;
    bio: string;
    avatarColor: string;
    bannerColor: string;
    pronouns: string;
    photoURL: string;
    status: UserStatus;
    customStatus: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSendDm: (peer: UserProfile) => void;
  onStartCall?: (peer: UserProfile) => void;
  onAddFriend: (peer: UserProfile) => void;
  onAcceptFriend: (peer: UserProfile) => void;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
  onOpenMobileMenu?: () => void;
  notificationSlot?: React.ReactNode;
}

export function ProfilePage({
  target,
  isSelf,
  isAppOwner = false,
  googlePhotoURL,
  relationship,
  onBack,
  onSaveProfile,
  onSignOut,
  onSendDm,
  onStartCall,
  onAddFriend,
  onAcceptFriend,
  onToast,
  onOpenMobileMenu,
  notificationSlot,
}: ProfilePageProps) {
  const canEdit = isSelf || isAppOwner;
  const [displayName, setDisplayName] = useState(target.displayName);
  const [username, setUsername] = useState(target.username);
  const [pronouns, setPronouns] = useState(target.pronouns || '');
  const [bio, setBio] = useState(target.bio);
  const [avatarColor, setAvatarColor] = useState(target.avatarColor);
  const [bannerColor, setBannerColor] = useState(target.bannerColor || '#7f1d1d');
  const [photoURL, setPhotoURL] = useState(target.photoURL);
  const [customUrlInput, setCustomUrlInput] = useState(
    target.photoURL &&
      !target.photoURL.startsWith('/src/assets/') &&
      !target.photoURL.startsWith('data:image/')
      ? target.photoURL
      : ''
  );
  const [showUrlOption, setShowUrlOption] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<UserStatus>(target.status);
  const [customStatus, setCustomStatus] = useState(target.customStatus);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [copied, setCopied] = useState(false);
  const loadedUidRef = useRef<string>(target.uid);
  const isDirtyRef = useRef(false);

  const markDirty = () => {
    isDirtyRef.current = true;
    setIsDirty(true);
    setSaveError(null);
  };

  // Only reset form fields when switching to a different user, or when clean (never wipe unsaved edits on presence heartbeats / photo picker return)
  useEffect(() => {
    const switchedUser = loadedUidRef.current !== target.uid;
    if (!switchedUser && isDirtyRef.current) return;
    loadedUidRef.current = target.uid;
    isDirtyRef.current = false;
    setIsDirty(false);
    setSaveError(null);
    setDisplayName(target.displayName);
    setUsername(target.username);
    setPronouns(target.pronouns || '');
    setBio(target.bio);
    setAvatarColor(target.avatarColor);
    setBannerColor(target.bannerColor || '#7f1d1d');
    setPhotoURL(target.photoURL);
    setCustomUrlInput(
      target.photoURL &&
        !target.photoURL.startsWith('/src/assets/') &&
        !target.photoURL.startsWith('data:image/')
        ? target.photoURL
        : ''
    );
    setStatus(target.status);
    setCustomStatus(target.customStatus);
  }, [target]);

  const handlePhotoFile = async (file: File | undefined | null) => {
    if (!file) return;
    setUploadingPhoto(true);
    setSaveError(null);
    try {
      const compressed = await compressAvatarFile(file);
      markDirty();
      setPhotoURL(compressed);
      setCustomUrlInput('');
      onToast('Photo ready — tap Save Changes to apply!');
    } catch (err) {
      const msg = formatFriendlyError(err, 'Could not process image.');
      setSaveError(msg);
      onToast(msg, 'err');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyCustomUrl = () => {
    if (!customUrlInput.trim()) {
      markDirty();
      setPhotoURL('');
      return;
    }
    const clean = sanitizePhotoUrl(customUrlInput);
    if (!clean) {
      onToast('Enter a valid http:// or https:// image URL', 'err');
      return;
    }
    markDirty();
    setPhotoURL(clean);
    onToast('Preview updated — tap Save Changes to apply');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaving(true);
    try {
      await onSaveProfile({
        displayName,
        username,
        pronouns,
        bio,
        avatarColor,
        bannerColor,
        photoURL,
        status,
        customStatus,
      });
      isDirtyRef.current = false;
      setIsDirty(false);
    } catch (err) {
      const msg = formatFriendlyError(err, 'Could not save your profile. Please try again.');
      setSaveError(msg);
      onToast(msg, 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCode = async () => {
    if (!target.friendCode) return;
    try {
      await navigator.clipboard.writeText(target.friendCode);
      setCopied(true);
      onToast(`Copied Friend Code ${target.friendCode}`);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      onToast('Could not copy Friend Code', 'err');
    }
  };

  const previewProfile = {
    displayName: canEdit ? displayName || target.displayName : target.displayName,
    username: canEdit ? username || target.username : target.username,
    pronouns: canEdit ? pronouns : target.pronouns || '',
    bio: canEdit ? bio : target.bio,
    avatarColor: canEdit ? avatarColor : target.avatarColor,
    bannerColor: canEdit ? bannerColor : target.bannerColor || '#7f1d1d',
    photoURL: canEdit ? photoURL : target.photoURL,
    status: canEdit ? status : target.status,
    customStatus: canEdit ? customStatus : target.customStatus,
  };

  return (
    <div className="flex h-full flex-1 flex-col bg-[#201c22] min-w-0">
      {/* Header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-2.5 sm:px-4">
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#b9b0bc] hover:bg-white/[0.08] hover:text-white md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#b9b0bc] hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back</span>
          </button>
          <span className="h-4 w-px bg-white/10 shrink-0" />
          <h2 className="truncate font-display text-[15px] font-bold text-white">
            {isSelf ? 'My Profile' : `${target.displayName}'s Profile`}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isSelf && (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-1.5 rounded-md px-2 sm:px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-600/15 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          )}
          {notificationSlot}
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6">
        <div
          className={`mx-auto grid gap-6 sm:gap-8 ${
            canEdit ? 'max-w-5xl grid-cols-1 lg:grid-cols-[1fr_340px]' : 'max-w-xl grid-cols-1'
          }`}
        >
          {/* Editor (Self or verified App Owner) */}
          {canEdit && (
            <form onSubmit={handleSave} className="space-y-5 sm:space-y-6 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-white">
                      {isSelf ? 'Customize Profile' : `Edit ${target.displayName}`}
                    </h3>
                    {!isSelf && isAppOwner && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#dc2626]/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#ff8f8f] border border-red-500/30">
                        <Crown className="h-3 w-3" />
                        Owner Edit
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-[#b9b0bc]">
                    {isSelf
                      ? 'Changes sync live across your servers, channels, messages, and friend list.'
                      : `Editing @${target.username}'s PFP, name, banner, status, and bio live across EVIL discord.`}
                  </p>
                </div>
                {isDirty && (
                  <span className="rounded-md border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200">
                    Unsaved changes
                  </span>
                )}
              </div>

              {saveError && (
                <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
                  {saveError}
                </div>
              )}

              {/* Profile Picture Section */}
              <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#181519] p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wider text-[#b9b0bc]">
                    PROFILE PICTURE
                  </span>
                  <div className="flex items-center gap-2">
                    {isSelf && googlePhotoURL && (
                      <button
                        type="button"
                        onClick={() => {
                          markDirty();
                          setPhotoURL(googlePhotoURL);
                          setCustomUrlInput(googlePhotoURL);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#ff8787] hover:text-white cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Google photo
                      </button>
                    )}
                    {photoURL && (
                      <button
                        type="button"
                        onClick={() => {
                          markDirty();
                          setPhotoURL('');
                          setCustomUrlInput('');
                        }}
                        className="text-xs text-[#8a7f8e] hover:text-white cursor-pointer"
                      >
                        Use initials
                      </button>
                    )}
                  </div>
                </div>

                {/* Upload Photo Primary Control */}
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-white/20 bg-[#141116] p-3.5">
                  <Avatar
                    name={displayName || target.displayName}
                    color={avatarColor}
                    photoURL={photoURL}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white">Upload a profile photo</div>
                    <div className="text-xs text-[#8a7f8e]">
                      PNG, JPG, WebP, or GIF — automatically cropped square and saved.
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handlePhotoFile(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ef4444] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingPhoto ? 'Uploading...' : 'Upload Photo'}
                  </button>
                </div>

                {/* Preset EVIL Avatars */}
                <div>
                  <span className="mb-2 block text-xs font-medium text-[#b9b0bc]">
                    Or pick an EVIL preset
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {PRESET_AVATARS.map((preset) => {
                      const active = photoURL === preset.src;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() => {
                            markDirty();
                            setPhotoURL(preset.src);
                            setCustomUrlInput('');
                          }}
                          className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 transition-colors cursor-pointer ${
                            active
                              ? 'border-[#dc2626] bg-red-600/15'
                              : 'border-white/10 bg-[#141116] hover:border-white/25'
                          }`}
                        >
                          <img
                            src={preset.src}
                            alt={preset.label}
                            referrerPolicy="no-referrer"
                            className="h-12 w-12 rounded-md object-cover"
                          />
                          <span className="text-[11px] text-[#e6dfe9]">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Image URL fallback */}
                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowUrlOption((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs text-[#8a7f8e] hover:text-white cursor-pointer"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    {showUrlOption ? 'Hide image URL option' : 'Or use an image URL instead'}
                  </button>
                  {showUrlOption && (
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        maxLength={500}
                        value={customUrlInput}
                        onChange={(e) => setCustomUrlInput(e.target.value)}
                        placeholder="https://example.com/your-pfp.png"
                        className="flex-1 rounded-lg border border-white/10 bg-[#141116] px-3 py-2 text-sm text-white placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCustomUrl}
                        className="rounded-lg bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Apply URL
                      </button>
                    </div>
                  )}
                </div>

                {/* Avatar Fallback Color */}
                <div className="pt-1">
                  <span className="mb-2 block text-xs font-medium text-[#b9b0bc]">
                    Avatar Color (for initials)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          markDirty();
                          setAvatarColor(c);
                        }}
                        className={`h-7 w-7 rounded-full cursor-pointer transition-transform ${
                          avatarColor === c
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-[#181519] scale-110'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={`Avatar color ${c}`}
                      />
                    ))}
                  </div>
                </div>
              </section>

              {/* Banner Color */}
              <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#181519] p-4 sm:p-5">
                <span className="block text-xs font-semibold tracking-wider text-[#b9b0bc]">
                  BANNER COLOR
                </span>
                <div className="flex flex-wrap gap-2">
                  {BANNER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        markDirty();
                        setBannerColor(c);
                      }}
                      className={`h-8 w-12 rounded-lg border cursor-pointer transition-transform ${
                        bannerColor === c
                          ? 'border-white ring-1 ring-white scale-105'
                          : 'border-white/15 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Banner color ${c}`}
                    />
                  ))}
                </div>
              </section>

              {/* Identity Fields */}
              <section className="space-y-4 rounded-xl border border-white/[0.08] bg-[#181519] p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
                      Display Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={displayName}
                      onChange={(e) => {
                        markDirty();
                        setDisplayName(e.target.value);
                      }}
                      className="w-full rounded-lg border border-white/10 bg-[#141116] px-3 py-2 text-sm text-white focus:border-red-500/60 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
                      Username
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={32}
                      value={username}
                      onChange={(e) => {
                        markDirty();
                        setUsername(e.target.value);
                      }}
                      className="w-full rounded-lg border border-white/10 bg-[#141116] px-3 py-2 text-sm text-white focus:border-red-500/60 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
                      Pronouns
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={pronouns}
                      onChange={(e) => {
                        markDirty();
                        setPronouns(e.target.value);
                      }}
                      placeholder="they/them"
                      className="w-full rounded-lg border border-white/10 bg-[#141116] px-3 py-2 text-sm text-white placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
                      Custom Status
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={customStatus}
                      onChange={(e) => {
                        markDirty();
                        setCustomStatus(e.target.value);
                      }}
                      placeholder="Up to something evil..."
                      className="w-full rounded-lg border border-white/10 bg-[#141116] px-3 py-2 text-sm text-white placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
                    Online Status
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(['online', 'idle', 'dnd', 'invisible'] as UserStatus[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          markDirty();
                          setStatus(s);
                        }}
                        className={`flex items-center justify-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                          status === s
                            ? 'border-[#dc2626] bg-red-600/15 text-white'
                            : 'border-white/10 bg-[#141116] text-[#b9b0bc] hover:text-white'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: STATUS_META[s].dotColor }}
                        />
                        <span className="truncate">{STATUS_META[s].label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#b9b0bc]">
                    About Me
                  </label>
                  <textarea
                    rows={3}
                    maxLength={240}
                    value={bio}
                    onChange={(e) => {
                      markDirty();
                      setBio(e.target.value);
                    }}
                    placeholder="Tell everyone on EVIL discord about yourself..."
                    className="w-full rounded-lg border border-white/10 bg-[#141116] px-3 py-2 text-sm text-white placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
                  />
                  <div className="mt-1 text-right text-[11px] text-[#8a7f8e] tabular-nums">
                    {bio.length}/240
                  </div>
                </div>

                <div className="sticky bottom-2 z-10 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#141116]/95 px-3 py-2.5 backdrop-blur-sm sm:static sm:justify-end sm:border-0 sm:bg-transparent sm:p-0">
                  {isDirty && (
                    <span className="text-xs font-medium text-amber-300 sm:hidden">Unsaved edits</span>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="ml-auto inline-flex items-center gap-2 rounded-lg bg-[#dc2626] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </section>
            </form>
          )}

          {/* Live Profile Card Preview / Public Profile View */}
          <div className={canEdit ? 'lg:sticky lg:top-6 lg:self-start' : ''}>
            {canEdit && (
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#8a7f8e]">
                LIVE PREVIEW
              </div>
            )}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#141116] shadow-2xl">
              {/* Banner */}
              <div
                className="h-28 w-full"
                style={{
                  background: `linear-gradient(135deg, ${previewProfile.bannerColor}, #100e11)`,
                }}
              />

              {/* Avatar + Body */}
              <div className="relative px-5 pb-5">
                <div className="-mt-11 mb-3 inline-flex rounded-full border-[5px] border-[#141116] bg-[#141116]">
                  <Avatar
                    name={previewProfile.displayName}
                    color={previewProfile.avatarColor}
                    photoURL={previewProfile.photoURL}
                    size="xl"
                    status={canEdit ? previewProfile.status : getEffectiveStatus(target)}
                    showStatus
                    borderColor="#141116"
                  />
                </div>

                <div className="rounded-xl bg-[#1a161d] p-4 space-y-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-xl font-bold text-white break-words">
                        {previewProfile.displayName}
                      </h3>
                      {isOwnerProfile(target) && (
                        <span className="inline-flex items-center gap-1 rounded bg-red-600/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300 border border-red-500/30">
                          <Crown className="h-3 w-3" />
                          Owner
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#b9b0bc]">
                      <span>@{previewProfile.username}</span>
                      {previewProfile.pronouns && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{previewProfile.pronouns}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>
                        {isSelf
                          ? STATUS_META[previewProfile.status].label
                          : formatLastSeen(target)}
                      </span>
                    </div>
                  </div>

                  {previewProfile.customStatus && (
                    <div className="border-t border-white/[0.07] pt-3 text-sm text-[#e6dfe9]">
                      {previewProfile.customStatus}
                    </div>
                  )}

                  {previewProfile.bio && (
                    <div className="border-t border-white/[0.07] pt-3">
                      <div className="mb-1 text-[11px] font-semibold tracking-wider text-[#8a7f8e]">
                        ABOUT ME
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#d9d1dd]">
                        {previewProfile.bio}
                      </p>
                    </div>
                  )}

                  {target.friendCode && (
                    <div className="flex items-center justify-between border-t border-white/[0.07] pt-3">
                      <div>
                        <div className="text-[11px] font-semibold tracking-wider text-[#8a7f8e]">
                          FRIEND CODE
                        </div>
                        <div className="font-mono-code text-xs font-semibold text-[#ff8787]">
                          {target.friendCode}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode()}
                        className="inline-flex items-center gap-1 rounded-md bg-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/[0.15] cursor-pointer"
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  )}

                  {!isSelf && (
                    <div className="flex flex-wrap gap-2 border-t border-white/[0.07] pt-3">
                      <button
                        type="button"
                        onClick={() => onSendDm(target)}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] cursor-pointer"
                      >
                        <MessageSquare className="h-4 w-4" />
                        Message
                      </button>
                      {onStartCall && (
                        <button
                          type="button"
                          onClick={() => onStartCall(target)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/30 px-4 py-2 text-sm font-semibold text-emerald-300 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                        >
                          <Phone className="h-4 w-4" />
                          Call
                        </button>
                      )}
                      {relationship === 'none' && (
                        <button
                          type="button"
                          onClick={() => onAddFriend(target)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/20 cursor-pointer"
                        >
                          <UserPlus className="h-4 w-4" />
                          Add Friend
                        </button>
                      )}
                      {relationship === 'pending-in' && (
                        <button
                          type="button"
                          onClick={() => onAcceptFriend(target)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                        >
                          <UserCheck className="h-4 w-4" />
                          Accept Request
                        </button>
                      )}
                      {relationship === 'pending-out' && (
                        <span className="flex items-center px-3 text-xs font-medium text-amber-400">
                          Request Sent
                        </span>
                      )}
                      {relationship === 'friend' && (
                        <span className="flex items-center px-3 text-xs font-medium text-emerald-400">
                          Friends
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
