import { useEffect, useState } from 'react';
import { Check, Copy, Lock, QrCode, RefreshCw } from 'lucide-react';
import { BrandMark, SECFACTOR_ICON_SRC } from './BrandMark';
import { CountdownRing } from './CountdownRing';
import { formatTotpCode, generateTotpCode, getPeriodProgress } from '../lib/totp';

interface SignInViewProps {
  onSignIn: (provider: 'google' | 'github') => Promise<void>;
  signingInProvider: 'google' | 'github' | null;
  authError: string | null;
  notice?: string | null;
}

const PREVIEW_ACCOUNTS = [
  {
    issuer: 'GitHub',
    account: 'alex@company.dev',
    secret: 'JBSWY3DPEHPK3PXP',
    category: 'Development',
    accent: '#0ea5e9',
  },
  {
    issuer: 'AWS Console',
    account: 'prod-admin',
    secret: 'MFRGGZDFMZTWQ2LK',
    category: 'Work',
    accent: '#f59e0b',
  },
  {
    issuer: 'Stripe',
    account: 'billing@company.dev',
    secret: 'KRSXG5CTMVRXEZLU',
    category: 'Finance',
    accent: '#6366f1',
  },
] as const;

export function SignInView({ onSignIn, signingInProvider, authError, notice }: SignInViewProps) {
  const signingIn = signingInProvider !== null;
  const [now, setNow] = useState(() => Date.now());
  const [codes, setCodes] = useState<string[]>(['------', '------', '------']);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [iconError, setIconError] = useState(false);

  const progress = getPeriodProgress(30, now);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all(
      PREVIEW_ACCOUNTS.map((item) => generateTotpCode(item.secret, 'SHA-1', 6, 30, now))
    )
      .then((nextCodes) => {
        if (active) setCodes(nextCodes);
      })
      .catch(() => {
        // Ignore preview error
      });
    return () => {
      active = false;
    };
  }, [progress.stepIndex]);

  const handleCopyPreview = async (code: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#08101e] text-slate-100 flex flex-col overflow-x-clip">
      {/* Clean 3-zone header */}
      <header className="w-full border-b border-slate-800/70 bg-[#08101e]/90 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 min-[800px]:gap-8 px-4 min-[800px]:px-6 py-3 min-[800px]:py-4">
          <BrandMark size="sm" />
          <div className="hidden min-[800px]:flex items-center gap-6 text-sm text-slate-400">
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#security" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
          </div>
          <button
            type="button"
            onClick={() => void onSignIn('google')}
            disabled={signingIn}
            className="inline-flex items-center gap-2 rounded-xl min-[800px]:rounded-lg bg-sky-500 px-4 min-h-[42px] min-[800px]:min-h-0 min-[800px]:py-2 text-sm font-semibold text-slate-950 transition-all hover:bg-sky-400 active:scale-[0.97] disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {signingIn ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </header>

      {/* Main split hero */}
      <main className="flex-1 flex items-center">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-12 items-center gap-8 min-[800px]:gap-12 px-4 min-[800px]:px-6 py-8 min-[800px]:py-14 lg:py-20">
          {/* Left column: Value prop + Google Sign-In CTA */}
          <div className="lg:col-span-6 space-y-8">
            <div className="inline-flex items-center gap-4">
              <div className="h-16 w-16 rounded-2xl overflow-hidden bg-[#0a1426] border border-cyan-500/25 shrink-0">
                {!iconError ? (
                  <img
                    src={SECFACTOR_ICON_SRC}
                    alt="secfactor brand shield"
                    referrerPolicy="no-referrer"
                    onError={() => setIconError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-cyan-400">
                    <Lock className="h-8 w-8" />
                  </div>
                )}
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  <span className="text-white">sec</span>
                  <span className="text-sky-400">factor</span>
                </h2>
                <p className="text-xs text-slate-400 tracking-wide">Second-Factor Authentication</p>
              </div>
            </div>

            <div className="space-y-4">
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.1] [text-wrap:balance]">
                One-time codes, synced to your account.
              </h1>
              <p className="max-w-xl text-base text-slate-400 leading-relaxed">
                Keep your 2FA tokens ready on every browser. Sign in with Google or GitHub, generate RFC 6238
                TOTP codes locally with Web Crypto, scan QR screenshots directly, and export AES-256 encrypted backups.
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void onSignIn('google')}
                  disabled={signingIn}
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-3 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap"
                >
                  {/* Standard Google 'G' mark */}
                  <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  {signingInProvider === 'google' ? 'Opening Google…' : 'Continue with Google'}
                </button>

                <button
                  type="button"
                  onClick={() => void onSignIn('github')}
                  disabled={signingIn}
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-3 rounded-xl bg-[#162033] border border-slate-700 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#1e2c45] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap"
                >
                  <svg className="h-5 w-5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.06 11.06 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14 0 1.54-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                  </svg>
                  {signingInProvider === 'github' ? 'Opening GitHub…' : 'Continue with GitHub'}
                </button>
              </div>

              {notice && (
                <p
                  role="status"
                  className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-2.5 text-sm text-emerald-300"
                >
                  {notice}
                </p>
              )}

              {authError && (
                <p role="alert" className="text-sm text-red-400">
                  {authError}
                </p>
              )}

              <p className="text-xs text-slate-500">
                Your 2FA vault is isolated to your verified Google account UID.
              </p>
            </div>
          </div>

          {/* Right column: Interactive live authenticator preview */}
          <div className="lg:col-span-6 min-w-0">
            <div className="rounded-2xl bg-[#0e192d] border border-slate-800/90 p-4 min-[800px]:p-7 overflow-hidden">
              <div className="flex items-center justify-between gap-4 pb-4 min-[800px]:pb-5 border-b border-slate-800/80">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">Interactive Vault Preview</p>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">Sample tokens generated live in your browser</p>
                </div>
                <CountdownRing
                  remainingInt={progress.remainingInt}
                  fractionRemaining={progress.fractionRemaining}
                  size={38}
                  strokeWidth={3}
                />
              </div>

              <div className="divide-y divide-slate-800/70">
                {PREVIEW_ACCOUNTS.map((item, idx) => {
                  const rawCode = codes[idx] || '------';
                  const isCopied = copiedIdx === idx;
                  return (
                    <button
                      key={item.issuer}
                      type="button"
                      onClick={() => void handleCopyPreview(rawCode, idx)}
                      className="w-full py-3.5 min-[800px]:py-4 flex items-center justify-between gap-2.5 min-[800px]:gap-4 text-left group hover:bg-slate-800/25 active:bg-slate-800/40 rounded-xl transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div
                          className="h-10 w-10 rounded-xl flex items-center justify-center text-sm font-bold text-white shrink-0"
                          style={{ backgroundColor: `${item.accent}24`, color: item.accent }}
                        >
                          {item.issuer.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{item.issuer}</div>
                          <div className="text-xs text-slate-400 truncate">
                            {item.account}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 min-[800px]:gap-3 shrink-0">
                        <span className="font-mono text-lg min-[800px]:text-2xl font-semibold tracking-wider text-sky-300 tabular-nums">
                          {formatTotpCode(rawCode)}
                        </span>
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 group-hover:text-white group-hover:bg-slate-800 transition-colors">
                          {isCopied ? (
                            <Check className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-500">
                <span>Click any code above to copy</span>
                <span>RFC 6238 · HMAC-SHA1</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Feature strip */}
      <section id="features" className="border-t border-slate-800/70 bg-[#0a1324]">
        <div
          id="security"
          className="mx-auto grid max-w-6xl grid-cols-1 md:grid-cols-3 gap-8 px-6 py-12"
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <RefreshCw className="h-4 w-4 text-cyan-400" />
              Real-Time TOTP Engine
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Supports SHA-1, SHA-256, and SHA-512 algorithms with 6 or 8 digit codes and 30s or 60s rotation intervals computed locally.
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <QrCode className="h-4 w-4 text-sky-400" />
              QR Scan & Export
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Import accounts using your webcam, an uploaded QR screenshot, or an otpauth URI. Generate scannable QR codes to transfer back to mobile.
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <Lock className="h-4 w-4 text-emerald-400" />
              Encrypted Vault Backups
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Export your accounts protected by AES-256-GCM with a 150,000-iteration PBKDF2-SHA256 passphrase directly in your browser.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800/60 py-5 px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between text-xs text-slate-500">
          <span>secfactor</span>
          <span>Two-Factor Authentication</span>
        </div>
      </footer>
    </div>
  );
}
