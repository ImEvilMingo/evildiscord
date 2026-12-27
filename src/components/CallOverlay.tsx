import { Mic, MicOff, Phone, PhoneIncoming, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatDuration } from '../lib/notifications';
import { onRingtoneBlockedChange, resumePendingRingtone, unlockAudio } from '../lib/sound';
import type { CallDoc, UserProfile } from '../types/app';
import { Avatar } from './Avatar';

interface IncomingCallModalProps {
  call: CallDoc;
  callerProfile?: UserProfile;
  onAccept: (call: CallDoc) => void;
  onDecline: (call: CallDoc) => void;
}

export function IncomingCallModal({
  call,
  callerProfile,
  onAccept,
  onDecline,
}: IncomingCallModalProps) {
  const [audioBlocked, setAudioBlocked] = useState(false);

  useEffect(() => {
    return onRingtoneBlockedChange(setAudioBlocked);
  }, []);

  return (
    <div className="fixed inset-0 z-[100] flex h-[100dvh] w-full items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-[340px] rounded-2xl border border-red-500/45 bg-[#161218] p-6 text-center shadow-2xl">
        <div className="relative mx-auto mb-4 flex h-20 w-20 items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping" />
          <Avatar
            name={callerProfile?.displayName || call.callerName}
            color={callerProfile?.avatarColor || '#dc2626'}
            photoURL={callerProfile?.photoURL}
            size="xl"
          />
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <PhoneIncoming className="h-3.5 w-3.5" />
          <span>Incoming Voice Call</span>
        </div>

        <h3 className="mt-1.5 truncate font-display text-xl font-bold text-white">
          {callerProfile?.displayName || call.callerName}
        </h3>
        {callerProfile?.username && (
          <p className="text-xs text-[#8a7f8e]">@{callerProfile.username}</p>
        )}

        {audioBlocked && (
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              resumePendingRingtone();
            }}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/20 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/30 transition-colors cursor-pointer animate-pulse"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Tap to play ringtone</span>
          </button>
        )}

        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => onDecline(call)}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-500 transition-colors cursor-pointer"
          >
            <PhoneOff className="h-4 w-4" />
            <span>Decline</span>
          </button>
          <button
            type="button"
            onClick={() => onAccept(call)}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors cursor-pointer"
          >
            <Phone className="h-4 w-4" />
            <span>Accept</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface ActiveCallOverlayProps {
  peerName: string;
  peerProfile?: UserProfile;
  connectionState: 'calling' | 'connecting' | 'connected' | 'mic-unavailable' | 'failed';
  connectedAtMs: number | null;
  muted: boolean;
  deafened: boolean;
  remoteStream: MediaStream | null;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onHangUp: () => void;
}

export function ActiveCallOverlay({
  peerName,
  peerProfile,
  connectionState,
  connectedAtMs,
  muted,
  deafened,
  remoteStream,
  onToggleMute,
  onToggleDeafen,
  onHangUp,
}: ActiveCallOverlayProps) {
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);

  const tryPlayRemote = () => {
    const el = remoteAudioRef.current;
    if (!el || !remoteStream) return;
    el.volume = 1;
    el.muted = deafened;
    void el
      .play()
      .then(() => setPlaybackBlocked(false))
      .catch(() => setPlaybackBlocked(true));
  };

  useEffect(() => {
    const el = remoteAudioRef.current;
    if (!el) return;
    if (remoteStream) {
      if (el.srcObject !== remoteStream) {
        el.srcObject = remoteStream;
      }
      el.volume = 1;
      el.muted = deafened;
      void el
        .play()
        .then(() => setPlaybackBlocked(false))
        .catch(() => setPlaybackBlocked(true));
    } else {
      el.srcObject = null;
      setPlaybackBlocked(false);
    }
  }, [remoteStream, deafened]);

  useEffect(() => {
    if (!connectedAtMs) {
      setElapsedSec(0);
      return;
    }
    const update = () => setElapsedSec(Math.floor((Date.now() - connectedAtMs) / 1000));
    update();
    const t = window.setInterval(update, 1000);
    return () => window.clearInterval(t);
  }, [connectedAtMs]);

  const statusLabel =
    connectionState === 'calling'
      ? 'Ringing...'
      : connectionState === 'connecting'
        ? 'Connecting audio...'
        : connectionState === 'failed'
          ? 'Connection issue — retrying'
          : connectionState === 'mic-unavailable'
            ? `Listen only · ${formatDuration(elapsedSec)}`
            : `Connected · ${formatDuration(elapsedSec)}`;

  return (
    <div className="fixed left-3 right-3 top-14 sm:left-auto sm:right-4 sm:top-16 z-[95] sm:w-[300px] rounded-2xl border border-emerald-500/35 bg-[#141116]/95 p-4 shadow-2xl backdrop-blur-md">
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          {connectionState === 'calling' && (
            <span className="absolute -inset-1 rounded-full bg-red-500/25 animate-pulse" />
          )}
          <Avatar
            name={peerProfile?.displayName || peerName}
            color={peerProfile?.avatarColor || '#dc2626'}
            photoURL={peerProfile?.photoURL}
            size="md"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-sm font-bold text-white">
            {peerProfile?.displayName || peerName}
          </div>
          <div
            className={`mt-0.5 text-xs font-mono-code tabular-nums ${
              connectionState === 'connected' || connectionState === 'mic-unavailable'
                ? 'text-emerald-400'
                : connectionState === 'failed'
                  ? 'text-amber-300'
                  : 'text-[#b9b0bc]'
            }`}
          >
            {statusLabel}
          </div>
        </div>
      </div>

      {playbackBlocked && !deafened && (
        <button
          type="button"
          onClick={tryPlayRemote}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>Tap to enable call audio</span>
        </button>
      )}

      <div className="mt-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Unmute microphone' : 'Mute microphone'}
          className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            muted
              ? 'bg-red-500/20 text-red-300 border border-red-500/30'
              : 'bg-white/[0.07] text-[#e6dfe9] hover:bg-white/[0.12]'
          }`}
        >
          {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span>{muted ? 'Muted' : 'Mute'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleDeafen}
          title={deafened ? 'Unmute speaker' : 'Deafen'}
          className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            deafened
              ? 'bg-red-500/20 text-red-300 border border-red-500/30'
              : 'bg-white/[0.07] text-[#e6dfe9] hover:bg-white/[0.12]'
          }`}
        >
          {deafened ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span>{deafened ? 'Deaf' : 'Audio'}</span>
        </button>

        <button
          type="button"
          onClick={onHangUp}
          title="End call"
          className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors cursor-pointer"
        >
          <PhoneOff className="h-4 w-4" />
        </button>
      </div>

      <audio ref={remoteAudioRef} autoPlay playsInline />
    </div>
  );
}
