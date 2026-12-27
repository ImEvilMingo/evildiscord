import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { BRAND_IMAGES } from '../lib/constants';

interface SignInScreenProps {
  onSignIn: () => Promise<void>;
  error: string | null;
}

export function SignInScreen({ onSignIn, error }: SignInScreenProps) {
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    setBusy(true);
    try {
      await onSignIn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[#100e11] text-[#f4f1f4]">
      <img
        src={BRAND_IMAGES.signinBackdrop}
        alt=""
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#100e11] via-[#100e11]/70 to-[#100e11]/55" />

      <div className="relative z-10 m-auto w-full max-w-[440px] px-6">
        <div className="rounded-2xl border border-white/10 bg-[#181519]/92 p-8 backdrop-blur-xl">
          <div className="mb-6 flex items-center gap-3.5">
            <img
              src={BRAND_IMAGES.mark}
              alt="EVIL discord"
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-xl object-cover"
            />
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
                EVIL discord
              </h1>
              <p className="text-xs text-[#b9b0bc]">
                Servers · Friends · Direct Messages · Voice
              </p>
            </div>
          </div>

          <h2 className="font-display text-xl font-semibold text-white">
            Step into your servers
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#b9b0bc]">
            Add friends by username or friend code, create servers with text and voice channels,
            react to messages, and share working clickable links in real time.
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-sm text-red-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleClick}
            className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-lg bg-[#dc2626] px-5 py-3 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>

          <div className="mt-5 flex items-center gap-2 text-xs text-[#8a7f8e]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-red-400" />
            <span>Your email stays private and is never shown to other members.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
