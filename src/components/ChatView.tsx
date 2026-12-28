import {
  Code,
  EyeOff,
  Hash,
  Link2,
  Loader2,
  Menu,
  Mic,
  Phone,
  Pin,
  Search,
  Send,
  Smile,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  BOT_IDENTITY,
  type BotMessage,
  generateBotReply,
  isInstantUtilityCommand,
  loadBotPrefs,
  sendBotChatRequest,
  STYLE_META,
} from '../lib/botPersona';
import { QUICK_EMOJIS } from '../lib/constants';
import { formatDuration } from '../lib/notifications';
import { formatLastSeen, getEffectiveStatus } from '../lib/presence';
import { type ChannelDoc, LIMITS, type MessageDoc, type MessageReaction, type UserProfile } from '../types/app';
import { Avatar } from './Avatar';
import { MessageItem } from './MessageItem';

interface ChatViewProps {
  mode: 'channel' | 'dm';
  title: string;
  subtitle?: string;
  dmPeer?: UserProfile | null;
  channels?: ChannelDoc[];
  messages: MessageDoc[];
  reactionsByMessage: Record<string, MessageReaction[]>;
  profilesMap: Record<string, UserProfile>;
  currentUid: string;
  isServerOwner: boolean;
  isAppOwner?: boolean;
  presenceNow?: number;
  showMemberToggle: boolean;
  membersOpen: boolean;
  onToggleMembers: () => void;
  onChannelClick?: (channelId: string) => void;
  onInviteClick?: (inviteCode: string) => void;
  onSendMessage: (
    content: string,
    replyTo: { id: string; authorName: string; preview: string } | null
  ) => Promise<void>;
  onEditMessage: (msgId: string, content: string) => Promise<void>;
  onDeleteMessage: (msgId: string) => Promise<void>;
  onTogglePin: (msg: MessageDoc) => Promise<void>;
  onToggleReaction: (msgId: string, emoji: string, hasReacted: boolean) => Promise<void>;
  onCopyText: (text: string) => void;
  onAuthorClick?: (uid: string) => void;
  onStartCall?: (peer: UserProfile) => void;
  onSendVoiceMessage?: (
    clip: { mimeType: string; durationSec: number; dataBase64: string },
    replyTo: { id: string; authorName: string; preview: string } | null
  ) => Promise<void>;
  activeCallPeerId?: string | null;
  onOpenMobileMenu?: () => void;
  onBotTestNotification?: () => void;
  notificationSlot?: React.ReactNode;
}

