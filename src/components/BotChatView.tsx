import { Bell, Loader2, Menu, Send, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  BOT_IDENTITY,
  type BotGender,
  type BotMessage,
  type BotPrefs,
  clearBotHistory,
  GENDER_META,
  generateBotReply,
  getBotGreeting,
  isInstantUtilityCommand,
  loadBotHistory,
  type NotificationStyle,
  saveBotHistory,
  saveBotPrefs,
  sendBotChatRequest,
  STYLE_META,
  subscribeBotPrefs,
} from '../lib/botPersona';
import type { UserProfile } from '../types/app';
import { Avatar } from './Avatar';

const QUICK_PROMPTS = [
  'What is up?',
  '!help',
  'Roast me playfully',
  'Compliment me',
  'Tell me a weird fact',
  '!coin',
  'hamburger',
];

interface BotChatViewProps {
  currentUser: UserProfile;
  onTriggerTestNotification: () => void;
  onOpenMobileMenu?: () => void;
  notificationSlot?: React.ReactNode;
}

export function BotChatView({
  currentUser,
  onTriggerTestNotification,
  onOpenMobileMenu,
  notificationSlot,
}: BotChatViewProps) {
  const [prefs, setPrefs] = useState<BotPrefs>({ style: 'evil', gender: 'neutral' });
  const [messages, setMessages] = useState<BotMessage[]>(() =>
    loadBotHistory(currentUser.displayName || currentUser.username)
  );
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeBotPrefs(setPrefs);
  }, []);

  useEffect(() => {
    saveBotHistory(messages);
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  const userName = currentUser.displayName || currentUser.username;

  const sendToBot = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || thinking) return;

    setChatError(null);
    const now = Date.now();
    const userMsg: BotMessage = {
      id: `u_${now}_${Math.random().toString(36).slice(2, 6)}`,
      from: 'user',
      text: trimmed,
      createdAtMs: now,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');

    // Handle instant local utility commands (!help, !style, !gender, !test, !roll, !coin, !ping)
    if (isInstantUtilityCommand(trimmed)) {
      const result = generateBotReply(trimmed, userName, prefs);
      const botMsg: BotMessage = {
        id: `b_${now + 1}_${Math.random().toString(36).slice(2, 6)}`,
        from: 'bot',
        text: result.reply,
        createdAtMs: now + 1,
        style: result.updatedPrefs?.style ?? prefs.style,
      };
      setMessages((prev) => [...prev, botMsg]);
      if (result.triggerTestNotification) {
        onTriggerTestNotification();
      }
      return;
    }

    // Real AI Chatbot reply powered by server-side Gemini API
    setThinking(true);
    try {
      const aiReply = await sendBotChatRequest({
        message: trimmed,
        history: messages,
        prefs,
        userName,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          from: 'bot',
          text: aiReply,
          createdAtMs: Date.now(),
          style: prefs.style,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not reach Evil Discord right now.');
    } finally {
      setThinking(false);
    }
  };

  const handleSelectStyle = (style: NotificationStyle) => {
    const next = saveBotPrefs({ style });
    setPrefs(next);
    setMessages((prev) => [
      ...prev,
      {
        id: `b_style_${Date.now()}`,
        from: 'bot',
        text: getBotGreeting(userName, next),
        createdAtMs: Date.now(),
        style: next.style,
      },
    ]);
  };

  const handleSelectGender = (gender: BotGender) => {
    const next = saveBotPrefs({ gender });
    setPrefs(next);
    setMessages((prev) => [
      ...prev,
      {
        id: `b_gender_${Date.now()}`,
        from: 'bot',
        text: `Gender set to **${GENDER_META[gender].label}** (${GENDER_META[gender].pronouns}). ${getBotGreeting(userName, next)}`,
        createdAtMs: Date.now(),
        style: next.style,
      },
    ]);
  };

  const handleClear = () => {
    clearBotHistory();
    setChatError(null);
    setMessages([
      {
        id: `b_reset_${Date.now()}`,
        from: 'bot',
        text: getBotGreeting(userName, prefs),
        createdAtMs: Date.now(),
        style: prefs.style,
      },
    ]);
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col bg-[#201c22]">
      {/* Header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open menu"
              className="rounded-md p-1.5 text-[#b9b0bc] hover:bg-white/10 hover:text-white md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          <Avatar
            name={BOT_IDENTITY.name}
            color="#dc2626"
            photoURL={BOT_IDENTITY.avatar}
            size="sm"
            status="online"
            showStatus
            borderColor="#201c22"
          />
          <div className="min-w-0 flex items-center gap-2">
            <span className="truncate font-display text-[15px] font-bold text-white">
              {BOT_IDENTITY.name}
            </span>
            <span className="shrink-0 rounded bg-[#dc2626] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
              BOT
            </span>
            <span className={`hidden sm:inline-flex shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${STYLE_META[prefs.style].badgeClass}`}>
              {STYLE_META[prefs.style].label} · {GENDER_META[prefs.gender].label}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onTriggerTestNotification}
            title="Test styled notification"
            className="inline-flex items-center gap-1 rounded-md bg-white/[0.08] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.15] transition-colors cursor-pointer"
          >
            <Bell className="h-3.5 w-3.5 text-[#ff7373]" />
            <span className="hidden sm:inline">Test Alert</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            title="Clear bot chat"
            className="rounded-md p-1.5 text-[#8a7f8e] hover:bg-white/10 hover:text-red-300 transition-colors cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          {notificationSlot}
        </div>
      </header>

      {/* Personality & Gender Controls Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] bg-[#181519] px-3 py-2 sm:px-4">
        <div className="flex items-center gap-1 flex-wrap">
          <Sparkles className="h-3.5 w-3.5 text-[#ff7373] mr-0.5" />
          {(['normal', 'evil', 'kawaii', 'tsundere'] as NotificationStyle[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => handleSelectStyle(s)}
              className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                prefs.style === s
                  ? STYLE_META[s].badgeClass
                  : 'border-white/10 bg-white/[0.03] text-[#b9b0bc] hover:text-white'
              }`}
            >
              {STYLE_META[s].label}
            </button>
          ))}
        </div>

        <div className="hidden sm:block h-4 w-px bg-white/10" />

        <div className="flex items-center gap-1">
          {(['neutral', 'female', 'male'] as BotGender[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => handleSelectGender(g)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                prefs.gender === g
                  ? 'bg-white/15 text-white'
                  : 'text-[#8a7f8e] hover:bg-white/5 hover:text-[#e6dfe9]'
              }`}
            >
              {GENDER_META[g].label}
            </button>
          ))}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-5 space-y-4">
        {messages.map((m) => {
          const isBot = m.from === 'bot';
          return (
            <div key={m.id} className="flex items-start gap-3">
              <Avatar
                name={isBot ? BOT_IDENTITY.name : currentUser.displayName}
                color={isBot ? '#dc2626' : currentUser.avatarColor}
                photoURL={isBot ? BOT_IDENTITY.avatar : currentUser.photoURL}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-sm font-semibold ${isBot ? 'text-[#ff7373]' : 'text-white'}`}>
                    {isBot ? BOT_IDENTITY.name : currentUser.displayName}
                  </span>
                  {isBot && (
                    <span className="rounded bg-[#dc2626] px-1 py-0.5 text-[9px] font-bold tracking-wide text-white">
                      BOT
                    </span>
                  )}
                  {isBot && m.style && (
                    <span className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold ${STYLE_META[m.style].badgeClass}`}>
                      {STYLE_META[m.style].label}
                    </span>
                  )}
                  <span className="text-[11px] text-[#8a7f8e]">
                    {new Date(m.createdAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-[#e6dfe9]">
                  {m.text}
                </p>
              </div>
            </div>
          );
        })}

        {thinking && (
          <div className="flex items-center gap-2.5 text-xs text-[#b9b0bc]">
            <Avatar
              name={BOT_IDENTITY.name}
              color="#dc2626"
              photoURL={BOT_IDENTITY.avatar}
              size="xs"
            />
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ff7373]" />
            <span>{BOT_IDENTITY.name} is typing...</span>
          </div>
        )}

        {chatError && (
          <div className="rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-200">
            {chatError}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Quick Prompts + Composer */}
      <div className="shrink-0 px-3 pb-3 pt-1 sm:px-4 sm:pb-4 space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {QUICK_PROMPTS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              disabled={thinking}
              onClick={() => void sendToBot(cmd)}
              className="shrink-0 rounded-full border border-white/10 bg-[#181519] px-2.5 py-1 text-[11px] font-medium text-[#d7cfdc] hover:border-red-500/40 hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
            >
              {cmd}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendToBot(input);
          }}
          className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#141116] px-3 py-2 focus-within:border-red-500/45 transition-colors"
        >
          <input
            type="text"
            disabled={thinking}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Chat with Evil Discord (${STYLE_META[prefs.style].label} mode)...`}
            className="flex-1 bg-transparent text-[14px] text-white placeholder-[#8a7f8e] focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!input.trim() || thinking}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#dc2626] text-white hover:bg-[#ef4444] disabled:opacity-40 transition-colors cursor-pointer"
          >
            {thinking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}
