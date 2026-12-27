import {
  Check,
  Copy,
  CornerUpLeft,
  Crown,
  MoreHorizontal,
  Pencil,
  Pin,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { QUICK_EMOJIS } from '../lib/constants';
import { isOwnerProfile } from '../lib/presence';
import { formatMessagePreview, LinkPreviewCards, RichMessageContent } from '../lib/richText';
import type { ChannelDoc, MessageDoc, MessageReaction, UserProfile } from '../types/app';
import { Avatar } from './Avatar';

interface MessageItemProps {
  message: MessageDoc;
  authorProfile?: UserProfile;
  grouped: boolean;
  currentUid: string;
  canPinOrDelete: boolean;
  isAppOwner?: boolean;
  channels?: ChannelDoc[];
  reactions: MessageReaction[];
  onChannelClick?: (channelId: string) => void;
  onInviteClick?: (inviteCode: string) => void;
  onReply: (msg: MessageDoc) => void;
  onEdit: (msgId: string, newContent: string) => Promise<void>;
  onDelete: (msgId: string) => Promise<void>;
  onTogglePin: (msg: MessageDoc) => Promise<void>;
  onToggleReaction: (msgId: string, emoji: string, hasReacted: boolean) => Promise<void>;
  onCopyText: (text: string) => void;
  onAuthorClick?: (uid: string) => void;
}

function formatMessageTime(ts: MessageDoc['createdAt']): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  const d = ts.toDate();
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (isToday) return `Today at ${timeStr}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${timeStr}`;
}

