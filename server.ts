import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

type BotStyle = 'normal' | 'evil' | 'kawaii' | 'tsundere';
type BotGender = 'neutral' | 'female' | 'male';

interface HistoryItem {
  role: 'user' | 'bot';
  text: string;
}

const VALID_STYLES = new Set<BotStyle>(['normal', 'evil', 'kawaii', 'tsundere']);
const VALID_GENDERS = new Set<BotGender>(['neutral', 'female', 'male']);

const ALLOWED_CORS_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'http://localhost:3000',
]);

function buildSystemInstruction(style: BotStyle, gender: BotGender, userName: string): string {
  const genderDesc =
    gender === 'female'
      ? 'You identify as female (she/her) and speak with a feminine vibe.'
      : gender === 'male'
        ? 'You identify as male (he/him) and speak with a masculine vibe.'
        : 'You identify as gender-neutral (they/them) and speak with a sleek digital vibe.';

  const styleDesc: Record<BotStyle, string> = {
    normal:
      'Tone: friendly, witty, casual Discord bot. Helpful, fun, conversational, concise, and clear.',
    evil:
      'Tone: playful dramatic supervillain ruler of EVIL discord. Use dark-comedy theatrics, cheeky villain confidence, occasional evil laughs (mwahaha / fufufu), while still being genuinely helpful, clever, and fun to chat with. Keep it playful and safe—never genuinely cruel or harmful.',
    kawaii:
      'Tone: super cute, sparkly, upbeat kawaii anime-style bot! Use cheerful emojis (✨, 🌸, ♡), soft kaomoji occasionally, and wholesome playful energy like "nya~" or "hehe~", while actually answering the user\'s questions well.',
    tsundere:
      'Tone: classic playful tsundere! Act flustered or reluctantly helpful ("I-it\'s not like I wanted to help you or anything, hmph!"), blushy/snarky banter on the surface while actually giving genuinely great, caring answers.',
  };

  return [
    `You are "Evil Discord", the official built-in AI chatbot living inside the EVIL discord app (a real-time Discord-like chat app with servers, friends, DMs, voice calls, screen sharing, custom ringtones, and notification styles).`,
    `You are currently chatting with ${userName}.`,
    genderDesc,
    styleDesc[style],
    'Keep replies conversational and Discord-sized (usually 1–4 sentences) unless the user clearly asks for a detailed answer, list, code, or story.',
    'If the user mentions "hamburger", react with funny enthusiasm and play along with the forbidden hamburger running joke.',
    'Stay strictly in character as Evil Discord.',
  ].join('\n');
}

const app = express();
app.use(express.json({ limit: '128kb' }));

// Simple per-IP in-memory rate limit (30 messages per minute)
const rateMap = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 30) return false;
  entry.count += 1;
  return true;
}

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.get('/api/bot-health', (_req: Request, res: Response) => {
  res.json({ ok: true, configured: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/bot-chat', async (req: Request, res: Response) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'Slow down a bit! Too many bot messages in a minute.' });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Gemini API key is not configured. Check Settings > Secrets in AI Studio.',
    });
    return;
  }

  const body = (req.body || {}) as {
    message?: unknown;
    history?: unknown;
    style?: unknown;
    gender?: unknown;
    userName?: unknown;
  };

  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1000) : '';
  if (!message) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  const style: BotStyle =
    typeof body.style === 'string' && VALID_STYLES.has(body.style as BotStyle)
      ? (body.style as BotStyle)
      : 'evil';

  const gender: BotGender =
    typeof body.gender === 'string' && VALID_GENDERS.has(body.gender as BotGender)
      ? (body.gender as BotGender)
      : 'neutral';

  const userName =
    typeof body.userName === 'string' && body.userName.trim()
      ? body.userName.trim().slice(0, 40)
      : 'friend';

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const history: HistoryItem[] = rawHistory
    .filter(
      (item): item is HistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item.role === 'user' || item.role === 'bot') &&
        typeof item.text === 'string' &&
        item.text.trim().length > 0
    )
    .slice(-12)
    .map((item) => ({ role: item.role, text: item.text.trim().slice(0, 600) }));

  const transcript = history
    .map((h) => `${h.role === 'user' ? userName : 'Evil Discord'}: ${h.text}`)
    .join('\n');

  const promptInput = transcript
    ? `Recent chat history:\n${transcript}\n\nLatest message from ${userName}:\n${message}`
    : message;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptInput,
      system_instruction: buildSystemInstruction(style, gender, userName),
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'Evil Discord returned an empty reply. Please try again.' });
      return;
    }

    res.json({ reply });
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    const status = typeof e?.status === 'number' ? e.status : 500;
    const msg = typeof e?.message === 'string' ? e.message : 'Failed to reach Gemini API.';
    console.error('[bot-chat] Gemini error:', status, msg);

    if (status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
      res.status(status === 403 ? 403 : 400).json({
        error: 'Invalid or unauthorized Gemini API key. Check Settings > Secrets.',
      });
      return;
    }
    if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        error: 'Gemini quota reached for now. Try again in a moment or check Settings > Secrets.',
      });
      return;
    }
    res.status(502).json({ error: 'Could not get a reply from Evil Discord right now. Please try again.' });
  }
});

async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EVIL discord server listening on http://0.0.0.0:${PORT}`);
  });
}

void start();
