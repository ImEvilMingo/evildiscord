import {
  Check,
  Copy,
  Crown,
  ExternalLink,
  Menu,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  formatLastSeen,
  getEffectiveStatus,
  isOwnerProfile,
  isUserEffectivelyOnline,
} from '../lib/presence';
import {
  findProfileByQuery,
  removeFriendEdge,
  respondFriendRequest,
  sendFriendRequest,
} from '../services/discordService';
import type { FriendRequest, ServerDoc, UserProfile } from '../types/app';
import { Avatar } from './Avatar';

type FriendTab = 'online' | 'all' | 'pending' | 'add' | 'discover' | 'servers';

interface FriendsViewProps {
  currentUser: UserProfile;
  isAppOwner?: boolean;
  presenceNow?: number;
  allServers?: ServerDoc[];
  friendRequests: FriendRequest[];
  profilesMap: Record<string, UserProfile>;
  hasServers: boolean;
  onStartDm: (peer: UserProfile) => void;
  onStartCall?: (peer: UserProfile) => void;
  onViewProfile: (peer: UserProfile) => void;
  onCreateStarterServer: () => Promise<void>;
  onOpenJoinServer: () => void;
  onOpenServer?: (serverId: string) => void;
  onRefreshAllServers?: () => void;
  onEditServer?: (srv: ServerDoc) => void;
  onDeleteServer?: (srv: ServerDoc) => void;
  onToast: (msg: string, tone?: 'ok' | 'err') => void;
  onOpenMobileMenu?: () => void;
  notificationSlot?: React.ReactNode;
}

