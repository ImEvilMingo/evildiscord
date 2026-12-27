import { ExternalLink, Globe, Hash, Link2, Sparkles } from 'lucide-react';
import React, { useState } from 'react';
import { VoiceMessagePlayer } from '../components/VoiceMessagePlayer';
import type { ChannelDoc } from '../types/app';

const VOICE_TOKEN_RE = /\[\[voice:([a-zA-Z0-9_\-]+):([0-9]+(?:\.[0-9]+)?)\]\]/g;

export function formatMessagePreview(content: string): string {
  return content
    .replace(VOICE_TOKEN_RE, (_m, _id, dur) => {
      const secs = Math.max(0, Math.round(Number(dur) || 0));
      const m = Math.floor(secs / 60);
      const s = String(secs % 60).padStart(2, '0');
      return `🎤 Voice message (${m}:${s})`;
    })
    .trim();
}

export interface ParsedLink {
  url: string;
  displayHost: string;
  displayPath: string;
  inviteCode?: string;
}

const INVITE_URL_RE = /^(?:https?:\/\/(?:www\.)?evildiscord\.app\/invite\/|evil:\/\/invite\/|invite:)([A-Z0-9\-]{4,20})$/i;

export function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  const candidate = trimmed.startsWith('www.') ? `https://${trimmed}` : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function extractInviteCode(raw: string): string | null {
  const m = raw.trim().match(INVITE_URL_RE);
  return m ? m[1].toUpperCase() : null;
}

export function extractLinksFromContent(content: string): ParsedLink[] {
  const links: ParsedLink[] = [];
  const seen = new Set<string>();

  const mdRe = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = mdRe.exec(content)) !== null) {
    const rawUrl = m[2];
    const inviteCode = extractInviteCode(rawUrl);
    if (inviteCode) {
      const key = `invite:${inviteCode}`;
      if (!seen.has(key)) {
        seen.add(key);
        links.push({ url: rawUrl, displayHost: 'EVIL discord Invite', displayPath: inviteCode, inviteCode });
      }
      continue;
    }
    const safe = sanitizeExternalUrl(rawUrl);
    if (safe && !seen.has(safe)) {
      seen.add(safe);
      const u = new URL(safe);
      links.push({
        url: safe,
        displayHost: u.hostname.replace(/^www\./, ''),
        displayPath: (u.pathname + u.search).slice(0, 64),
      });
    }
  }

  const bareRe = /(?:https?:\/\/|www\.)[^\s<>"')]+|invite:[A-Z0-9\-]{4,20}/gi;
  while ((m = bareRe.exec(content)) !== null) {
    const cleaned = m[0].replace(/[.,!?;:]+$/, '');
    const inviteCode = extractInviteCode(cleaned);
    if (inviteCode) {
      const key = `invite:${inviteCode}`;
      if (!seen.has(key)) {
        seen.add(key);
        links.push({ url: cleaned, displayHost: 'EVIL discord Invite', displayPath: inviteCode, inviteCode });
      }
      continue;
    }
    const safe = sanitizeExternalUrl(cleaned);
    if (safe && !seen.has(safe)) {
      seen.add(safe);
      const u = new URL(safe);
      links.push({
        url: safe,
        displayHost: u.hostname.replace(/^www\./, ''),
        displayPath: (u.pathname + u.search).slice(0, 64),
      });
    }
  }

  return links.slice(0, 3);
}

function SpoilerSpan({ text }: { text: string }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setRevealed((v) => !v)}
      title={revealed ? 'Click to hide spoiler' : 'Click to reveal spoiler'}
      className={`inline rounded px-1 py-0.5 transition-colors cursor-pointer ${
        revealed
          ? 'bg-white/10 text-[#f4f1f4]'
          : 'bg-[#0e0c10] text-transparent hover:bg-[#1a161d] select-none'
      }`}
    >
      {text}
    </button>
  );
}

interface RichMessageContentProps {
  content: string;
  channels?: ChannelDoc[];
  onChannelClick?: (channelId: string) => void;
  onInviteClick?: (inviteCode: string) => void;
}

/**
 * Safely renders Discord-style markdown and clickable links using pure React elements.
 */
