import type { NotificationKind } from '../types/app';
import { BRAND_IMAGES } from './constants';

export type NotificationStyle = 'normal' | 'evil' | 'kawaii' | 'tsundere';
export type BotGender = 'neutral' | 'female' | 'male';

export interface BotPrefs {
  style: NotificationStyle;
  gender: BotGender;
}

export interface BotMessage {
  id: string;
  from: 'bot' | 'user';
  text: string;
  createdAtMs: number;
  style?: NotificationStyle;
}

export const BOT_IDENTITY = {
  name: 'Evil Discord',
  handle: 'Evil Discord#0001',
  avatar: BRAND_IMAGES.mark,
} as const;

export const STYLE_META: Record<
  NotificationStyle,
  {
    id: NotificationStyle;
    label: string;
    desc: string;
    badgeClass: string;
    vibrate: number[];
  }
> = {
  normal: {
    id: 'normal',
    label: 'Normal',
    desc: 'Clean & helpful',
    badgeClass: 'border-white/20 bg-white/10 text-[#f4f1f4]',
    vibrate: [140, 60, 140],
  },
  evil: {
    id: 'evil',
    label: 'Evil',
    desc: 'Villain energy',
    badgeClass: 'border-red-500/50 bg-red-600/20 text-red-200',
    vibrate: [220, 70, 220, 70, 300],
  },
  kawaii: {
    id: 'kawaii',
    label: 'Kawaii',
    desc: 'Cute & sparkly',
    badgeClass: 'border-pink-400/50 bg-pink-500/20 text-pink-200',
    vibrate: [90, 50, 90],
  },
  tsundere: {
    id: 'tsundere',
    label: 'Tsundere',
    desc: 'Hmph! Not for you!',
    badgeClass: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
    vibrate: [110, 40, 190],
  },
};

export const GENDER_META: Record<BotGender, { id: BotGender; label: string; pronouns: string }> = {
  neutral: { id: 'neutral', label: 'Neutral', pronouns: 'they/them' },
  female: { id: 'female', label: 'Female', pronouns: 'she/her' },
  male: { id: 'male', label: 'Male', pronouns: 'he/him' },
};

const PREFS_KEY = 'evil_discord_bot_prefs_v1';
const HISTORY_KEY = 'evil_discord_bot_history_v1';
const DEFAULT_PREFS: BotPrefs = { style: 'evil', gender: 'neutral' };

const listeners = new Set<(prefs: BotPrefs) => void>();

