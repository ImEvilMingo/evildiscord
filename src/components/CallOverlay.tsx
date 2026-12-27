import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  remoteVideoStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  isScreenSharing: boolean;
  screenSharerName: string | null;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onToggleScreenShare: () => void;
  onReconnectAudio: () => void;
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
  remoteVideoStream,
  localScreenStream,
  isScreenSharing,
  screenSharerName,
  onToggleMute,
  onToggleDeafen,
  onToggleScreenShare,
  onReconnectAudio,
  onHangUp,
}: ActiveCallOverlayProps) {
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const [elapsedSec, setElapsedSec] = useState(0);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [audioPausedNotice, setAudioPausedNotice] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);

  const activeScreenStream = remoteVideoStream || localScreenStream;
  const hasRemoteScreen = Boolean(remoteVideoStream);
  const showScreenStage = Boolean(activeScreenStream) && expanded;

  // Stable audio playback helper — avoids resetting srcObject unless genuinely changed
  const ensureAudioPlaying = useCallback(
    (forceReload = false) => {
      const el = remoteAudioRef.current;
      if (!el || !remoteStream) return;
      if (forceReload || el.srcObject !== remoteStream) {
        el.srcObject = remoteStream;
      }
      el.volume = 1;
      el.muted = deafened;
      if (deafened) {
        setPlaybackBlocked(false);
        setAudioPausedNotice(false);
        return;
      }
      if (!el.paused && !forceReload) {
        setPlaybackBlocked(false);
        setAudioPausedNotice(false);
        return;
      }
      void el
        .play()
        .then(() => {
          setPlaybackBlocked(false);
          setAudioPausedNotice(false);
        })
        .catch(() => {
          setPlaybackBlocked(true);
        });
    },
    [remoteStream, deafened]
  );

  // Bind stable remote audio stream & recover from unexpected pauses/mutes/stalls
  useEffect(() => {
    const el = remoteAudioRef.current;
    if (!el) return;

    if (!remoteStream) {
      el.srcObject = null;
      setPlaybackBlocked(false);
      setAudioPausedNotice(false);
      return;
    }

    ensureAudioPlaying(false);

    const handleResumeCheck = () => {
      if (deafened) return;
      const liveTracks = remoteStream.getAudioTracks().filter((t) => t.readyState === 'live');
      if (liveTracks.length > 0 && el.paused) {
        ensureAudioPlaying(false);
      }
    };

    const handlePause = () => {
      if (deafened) return;
      setAudioPausedNotice(true);
      window.setTimeout(handleResumeCheck, 150);
    };

    const handlePlaying = () => {
      setPlaybackBlocked(false);
      setAudioPausedNotice(false);
    };

    el.addEventListener('pause', handlePause);
    el.addEventListener('stalled', handleResumeCheck);
    el.addEventListener('waiting', handleResumeCheck);
    el.addEventListener('playing', handlePlaying);
    document.addEventListener('visibilitychange', handleResumeCheck);
    window.addEventListener('pointerdown', handleResumeCheck, { passive: true });
    window.addEventListener('focus', handleResumeCheck);

    const audioTracks = remoteStream.getAudioTracks();
    audioTracks.forEach((track) => {
      track.addEventListener('unmute', handleResumeCheck);
    });

    const watchdog = window.setInterval(() => {
      if (deafened) return;
      const liveTracks = remoteStream.getAudioTracks().filter((t) => t.readyState === 'live');
      if (liveTracks.length > 0 && el.paused) {
        ensureAudioPlaying(false);
      }
    }, 2500);

    return () => {
      el.removeEventListener('pause', handlePause);
      el.removeEventListener('stalled', handleResumeCheck);
      el.removeEventListener('waiting', handleResumeCheck);
      el.removeEventListener('playing', handlePlaying);
      document.removeEventListener('visibilitychange', handleResumeCheck);
      window.removeEventListener('pointerdown', handleResumeCheck);
      window.removeEventListener('focus', handleResumeCheck);
      audioTracks.forEach((track) => {
        track.removeEventListener('unmute', handleResumeCheck);
      });
      window.clearInterval(watchdog);
    };
  }, [remoteStream, deafened, ensureAudioPlaying]);

  // Bind screen share video stream safely (always muted for local preview / audio comes from audio el)
  useEffect(() => {
    const vid = screenVideoRef.current;
    if (!vid) return;
    if (activeScreenStream) {
      if (vid.srcObject !== activeScreenStream) {
        vid.srcObject = activeScreenStream;
      }
      vid.muted = true;
      void vid.play().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [activeScreenStream, showScreenStage]);

  // Auto-expand stage whenever a screen share starts
  useEffect(() => {
    if (activeScreenStream) {
      setExpanded(true);
    }
  }, [activeScreenStream]);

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

  const handleManualReconnect = () => {
    unlockAudio();
    setReconnecting(true);
    ensureAudioPlaying(true);
    onReconnectAudio();
    window.setTimeout(() => setReconnecting(false), 1200);
  };

  const handleFullscreen = () => {
    const node = stageContainerRef.current || screenVideoRef.current;
    if (!node) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (node.requestFullscreen) {
      void node.requestFullscreen().catch(() => {});
    }
  };

  const statusLabel =
    connectionState === 'calling'
      ? 'Ringing...'
      : connectionState === 'connecting'
        ? 'Connecting audio...'
        : connectionState === 'failed'
          ? 'Audio dropped — tap reconnect'
          : connectionState === 'mic-unavailable'
            ? `Listen only · ${formatDuration(elapsedSec)}`
            : `Connected · ${formatDuration(elapsedSec)}`;

  const showAudioRecovery = (playbackBlocked || audioPausedNotice) && !deafened;

  const controlsBar = (
    <div className="flex items-center justify-between gap-1.5">
      <button
        type="button"
        onClick={onToggleMute}
        title={muted ? 'Unmute microphone' : 'Mute microphone'}
        className={`flex h-9 flex-1 items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
          muted
            ? 'bg-red-500/20 text-red-300 border border-red-500/30'
            : 'bg-white/[0.07] text-[#e6dfe9] hover:bg-white/[0.12]'
        }`}
      >
        {muted ? <MicOff className="h-4 w-4 shrink-0" /> : <Mic className="h-4 w-4 shrink-0" />}
        <span className="hidden sm:inline">{muted ? 'Muted' : 'Mute'}</span>
      </button>

      <button
        type="button"
        onClick={onToggleDeafen}
        title={deafened ? 'Unmute speaker' : 'Deafen'}
        className={`flex h-9 flex-1 items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
          deafened
            ? 'bg-red-500/20 text-red-300 border border-red-500/30'
            : 'bg-white/[0.07] text-[#e6dfe9] hover:bg-white/[0.12]'
        }`}
      >
        {deafened ? <VolumeX className="h-4 w-4 shrink-0" /> : <Volume2 className="h-4 w-4 shrink-0" />}
        <span className="hidden sm:inline">{deafened ? 'Deaf' : 'Audio'}</span>
      </button>

      <button
        type="button"
        onClick={onToggleScreenShare}
        title={isScreenSharing ? 'Stop sharing screen' : 'Share your screen'}
        className={`flex h-9 flex-1 items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
          isScreenSharing
            ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
            : 'bg-white/[0.07] text-[#e6dfe9] hover:bg-white/[0.12]'
        }`}
      >
        {isScreenSharing ? (
          <MonitorOff className="h-4 w-4 shrink-0" />
        ) : (
          <Monitor className="h-4 w-4 shrink-0" />
        )}
        <span className="hidden sm:inline">{isScreenSharing ? 'Stop' : 'Share'}</span>
      </button>

      <button
        type="button"
        onClick={handleManualReconnect}
        title="Reconnect call audio"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-[#e6dfe9] hover:bg-white/[0.14] transition-colors cursor-pointer"
      >
        <RefreshCw className={`h-4 w-4 ${reconnecting ? 'animate-spin text-emerald-400' : ''}`} />
      </button>

      <button
        type="button"
        onClick={onHangUp}
        title="End call"
        className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors cursor-pointer"
      >
        <PhoneOff className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <>
      {/* Hidden persistent audio element — stays mounted regardless of screen-share layout! */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {showScreenStage ? (
        <div
          ref={stageContainerRef}
          className="fixed inset-2 sm:inset-auto sm:right-4 sm:top-16 sm:w-[min(760px,calc(100vw-2rem))] z-[96] flex flex-col overflow-hidden rounded-2xl border border-red-500/35 bg-[#0f0c11]/98 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar
                name={peerProfile?.displayName || peerName}
                color={peerProfile?.avatarColor || '#dc2626'}
                photoURL={peerProfile?.photoURL}
                size="sm"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white truncate">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-red-500 animate-pulse" />
                  <span className="truncate">
                    {hasRemoteScreen
                      ? `${screenSharerName || peerName}'s screen`
                      : 'You are sharing your screen'}
                  </span>
                </div>
                <div className="text-[11px] font-mono-code tabular-nums text-[#9d92a2]">
                  {statusLabel}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleFullscreen}
                title="Fullscreen"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.07] text-[#d7cfdc] hover:bg-white/[0.14] cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                title="Minimize stream"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.07] text-[#d7cfdc] hover:bg-white/[0.14] cursor-pointer"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="relative flex-1 min-h-[220px] max-h-[65dvh] bg-black flex items-center justify-center overflow-hidden">
            <video
              ref={screenVideoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-contain"
            />
          </div>

          <div className="border-t border-white/10 p-3 space-y-2">
            {showAudioRecovery && (
              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  ensureAudioPlaying(true);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Tap to resume call audio</span>
              </button>
            )}
            {controlsBar}
          </div>
        </div>
      ) : (
        <div className="fixed left-3 right-3 top-14 sm:left-auto sm:right-4 sm:top-16 z-[95] sm:w-[320px] rounded-2xl border border-emerald-500/35 bg-[#141116]/95 p-3.5 shadow-2xl backdrop-blur-md">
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
            {activeScreenStream && !expanded && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-red-600/20 border border-red-500/40 px-2.5 py-1.5 text-[11px] font-semibold text-red-200 hover:bg-red-600/30 cursor-pointer"
              >
                <Maximize2 className="h-3 w-3" />
                <span>View</span>
              </button>
            )}
          </div>

          {showAudioRecovery && (
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                ensureAudioPlaying(true);
              }}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Tap to resume call audio</span>
            </button>
          )}

          <div className="mt-3.5">{controlsBar}</div>
        </div>
      )}
    </>
  );
}
