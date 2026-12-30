import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import {
  APK_AUTH_WEB_URL,
  buildApkDeepLink,
  openBrowserForApkLogin,
} from '../lib/apkAuth';
import { BRAND_IMAGES } from '../lib/constants';
import { isCapacitorNative } from '../lib/firebase';

export type EmailAuthMode = 'signin' | 'signup';

interface SignInScreenProps {
  onSignIn: (preferRedirect?: boolean) => Promise<void>;
  onEmailAuth: (mode: EmailAuthMode, email: string, password: string) => Promise<void>;
  onTokenAuth: (rawToken: string) => Promise<void>;
  error: string | null;
  unverifiedEmail?: string | null;
  onResendVerification?: () => Promise<void>;
  onCheckVerified?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  verificationMessage?: string | null;
  apkAuthMode?: boolean;
  apkEncodedToken?: string | null;
  apkSignedInEmail?: string | null;
  onContinueToWebApp?: () => void;
}

export function SignInScreen({
  onSignIn,
  onEmailAuth,
  onTokenAuth,
  error,
  unverifiedEmail,
  onResendVerification,
  onCheckVerified,
  onSignOut,
  verificationMessage,
  apkAuthMode = false,
  apkEncodedToken = null,
  apkSignedInEmail = null,
  onContinueToWebApp,
}: SignInScreenProps) {
  const isNativeApp = isCapacitorNative();
  const [mode, setMode] = useState<EmailAuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<'url' | 'token' | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayError = localError || error;

  const handleCopy = async (text: string, kind: 'url' | 'token') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2400);
    } catch {
      setLocalError(
        kind === 'token'
          ? 'Could not copy automatically. Long-press the token box to copy it.'
          : `Open this link in Chrome: ${text}`
      );
    }
  };

  const handleGoogleClick = async (preferRedirect = false) => {
    setLocalError(null);
    setBusy(true);
    try {
      await onSignIn(preferRedirect);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenChromeForApk = () => {
    setLocalError(null);
    const launched = openBrowserForApkLogin();
    if (!launched) {
      // Older APK build without EvilAndroidBridge: copy the link and tell the user clearly
      void handleCopy(APK_AUTH_WEB_URL, 'url');
      setLocalError(
        'Link copied! Paste https://evil-discord.ai.studio/?apkAuth=1 into Chrome, sign in with Google, copy the token, and paste it below.'
      );
    }
  };

  const handleTokenSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const cleaned = tokenInput.trim();
    if (!cleaned) {
      setLocalError('Paste the Sign-In Token from Chrome first.');
      return;
    }
    setBusy(true);
    try {
      await onTokenAuth(cleaned);
    } finally {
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

  // Dedicated Chrome -> Android APK handoff card when ?apkAuth=1 is open in Chrome
  if (apkAuthMode && !isNativeApp) {
    const deepLink = apkEncodedToken ? buildApkDeepLink(apkEncodedToken) : null;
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
                  Sign in to APK
                </h1>
                <p className="text-xs text-[#b9b0bc]">One-tap Google handoff for Android</p>
              </div>
            </div>

            {displayError && (
              <div className="mb-4 rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs leading-relaxed text-red-200">
                {displayError}
              </div>
            )}

            {apkEncodedToken && deepLink ? (
              <div className="space-y-4">
                <p className="text-sm leading-relaxed text-[#d4cbd6]">
                  Verified{apkSignedInEmail ? ` as ` : '! '}
                  {apkSignedInEmail && (
                    <strong className="text-white break-all">{apkSignedInEmail}</strong>
                  )}
                  . Tap below to jump right back into the app signed in — or copy the token if
                  your browser doesn't switch automatically.
                </p>

                <a
                  href={deepLink}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-4 py-3 text-sm font-semibold text-white hover:bg-[#ef4444] transition-colors"
                >
                  <Smartphone className="h-4 w-4 shrink-0" />
                  <span>Open EVIL discord App</span>
                </a>

                <button
                  type="button"
                  onClick={() => void handleCopy(apkEncodedToken, 'token')}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {copied === 'token' ? (
                    <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Copy className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {copied === 'token'
                      ? 'Token copied — paste it in the APK!'
                      : 'Copy Sign-In Token'}
                  </span>
                </button>

                <textarea
                  readOnly
                  value={apkEncodedToken}
                  rows={2}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full rounded-lg border border-white/10 bg-[#100e11] px-3 py-2 font-mono-code text-[11px] text-[#b9b0bc] focus:outline-none"
                />

                {onContinueToWebApp && (
                  <button
                    type="button"
                    onClick={onContinueToWebApp}
                    className="w-full text-center text-xs text-[#b9b0bc] hover:text-white underline underline-offset-2 cursor-pointer"
                  >
                    Continue in Chrome instead
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-sm leading-relaxed text-[#d4cbd6]">
                  Tap below to verify your Google account in Chrome. You'll get a 1-tap button to
                  return straight to the EVIL discord Android app (plus a copyable Sign-In Token).
                </p>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleClick(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-4 py-3 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <span>{busy ? 'Opening Google...' : 'Continue with Google'}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleClick(false)}
                  className="w-full text-center text-xs text-[#b9b0bc] hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  Try pop-up instead
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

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

          {displayError && (
            <div className="mt-4 rounded-lg border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs leading-relaxed text-red-200">
              {displayError}
            </div>
          )}

          {/* Primary Google Sign-In Section */}
          <div className="mt-5 space-y-2.5">
            {isNativeApp ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleOpenChromeForApk}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-5 py-3 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="h-4 w-4 shrink-0" />
                  <span>Sign in with Google (in Chrome)</span>
                </button>

                <form onSubmit={(e) => void handleTokenSubmit(e)} className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a7f8e]" />
                    <input
                      type="text"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="Paste Sign-In Token from Chrome"
                      className="w-full rounded-lg border border-white/10 bg-[#100e11] py-2 pl-8 pr-3 font-mono-code text-xs text-white placeholder-[#7d7381] focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !tokenInput.trim()}
                    className="shrink-0 rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    Use Token
                  </button>
                </form>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleClick(false)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#dc2626] px-5 py-3 text-sm font-semibold text-white hover:bg-[#ef4444] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleClick(true)}
                  className="w-full text-center text-xs text-[#b9b0bc] hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  Blank pop-up? Sign in with Google via redirect
                </button>
              </>
            )}
          </div>

          <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#7d7381]">
            <div className="h-px flex-1 bg-white/10" />
            <span>or email &amp; password</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <div className="grid grid-cols-2 rounded-lg bg-[#100e11] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setLocalError(null);
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white/15 text-white'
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
                  ? 'bg-white/15 text-white'
                  : 'text-[#b9b0bc] hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={(e) => void handleEmailSubmit(e)} className="mt-3 space-y-2.5">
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
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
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

          <div className="mt-5 flex items-center gap-2 text-xs text-[#8a7f8e]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-red-400" />
            <span>Your email stays private and is never shown to other members.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
