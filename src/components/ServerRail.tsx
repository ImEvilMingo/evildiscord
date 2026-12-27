import { Compass, Plus } from 'lucide-react';
import { BRAND_IMAGES, getInitials, getServerIconSrc } from '../lib/constants';
import type { ActiveView, UserServerMembership } from '../types/app';

interface ServerRailProps {
  memberships: UserServerMembership[];
  activeView: ActiveView;
  pendingRequestCount: number;
  onSelectFriends: () => void;
  onSelectServer: (serverId: string) => void;
  onOpenCreateServer: () => void;
  onOpenJoinServer: () => void;
}

export function ServerRail({
  memberships,
  activeView,
  pendingRequestCount,
  onSelectFriends,
  onSelectServer,
  onOpenCreateServer,
  onOpenJoinServer,
}: ServerRailProps) {
  const isHome = activeView.kind === 'friends' || activeView.kind === 'dm';

  return (
    <nav
      aria-label="Servers"
      className="flex h-full w-[64px] sm:w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-[#100e11] py-3 border-r border-white/[0.05]"
    >
      {/* Home / Direct Messages Button */}
      <div className="relative flex w-full items-center justify-center">
        <span
          className={`absolute left-0 w-1 rounded-r-full bg-[#ef4444] transition-all duration-150 ${
            isHome ? 'h-9' : 'h-0'
          }`}
        />
        <button
          type="button"
          onClick={onSelectFriends}
          title="EVIL discord — Friends & Direct Messages"
          className={`group relative flex h-12 w-12 items-center justify-center overflow-hidden transition-all duration-150 cursor-pointer ${
            isHome ? 'rounded-2xl ring-2 ring-[#dc2626]' : 'rounded-[24px] hover:rounded-2xl'
          }`}
        >
          <img
            src={BRAND_IMAGES.mark}
            alt="EVIL discord Home"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          {pendingRequestCount > 0 && (
            <span className="absolute -bottom-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-[#100e11] bg-[#dc2626] px-1 text-[10px] font-bold text-white tabular-nums">
              {pendingRequestCount}
            </span>
          )}
        </button>
      </div>

      <div className="mx-auto my-1 h-[2px] w-8 rounded-full bg-white/10" />

      {/* Server Icons */}
      {memberships.map((srv) => {
        const active = activeView.kind === 'server' && activeView.serverId === srv.serverId;
        const iconSrc = getServerIconSrc(srv.iconKey);
        return (
          <div key={srv.serverId} className="relative flex w-full items-center justify-center">
            <span
              className={`absolute left-0 w-1 rounded-r-full bg-white transition-all duration-150 ${
                active ? 'h-9' : 'h-0'
              }`}
            />
            <button
              type="button"
              onClick={() => onSelectServer(srv.serverId)}
              title={srv.serverName}
              className={`flex h-12 w-12 items-center justify-center overflow-hidden font-display text-sm font-bold text-white transition-all duration-150 cursor-pointer ${
                active
                  ? 'rounded-2xl ring-2 ring-[#dc2626]'
                  : 'rounded-[24px] hover:rounded-2xl hover:ring-1 hover:ring-white/25'
              }`}
              style={{ backgroundColor: iconSrc ? '#181519' : srv.accentColor }}
            >
              {iconSrc ? (
                <img
                  src={iconSrc}
                  alt={srv.serverName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{getInitials(srv.serverName)}</span>
              )}
            </button>
          </div>
        );
      })}

      {/* Add Server */}
      <button
        type="button"
        onClick={onOpenCreateServer}
        title="Create a Server"
        className="flex h-12 w-12 items-center justify-center rounded-[24px] bg-[#1e1a20] text-[#ef4444] hover:rounded-2xl hover:bg-[#dc2626] hover:text-white transition-all duration-150 cursor-pointer"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Join Server by Invite */}
      <button
        type="button"
        onClick={onOpenJoinServer}
        title="Join Server with Invite Code"
        className="flex h-12 w-12 items-center justify-center rounded-[24px] bg-[#1e1a20] text-[#b9b0bc] hover:rounded-2xl hover:bg-white/15 hover:text-white transition-all duration-150 cursor-pointer"
      >
        <Compass className="h-5 w-5" />
      </button>
    </nav>
  );
}