export function loadBotPrefs(): BotPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<BotPrefs>;
    const style: NotificationStyle =
      parsed.style && ['normal', 'evil', 'kawaii', 'tsundere'].includes(parsed.style)
        ? parsed.style
        : DEFAULT_PREFS.style;
    const gender: BotGender =
      parsed.gender && ['neutral', 'female', 'male'].includes(parsed.gender)
        ? parsed.gender
        : DEFAULT_PREFS.gender;
    return { style, gender };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveBotPrefs(patch: Partial<BotPrefs>): BotPrefs {
  const next: BotPrefs = { ...loadBotPrefs(), ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  listeners.forEach((fn) => fn(next));
  return next;
}

export function subscribeBotPrefs(cb: (prefs: BotPrefs) => void): () => void {
  listeners.add(cb);
  cb(loadBotPrefs());
  return () => {
    listeners.delete(cb);
  };
}

function genderSelf(gender: BotGender): { title: string; role: string; laugh: string } {
  if (gender === 'female') return { title: 'Mistress', role: 'bot queen', laugh: 'fufufu~' };
  if (gender === 'male') return { title: 'Lord', role: 'bot king', laugh: 'mwahaha!' };
  return { title: 'Overlord', role: 'bot', laugh: 'hehehe!' };
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function formatStyledAnnouncement(
  kind: NotificationKind,
  rawTitle: string,
  rawBody: string,
  prefs: BotPrefs = loadBotPrefs()
): { title: string; body: string; vibrate: number[] } {
  const { style, gender } = prefs;
  const g = genderSelf(gender);
  const vibrate = STYLE_META[style].vibrate;

  if (style === 'normal') {
    if (kind === 'test') {
      return {
        title: 'Evil Discord',
        body: `Notifications are active! Style: Normal · Gender: ${GENDER_META[gender].label}.`,
        vibrate,
      };
    }
    return { title: rawTitle, body: rawBody, vibrate };
  }

  if (style === 'evil') {
    if (kind === 'call') {
      return {
        title: `⚡ INCOMING TRANSMISSION`,
        body: `${rawBody} — answer before your ${g.title} loses patience! ${g.laugh}`,
        vibrate,
      };
    }
    if (kind === 'dm') {
      return {
        title: `😈 Secret Whisper: ${rawTitle}`,
        body: `"${rawBody}" — plotted just for your eyes.`,
        vibrate,
      };
    }
    if (kind === 'friend') {
      return {
        title: `💀 New Recruit Approaches`,
        body: `${rawBody} — will you forge an alliance or crush their hopes?`,
        vibrate,
      };
    }
    if (kind === 'mention') {
      return {
        title: `🔥 Summoned from the Shadows`,
        body: `${rawBody} — someone dared speak your name!`,
        vibrate,
      };
    }
    return {
      title: `😈 Evil Discord (${g.title})`,
      body: `The dark alert system obeys! ${rawBody}`,
      vibrate,
    };
  }

  if (style === 'kawaii') {
    const kawaiiTag = gender === 'female' ? 'bestie' : gender === 'male' ? 'cutie' : 'fren';
    if (kind === 'call') {
      return {
        title: `📞 Ring ring~! Incoming call! ✨`,
        body: `${rawBody} pick up pick up, ${kawaiiTag}~ (ﾉ◕ヮ◕)ﾉ*:･ﾟ✧`,
        vibrate,
      };
    }
    if (kind === 'dm') {
      return {
        title: `💌 New sweet DM from ${rawTitle.replace(/^DM from\s*/i, '')} ✨`,
        body: `${rawBody} nya~ (｡•̀ᴗ-)✧`,
        vibrate,
      };
    }
    if (kind === 'friend') {
      return {
        title: `🌸 Yay! New friend request!`,
        body: `${rawBody} so happy for you, ${kawaiiTag}~! ♡`,
        vibrate,
      };
    }
    if (kind === 'mention') {
      return {
        title: `✨ Someone pinged you~!`,
        body: `${rawBody} teehee, you're popular!`,
        vibrate,
      };
    }
    return {
      title: `🌸 Evil Discord ✨`,
      body: `Notifications are super sparkly and ready, ${kawaiiTag}~! (≧◡≦)`,
      vibrate,
    };
  }

  // Tsundere
  const tsunSuffix =
    gender === 'female' ? 'h-hmph!' : gender === 'male' ? 'tch, whatever!' : 'hmph!';
  if (kind === 'call') {
    return {
      title: `💢 Hey! Someone's calling!`,
      body: `${rawBody} — i-it's not like I care if you pick up, ${tsunSuffix}`,
      vibrate,
    };
  }
  if (kind === 'dm') {
    return {
      title: `😳 ${rawTitle} (don't get weird!)`,
      body: `${rawBody} — I only told you because it looked important, okay?!`,
      vibrate,
    };
  }
  if (kind === 'friend') {
    return {
      title: `😤 Ugh, a friend request...`,
      body: `${rawBody} — go accept it already, b-baka!`,
      vibrate,
    };
  }
  if (kind === 'mention') {
    return {
      title: `💢 They mentioned you!`,
      body: `${rawBody} — not like I was watching the chat for you or anything!`,
      vibrate,
    };
  }
  return {
    title: `😳 Evil Discord`,
    body: `T-there! Your alerts work! Don't thank me, ${tsunSuffix}`,
    vibrate,
  };
}

export function getBotGreeting(userName: string, prefs: BotPrefs = loadBotPrefs()): string {
  const g = genderSelf(prefs.gender);
  if (prefs.style === 'evil') {
    return `Mwahahaha, welcome ${userName}. I am Evil Discord, your supreme ${g.role}. Type !help for commands, !roast for chaos, or... whisper "hamburger" if you dare.`;
  }
  if (prefs.style === 'kawaii') {
    return `Hiiiii ${userName}-chan~! ✨ I'm Evil Discord, your cute little ${g.role}! Type !help to see all my fun commands~ (≧◡≦) ♡`;
  }
  if (prefs.style === 'tsundere') {
    return `O-oh, it's you, ${userName}. Don't think I was waiting for you or anything! I'm Evil Discord... type !help if you're totally lost, hmph.`;
  }
  return `Hey ${userName}! I'm Evil Discord, your built-in server bot. Type !help to see commands, switch my style or gender anytime, or send !test to preview your notifications.`;
}

export interface BotCommandResult {
  reply: string;
  updatedPrefs?: BotPrefs;
  triggerTestNotification?: boolean;
}

export function isInstantUtilityCommand(rawInput: string): boolean {
  const lower = rawInput.trim().toLowerCase();
  return /^(!|\/)(help|style|mood|gender|test|coin|flip|roll|ping|status)\b/.test(lower);
}

export async function sendBotChatRequest(params: {
  message: string;
  history: BotMessage[];
  prefs: BotPrefs;
  userName: string;
}): Promise<string> {
  const res = await fetch('/api/bot-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      history: params.history.slice(-12).map((m) => ({ role: m.from, text: m.text })),
      style: params.prefs.style,
      gender: params.prefs.gender,
      userName: params.userName,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
  if (!res.ok || !data.reply) {
    throw new Error(data.error || `Bot request failed (${res.status}).`);
  }
  return data.reply;
}

export function generateBotReply(
  rawInput: string,
  userName: string,
  currentPrefs: BotPrefs = loadBotPrefs()
): BotCommandResult {
  const text = rawInput.trim();
  const lower = text.toLowerCase();
  const g = genderSelf(currentPrefs.gender);
  const { style } = currentPrefs;

  // Hamburger easter egg!
  if (lower.includes('hamburger') || lower === '!burger' || lower === '/burger') {
    const lines: Record<NotificationStyle, string> = {
      normal: `🍔 Hamburger delivered! Fresh off the grill for ${userName}.`,
      evil: `🍔 Behold... the FORBIDDEN HAMBURGER. Extra darkness, zero mercy. Enjoy your feast, mortal. ${g.laugh}`,
      kawaii: `🍔✨ *hands you a tiny sparkly hamburger* Here you go ${userName}~! Nom nom nom! (っ˘ڡ˘ς)`,
      tsundere: `🍔 H-here! I made you a hamburger because I had extra ingredients, NOT because I wanted to! Eat it while it's hot!`,
    };
    return { reply: lines[style] };
  }

  // !help
  if (lower === '!help' || lower === '/help' || lower === 'help') {
    return {
      reply: [
        `Evil Discord AI Chatbot (Style: ${STYLE_META[style].label} · Gender: ${GENDER_META[currentPrefs.gender].label})`,
        `Just talk to me about anything right here—or tag **@evil** / **!ask** in any channel or DM!`,
        `• !style normal | evil | kawaii | tsundere — change personality & alerts`,
        `• !gender neutral | female | male — choose my gender voice`,
        `• !test — send a live styled notification right now`,
        `• !roast / !compliment / !8ball <question> — AI-generated banter`,
        `• !roll [max] / !coin / !ping — quick utility commands`,
        `• !hamburger — ???`,
      ].join('\n'),
    };
  }

  // !style
  if (lower.startsWith('!style') || lower.startsWith('/style') || lower.startsWith('!mood')) {
    const arg = lower.split(/\s+/)[1];
    if (arg === 'normal' || arg === 'evil' || arg === 'kawaii' || arg === 'tsundere') {
      const next = saveBotPrefs({ style: arg });
      return {
        updatedPrefs: next,
        reply: getBotGreeting(userName, next),
      };
    }
    return {
      reply: `Current style is **${STYLE_META[style].label}**. Switch with: !style normal, !style evil, !style kawaii, or !style tsundere.`,
    };
  }

  // !gender
  if (lower.startsWith('!gender') || lower.startsWith('/gender')) {
    const arg = lower.split(/\s+/)[1];
    if (arg === 'neutral' || arg === 'female' || arg === 'male') {
      const next = saveBotPrefs({ gender: arg });
      return {
        updatedPrefs: next,
        reply: `Bot gender updated to **${GENDER_META[arg].label}** (${GENDER_META[arg].pronouns}). ${getBotGreeting(userName, next)}`,
      };
    }
    return {
      reply: `Current bot gender is **${GENDER_META[currentPrefs.gender].label}**. Switch with: !gender neutral, !gender female, or !gender male.`,
    };
  }

  // !test
  if (lower === '!test' || lower === '/test') {
    return {
      triggerTestNotification: true,
      reply:
        style === 'evil'
          ? `⚡ Firing a dark test announcement across your realm!`
          : style === 'kawaii'
            ? `✨ Sending you a super cute test notification right now~!`
            : style === 'tsundere'
              ? `Hmph, fine! Sending a test notification... happy now?`
              : `Sending a live test notification using your current style.`,
    };
  }

  // !roast
  if (lower.startsWith('!roast') || lower.startsWith('/roast')) {
    const roasts: Record<NotificationStyle, string[]> = {
      normal: [
        `You're the reason the "read more" button exists.`,
        `Your Wi-Fi has stronger commitment issues than your sleep schedule.`,
      ],
      evil: [
        `Even my worst minions wouldn't leave that many tabs open, ${userName}. ${g.laugh}`,
        `I tried to curse you, but your notifications are already doing a fine job.`,
      ],
      kawaii: [
        `You're so silly sometimes, ${userName}, like a clumsy little puppy tripping over its own ears~! (don't cry, still love ya!)`,
        `Ohhh nooo, your bedtime is waving goodbye again! Go drink water, you cute chaos bean~ ✨`,
      ],
      tsundere: [
        `Y-you really need me to roast you? You're an absolute idiot for staying up this late... now go rest, okay?!`,
        `Seriously, how do you forget to reply to people for 3 hours? I'm not mad, I just—hmph!`,
      ],
    };
    return { reply: pick(roasts[style]) };
  }

  // !compliment / !praise
  if (lower.startsWith('!compliment') || lower.startsWith('!praise') || lower.startsWith('/compliment')) {
    const praise: Record<NotificationStyle, string[]> = {
      normal: [
        `You're doing great today, ${userName}! Glad you're here.`,
        `Honestly? Your server vibes are top tier.`,
      ],
      evil: [
        `Impressive, ${userName}. You have the finest chaotic energy in this entire domain. Your ${g.title} approves.`,
        `If anyone deserves to rule the leaderboard, it's clearly you. ${g.laugh}`,
      ],
      kawaii: [
        `${userName}, you're literally the brightest star in the whole galaxy today~! Keep shining!! (ﾉ´ヮ\`)ﾉ*: ･ﾟ`,
        `Sending 1,000,000 virtual headpats your way right now~! ✨♡`,
      ],
      tsundere: [
        `I-it's not like you're awesome or anything... b-but I guess you're way cooler than everyone else here.`,
        `F-fine, you actually have great taste. Don't let it go to your head!`,
      ],
    };
    return { reply: pick(praise[style]) };
  }

  // !coin
  if (lower === '!coin' || lower === '!flip' || lower === '/coin') {
    const face = Math.random() < 0.5 ? 'Heads' : 'Tails';
    return {
      reply:
        style === 'evil'
          ? `🪙 Fate decrees: **${face}**. No appeals allowed.`
          : style === 'kawaii'
            ? `🪙 Flippy-flip~! It landed on **${face}**! Yay~ ✨`
            : style === 'tsundere'
              ? `🪙 It's **${face}**. Don't blame me if you didn't like it!`
              : `🪙 The coin landed on **${face}**.`,
    };
  }

  // !roll
  if (lower.startsWith('!roll') || lower.startsWith('/roll')) {
    const maxArg = parseInt(lower.split(/\s+/)[1] || '100', 10);
    const max = Number.isFinite(maxArg) && maxArg >= 2 && maxArg <= 1000000 ? maxArg : 100;
    const num = Math.floor(Math.random() * max) + 1;
    return {
      reply:
        style === 'evil'
          ? `🎲 You rolled **${num}** out of ${max}. The shadows judge silently.`
          : style === 'kawaii'
            ? `🎲 Roll roll~! You got **${num}** / ${max}! So lucky~! ✨`
            : style === 'tsundere'
              ? `🎲 You rolled **${num}** (out of ${max}). Not bad... I guess.`
              : `🎲 You rolled **${num}** (1–${max}).`,
    };
  }

  // !8ball
  if (lower.startsWith('!8ball') || lower.startsWith('/8ball')) {
    const answers = [
      'Absolutely yes.',
      'Not looking likely.',
      'Ask again after eating a hamburger.',
      'Without a doubt.',
      'The spirits say... maybe?',
      'Better not tell you now.',
      '100% yes.',
      'Nope, definitely not.',
    ];
    const ans = pick(answers);
    return {
      reply:
        style === 'evil'
          ? `🎱 The dark orb speaks: **${ans}**`
          : style === 'kawaii'
            ? `🎱 Sparkly 8-ball says: **${ans}** ✨`
            : style === 'tsundere'
              ? `🎱 Fine, I'll look... it says **${ans}** Satisfied?`
              : `🎱 Magic 8-ball says: **${ans}**`,
    };
  }

  // !ping / !status
  if (lower === '!ping' || lower === '!status' || lower === '/ping') {
    const ms = Math.floor(Math.random() * 14) + 7;
    return {
      reply:
        style === 'evil'
          ? `⚡ Evil Discord responds in **${ms}ms**. All dark systems operational.`
          : style === 'kawaii'
            ? `⚡ Pong~! **${ms}ms**! Super fast delivery~! (｡•̀ᴗ-)✧`
            : style === 'tsundere'
              ? `⚡ Pong! **${ms}ms**! I answered immediately because I wanted to—wait NO!`
              : `⚡ Pong! Latency: **${ms}ms** · Style: ${STYLE_META[style].label} · Gender: ${GENDER_META[currentPrefs.gender].label}.`,
    };
  }

  // Conversational style-matched fallback
  const fallbacks: Record<NotificationStyle, string[]> = {
    normal: [
      `Got it, ${userName}! Try !help to see all my commands.`,
      `I hear you! You can also run !roast, !coin, !roll, or !test.`,
    ],
    evil: [
      `Interesting scheme, ${userName}... Tell me more, or invoke !help to unleash my commands. ${g.laugh}`,
      `The void has logged "${text.slice(0, 50)}". Use !help to command your ${g.role}.`,
    ],
    kawaii: [
      `Aww, "${text.slice(0, 40)}"! You're so fun to talk to~! Try !help or !compliment! ✨`,
      `Hehe noted~! Need a fun command? Type !help (or !hamburger!) ✧`,
    ],
    tsundere: [
      `W-why are you telling me "${text.slice(0, 40)}"?! If you want something, just type !help already!`,
      `Hmph, whatever you say... try !compliment or !roast if you're bored, b-baka.`,
    ],
  };
  return { reply: pick(fallbacks[style]) };
}

export function loadBotHistory(userName: string): BotMessage[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BotMessage[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(-80);
    }
  } catch {
    // Ignore
  }
  const prefs = loadBotPrefs();
  return [
    {
      id: `bot_welcome_${Date.now()}`,
      from: 'bot',
      text: getBotGreeting(userName, prefs),
      createdAtMs: Date.now(),
      style: prefs.style,
    },
  ];
}

export function saveBotHistory(messages: BotMessage[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(messages.slice(-80)));
  } catch {
    // Ignore
  }
}

export function clearBotHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore
  }
}
