import { AlertCircle, Loader2, Mic, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDuration } from '../lib/notifications';
import { getAudioClip } from '../services/discordService';
import type { AudioClipDoc } from '../types/app';

// Cache decoded object URLs and metadata in memory so re-renders never re-read Firestore
const clipCache = new Map<string, { url: string; durationSec: number; mimeType: string }>();

function base64ToBlobUrl(dataBase64: string, mimeType: string): string {
  const binary = atob(dataBase64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/webm' });
  return URL.createObjectURL(blob);
}

function makeBars(seed: string, count = 28): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    hash ^= i * 131 + 17;
    hash = Math.imul(hash, 16777619);
    const val = ((hash >>> 0) % 100) / 100;
    bars.push(0.24 + val * 0.72);
  }
  return bars;
}

interface VoiceMessagePlayerProps {
  clipId: string;
  durationHintSec: number;
}

export function VoiceMessagePlayer({ clipId, durationHintSec }: VoiceMessagePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [url, setUrl] = useState<string | null>(() => clipCache.get(clipId)?.url ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(() => {
    const cached = clipCache.get(clipId);
    return cached?.durationSec || durationHintSec || 0;
  });

  const bars = useMemo(() => makeBars(clipId, 28), [clipId]);

  useEffect(() => {
    const cached = clipCache.get(clipId);
    if (cached) {
      setUrl(cached.url);
      if (cached.durationSec > 0) setDuration(cached.durationSec);
    }
    setPlaying(false);
    setCurrentTime(0);
    setError(null);
  }, [clipId]);

  const ensureLoaded = async (): Promise<string | null> => {
    const cached = clipCache.get(clipId);
    if (cached) {
      if (!url) setUrl(cached.url);
      return cached.url;
    }
    setLoading(true);
    setError(null);
    try {
      const clip: AudioClipDoc | null = await getAudioClip(clipId);
      if (!clip) {
        setError('Voice message unavailable');
        return null;
      }
      const objectUrl = base64ToBlobUrl(clip.dataBase64, clip.mimeType);
      clipCache.set(clipId, {
        url: objectUrl,
        durationSec: clip.durationSec || durationHintSec,
        mimeType: clip.mimeType,
      });
      setUrl(objectUrl);
      if (clip.durationSec > 0) setDuration(clip.durationSec);
      return objectUrl;
    } catch {
      setError('Could not load audio');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePlay = async () => {
    if (loading) return;
    if (playing && audioRef.current) {
      audioRef.current.pause();
      return;
    }
    const targetUrl = url || (await ensureLoaded());
    if (!targetUrl) return;
    // Allow React to mount/update <audio src={url}>
    requestAnimationFrame(() => {
      const el = audioRef.current;
      if (!el) return;
      if (el.src !== targetUrl) {
        el.src = targetUrl;
      }
      void el.play().catch(() => {
        setError('Playback blocked by browser');
      });
    });
  };

  const handleSeek = (ratio: number) => {
    const el = audioRef.current;
    const total = duration > 0 ? duration : el?.duration || 0;
    if (!el || !total || !Number.isFinite(total)) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    el.currentTime = clamped * total;
    setCurrentTime(el.currentTime);
  };

  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  return (
    <div className="my-1 inline-flex w-full max-w-[340px] items-center gap-3 rounded-xl border border-white/10 bg-[#1a161e] px-3 py-2.5 shadow-sm">
      <button
        type="button"
        onClick={() => void handleTogglePlay()}
        disabled={loading}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#dc2626] text-white hover:bg-[#ef4444] disabled:opacity-60 transition-colors cursor-pointer"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : playing ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="h-4 w-4 translate-x-[1px] fill-current" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div
          className="flex h-7 items-center gap-[3px] cursor-pointer"
          role="slider"
          aria-label="Voice message progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
            handleSeek(ratio);
          }}
        >
          {bars.map((height, i) => {
            const filled = i / bars.length <= progress;
            return (
              <span
                key={i}
                className={`w-[3px] flex-1 rounded-full transition-colors ${
                  filled ? 'bg-[#ef4444]' : 'bg-white/20'
                }`}
                style={{ height: `${Math.round(height * 100)}%` }}
              />
            );
          })}
        </div>
        <div className="mt-1 flex items-center justify-between text-[11px] font-mono-code text-[#a79da9] tabular-nums">
          <span className="inline-flex items-center gap-1">
            {error ? (
              <span className="inline-flex items-center gap-1 text-red-400">
                <AlertCircle className="h-3 w-3" />
                {error}
              </span>
            ) : (
              <>
                <Mic className="h-3 w-3 text-[#ff7373]" />
                <span>Voice message</span>
              </>
            )}
          </span>
          <span>
            {playing || currentTime > 0
              ? `${formatDuration(currentTime)} / ${formatDuration(duration)}`
              : formatDuration(duration)}
          </span>
        </div>
      </div>

      <audio
        ref={audioRef}
        src={url ?? undefined}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
      />
    </div>
  );
}
