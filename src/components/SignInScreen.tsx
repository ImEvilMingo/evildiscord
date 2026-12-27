import { ArrowRight, Mail, ShieldCheck, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { BRAND_IMAGES } from '../lib/constants';
import { isCapacitorNative } from '../lib/firebase';

interface SignInScreenProps {
  onSignIn: () => Promise<void>;
  onEmailAuth: (mode: 'signin' | 'signup', email: string, password: string) => Promise<void>;
  error: string | null;
}

export function SignInScreen({ onSignIn, onEmailAuth, error }: SignInScreenProps) {
  const isNativeApp = isCapacitorNative();
  const [busy, setBusy] = useState(false);
  const [showEmail, setShowEmail] = useState(isNativeApp);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleGoogleClick = async () => {
    setBusy(true);
    try {
      await onSignIn();
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) return;
    setBusy(true);
    try {
      await onEmailAuth(authMode, email.trim(), password);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex h-[100dvh] w-full overflow-y-auto bg-[#100e11] text-[#f4f1f4]">
      <img
        src={BRAND_IMAGES.signinBackdrop}
        alt=""
        referrerPolicy="no-referrer"
        className="fixed inset-0 h-full w-full object-cover opacity-55"
      />
      <div className="fixed inset-0 bg-gradient-to-t from-[#100e11] via-[#100e11]/70 to-[#100e11]/55" />

      <div className="relative z-10 m-auto w-full max-w-[440px] px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-white/10 bg-[#181519]/92 p-6 sm:p-8 backdrop-blur-xl shadow-2xl">
          <div className="mb-5 flex items-center gap-3.5">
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
          <p className="mt-1.5 text-sm leading-relaxed text-[#b9b0bc]">
            Voice calls, live screen sharing, styled alerts, and the Evil Discord bot in real time.
          </p>

          {isNativeApp && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>
                Android app tip: Google blocks pop-up login inside embedded app views. Use{' '}
                <strong>Email &amp; Password</strong> below inside the APK, or open the web link in Chrome for Google Sign-In.
              </span>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs leading-relaxed text-red-200">
              {error}
            </div>
          )}

          {/* Email / Password form (works natively inside Android APK WebView!) */}
          {showEmail ? (
            <form onSubmit={handleEmailSubmit} className="mt-5 space-y-3">
              <div className="flex rounded-lg border border-white/10 bg-[#120f14] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setAuthMode('signin')}
                  className={`flex-1 rounded-md py-1.5 transition-colors cursor-pointer ${
                    authMode === 'signin' ? 'bg-[#dc2626] text-white' : 'text-[#b9b0bc] hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('signup')}
                  className={`flex-1 rounded-md py-1.5 transition-colors cursor-pointer ${
                    authMode === 'signup' ? 'bg-[#dc2626] text-white' : 'text-[#b9b0bc] hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full rounded-lg border border-white/10 bg-[#120f14] px-3.5 py-2.5 text-sm text-white placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={6}
                autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min. 6 characters)"
                className="w-full rounded-lg border border-white/10 bg-[#120f14] px-3.5 py-2.5 text-sm text-white placeholder-[#8a7f8e] focus:border-red-500/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Mail className="h-4 w-4 shrink-0" />
                <span>
                  {busy
                    ? 'Please wait...'
                    : authMode === 'signup'
                      ? 'Create Account with Email'
                      : 'Sign In with Email'}
                </span>
              </button>
            </form>
          ) : null}

          <div className={showEmail ? 'mt-3 flex items-center gap-3 text-[11px] text-[#8a7f8e]' : 'hidden'}>
            <span className="h-px flex-1 bg-white/10" />
            <span>or</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleClick}
            className={`${
              showEmail ? 'mt-3 bg-white/[0.08] hover:bg-white/[0.14]' : 'mt-6 bg-[#dc2626] hover:bg-[#ef4444]'
            } flex w-full items-center justify-center gap-2.5 rounded-lg px-5 py-3 text-sm font-semibold text-white disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap`}
          >
            <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>

          {!showEmail && (
            <button
              type="button"
              onClick={() => setShowEmail(true)}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2 text-xs font-medium text-[#b9b0bc] hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Use Email &amp; Password instead</span>
            </button>
          )}

          <div className="mt-5 flex items-center gap-2 text-xs text-[#8a7f8e]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-red-400" />
            <span>Your email stays private and is never shown to other members.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