export function RichMessageContent({
  content,
  channels = [],
  onChannelClick,
  onInviteClick,
}: RichMessageContentProps) {
  const blocks = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-1.5 text-[15px] leading-[1.45] text-[#ebe6ed] break-words">
      {blocks.map((block, bIdx) => {
        if (block.startsWith('```') && block.endsWith('```') && block.length >= 6) {
          const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_+-]*\n/, '');
          return (
            <pre
              key={bIdx}
              className="overflow-x-auto rounded-lg border border-white/10 bg-[#120f14] px-3 py-2.5 text-[13px] leading-relaxed text-[#e6dfe9] font-mono-code"
            >
              <code>{inner}</code>
            </pre>
          );
        }
        return (
          <div key={bIdx} className="whitespace-pre-wrap">
            {renderInline(block, channels, onChannelClick, onInviteClick)}
          </div>
        );
      })}
    </div>
  );
}

function renderInline(
  text: string,
  channels: ChannelDoc[],
  onChannelClick?: (channelId: string) => void,
  onInviteClick?: (inviteCode: string) => void
): React.ReactNode[] {
  const tokenRe =
    /(\[\[voice:[a-zA-Z0-9_\-]+:[0-9]+(?:\.[0-9]+)?\]\]|\[[^\]]+\]\([^)\s]+\)|(?:https?:\/\/|www\.)[^\s<>"')]+|invite:[A-Z0-9\-]{4,20}|`[^`\n]+`|\|\|[^|\n]+\|\||\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|@[a-zA-Z0-9_.\-]{2,32}|#[a-zA-Z0-9\-]{1,40})/gi;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    const key = keyCounter++;

    // Voice message token [[voice:clipId:durationSec]]
    if (raw.startsWith('[[voice:')) {
      const vm = raw.match(/^\[\[voice:([a-zA-Z0-9_\-]+):([0-9]+(?:\.[0-9]+)?)\]\]$/);
      if (vm) {
        nodes.push(
          <VoiceMessagePlayer
            key={`voice-${vm[1]}-${key}`}
            clipId={vm[1]}
            durationHintSec={Number(vm[2]) || 0}
          />
        );
        lastIndex = tokenRe.lastIndex;
        continue;
      }
    }

    // Markdown link [label](url)
    if (raw.startsWith('[')) {
      const mdMatch = raw.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (mdMatch) {
        const [, label, href] = mdMatch;
        const inviteCode = extractInviteCode(href);
        if (inviteCode && onInviteClick) {
          nodes.push(
            <button
              key={key}
              type="button"
              onClick={() => onInviteClick(inviteCode)}
              className="inline-flex items-center gap-1 rounded bg-red-600/20 px-1.5 py-0.5 text-red-300 underline decoration-red-400/50 underline-offset-2 hover:bg-red-600/30 hover:text-white transition-colors cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
          lastIndex = tokenRe.lastIndex;
          continue;
        }
        const safe = sanitizeExternalUrl(href);
        if (safe) {
          nodes.push(
            <a
              key={key}
              href={safe}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-[#ff7373] underline decoration-[#ff7373]/40 underline-offset-2 hover:text-[#ff9c9c] hover:decoration-[#ff9c9c] transition-colors"
            >
              <span>{label}</span>
              <ExternalLink className="h-3 w-3 opacity-75 shrink-0" />
            </a>
          );
          lastIndex = tokenRe.lastIndex;
          continue;
        }
      }
    }

    // Bare invite or external URL
    if (/^(https?:\/\/|www\.|invite:)/i.test(raw)) {
      const trailingPunct = raw.match(/[.,!?;:]+$/)?.[0] ?? '';
      const trimmed = trailingPunct ? raw.slice(0, -trailingPunct.length) : raw;
      const inviteCode = extractInviteCode(trimmed);
      if (inviteCode && onInviteClick) {
        nodes.push(
          <button
            key={key}
            type="button"
            onClick={() => onInviteClick(inviteCode)}
            className="inline-flex items-center gap-1 rounded bg-red-600/20 px-1.5 py-0.5 text-red-300 underline decoration-red-400/50 underline-offset-2 hover:bg-red-600/30 hover:text-white transition-colors cursor-pointer"
          >
            <Link2 className="h-3.5 w-3.5 shrink-0" />
            <span>{trimmed}</span>
          </button>
        );
        if (trailingPunct) nodes.push(trailingPunct);
        lastIndex = tokenRe.lastIndex;
        continue;
      }
      const safe = sanitizeExternalUrl(trimmed);
      if (safe) {
        nodes.push(
          <a
            key={key}
            href={safe}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#ff7373] underline decoration-[#ff7373]/40 underline-offset-2 hover:text-[#ff9c9c] hover:decoration-[#ff9c9c] transition-colors break-all"
          >
            {trimmed}
          </a>
        );
        if (trailingPunct) nodes.push(trailingPunct);
        lastIndex = tokenRe.lastIndex;
        continue;
      }
    }

    // Inline code
    if (raw.startsWith('`') && raw.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-[#120f14] px-1.5 py-0.5 text-[13px] text-[#f5d0d0] font-mono-code"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('||') && raw.endsWith('||')) {
      nodes.push(<SpoilerSpan key={key} text={raw.slice(2, -2)} />);
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-white">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('~~') && raw.endsWith('~~')) {
      nodes.push(
        <del key={key} className="opacity-70">
          {raw.slice(2, -2)}
        </del>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-[#f0e9f2]">
          {raw.slice(1, -1)}
        </em>
      );
    } else if (raw.startsWith('@')) {
      nodes.push(
        <span
          key={key}
          className="rounded bg-red-600/20 px-1 py-0.5 font-medium text-[#ff9494]"
        >
          {raw}
        </span>
      );
    } else if (raw.startsWith('#')) {
      const targetName = raw.slice(1).toLowerCase();
      const targetChannel = channels.find((c) => c.name.toLowerCase() === targetName);
      if (targetChannel && onChannelClick) {
        nodes.push(
          <button
            key={key}
            type="button"
            onClick={() => onChannelClick(targetChannel.id)}
            className="inline-flex items-center gap-0.5 rounded bg-white/10 px-1 py-0.5 text-[#f4f1f4] hover:bg-red-600/30 hover:text-white transition-colors cursor-pointer"
          >
            <Hash className="h-3 w-3 shrink-0" />
            <span>{targetChannel.name}</span>
          </button>
        );
      } else {
        nodes.push(raw);
      }
    } else {
      nodes.push(raw);
    }

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export function LinkPreviewCards({
  content,
  onInviteClick,
}: {
  content: string;
  onInviteClick?: (inviteCode: string) => void;
}) {
  const links = extractLinksFromContent(content);
  if (links.length === 0) return null;

  return (
    <div className="mt-2 flex flex-col gap-2 max-w-[440px]">
      {links.map((link) => {
        if (link.inviteCode) {
          return (
            <div
              key={`inv-${link.inviteCode}`}
              className="flex items-center justify-between gap-4 rounded-lg border border-red-500/25 bg-[#18141a] px-4 py-3"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#b9b0bc] flex items-center gap-1.5">
                  <Sparkles className="h-3 w-3 text-red-400" />
                  <span>Server Invite</span>
                </div>
                <div className="mt-0.5 truncate text-sm font-semibold text-white font-mono-code">
                  {link.inviteCode}
                </div>
              </div>
              {onInviteClick && (
                <button
                  type="button"
                  onClick={() => onInviteClick(link.inviteCode!)}
                  className="shrink-0 whitespace-nowrap rounded-md bg-[#dc2626] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#ef4444] transition-colors cursor-pointer"
                >
                  Join Server
                </button>
              )}
            </div>
          );
        }

        return (
          <a
            key={link.url}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#18141a] px-3.5 py-2.5 hover:border-red-500/40 hover:bg-[#1e1921] transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/5 text-[#ff7373]">
                <Globe className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold text-[#f4f1f4] group-hover:text-white">
                  {link.displayHost}
                </div>
                <div className="truncate text-[12px] text-[#8a7f8e]">
                  {link.displayPath && link.displayPath !== '/' ? link.displayPath : link.url}
                </div>
              </div>
            </div>
            <ExternalLink className="h-4 w-4 shrink-0 text-[#8a7f8e] group-hover:text-[#ff7373] transition-colors" />
          </a>
        );
      })}
    </div>
  );
}
