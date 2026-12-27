import { Crown } from 'lucide-react';
import { getEffectiveStatus, isOwnerProfile, isUserEffectivelyOnline } from '../lib/presence';
import type { ServerMember, UserProfile } from '../types/app';
import { Avatar } from './Avatar';

interface MemberListProps {
  members: ServerMember[];
  profilesMap: Record<string, UserProfile>;
  presenceNow?: number;
  onSelectMember: (uid: string, memberFallback: ServerMember) => void;
}

export function MemberList({ members, profilesMap, presenceNow, onSelectMember }: MemberListProps) {
  const nowMs = presenceNow ?? Date.now();
  const enriched = members.map((m) => ({
    member: m,
    profile: profilesMap[m.uid],
  }));

  const online = enriched.filter(({ profile }) => isUserEffectivelyOnline(profile, nowMs));
  const offline = enriched.filter(({ profile }) => !isUserEffectivelyOnline(profile, nowMs));

  const renderRow = ({ member, profile }: { member: ServerMember; profile?: UserProfile }) => {
    const appOwner = isOwnerProfile(profile || { usernameLower: member.username.toLowerCase() });
    const effectiveStatus = getEffectiveStatus(profile, nowMs);
    return (
      <button
        key={member.uid}
        type="button"
        onClick={() => onSelectMember(member.uid, member)}
        className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
      >
        <Avatar
          name={profile?.displayName || member.displayName}
          color={profile?.avatarColor || member.avatarColor}
          photoURL={profile?.photoURL || member.photoURL}
          size="sm"
          status={effectiveStatus}
          showStatus
          borderColor="#181519"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`truncate text-[14px] font-medium ${
                appOwner || member.role === 'owner' ? 'text-[#ff8f8f]' : 'text-[#e6dfe9]'
              }`}
            >
              {profile?.displayName || member.displayName}
            </span>
            {appOwner ? (
              <span
                title="EVIL discord Owner"
                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#dc2626]/25 px-1 py-0.5 text-[9px] font-bold tracking-wider text-[#ff8f8f]"
              >
                <Crown className="h-2.5 w-2.5" />
                OWNER
              </span>
            ) : member.role === 'owner' ? (
              <span title="Server Owner">
                <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              </span>
            ) : null}
          </div>
          {profile?.customStatus && (
            <div className="truncate text-[11px] text-[#8a7f8e]">{profile.customStatus}</div>
          )}
        </div>
      </button>
    );
  };

  return (
    <aside className="hidden h-full w-[240px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.06] bg-[#181519] px-2.5 py-4 lg:flex">
      {online.length > 0 && (
        <div className="mb-4">
          <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-[#8a7f8e] tabular-nums">
            ONLINE — {online.length}
          </div>
          <div className="space-y-0.5">{online.map(renderRow)}</div>
        </div>
      )}
      {offline.length > 0 && (
        <div>
          <div className="mb-1.5 px-2 text-[11px] font-semibold tracking-wider text-[#8a7f8e] tabular-nums">
            OFFLINE — {offline.length}
          </div>
          <div className="space-y-0.5 opacity-60">{offline.map(renderRow)}</div>
        </div>
      )}
    </aside>
  );
}
