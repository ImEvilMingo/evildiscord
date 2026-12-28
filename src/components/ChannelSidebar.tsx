import {
  ChevronDown,
  Hash,
  Headphones,
  LogOut,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Settings,
  Trash2,
  User as UserIcon,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import { BOT_IDENTITY } from '../lib/botPersona';
import { STATUS_META } from '../lib/constants';
import { getEffectiveStatus } from '../lib/presence';
import type {
  ActiveView,
  ChannelDoc,
  DMChannelDoc,
  ServerDoc,
  UserProfile,
  VoiceStateDoc,
} from '../types/app';
import { Avatar } from './Avatar';

interface ChannelSidebarProps {
  currentUser: UserProfile;
  isAppOwner?: boolean;
  presenceNow?: number;
  activeView: ActiveView;
  activeServer: ServerDoc | null;
  channels: ChannelDoc[];
  voiceStates: VoiceStateDoc[];
  dmChannels: DMChannelDoc[];
  profilesMap: Record<string, UserProfile>;
  pendingRequestCount: number;
  activeVoice: { serverId: string; channelId: string; channelName: string } | null;
  micMuted: boolean;
  deafened: boolean;
  onSelectFriends: () => void;
  onSelectBot: () => void;
  onSelectDm: (dmId: string, peerId: string) => void;
  onSelectChannel: (channel: ChannelDoc) => void;
  onOpenCreateChannel: (type: 'text' | 'voice') => void;
  onDeleteChannel: (channel: ChannelDoc) => void;
  onOpenInvite: () => void;
  onOpenServerSettings: () => void;
  onLeaveServer: () => void;
  onOpenMyProfile: () => void;
  onOpenUserSettings: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onLeaveVoice: () => void;
}

export function ChannelSidebar({
  currentUser,
  isAppOwner = false,
  presenceNow,
  activeView,
  activeServer,
  channels,
  voiceStates,
  dmChannels,
  profilesMap,
  pendingRequestCount,
  activeVoice,
  micMuted,
  deafened,
  onSelectFriends,
  onSelectBot,
  onSelectDm,
  onSelectChannel,
  onOpenCreateChannel,
  onDeleteChannel,
  onOpenInvite,
  onOpenServerSettings,
  onLeaveServer,
  onOpenMyProfile,
  onOpenUserSettings,
  onToggleMute,
  onToggleDeafen,
  onLeaveVoice,
}: ChannelSidebarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const isOwner = activeServer?.ownerId === currentUser.uid || isAppOwner;
  const textChannels = channels.filter((c) => c.type === 'text');
  const voiceChannels = channels.filter((c) => c.type === 'voice');

  return (
    <aside className="flex h-full w-[min(248px,calc(100vw-68px))] sm:w-[248px] shrink-0 flex-col bg-[#181519] border-r border-white/[0.06]">
      {/* Header */}
      {activeView.kind === 'server' && activeServer ? (
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-12 w-full items-center justify-between border-b border-white/[0.06] px-4 text-left hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <span className="truncate font-display text-[15px] font-bold text-white">
              {activeServer.name}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[#b9b0bc] transition-transform ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute left-2.5 right-2.5 top-[52px] z-30 rounded-lg border border-white/10 bg-[#120f14] p-1.5 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenInvite();
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium text-[#ff7373] hover:bg-[#dc2626] hover:text-white transition-colors cursor-pointer"
                >
                  <span>Invite People</span>
                  <UserPlus className="h-4 w-4" />
                </button>
                {isOwner && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenCreateChannel('text');
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium text-[#e6dfe9] hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <span>Create Channel</span>
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenServerSettings();
                      }}
                      className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium text-[#e6dfe9] hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <span>Server Settings</span>
                      <Settings className="h-4 w-4" />
                    </button>
                  </>
                )}
                <div className="my-1 h-px bg-white/10" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onLeaveServer();
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium text-red-400 hover:bg-red-600/20 transition-colors cursor-pointer"
                >
                  <span>{isOwner ? 'Delete Server' : 'Leave Server'}</span>
                  {isOwner ? <Trash2 className="h-4 w-4" /> : <LogOut className="h-4 w-4" />}
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="flex h-12 items-center border-b border-white/[0.06] px-4">
          <span className="font-display text-[15px] font-extrabold tracking-tight text-white">
            EVIL discord
          </span>
        </div>
      )}

      {/* Main Scrollable List */}
      <div className="flex-1 overflow-y-auto px-2 py-3">
        {activeView.kind === 'server' && activeServer ? (
          <div className="space-y-5">
            {/* Text Channels */}
            <div>
              <div className="mb-1 flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold tracking-wider text-[#8a7f8e]">
                  TEXT CHANNELS
                </span>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => onOpenCreateChannel('text')}
                    title="Create text channel"
                    className="rounded p-0.5 text-[#8a7f8e] hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="space-y-0.5">
                {textChannels.map((ch) => {
                  const selected = activeView.channelId === ch.id;
                  return (
                    <div
                      key={ch.id}
                      className={`group flex items-center rounded-md transition-colors ${
                        selected
                          ? 'bg-white/[0.11] text-white'
                          : 'text-[#b9b0bc] hover:bg-white/[0.05] hover:text-[#f4f1f4]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectChannel(ch)}
                        className="flex flex-1 items-center gap-2 truncate px-2 py-1.5 text-left text-[14px] font-medium cursor-pointer"
                      >
                        <Hash className="h-4 w-4 shrink-0 text-[#8a7f8e]" />
                        <span className="truncate">{ch.name}</span>
                      </button>
                      {isOwner && textChannels.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteChannel(ch)}
                          title="Delete channel"
                          className="mr-1.5 hidden rounded p-1 text-[#8a7f8e] hover:bg-red-600/20 hover:text-red-300 group-hover:flex cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Voice Channels */}
            <div>
              <div className="mb-1 flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold tracking-wider text-[#8a7f8e]">
                  VOICE CHANNELS
                </span>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => onOpenCreateChannel('voice')}
                    title="Create voice channel"
                    className="rounded p-0.5 text-[#8a7f8e] hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="space-y-0.5">
                {voiceChannels.map((vc) => {
                  const selected = activeView.channelId === vc.id;
                  const participants = voiceStates.filter((v) => v.channelId === vc.id);
                  return (
                    <div key={vc.id}>
                      <div
                        className={`group flex items-center rounded-md transition-colors ${
                          selected
                            ? 'bg-white/[0.11] text-white'
                            : 'text-[#b9b0bc] hover:bg-white/[0.05] hover:text-[#f4f1f4]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectChannel(vc)}
                          className="flex flex-1 items-center gap-2 truncate px-2 py-1.5 text-left text-[14px] font-medium cursor-pointer"
                        >
                          <Volume2 className="h-4 w-4 shrink-0 text-[#8a7f8e]" />
                          <span className="truncate">{vc.name}</span>
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => onDeleteChannel(vc)}
                            title="Delete voice channel"
                            className="mr-1.5 hidden rounded p-1 text-[#8a7f8e] hover:bg-red-600/20 hover:text-red-300 group-hover:flex cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {participants.length > 0 && (
                        <div className="ml-6 mt-1 space-y-1">
                          {participants.map((p) => (
                            <div
                              key={p.uid}
                              className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-[13px] text-[#e6dfe9]"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Avatar name={p.displayName} color={p.avatarColor} size="xs" />
                                <span className="truncate">{p.displayName}</span>
                              </div>
                              {(p.muted || p.deafened) && (
                                <MicOff className="h-3 w-3 shrink-0 text-red-400" />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Home / Direct Messages Sidebar */
          <div className="space-y-4">
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={onSelectFriends}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[14px] font-medium transition-colors cursor-pointer ${
                  activeView.kind === 'friends'
                    ? 'bg-white/[0.11] text-white'
                    : 'text-[#b9b0bc] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 shrink-0" />
                  Friends
                </span>
                {pendingRequestCount > 0 && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#dc2626] px-1.5 text-[11px] font-bold text-white tabular-nums">
                    {pendingRequestCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={onOpenMyProfile}
                className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[14px] font-medium transition-colors cursor-pointer ${
                  activeView.kind === 'profile' && activeView.userId === currentUser.uid
                    ? 'bg-white/[0.11] text-white'
                    : 'text-[#b9b0bc] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <UserIcon className="h-4 w-4 shrink-0" />
                My Profile
              </button>
            </div>

            <div>
              <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-[#8a7f8e]">
                DIRECT MESSAGES
              </div>

              {/* Pinned Evil Discord Bot */}
              <button
                type="button"
                onClick={onSelectBot}
                className={`mb-1 flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer ${
                  activeView.kind === 'bot'
                    ? 'bg-red-600/20 text-white border border-red-500/30'
                    : 'text-[#e6dfe9] hover:bg-white/[0.06] hover:text-white border border-transparent'
                }`}
              >
                <Avatar
                  name={BOT_IDENTITY.name}
                  color="#dc2626"
                  photoURL={BOT_IDENTITY.avatar}
                  size="sm"
                  status="online"
                  showStatus
                  borderColor="#181519"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[14px] font-semibold">
                      {BOT_IDENTITY.name}
                    </span>
                    <span className="shrink-0 rounded bg-[#dc2626] px-1 py-0.5 text-[9px] font-bold tracking-wide text-white">
                      BOT
                    </span>
                  </div>
                  <div className="truncate text-[11px] text-[#8a7f8e]">
                    AI chatbot · alerts &amp; styles
                  </div>
                </div>
              </button>

              {dmChannels.length === 0 ? (
                <p className="px-2 py-2 text-xs leading-relaxed text-[#8a7f8e]">
                  No friend DMs yet. Add a friend and start chatting.
                </p>
              ) : (
                <div className="space-y-0.5">
                  {dmChannels.map((dm) => {
                    const peerId = dm.participants.find((id) => id !== currentUser.uid) || '';
                    const peer = profilesMap[peerId];
                    const selected = activeView.kind === 'dm' && activeView.dmId === dm.id;
                    return (
                      <button
                        key={dm.id}
                        type="button"
                        onClick={() => onSelectDm(dm.id, peerId)}
                        className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-white/[0.11] text-white'
                            : 'text-[#b9b0bc] hover:bg-white/[0.05] hover:text-white'
                        }`}
                      >
                        <Avatar
                          name={peer?.displayName || 'Member'}
                          color={peer?.avatarColor || '#475569'}
                          photoURL={peer?.photoURL}
                          size="sm"
                          status={getEffectiveStatus(peer, presenceNow)}
                          showStatus
                          borderColor="#181519"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[14px] font-medium">
                            {peer?.displayName || 'Loading...'}
                          </div>
                          {dm.lastMessagePreview && (
                            <div className="truncate text-[11px] text-[#8a7f8e]">
                              {dm.lastMessagePreview}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Connected Voice Bar */}
      {activeVoice && (
        <div className="border-t border-white/[0.06] bg-[#141116] px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-emerald-400">Voice Connected</div>
              <div className="truncate text-[12px] text-[#b9b0bc]">
                {activeVoice.channelName}
              </div>
            </div>
            <button
              type="button"
              onClick={onLeaveVoice}
              title="Disconnect voice"
              className="rounded-md p-1.5 text-[#b9b0bc] hover:bg-red-600/20 hover:text-red-400 transition-colors cursor-pointer"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* User Status Bar */}
      <div className="flex h-[56px] shrink-0 items-center justify-between gap-2 border-t border-white/[0.06] bg-[#120f14] px-2.5">
        <button
          type="button"
          onClick={onOpenMyProfile}
          title="Open My Profile"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md p-1 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <Avatar
            name={currentUser.displayName}
            color={currentUser.avatarColor}
            photoURL={currentUser.photoURL}
            size="sm"
            status={currentUser.status}
            showStatus
            borderColor="#120f14"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-white">
              {currentUser.displayName}
            </div>
            <div className="truncate text-[11px] text-[#8a7f8e]">
              {currentUser.customStatus || STATUS_META[currentUser.status].label}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            title={micMuted ? 'Unmute' : 'Mute'}
            className={`rounded-md p-1.5 transition-colors cursor-pointer ${
              micMuted ? 'text-red-400 bg-red-600/15' : 'text-[#b9b0bc] hover:bg-white/10 hover:text-white'
            }`}
          >
            {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleDeafen}
            title={deafened ? 'Undeafen' : 'Deafen'}
            className={`rounded-md p-1.5 transition-colors cursor-pointer ${
              deafened ? 'text-red-400 bg-red-600/15' : 'text-[#b9b0bc] hover:bg-white/10 hover:text-white'
            }`}
          >
            {deafened ? <VolumeX className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenUserSettings}
            title="User Settings"
            className="rounded-md p-1.5 text-[#b9b0bc] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