const PREFERRED_RECORD_MIMES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/ogg',
  'audio/mp4',
  'audio/wav',
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export function ChatView({
  mode,
  title,
  subtitle,
  dmPeer,
  channels = [],
  messages,
  reactionsByMessage,
  profilesMap,
  currentUid,
  isServerOwner,
  isAppOwner = false,
  presenceNow,
  showMemberToggle,
  membersOpen,
  onToggleMembers,
  onChannelClick,
  onInviteClick,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onTogglePin,
  onToggleReaction,
  onCopyText,
  onAuthorClick,
  onStartCall,
  onSendVoiceMessage,
  activeCallPeerId,
  onOpenMobileMenu,
  onBotTestNotification,
  notificationSlot,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<MessageDoc | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pinsOpen, setPinsOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordLevel, setRecordLevel] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const [ephemeralBotMsgs, setEphemeralBotMsgs] = useState<BotMessage[]>([]);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const cancelRecordingRef = useRef(false);
  const startedAtRef = useRef(0);

  const stopRecordingResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    mediaRecorderRef.current = null;
    setRecording(false);
    setRecordLevel(0);
  };

  useEffect(() => {
    return () => {
      cancelRecordingRef.current = true;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore
      }
      stopRecordingResources();
    };
  }, []);

  const startVoiceRecording = async () => {
    if (!onSendVoiceMessage || recording || uploadingVoice) return;
    setRecordError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecordError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType =
        PREFERRED_RECORD_MIMES.find((m) => {
          try {
            return MediaRecorder.isTypeSupported(m);
          } catch {
            return false;
          }
        }) || '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });

      chunksRef.current = [];
      cancelRecordingRef.current = false;
      startedAtRef.current = Date.now();
      setRecordSeconds(0);
      setRecording(true);

      // Live mic level meter
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (!mediaRecorderRef.current) return;
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) sum += data[i];
            const avg = sum / Math.max(1, data.length);
            setRecordLevel(Math.min(1, avg / 90));
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // Level meter optional
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const shouldCancel = cancelRecordingRef.current;
        const elapsed = Math.max(0.6, (Date.now() - startedAtRef.current) / 1000);
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const parts = [...chunksRef.current];
        chunksRef.current = [];
        stopRecordingResources();

        if (shouldCancel || parts.length === 0) return;

        const blob = new Blob(parts, { type: finalMime });
        if (blob.size < 200) {
          setRecordError('Recording was too short. Hold and speak briefly.');
          return;
        }
        setUploadingVoice(true);
        try {
          const dataBase64 = await blobToBase64(blob);
          await onSendVoiceMessage(
            {
              mimeType: finalMime,
              durationSec: Math.min(LIMITS.AUDIO_RECORD_MAX_SEC, elapsed),
              dataBase64,
            },
            replyTo
              ? {
                  id: replyTo.id,
                  authorName: replyTo.authorName,
                  preview: replyTo.content.slice(0, 120),
                }
              : null
          );
          setReplyTo(null);
        } catch (err) {
          setRecordError(err instanceof Error ? err.message : 'Could not send voice message.');
        } finally {
          setUploadingVoice(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setRecordSeconds(secs);
        if (secs >= LIMITS.AUDIO_RECORD_MAX_SEC) {
          try {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
              mediaRecorderRef.current.stop();
            }
          } catch {
            // Ignore
          }
        }
      }, 250);
    } catch {
      stopRecordingResources();
      setRecordError('Microphone access denied. Allow mic permission in your browser to send voice messages.');
    }
  };

  const finishVoiceRecording = (cancel: boolean) => {
    cancelRecordingRef.current = cancel;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        stopRecordingResources();
      }
    } catch {
      stopRecordingResources();
    }
  };

  const visibleMessages = searchQuery.trim()
    ? messages.filter(
        (m) =>
          m.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.authorName.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : messages;

  const pinnedMessages = messages.filter((m) => m.pinned);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, title]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await onSendMessage(
        trimmed,
        replyTo
          ? {
              id: replyTo.id,
              authorName: replyTo.authorName,
              preview: replyTo.content.slice(0, 120),
            }
          : null
      );
      setInput('');
      setReplyTo(null);
      inputRef.current?.focus();

      // Trigger Evil Discord BOT reply on commands, @evil mentions, !ask/!chat/!bot, or "hamburger"
      const lower = trimmed.toLowerCase();
      const isAiPrompt =
        /^(@evil|!bot\b|!ask\b|!chat\b|!roast\b|!compliment\b|!praise\b|!8ball\b)/i.test(lower) ||
        lower.includes('hamburger');
      const isUtility = isInstantUtilityCommand(trimmed);

      if (isUtility) {
        const senderName = profilesMap[currentUid]?.displayName || 'member';
        const res = generateBotReply(trimmed, senderName);
        if (res.triggerTestNotification) onBotTestNotification?.();
        setEphemeralBotMsgs((prev) => [
          ...prev.slice(-3),
          {
            id: `ebot_${Date.now()}`,
            from: 'bot',
            text: res.reply,
            createdAtMs: Date.now(),
          },
        ]);
      } else if (isAiPrompt) {
        const senderName = profilesMap[currentUid]?.displayName || 'member';
        const cleanedPrompt = trimmed.replace(/^(@evil|!bot|!ask|!chat)\s*/i, '').trim() || trimmed;
        const placeholderId = `ebot_${Date.now()}`;
        setEphemeralBotMsgs((prev) => [
          ...prev.slice(-2),
          {
            id: placeholderId,
            from: 'bot',
            text: 'Evil Discord is thinking...',
            createdAtMs: Date.now(),
          },
        ]);
        void sendBotChatRequest({
          message: cleanedPrompt,
          history: [],
          prefs: loadBotPrefs(),
          userName: senderName,
        })
          .then((reply) => {
            setEphemeralBotMsgs((prev) =>
              prev.map((m) => (m.id === placeholderId ? { ...m, text: reply } : m))
            );
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : 'Could not reach Evil Discord right now.';
            setEphemeralBotMsgs((prev) =>
              prev.map((m) => (m.id === placeholderId ? { ...m, text: msg } : m))
            );
          });
      }
    } finally {
      setSending(false);
    }
  };

  const insertLink = () => {
    const raw = linkUrl.trim();
    if (!raw) return;
    const url = /^https?:\/\//i.test(raw) || raw.startsWith('invite:') ? raw : `https://${raw}`;
    const snippet = linkLabel.trim() ? `[${linkLabel.trim()}](${url})` : url;
    setInput((prev) => (prev ? `${prev} ${snippet}` : snippet));
    setLinkLabel('');
    setLinkUrl('');
    setLinkModalOpen(false);
    inputRef.current?.focus();
  };

  const wrapSelection = (left: string, right: string, placeholder: string) => {
    const el = inputRef.current;
    if (!el) {
      setInput((p) => `${p}${left}${placeholder}${right}`);
      return;
    }
    const start = el.selectionStart ?? input.length;
    const end = el.selectionEnd ?? input.length;
    const sel = input.slice(start, end) || placeholder;
    const next = input.slice(0, start) + left + sel + right + input.slice(end);
    setInput(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + left.length, start + left.length + sel.length);
    }, 0);
  };

  return (
    <div className="relative flex h-full flex-1 flex-col bg-[#201c22] min-w-0">
      {/* Header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-2.5 sm:px-4">
        <div className="flex items-center gap-2 min-w-0">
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
          {mode === 'dm' && dmPeer ? (
            <Avatar
              name={dmPeer.displayName}
              color={dmPeer.avatarColor}
              photoURL={dmPeer.photoURL}
              size="xs"
              status={getEffectiveStatus(dmPeer, presenceNow)}
              showStatus
              borderColor="#201c22"
            />
          ) : (
            <Hash className="h-5 w-5 shrink-0 text-[#8a7f8e]" />
          )}
          <h2 className="truncate font-display text-[15px] font-bold text-white">
            {title}
          </h2>
          {(subtitle || (mode === 'dm' && dmPeer)) && (
            <>
              <span className="hidden h-4 w-px bg-white/15 sm:inline-block" />
              <span className="hidden truncate text-xs text-[#8a7f8e] sm:inline">
                {mode === 'dm' && dmPeer
                  ? `${formatLastSeen(dmPeer, presenceNow)}${dmPeer.customStatus ? ` · ${dmPeer.customStatus}` : ''}`
                  : subtitle}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {mode === 'dm' && dmPeer && onStartCall && (
            <button
              type="button"
              onClick={() => onStartCall(dmPeer)}
              title={`Start voice call with ${dmPeer.displayName}`}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeCallPeerId === dmPeer.uid
                  ? 'bg-emerald-600/25 text-emerald-300'
                  : 'text-[#b9b0bc] hover:bg-emerald-600/20 hover:text-emerald-300'
              }`}
            >
              <Phone className="h-4 w-4" />
              <span className="hidden sm:inline">
                {activeCallPeerId === dmPeer.uid ? 'In Call' : 'Call'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPinsOpen((v) => !v)}
            title="Pinned Messages"
            className={`rounded-md p-1.5 transition-colors cursor-pointer ${
              pinsOpen ? 'bg-white/15 text-white' : 'text-[#b9b0bc] hover:bg-white/10 hover:text-white'
            }`}
          >
            <Pin className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              setSearchQuery('');
            }}
            title="Search Messages"
            className={`rounded-md p-1.5 transition-colors cursor-pointer ${
              searchOpen ? 'bg-white/15 text-white' : 'text-[#b9b0bc] hover:bg-white/10 hover:text-white'
            }`}
          >
            <Search className="h-4 w-4" />
          </button>
          {showMemberToggle && (
            <button
              type="button"
              onClick={onToggleMembers}
              title="Toggle Member List"
              className={`hidden rounded-md p-1.5 transition-colors cursor-pointer lg:flex ${
                membersOpen ? 'bg-white/15 text-white' : 'text-[#b9b0bc] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Users className="h-4 w-4" />
            </button>
          )}
          {notificationSlot}
        </div>
      </header>

      {/* Search Bar */}
      {searchOpen && (
        <div className="flex items-center gap-2 border-b border-white/[0.06] bg-[#181519] px-4 py-2">
          <Search className="h-4 w-4 text-[#8a7f8e]" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter messages or URLs in this channel..."
            className="flex-1 bg-transparent text-sm text-white placeholder-[#8a7f8e] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs text-[#b9b0bc] hover:text-white cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* Pinned Messages Popover */}
      {pinsOpen && (
        <div className="absolute right-4 top-14 z-20 w-[340px] max-w-[calc(100%-2rem)] rounded-xl border border-white/10 bg-[#141116] p-3.5 shadow-2xl">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold tracking-wider text-white">
              PINNED MESSAGES ({pinnedMessages.length})
            </span>
            <button
              type="button"
              onClick={() => setPinsOpen(false)}
              className="rounded p-1 text-[#8a7f8e] hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {pinnedMessages.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#8a7f8e]">
              No pinned messages yet. Hover a message and click Pin.
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {pinnedMessages.map((pm) => (
                <div
                  key={pm.id}
                  className="rounded-lg border border-white/[0.07] bg-[#1b171e] p-2.5 text-xs"
                >
                  <div className="font-semibold text-white">{pm.authorName}</div>
                  <div className="mt-1 text-[#d1c9d4] break-words line-clamp-3">{pm.content}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto pb-4">
        <div className="px-4 pt-8 pb-4 border-b border-white/[0.05] mb-2">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.07] text-[#ff7373]">
            {mode === 'dm' && dmPeer ? (
              <Avatar
                name={dmPeer.displayName}
                color={dmPeer.avatarColor}
                photoURL={dmPeer.photoURL}
                size="xl"
              />
            ) : (
              <Hash className="h-8 w-8" />
            )}
          </div>
          <h3 className="font-display text-2xl font-bold text-white">
            {mode === 'dm' ? title : `Welcome to #${title}!`}
          </h3>
          <p className="mt-1 text-sm text-[#8a7f8e]">
            {mode === 'dm'
              ? `This is the start of your direct message history with ${title}. Paste any URL to create a clickable link.`
              : subtitle || `This is the start of the #${title} channel. Paste URLs, markdown links [Title](https://...), or invite codes!`}
          </p>
        </div>

        {visibleMessages.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-[#8a7f8e]">
            {searchQuery
              ? `No messages matching "${searchQuery}".`
              : 'Send the first message below — try sharing a clickable link!'}
          </div>
        ) : (
          visibleMessages.map((msg, idx) => {
            const prev = visibleMessages[idx - 1];
            const prevTs = prev?.createdAt && typeof prev.createdAt.toDate === 'function' ? prev.createdAt.toDate().getTime() : 0;
            const curTs = msg.createdAt && typeof msg.createdAt.toDate === 'function' ? msg.createdAt.toDate().getTime() : 0;
            const grouped = Boolean(prev && prev.authorId === msg.authorId && Math.abs(curTs - prevTs) < 5 * 60 * 1000);
            return (
              <MessageItem
                key={msg.id}
                message={msg}
                authorProfile={profilesMap[msg.authorId]}
                grouped={grouped}
                currentUid={currentUid}
                canPinOrDelete={isServerOwner || isAppOwner || msg.authorId === currentUid}
                isAppOwner={isAppOwner}
                channels={channels}
                reactions={reactionsByMessage[msg.id] || []}
                onChannelClick={onChannelClick}
                onInviteClick={onInviteClick}
                onReply={(m) => {
                  setReplyTo(m);
                  inputRef.current?.focus();
                }}
                onEdit={onEditMessage}
                onDelete={onDeleteMessage}
                onTogglePin={onTogglePin}
                onToggleReaction={onToggleReaction}
                onCopyText={onCopyText}
                onAuthorClick={onAuthorClick}
              />
            );
          })
        )}

        {ephemeralBotMsgs.map((bm) => (
          <div
            key={bm.id}
            className="mx-1 mt-3 rounded-xl border border-red-500/30 bg-[#171219] px-3.5 py-2.5 shadow-lg"
          >
            <div className="flex items-start gap-2.5">
              <Avatar
                name={BOT_IDENTITY.name}
                color="#dc2626"
                photoURL={BOT_IDENTITY.avatar}
                size="xs"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[#ff7373]">{BOT_IDENTITY.name}</span>
                    <span className="rounded bg-[#dc2626] px-1 py-0.5 text-[9px] font-bold text-white">BOT</span>
                    <span className={`hidden sm:inline rounded border px-1 py-0.5 text-[9px] text-[#b9b0bc] ${STYLE_META.normal.badgeClass}`}>
                      Only you can see this
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEphemeralBotMsgs((prev) => prev.filter((x) => x.id !== bm.id))}
                    className="rounded p-0.5 text-[#8a7f8e] hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#e6dfe9]">
                  {bm.text}
                </p>
              </div>
            </div>
          </div>
        ))}

        <div ref={endRef} />
      </div>

      {/* Composer */}
      <div className="shrink-0 px-4 pb-4 pt-1">
        {replyTo && (
          <div className="mb-0 flex items-center justify-between rounded-t-lg border border-b-0 border-white/10 bg-[#181519] px-3.5 py-2 text-xs text-[#b9b0bc]">
            <span className="truncate">
              Replying to <strong className="text-white">{replyTo.authorName}</strong>
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="rounded p-0.5 text-[#8a7f8e] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div
          className={`relative border border-white/10 bg-[#141116] focus-within:border-red-500/45 transition-colors ${
            replyTo ? 'rounded-b-xl' : 'rounded-xl'
          }`}
        >
          {/* Formatting & Link Insert Bar */}
          {linkModalOpen && (
            <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#181519] p-2.5 rounded-t-xl">
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Link text (optional)"
                className="flex-1 min-w-[140px] rounded-md border border-white/10 bg-[#141116] px-2.5 py-1.5 text-xs text-white placeholder-[#8a7f8e] focus:outline-none"
              />
              <input
                type="text"
                autoFocus
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    insertLink();
                  }
                }}
                placeholder="https://example.com or invite:CODE"
                className="flex-[2] min-w-[200px] rounded-md border border-white/10 bg-[#141116] px-2.5 py-1.5 text-xs text-white placeholder-[#8a7f8e] focus:outline-none"
              />
              <button
                type="button"
                onClick={insertLink}
                className="rounded-md bg-[#dc2626] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#ef4444] cursor-pointer"
              >
                Insert
              </button>
              <button
                type="button"
                onClick={() => setLinkModalOpen(false)}
                className="rounded p-1 text-[#8a7f8e] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {recordError && (
            <div className="flex items-center justify-between gap-2 border-b border-red-500/25 bg-red-950/30 px-3.5 py-1.5 text-xs text-red-200 rounded-t-xl">
              <span>{recordError}</span>
              <button
                type="button"
                onClick={() => setRecordError(null)}
                className="text-red-300 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {recording ? (
            <div className="flex items-center gap-3 px-3 py-2.5">
              <div className="flex items-center gap-2 shrink-0">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
                <span className="font-mono-code text-xs font-semibold text-white tabular-nums">
                  {formatDuration(recordSeconds)} / {formatDuration(LIMITS.AUDIO_RECORD_MAX_SEC)}
                </span>
              </div>

              <div className="flex flex-1 items-center gap-1 h-7 overflow-hidden">
                {Array.from({ length: 24 }).map((_, i) => {
                  const wave = Math.sin((recordSeconds * 5 + i) * 0.7) * 0.5 + 0.5;
                  const h = Math.max(18, Math.min(100, Math.round((0.25 + recordLevel * 0.85) * (0.4 + wave * 0.6) * 100)));
                  return (
                    <span
                      key={i}
                      className="flex-1 rounded-full bg-[#ef4444]/85 transition-all duration-75"
                      style={{ height: `${h}%` }}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => finishVoiceRecording(true)}
                title="Cancel recording"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#b9b0bc] hover:bg-red-950/60 hover:text-red-300 transition-colors cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => finishVoiceRecording(false)}
                title="Send voice message"
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#dc2626] px-3 text-xs font-semibold text-white hover:bg-[#ef4444] transition-colors cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send</span>
              </button>
            </div>
          ) : (
            <div className="flex items-end gap-1 sm:gap-2 px-2 sm:px-3 py-2">
              <div className="flex items-center gap-0.5 pb-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setLinkModalOpen((v) => !v)}
                  title="Insert Clickable Link"
                  className="rounded-md p-1.5 text-[#b9b0bc] hover:bg-white/10 hover:text-[#ff7373] transition-colors cursor-pointer"
                >
                  <Link2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => wrapSelection('`', '`', 'code')}
                  title="Inline Code"
                  className="hidden sm:flex rounded-md p-1.5 text-[#b9b0bc] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  <Code className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => wrapSelection('||', '||', 'secret')}
                  title="Spoiler"
                  className="hidden sm:flex rounded-md p-1.5 text-[#b9b0bc] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  <EyeOff className="h-4 w-4" />
                </button>
              </div>

              <textarea
                ref={inputRef}
                value={input}
                rows={1}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder={
                  uploadingVoice
                    ? 'Sending voice message...'
                    : mode === 'dm'
                      ? `Message @${dmPeer?.username || title}`
                      : `Message #${title} — paste any URL for a clickable link`
                }
                disabled={uploadingVoice}
                className="max-h-36 flex-1 resize-none bg-transparent py-1.5 text-[15px] text-white placeholder-[#8a7f8e] focus:outline-none disabled:opacity-60"
              />

              <div className="relative flex items-center gap-1 pb-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setEmojiOpen((v) => !v)}
                  title="Insert Emoji"
                  className="rounded-md p-1.5 text-[#b9b0bc] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  <Smile className="h-4 w-4" />
                </button>
                {emojiOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setEmojiOpen(false)} />
                    <div className="absolute bottom-10 right-0 z-20 flex items-center gap-1 rounded-lg border border-white/10 bg-[#181519] p-1.5 shadow-2xl">
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setInput((prev) => prev + emoji);
                            setEmojiOpen(false);
                            inputRef.current?.focus();
                          }}
                          className="rounded p-1.5 text-lg hover:bg-white/10 cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {onSendVoiceMessage && (
                  <button
                    type="button"
                    disabled={uploadingVoice}
                    onClick={() => void startVoiceRecording()}
                    title="Record voice message (up to 30s)"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#b9b0bc] hover:bg-white/10 hover:text-[#ff7373] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    {uploadingVoice ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!input.trim() || sending || uploadingVoice}
                  onClick={() => void handleSubmit()}
                  title="Send message"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#dc2626] text-white hover:bg-[#ef4444] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
