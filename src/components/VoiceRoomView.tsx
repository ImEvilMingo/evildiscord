import { Headphones, Menu, Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChannelDoc, VoiceStateDoc } from '../types/app';
import { Avatar } from './Avatar';

interface VoiceRoomViewProps {
  channel: ChannelDoc;
  participants: VoiceStateDoc[];
  currentUid: string;
  isConnectedHere: boolean;
  micMuted: boolean;
  deafened: boolean;
  onJoin: () => void;
  onLeave: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onOpenMobileMenu?: () => void;
}

export function VoiceRoomView({
  channel,
  participants,
  currentUid,
  isConnectedHere,
  micMuted,
  deafened,
  onJoin,
  onLeave,
  onToggleMute,
  onToggleDeafen,
  onOpenMobileMenu,
}: VoiceRoomViewProps) {
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  useEffect(() => {
    if (!isConnectedHere || micMuted || deafened) {
      setMicLevel(0);
      return;
    }

    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let raf = 0;
    let active = true;

    if (!navigator.mediaDevices?.getUserMedia) return;

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        setMicError(null);
        ctx = new AudioContext();
        const src = ctx.createMediaStreamSource(s);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!active) return;
          analyser.getByteFrequencyData(data);
          const avg = data.reduce((a, b) => a + b, 0) / data.length;
          setMicLevel(Math.min(1, avg / 55));
          raf = requestAnimationFrame(tick);
        };
        tick();
      })
      .catch(() => {
        if (active) setMicError('Microphone access unavailable — joined in listen-only mode.');
      });

    return () => {
      active = false;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
    };
  }, [isConnectedHere, micMuted, deafened]);

  return (
    <div className="flex h-full flex-1 flex-col bg-[#141116] min-w-0">
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-2.5 sm:px-4">
        <div className="flex items-center gap-2 font-display text-[15px] font-bold text-white min-w-0">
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
          <Volume2 className="h-5 w-5 shrink-0 text-[#ff7373]" />
          <span className="truncate">{channel.name}</span>
        </div>
        <span className="shrink-0 text-xs text-[#8a7f8e] tabular-nums">
          {participants.length} {participants.length === 1 ? 'member' : 'members'}
        </span>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto p-4 sm:p-8">
        {participants.length === 0 ? (
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white/[0.06] text-[#8a7f8e]">
              <Volume2 className="h-8 w-8" />
            </div>
            <h3 className="font-display text-xl font-bold text-white">
              Nobody is in {channel.name} yet
            </h3>
            <p className="mt-1 text-sm text-[#8a7f8e]">
              Jump in and other server members will see you connected live.
            </p>
          </div>
        ) : (
          <div className="grid w-full max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((p) => {
              const speaking = p.uid === currentUid && micLevel > 0.14 && !p.muted && !p.deafened;
              return (
                <div
                  key={p.uid}
                  className={`flex flex-col items-center justify-center rounded-2xl border bg-[#1c181f] p-8 transition-colors ${
                    speaking ? 'border-emerald-400' : 'border-white/[0.08]'
                  }`}
                >
                  <div
                    className={`rounded-full p-1 transition-all ${
                      speaking ? 'ring-2 ring-emerald-400' : ''
                    }`}
                  >
                    <Avatar name={p.displayName} color={p.avatarColor} size="xl" />
                  </div>
                  <div className="mt-4 font-display text-sm font-semibold text-white">
                    {p.displayName}
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-xs text-[#8a7f8e]">
                    {p.deafened ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5 text-red-400" />
                        <span>Deafened</span>
                      </>
                    ) : p.muted ? (
                      <>
                        <MicOff className="h-3.5 w-3.5 text-red-400" />
                        <span>Muted</span>
                      </>
                    ) : (
                      <>
                        <Headphones className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Connected</span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {micError && (
          <p className="mt-4 text-xs text-amber-400">{micError}</p>
        )}

        {/* Controls */}
        <div className="mt-8 flex items-center gap-3">
          {!isConnectedHere ? (
            <button
              type="button"
              onClick={onJoin}
              className="rounded-full bg-[#dc2626] px-6 py-3 text-sm font-semibold text-white hover:bg-[#ef4444] transition-colors cursor-pointer"
            >
              Join Voice Channel
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                title={micMuted ? 'Unmute' : 'Mute'}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  micMuted
                    ? 'bg-white text-[#100e11]'
                    : 'bg-[#28232b] text-white hover:bg-[#352f39]'
                }`}
              >
                {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={onToggleDeafen}
                title={deafened ? 'Undeafen' : 'Deafen'}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  deafened
                    ? 'bg-white text-[#100e11]'
                    : 'bg-[#28232b] text-white hover:bg-[#352f39]'
                }`}
              >
                {deafened ? <VolumeX className="h-5 w-5" /> : <Headphones className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={onLeave}
                title="Disconnect"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-[#dc2626] text-white hover:bg-[#ef4444] transition-colors cursor-pointer"
              >
                <PhoneOff className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