export function MessageItem({
  message,
  authorProfile,
  grouped,
  currentUid,
  canPinOrDelete,
  isAppOwner = false,
  channels,
  reactions,
  onChannelClick,
  onInviteClick,
  onReply,
  onEdit,
  onDelete,
  onTogglePin,
  onToggleReaction,
  onCopyText,
  onAuthorClick,
}: MessageItemProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);

  const isAuthor = message.authorId === currentUid;
  const authorIsAppOwner = isOwnerProfile(authorProfile);
  const canEdit = isAuthor || isAppOwner;
  const canModerate = canPinOrDelete || isAppOwner;

  // Group reactions by emoji
  const groupedReactions = reactions.reduce<Record<string, { count: number; mine: boolean }>>(
    (acc, r) => {
      if (!acc[r.emoji]) acc[r.emoji] = { count: 0, mine: false };
      acc[r.emoji].count += 1;
      if (r.uid === currentUid) acc[r.emoji].mine = true;
      return acc;
    },
    {}
  );

  const handleSaveEdit = async () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === message.content) {
      setEditing(false);
      setDraft(message.content);
      return;
    }
    setSaving(true);
    try {
      await onEdit(message.id, trimmed);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRowClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (editing) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('a, button, input, textarea, audio, [data-no-msg-toggle]')) return;
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    setActionsOpen((v) => !v);
  };

  return (
    <div
      onClick={handleRowClick}
      className={`group relative px-3 sm:px-4 hover:bg-white/[0.025] transition-colors ${
        grouped && !message.replyToId ? 'py-0.5' : 'mt-3.5 pt-1 pb-0.5'
      } ${message.pinned ? 'bg-red-950/15' : ''} ${actionsOpen ? 'bg-white/[0.03]' : ''}`}
    >
      {/* Reply preview header */}
      {message.replyToId && (
        <div className="mb-1 ml-[48px] flex items-center gap-1.5 text-[12px] text-[#8a7f8e]">
          <CornerUpLeft className="h-3.5 w-3.5 shrink-0 text-[#b9b0bc]" />
          <span className="font-semibold text-[#e6dfe9]">{message.replyToAuthor}</span>
          <span className="truncate max-w-[380px]">{formatMessagePreview(message.replyToPreview)}</span>
        </div>
      )}

      <div className="flex items-start gap-3">
        {/* Avatar / Hover Time */}
        {grouped && !message.replyToId ? (
          <div className="w-9 shrink-0 pt-1 text-right text-[10px] text-transparent group-hover:text-[#8a7f8e] select-none tabular-nums">
            {message.createdAt && typeof message.createdAt.toDate === 'function'
              ? message.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : ''}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onAuthorClick?.(message.authorId)}
            className="mt-0.5 shrink-0 cursor-pointer"
          >
            <Avatar
              name={authorProfile?.displayName || message.authorName}
              color={authorProfile?.avatarColor || message.authorAvatarColor}
              photoURL={authorProfile ? authorProfile.photoURL : message.authorPhotoURL}
              size="md"
            />
          </button>
        )}

        {/* Content */}
        <div className="min-w-0 flex-1">
          {(!grouped || message.replyToId) && (
            <div className="mb-0.5 flex items-baseline gap-2">
              <button
                type="button"
                onClick={() => onAuthorClick?.(message.authorId)}
                className={`font-display text-[15px] font-semibold hover:underline cursor-pointer ${
                  authorIsAppOwner ? 'text-[#ff8f8f]' : 'text-white'
                }`}
              >
                {authorProfile?.displayName || message.authorName}
              </button>
              {authorIsAppOwner && (
                <span
                  title="EVIL discord Owner"
                  className="inline-flex items-center gap-0.5 rounded bg-[#dc2626]/25 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#ff8f8f]"
                >
                  <Crown className="h-2.5 w-2.5" />
                  OWNER
                </span>
              )}
              <span className="text-[11px] text-[#8a7f8e] tabular-nums">
                {formatMessageTime(message.createdAt)}
              </span>
              {message.pinned && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[#ff7373]">
                  <Pin className="h-3 w-3" /> Pinned
                </span>
              )}
            </div>
          )}

          {editing ? (
            <div className="mt-1 space-y-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSaveEdit();
                  }
                  if (e.key === 'Escape') {
                    setEditing(false);
                    setDraft(message.content);
                  }
                }}
                rows={2}
                className="w-full rounded-lg border border-red-500/40 bg-[#141116] px-3 py-2 text-sm text-white focus:outline-none"
              />
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveEdit}
                  className="inline-flex items-center gap-1 rounded bg-[#dc2626] px-2.5 py-1 font-semibold text-white hover:bg-[#ef4444] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" /> Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setDraft(message.content);
                  }}
                  className="inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-1 text-[#e6dfe9] hover:bg-white/15 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <RichMessageContent
                content={message.content}
                channels={channels}
                onChannelClick={onChannelClick}
                onInviteClick={onInviteClick}
              />
              {message.edited && (
                <span className="text-[11px] text-[#8a7f8e]"> (edited)</span>
              )}
              <LinkPreviewCards
                content={message.content}
                onInviteClick={onInviteClick}
              />
            </>
          )}

          {/* Reactions Bar */}
          {Object.keys(groupedReactions).length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {Object.entries(groupedReactions).map(([emoji, info]) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => void onToggleReaction(message.id, emoji, info.mine)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs transition-colors cursor-pointer tabular-nums ${
                    info.mine
                      ? 'border-red-500/50 bg-red-600/20 text-white'
                      : 'border-white/10 bg-[#181519] text-[#b9b0bc] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span>{emoji}</span>
                  <span className="font-medium">{info.count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Always-accessible subtle action toggle for touch & click users */}
      {!editing && !actionsOpen && !pickerOpen && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setActionsOpen(true);
          }}
          title="Message actions (edit, delete, reply, react)"
          aria-label="Message actions"
          className="absolute right-2 sm:right-3 top-1 z-[5] flex h-7 w-7 items-center justify-center rounded-md text-[#8a7f8e] opacity-65 hover:bg-white/10 hover:text-white hover:opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity cursor-pointer"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      )}

      {/* Action Toolbar (visible on hover on desktop, or when clicked/tapped anywhere) */}
      {!editing && (
        <>
          {(actionsOpen || pickerOpen) && (
            <div
              className="fixed inset-0 z-[8] md:hidden"
              onClick={(e) => {
                e.stopPropagation();
                setActionsOpen(false);
                setPickerOpen(false);
              }}
            />
          )}
          <div
            data-no-msg-toggle
            onClick={(e) => e.stopPropagation()}
            className={`absolute -top-3 right-2 sm:right-4 z-10 flex items-center gap-0.5 rounded-lg border border-white/15 bg-[#181519] p-0.5 shadow-xl transition-opacity ${
              pickerOpen || actionsOpen
                ? 'opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none md:group-hover:opacity-100 md:group-hover:pointer-events-auto'
            }`}
          >
            <div className="relative">
              <button
                type="button"
                onClick={() => setPickerOpen((v) => !v)}
                title="Add Reaction"
                className="rounded p-1.5 text-[#b9b0bc] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <SmilePlus className="h-4 w-4" />
              </button>
              {pickerOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setPickerOpen(false)} />
                  <div className="absolute right-0 top-8 z-20 flex items-center gap-1 rounded-lg border border-white/10 bg-[#120f14] p-1.5 shadow-2xl">
                    {QUICK_EMOJIS.map((emoji) => {
                      const mine = Boolean(groupedReactions[emoji]?.mine);
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setPickerOpen(false);
                            setActionsOpen(false);
                            void onToggleReaction(message.id, emoji, mine);
                          }}
                          className="rounded p-1 text-base hover:bg-white/10 cursor-pointer"
                        >
                          {emoji}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setActionsOpen(false);
                onReply(message);
              }}
              title="Reply"
              className="rounded p-1.5 text-[#b9b0bc] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <CornerUpLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setActionsOpen(false);
                onCopyText(message.content);
              }}
              title="Copy Text"
              className="rounded p-1.5 text-[#b9b0bc] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <Copy className="h-4 w-4" />
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setActionsOpen(false);
                  setPickerOpen(false);
                  setDraft(message.content);
                  setEditing(true);
                }}
                title={isAuthor ? 'Edit message' : 'Owner Edit'}
                aria-label={isAuthor ? 'Edit message' : 'Owner Edit'}
                className="rounded p-1.5 text-[#ff9b9b] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {canModerate && (
              <button
                type="button"
                onClick={() => {
                  setActionsOpen(false);
                  void onTogglePin(message);
                }}
                title={message.pinned ? 'Unpin' : 'Pin'}
                className={`rounded p-1.5 hover:bg-white/10 cursor-pointer ${
                  message.pinned ? 'text-[#ff7373]' : 'text-[#b9b0bc] hover:text-white'
                }`}
              >
                <Pin className="h-4 w-4" />
              </button>
            )}
            {(isAuthor || canModerate) && (
              <button
                type="button"
                onClick={() => {
                  setActionsOpen(false);
                  void onDelete(message.id);
                }}
                title={isAuthor ? 'Delete message' : 'Owner Delete'}
                aria-label={isAuthor ? 'Delete message' : 'Owner Delete'}
                className="rounded p-1.5 text-[#b9b0bc] hover:bg-red-600/20 hover:text-red-400 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            {actionsOpen && (
              <button
                type="button"
                onClick={() => {
                  setActionsOpen(false);
                  setPickerOpen(false);
                }}
                title="Close menu"
                className="rounded p-1.5 text-[#8a7f8e] hover:bg-white/10 hover:text-white cursor-pointer md:hidden"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