export function FriendsView({
  currentUser,
  isAppOwner = false,
  presenceNow,
  allServers = [],
  friendRequests,
  profilesMap,
  hasServers,
  onStartDm,
  onStartCall,
  onViewProfile,
  onCreateStarterServer,
  onOpenJoinServer,
  onOpenServer,
  onRefreshAllServers,
  onEditServer,
  onDeleteServer,
  onToast,
  onOpenMobileMenu,
  notificationSlot,
}: FriendsViewProps) {
  const [tab, setTab] = useState<FriendTab>('online');
  const [search, setSearch] = useState('');
  const [addInput, setAddInput] = useState('');
  const [addStatus, setAddStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const accepted = friendRequests.filter((r) => r.status === 'accepted');
  const incomingPending = friendRequests.filter(
    (r) => r.status === 'pending' && r.receiverId === currentUser.uid
  );
  const outgoingPending = friendRequests.filter(
    (r) => r.status === 'pending' && r.senderId === currentUser.uid
  );

  const nowMs = presenceNow ?? Date.now();
  const allOtherPeople = Object.values(profilesMap).filter((p) => p.uid !== currentUser.uid);
  const onlinePeople = allOtherPeople.filter((p) => isUserEffectivelyOnline(p, nowMs));

  const friendProfiles = accepted
    .map((req) => {
      const peerId = req.senderId === currentUser.uid ? req.receiverId : req.senderId;
      return {
        req,
        peer:
          profilesMap[peerId] ||
          ({
            uid: peerId,
            username: req.senderId === currentUser.uid ? req.receiverUsername : req.senderUsername,
            usernameLower: (req.senderId === currentUser.uid ? req.receiverUsername : req.senderUsername).toLowerCase(),
            displayName: req.senderId === currentUser.uid ? req.receiverName : req.senderName,
            friendCode: '',
            bio: '',
            avatarColor: '#dc2626',
            photoURL: '',
            status: 'invisible',
            isOnline: false,
            lastSeenAt: null,
            customStatus: '',
          } as UserProfile),
      };
    })
    .filter(({ peer }) =>
      search.trim()
        ? peer.displayName.toLowerCase().includes(search.toLowerCase()) ||
          peer.username.toLowerCase().includes(search.toLowerCase())
        : true
    );

  const onlineFriends = friendProfiles.filter(({ peer }) => isUserEffectivelyOnline(peer, nowMs));

  const relationshipFor = (uid: string) =>
    friendRequests.find((r) => r.participants.includes(uid) && r.status !== 'declined');

  const handleAddFriendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = addInput.trim();
    if (!raw) return;
    setAddBusy(true);
    setAddStatus(null);
    try {
      let found = await findProfileByQuery(raw);
      if (!found) {
        const lower = raw.toLowerCase().replace(/^@/, '');
        found =
          allOtherPeople.find(
            (p) =>
              p.usernameLower === lower ||
              p.displayName.toLowerCase() === lower ||
              p.friendCode.toUpperCase() === raw.toUpperCase()
          ) || null;
      }
      if (!found) {
        setAddStatus({
          kind: 'err',
          text: `No user found matching "${raw}". Check the username, display name, or Friend Code.`,
        });
        return;
      }
      await sendFriendRequest(currentUser, found);
      setAddStatus({
        kind: 'ok',
        text: `Friend request sent to ${found.displayName} (@${found.username}).`,
      });
      setAddInput('');
      onToast(`Sent friend request to ${found.displayName}`);
    } catch (err) {
      setAddStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not send request.',
      });
    } finally {
      setAddBusy(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(currentUser.friendCode);
      onToast(`Copied Friend Code ${currentUser.friendCode}`);
    } catch {
      onToast('Could not copy to clipboard', 'err');
    }
  };

  const handleSeedStarter = async () => {
    setSeeding(true);
    try {
      await onCreateStarterServer();
    } finally {
      setSeeding(false);
    }
  };

  const filteredDiscover = search.trim()
    ? allOtherPeople.filter(
        (p) =>
          p.displayName.toLowerCase().includes(search.toLowerCase()) ||
          p.username.toLowerCase().includes(search.toLowerCase()) ||
          p.friendCode.toLowerCase().includes(search.toLowerCase())
      )
    : allOtherPeople;

  return (
    <div className="flex h-full flex-1 flex-col bg-[#201c22] min-w-0 w-full">
      {/* Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-2.5 sm:px-4 min-w-0">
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
        <div className="flex flex-1 min-w-0 items-center gap-2 sm:gap-4 overflow-x-auto no-scrollbar">
          <div className="hidden sm:flex items-center gap-2 font-display text-[15px] font-bold text-white whitespace-nowrap shrink-0">
            <Users className="h-4 w-4 text-[#ff7373]" />
            <span>Friends</span>
          </div>
          <div className="hidden sm:block h-5 w-px bg-white/10 shrink-0" />
          <div className="flex items-center gap-1 shrink-0">
            {(
              [
                ['online', `Online (${onlinePeople.length})`],
                ['all', `All (${friendProfiles.length})`],
                ['pending', `Pending${incomingPending.length > 0 ? ` (${incomingPending.length})` : ''}`],
                ['discover', `Discover (${allOtherPeople.length})`],
                ...(isAppOwner ? ([['servers', `All Servers (${allServers.length})`]] as [FriendTab, string][]) : []),
              ] as [FriendTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  if (key === 'servers') onRefreshAllServers?.();
                }}
                className={`rounded-md px-2 sm:px-2.5 py-1 text-[12px] sm:text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                  tab === key
                    ? key === 'servers'
                      ? 'bg-[#dc2626]/25 text-[#ff8f8f]'
                      : 'bg-white/[0.12] text-white'
                    : key === 'servers'
                      ? 'text-[#ff8f8f]/80 hover:bg-[#dc2626]/15 hover:text-[#ff8f8f]'
                      : 'text-[#b9b0bc] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {key === 'servers' ? (
                  <span className="inline-flex items-center gap-1">
                    <Crown className="h-3.5 w-3.5" />
                    {label}
                  </span>
                ) : (
                  label
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTab('add')}
              className={`ml-1 rounded-md px-2 sm:px-2.5 py-1 text-[12px] sm:text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                tab === 'add'
                  ? 'bg-white/15 text-[#ff8787]'
                  : 'bg-[#dc2626] text-white hover:bg-[#ef4444]'
              }`}
            >
              Add Friend
            </button>
          </div>
        </div>
        {notificationSlot && <div className="shrink-0">{notificationSlot}</div>}
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
        {/* Starter Server Prompt when user has no servers */}
        {!hasServers && (
          <div className="mb-6 flex flex-col gap-3 rounded-xl border border-red-500/25 bg-[#18141a] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 font-display text-base font-bold text-white">
                <Sparkles className="h-4 w-4 text-red-400" />
                Launch your first EVIL discord server
              </div>
              <p className="mt-1 text-sm text-[#b9b0bc]">
                Spin up The Syndicate with #general, #links-and-drops, Night Lounge voice, and clickable link examples.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedStarter}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                {seeding ? 'Creating...' : 'Create Starter Server'}
              </button>
              <button
                type="button"
                onClick={onOpenJoinServer}
                className="rounded-lg border border-white/15 px-3.5 py-2 text-sm font-medium text-[#e6dfe9] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                Join by Invite
              </button>
            </div>
          </div>
        )}

        {/* Your Profile & Friend Code Strip */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#181519] px-4 py-3">
          <button
            type="button"
            onClick={() => onViewProfile(currentUser)}
            className="flex items-center gap-3 text-left group cursor-pointer"
          >
            <Avatar
              name={currentUser.displayName}
              color={currentUser.avatarColor}
              photoURL={currentUser.photoURL}
              size="md"
              status={currentUser.status}
              showStatus
              borderColor="#181519"
            />
            <div className="text-sm text-[#b9b0bc]">
              <span className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-white group-hover:underline">
                  {currentUser.displayName}
                </span>
                {(isAppOwner || isOwnerProfile(currentUser)) && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-[#dc2626]/25 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#ff8f8f]">
                    <Crown className="h-2.5 w-2.5" />
                    OWNER
                  </span>
                )}
              </span>{' '}
              <span className="text-xs text-[#8a7f8e]">@{currentUser.username}</span>
              <span className="mx-2 text-white/25">·</span>
              <span className="font-mono-code text-xs font-semibold text-[#ff7373]">
                {currentUser.friendCode}
              </span>
            </div>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onViewProfile(currentUser)}
              className="rounded-md bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.13] transition-colors cursor-pointer"
            >
              Edit Profile
            </button>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.13] transition-colors cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Code
            </button>
          </div>
        </div>

        {/* Add Friend Tab */}
        {tab === 'add' && (
          <div className="max-w-2xl">
            <h2 className="font-display text-lg font-bold text-white">ADD FRIEND</h2>
            <p className="mt-1 text-sm text-[#b9b0bc]">
              Send a friend request using a username (e.g. <span className="text-white">shadow_dev</span>), display name, or Friend Code (e.g. <span className="font-mono-code text-white">EVL-ABCD12</span>).
            </p>
            <form
              onSubmit={handleAddFriendSubmit}
              className="mt-4 flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-white/10 bg-[#141116] p-1.5 focus-within:border-red-500/60"
            >
              <input
                type="text"
                value={addInput}
                onChange={(e) => setAddInput(e.target.value)}
                placeholder="Username, display name, or EVL-XXXX code"
                className="flex-1 min-w-0 bg-transparent px-3 py-2 text-sm text-white placeholder-[#8a7f8e] focus:outline-none"
              />
              <button
                type="submit"
                disabled={addBusy || !addInput.trim()}
                className="rounded-md bg-[#dc2626] px-4 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {addBusy ? 'Sending...' : 'Send Friend Request'}
              </button>
            </form>
            {addStatus && (
              <p
                className={`mt-2.5 text-sm ${
                  addStatus.kind === 'ok' ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {addStatus.text}
              </p>
            )}
          </div>
        )}

        {/* Online Tab: Online Friends + Live Online People on EVIL discord */}
        {tab === 'online' && (
          <div className="space-y-6">
            <div>
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#8a7f8e] tabular-nums">
                ONLINE FRIENDS — {onlineFriends.length}
              </div>
              {onlineFriends.length === 0 ? (
                <p className="rounded-lg border border-white/[0.06] bg-[#181519]/60 px-4 py-5 text-sm text-[#8a7f8e]">
                  No accepted friends online yet. Add someone from Online on EVIL discord below!
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                  {onlineFriends.map(({ req, peer }) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-4 py-3 hover:bg-white/[0.03] px-2 rounded-lg transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onViewProfile(peer)}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        <Avatar
                          name={peer.displayName}
                          color={peer.avatarColor}
                          photoURL={peer.photoURL}
                          size="lg"
                          status={getEffectiveStatus(peer, nowMs)}
                          showStatus
                          borderColor="#201c22"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-white hover:underline">
                              {peer.displayName}
                            </span>
                            {isOwnerProfile(peer) && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[#dc2626]/25 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#ff8f8f]">
                                <Crown className="h-2.5 w-2.5" />
                                OWNER
                              </span>
                            )}
                            <span className="truncate text-xs text-[#8a7f8e]">@{peer.username}</span>
                          </div>
                          <div className="truncate text-xs text-[#b9b0bc]">
                            {peer.customStatus || formatLastSeen(peer, nowMs)}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        {isAppOwner && (
                          <button
                            type="button"
                            onClick={() => onViewProfile(peer)}
                            title={`Owner Edit ${peer.displayName}'s profile & PFP`}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#dc2626]/20 text-[#ff9b9b] hover:bg-[#dc2626] hover:text-white transition-colors cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}
                        {onStartCall && (
                          <button
                            type="button"
                            onClick={() => onStartCall(peer)}
                            title={`Call ${peer.displayName}`}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#141116] text-[#e6dfe9] hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                          >
                            <Phone className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onStartDm(peer)}
                          title="Send Message"
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#141116] text-[#e6dfe9] hover:bg-[#dc2626] hover:text-white transition-colors cursor-pointer"
                        >
                          <MessageSquare className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await removeFriendEdge(req.id);
                              onToast(`Removed ${peer.displayName} from friends`);
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : 'Could not remove friend', 'err');
                            }
                          }}
                          title="Remove Friend"
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#141116] text-[#8a7f8e] hover:bg-red-600/25 hover:text-red-300 transition-colors cursor-pointer"
                        >
                          <UserMinus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live Online People Across EVIL discord */}
            <div>
              <div className="mb-3 text-[11px] font-semibold tracking-wider text-[#8a7f8e] tabular-nums">
                ONLINE NOW ON EVIL DISCORD — {onlinePeople.length}
              </div>
              {onlinePeople.length === 0 ? (
                <div className="rounded-xl border border-white/[0.06] bg-[#181519]/60 px-6 py-8 text-center text-sm text-[#8a7f8e]">
                  No other users are online right now. Share EVIL discord with friends and they will appear here live!
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {onlinePeople.map((person) => {
                    const rel = relationshipFor(person.uid);
                    return (
                      <div
                        key={person.uid}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#181519] p-3.5"
                      >
                        <button
                          type="button"
                          onClick={() => onViewProfile(person)}
                          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                        >
                          <Avatar
                            name={person.displayName}
                            color={person.avatarColor}
                            photoURL={person.photoURL}
                            size="lg"
                            status={getEffectiveStatus(person, nowMs)}
                            showStatus
                            borderColor="#181519"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-white hover:underline">
                                {person.displayName}
                              </span>
                              {isOwnerProfile(person) && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#dc2626]/25 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#ff8f8f]">
                                  <Crown className="h-2.5 w-2.5" />
                                  OWNER
                                </span>
                              )}
                            </div>
                            <div className="truncate text-xs text-[#8a7f8e]">
                              @{person.username} · {person.customStatus || formatLastSeen(person, nowMs)}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isAppOwner && (
                            <button
                              type="button"
                              onClick={() => onViewProfile(person)}
                              title={`Owner Edit ${person.displayName}'s profile & PFP`}
                              className="rounded-md bg-[#dc2626]/20 p-2 text-[#ff9b9b] hover:bg-[#dc2626] hover:text-white transition-colors cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {onStartCall && (
                            <button
                              type="button"
                              onClick={() => onStartCall(person)}
                              title={`Call ${person.displayName}`}
                              className="rounded-md bg-white/[0.07] p-2 text-[#e6dfe9] hover:bg-emerald-600/30 hover:text-emerald-300 transition-colors cursor-pointer"
                            >
                              <Phone className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onStartDm(person)}
                            title="Message"
                            className="rounded-md bg-white/[0.07] p-2 text-[#e6dfe9] hover:bg-white/[0.15] transition-colors cursor-pointer"
                          >
                            <MessageSquare className="h-4 w-4" />
                          </button>
                          {rel?.status === 'accepted' ? (
                            <span className="px-2 text-xs font-medium text-emerald-400">Friends</span>
                          ) : rel?.status === 'pending' && rel.receiverId === currentUser.uid ? (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await respondFriendRequest(rel.id, 'accepted');
                                  onToast(`You are now friends with ${person.displayName}!`);
                                } catch (err) {
                                  onToast(err instanceof Error ? err.message : 'Could not accept', 'err');
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Accept
                            </button>
                          ) : rel?.status === 'pending' ? (
                            <span className="px-2 text-xs font-medium text-amber-400">Pending</span>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await sendFriendRequest(currentUser, person);
                                  onToast(`Friend request sent to ${person.displayName}`);
                                } catch (err) {
                                  onToast(err instanceof Error ? err.message : 'Failed', 'err');
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-[#dc2626] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#ef4444] transition-colors cursor-pointer"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Add
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* All Friends */}
        {tab === 'all' && (
          <div>
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-white/10 bg-[#141116] px-3 py-2 max-w-md">
              <Search className="h-4 w-4 text-[#8a7f8e]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search friends"
                className="flex-1 bg-transparent text-sm text-white placeholder-[#8a7f8e] focus:outline-none"
              />
            </div>

            <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#8a7f8e] tabular-nums">
              ALL FRIENDS — {friendProfiles.length}
            </div>

            {friendProfiles.length === 0 ? (
              <div className="rounded-xl border border-white/[0.06] bg-[#181519]/60 px-6 py-12 text-center">
                <p className="text-sm font-medium text-[#e6dfe9]">You have no friends added yet.</p>
                <p className="mt-1 text-xs text-[#8a7f8e]">
                  Check Discover or Online to add real EVIL discord members!
                </p>
                <button
                  type="button"
                  onClick={() => setTab('discover')}
                  className="mt-4 rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ef4444] transition-colors cursor-pointer"
                >
                  Browse People
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {friendProfiles.map(({ req, peer }) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-4 py-3 hover:bg-white/[0.03] px-2 rounded-lg transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onViewProfile(peer)}
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <Avatar
                        name={peer.displayName}
                        color={peer.avatarColor}
                        photoURL={peer.photoURL}
                        size="lg"
                        status={getEffectiveStatus(peer, nowMs)}
                        showStatus
                        borderColor="#201c22"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-white hover:underline">
                            {peer.displayName}
                          </span>
                          {isOwnerProfile(peer) && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-[#dc2626]/25 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#ff8f8f]">
                              <Crown className="h-2.5 w-2.5" />
                              OWNER
                            </span>
                          )}
                          <span className="truncate text-xs text-[#8a7f8e]">@{peer.username}</span>
                        </div>
                        <div className="truncate text-xs text-[#b9b0bc]">
                          {formatLastSeen(peer, nowMs)}
                          {peer.customStatus ? ` · ${peer.customStatus}` : ''}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      {isAppOwner && (
                        <button
                          type="button"
                          onClick={() => onViewProfile(peer)}
                          title={`Owner Edit ${peer.displayName}'s profile & PFP`}
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#dc2626]/20 text-[#ff9b9b] hover:bg-[#dc2626] hover:text-white transition-colors cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {onStartCall && (
                        <button
                          type="button"
                          onClick={() => onStartCall(peer)}
                          title={`Call ${peer.displayName}`}
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-[#141116] text-[#e6dfe9] hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                        >
                          <Phone className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onStartDm(peer)}
                        title="Send Message"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#141116] text-[#e6dfe9] hover:bg-[#dc2626] hover:text-white transition-colors cursor-pointer"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await removeFriendEdge(req.id);
                          onToast(`Removed ${peer.displayName} from friends`);
                        }}
                        title="Remove Friend"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#141116] text-[#8a7f8e] hover:bg-red-600/25 hover:text-red-300 transition-colors cursor-pointer"
                      >
                        <UserMinus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Pending Requests */}
        {tab === 'pending' && (
          <div className="space-y-6">
            <div>
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#8a7f8e] tabular-nums">
                INCOMING — {incomingPending.length}
              </div>
              {incomingPending.length === 0 ? (
                <p className="text-sm text-[#8a7f8e]">No incoming friend requests.</p>
              ) : (
                <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                  {incomingPending.map((req) => (
                    <div key={req.id} className="flex items-center justify-between gap-4 py-3">
                      <div>
                        <div className="text-sm font-semibold text-white">{req.senderName}</div>
                        <div className="text-xs text-[#8a7f8e]">@{req.senderUsername} · Incoming</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await respondFriendRequest(req.id, 'accepted');
                              onToast(`Accepted ${req.senderName}'s request!`);
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : 'Could not accept', 'err');
                            }
                          }}
                          title="Accept"
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await respondFriendRequest(req.id, 'declined');
                              onToast('Declined friend request');
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : 'Could not decline', 'err');
                            }
                          }}
                          title="Decline"
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#8a7f8e] tabular-nums">
                OUTGOING — {outgoingPending.length}
              </div>
              {outgoingPending.length === 0 ? (
                <p className="text-sm text-[#8a7f8e]">No outgoing friend requests.</p>
              ) : (
                <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                  {outgoingPending.map((req) => (
                    <div key={req.id} className="flex items-center justify-between gap-4 py-3">
                      <div>
                        <div className="text-sm font-semibold text-white">{req.receiverName}</div>
                        <div className="text-xs text-[#8a7f8e]">@{req.receiverUsername} · Pending</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await removeFriendEdge(req.id);
                          onToast('Canceled friend request');
                        }}
                        className="rounded-md bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-[#e6dfe9] hover:bg-red-600/25 hover:text-red-300 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Discover Tab */}
        {tab === 'discover' && (
          <div>
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-white/10 bg-[#141116] px-3 py-2 max-w-md">
              <Search className="h-4 w-4 text-[#8a7f8e]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter members by name or code..."
                className="flex-1 bg-transparent text-sm text-white placeholder-[#8a7f8e] focus:outline-none"
              />
            </div>

            <div className="mb-3 text-[11px] font-semibold tracking-wider text-[#8a7f8e] tabular-nums">
              PEOPLE ON EVIL DISCORD — {filteredDiscover.length}
            </div>
            {filteredDiscover.length === 0 ? (
              <div className="rounded-xl border border-white/[0.06] bg-[#181519]/60 px-6 py-10 text-center text-sm text-[#8a7f8e]">
                No matching members found yet. Share the app URL so friends can sign in and appear here!
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredDiscover.map((person) => {
                  const rel = relationshipFor(person.uid);
                  return (
                    <div
                      key={person.uid}
                      className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#181519]"
                    >
                      <div
                        className="h-10 w-full"
                        style={{
                          background: `linear-gradient(135deg, ${person.bannerColor || '#7f1d1d'}, #141116)`,
                        }}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 pb-3.5 -mt-4">
                        <button
                          type="button"
                          onClick={() => onViewProfile(person)}
                          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                        >
                          <div className="rounded-full border-[3px] border-[#181519]">
                            <Avatar
                              name={person.displayName}
                              color={person.avatarColor}
                              photoURL={person.photoURL}
                              size="lg"
                              status={getEffectiveStatus(person, nowMs)}
                              showStatus
                              borderColor="#181519"
                            />
                          </div>
                          <div className="min-w-0 pt-3">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-white hover:underline">
                                {person.displayName}
                              </span>
                              {isOwnerProfile(person) && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#dc2626]/25 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#ff8f8f]">
                                  <Crown className="h-2.5 w-2.5" />
                                  OWNER
                                </span>
                              )}
                            </div>
                            <div className="truncate text-xs text-[#8a7f8e]">
                              @{person.username} · {formatLastSeen(person, nowMs)}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0 pt-3">
                          {isAppOwner && (
                            <button
                              type="button"
                              onClick={() => onViewProfile(person)}
                              title={`Owner Edit ${person.displayName}'s profile & PFP`}
                              className="rounded-md bg-[#dc2626]/20 p-2 text-[#ff9b9b] hover:bg-[#dc2626] hover:text-white transition-colors cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {onStartCall && (
                            <button
                              type="button"
                              onClick={() => onStartCall(person)}
                              title={`Call ${person.displayName}`}
                              className="rounded-md bg-white/[0.07] p-2 text-[#e6dfe9] hover:bg-emerald-600/30 hover:text-emerald-300 transition-colors cursor-pointer"
                            >
                              <Phone className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onStartDm(person)}
                            title="Message"
                            className="rounded-md bg-white/[0.07] p-2 text-[#e6dfe9] hover:bg-white/[0.15] transition-colors cursor-pointer"
                          >
                            <MessageSquare className="h-4 w-4" />
                          </button>
                          {rel?.status === 'accepted' ? (
                            <span className="px-2 text-xs font-medium text-emerald-400">Friends</span>
                          ) : rel?.status === 'pending' && rel.receiverId === currentUser.uid ? (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await respondFriendRequest(rel.id, 'accepted');
                                  onToast(`You are now friends with ${person.displayName}!`);
                                } catch (err) {
                                  onToast(err instanceof Error ? err.message : 'Could not accept', 'err');
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Accept
                            </button>
                          ) : rel?.status === 'pending' ? (
                            <span className="px-2 text-xs font-medium text-amber-400">Pending</span>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await sendFriendRequest(currentUser, person);
                                  onToast(`Friend request sent to ${person.displayName}`);
                                } catch (err) {
                                  onToast(err instanceof Error ? err.message : 'Failed', 'err');
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-[#dc2626] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#ef4444] transition-colors cursor-pointer"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Add
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Owner-Only: All Servers Console */}
        {tab === 'servers' && isAppOwner && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-display text-lg font-bold text-white">
                  <Crown className="h-5 w-5 text-[#ff8f8f]" />
                  <span>All Servers</span>
                </div>
                <p className="text-xs text-[#8a7f8e]">
                  Verified owner access — open, edit, moderate messages, or delete any server on EVIL discord.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRefreshAllServers?.()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#181519] px-3 py-1.5 text-xs font-medium text-[#e6dfe9] hover:bg-white/10 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>

            {allServers.length === 0 ? (
              <div className="rounded-xl border border-white/[0.06] bg-[#181519]/60 px-6 py-10 text-center text-sm text-[#8a7f8e]">
                No servers found yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {allServers.map((srv) => {
                  const ownerProfile = profilesMap[srv.ownerId];
                  return (
                    <div
                      key={srv.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#181519] p-4"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-extrabold text-white"
                          style={{ backgroundColor: srv.accentColor || '#dc2626' }}
                        >
                          {srv.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-display text-sm font-bold text-white">
                            {srv.name}
                          </div>
                          <div className="truncate text-xs text-[#8a7f8e]">
                            Owner: {ownerProfile ? `${ownerProfile.displayName} (@${ownerProfile.username})` : srv.ownerId.slice(0, 10)}
                          </div>
                          <div className="mt-0.5 font-mono-code text-[11px] text-[#ff8f8f]">
                            invite:{srv.inviteCode}
                          </div>
                          {srv.description && (
                            <p className="mt-1 line-clamp-2 text-xs text-[#b9b0bc]">
                              {srv.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.06] pt-3">
                        {onOpenServer && (
                          <button
                            type="button"
                            onClick={() => onOpenServer(srv.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/[0.15] cursor-pointer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Open
                          </button>
                        )}
                        {onEditServer && (
                          <button
                            type="button"
                            onClick={() => onEditServer(srv)}
                            className="inline-flex items-center gap-1 rounded-md bg-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/[0.15] cursor-pointer"
                          >
                            <Settings className="h-3.5 w-3.5" />
                            Edit
                          </button>
                        )}
                        {onDeleteServer && (
                          <button
                            type="button"
                            onClick={() => onDeleteServer(srv)}
                            className="inline-flex items-center gap-1 rounded-md bg-red-600/20 px-2.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-600 hover:text-white cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
