import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { BRAND_IMAGES } from '../lib/constants';
import { isCapacitorNative } from '../lib/firebase';

const PUBLISHED_WEB_URL = 'https://evil-discord.ai.studio';

export type EmailAuthMode = 'signin' | 'signup';

interface SignInScreenProps {
  onSignIn: () => Promise<void>;
  onEmailAuth: (mode: EmailAuthMode, email: string, password: string) => Promise<void>;
  error: string | null;
  unverifiedEmail?: string | null;
  onResendVerification?: () => Promise<void>;
  onCheckVerified?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  verificationMessage?: string | null;
}

export function SignInScreen({
  onSignIn,
  onEmailAuth,
  error,
  unverifiedEmail,
  onResendVerification,
  onCheckVerified,
  onSignOut,
  verificationMessage,
}: SignInScreenProps) {
  const isNativeApp = isCapacitorNative();
  const [mode, setMode] = useState<EmailAuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const popupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
    };
  }, []);

  const displayError = localError || error;

  const handleCopyWebUrl = async () => {
    try {
      await navigator.clipboard.writeText(PUBLISHED_WEB_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setLocalError(`Copy this link and open it in Chrome: ${PUBLISHED_WEB_URL}`);
    }
  };

  const handleGoogleClick = async () => {
    if (isNativeApp) {
      setLocalError('Google blocks pop-up login inside the Android app WebView. Use Email & Password above, or copy the link to open in Chrome.');
      return;
    }
    setLocalError(null);
    setBusy(true);
    if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
    popupTimerRef.current = window.setTimeout(() => {
      setLocalError('If Google opened a blank page or did not return, close that tab and sign in with Email & Password above (or open evil-discord.ai.studio directly in Chrome).');
    }, 8000);
    try {
      await onSignIn();
    } finally {
      if (popupTimerRef.current) {
        window.clearTimeout(popupTimerRef.current);
        popupTimerRef.current = null;
      }
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      await onEmailAuth(mode, trimmedEmail, password);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAction = async (fn?: () => Promise<void>) => {
    if (!fn) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  if (unverifiedEmail) {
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
                  Verify your email
                </h1>
                <p className="text-xs text-[#b9b0bc]">One quick step before entering</p>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[#d4cbd6]">
              We sent a verification link to{' '}
              <strong className="text-white break-all">{unverifiedEmail}</strong>. Open that email
              (check Spam/Junk too), tap the link, then come back and press continue below.
            </p>

            {verificationMessage && (
              <div className="mt-4 rounded-lg border border-emerald-500/35 bg-emerald-950/45 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-200">
                {verificationMessage}
              </div>
            )}

            {displayError && (
              <div className="mt-4 rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs leading-relaxed text-red-200">
                {displayError}
              </div>
            )}

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleVerifyAction(onCheckVerified)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-4 py-3 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{busy ? 'Checking...' : "I've verified — Enter EVIL discord"}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleVerifyAction(onResendVerification)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-[#f4f1f4] hover:bg-white/10 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-4 w-4 shrink-0" />
                <span>Resend verification email</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleVerifyAction(onSignOut)}
                className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-medium text-[#b9b0bc] hover:text-white transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span>Use a different account</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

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
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>
                Android app tip: Google blocks pop-up login inside embedded app views. Use{' '}
                <strong>Email &amp; Password</strong> below inside the APK, or open the web link in
                Chrome for Google Sign-In.
              </span>
            </div>
          )}

          {displayError && (
            <div className="mt-4 rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs leading-relaxed text-red-200">
              {displayError}
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 rounded-lg bg-[#100e11] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setLocalError(null);
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'signin'
                  ? 'bg-[#dc2626] text-white'
                  : 'text-[#b9b0bc] hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setLocalError(null);
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-[#dc2626] text-white'
                  : 'text-[#b9b0bc] hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={(e) => void handleEmailSubmit(e)} className="mt-4 space-y-3">
            <div>
              <label className="sr-only" htmlFor="auth-email">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-white/10 bg-[#100e11] px-3.5 py-2.5 text-sm text-white placeholder-[#7d7381] focus:border-red-500 focus:outline-none"
              />
            </div>

            <div className="relative">
              <label className="sr-only" htmlFor="auth-password">
                Password
              </label>
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Create password (min 6 chars)' : 'Password'}
                className="w-full rounded-lg border border-white/10 bg-[#100e11] px-3.5 py-2.5 pr-10 text-sm text-white placeholder-[#7d7381] focus:border-red-500 focus:outline-none"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8a7f8e] hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-4 py-3 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Mail className="h-4 w-4 shrink-0" />
              <span>
                {busy
                  ? mode === 'signup'
                    ? 'Creating account...'
                    : 'Signing in...'
                  : mode === 'signup'
                    ? 'Create Account with Email'
                    : 'Sign In with Email'}
              </span>
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#7d7381]">
            <div className="h-px flex-1 bg-white/10" />
            <span>or</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          {isNativeApp ? (
            <button
              type="button"
              onClick={() => void handleCopyWebUrl()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/15 px-5 py-2.5 text-sm font-semibold text-amber-100 hover:bg-amber-500/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="h-4 w-4 shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />}
              <span>{copied ? 'Copied! Open in Chrome for Google' : 'Copy Link for Google Login in Chrome'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogleClick()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{busy ? 'Waiting for Google...' : 'Continue with Google'}</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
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
