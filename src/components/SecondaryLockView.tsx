import { Eye, EyeOff, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  SECONDARY_PIN_MAX,
  SECONDARY_PIN_MIN,
  SECONDARY_TOTP_DIGITS,
  SECONDARY_TOTP_PERIOD,
  verifySecondaryPin,
  verifySecondaryTotpCode,
} from '../lib/secondaryPassword';
import { getPeriodProgress } from '../lib/totp';
import { BrandMark } from './BrandMark';
import { CountdownRing } from './CountdownRing';

interface SecondaryLockViewProps {
  displayName: string;
  email: string;
  photoURL: string;
  pinHash: string;
  pinSalt: string;
  totpSecret: string;
  totpEnabled: boolean;
  onUnlock: () => void;
  onSignOut: () => Promise<void>;
}

const MAX_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 15;

export function SecondaryLockView({
  displayName,
  email,
  photoURL,
  pinHash,
  pinSalt,
  totpSecret,
  totpEnabled,
  onUnlock,
  onSignOut,
}: SecondaryLockViewProps) {
  const requirePin = Boolean(pinHash && pinSalt);
  const requireTotp = Boolean(totpEnabled && totpSecret);
  const requireBoth = requirePin && requireTotp;

  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [avatarFailed, setAvatarFailed] = useState(false);

  const cooldownRemaining = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
  const totpProgress = getPeriodProgress(SECONDARY_TOTP_PERIOD, now);

  useEffect(() => {
    if (!requireTotp && cooldownUntil <= Date.now()) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [requireTotp, cooldownUntil]);

  const pinReady = !requirePin || pin.length >= SECONDARY_PIN_MIN;
  const totpReady = !requireTotp || totpCode.length === SECONDARY_TOTP_DIGITS;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || cooldownRemaining > 0) return;

    const cleanedPin = pin.trim();
    const cleanedTotp = totpCode.trim();

    if (requirePin) {
      if (!/^\d+$/.test(cleanedPin)) {
        setError('Secondary password must contain digits only (0–9).');
        return;
      }
      if (cleanedPin.length < SECONDARY_PIN_MIN || cleanedPin.length > SECONDARY_PIN_MAX) {
        setError(`Secondary password must be between ${SECONDARY_PIN_MIN} and ${SECONDARY_PIN_MAX} digits.`);
        return;
      }
    }

    if (requireTotp && !/^\d{6}$/.test(cleanedTotp)) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const [pinOk, totpOk] = await Promise.all([
        requirePin ? verifySecondaryPin(cleanedPin, pinHash, pinSalt) : Promise.resolve(true),
        requireTotp ? verifySecondaryTotpCode(totpSecret, cleanedTotp) : Promise.resolve(true),
      ]);

      if (pinOk && totpOk) {
        if (typeof navigator.vibrate === 'function') navigator.vibrate(10);
        setPin('');
        setTotpCode('');
        setAttempts(0);
        onUnlock();
        return;
      }

      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      if (nextAttempts >= MAX_ATTEMPTS) {
        const until = Date.now() + COOLDOWN_SECONDS * 1000;
        setCooldownUntil(until);
        setNow(Date.now());
        setAttempts(0);
        setError(`Too many incorrect attempts. Try again in ${COOLDOWN_SECONDS}s.`);
      } else {
        const left = MAX_ATTEMPTS - nextAttempts;
        const suffix = ` ${left} attempt${left === 1 ? '' : 's'} left before cooldown.`;
        if (!pinOk && !totpOk) {
          setError(`Incorrect secondary password and 2FA code.${suffix}`);
        } else if (!pinOk) {
          setError(`Incorrect secondary password.${suffix}`);
        } else {
          setError(`Invalid 6-digit 2FA code. Check your authenticator app clock.${suffix}`);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const initial = (displayName || email || 'U').slice(0, 1).toUpperCase();
  const heading = requireBoth
    ? 'Unlock protected vault'
    : requireTotp
      ? 'Enter 2FA code'
      : 'Enter secondary password';

  return (
    <div className="min-h-[100dvh] bg-[#08101e] text-slate-100 flex flex-col items-center justify-center px-4 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <BrandMark size="md" />
        </div>

        <div className="rounded-2xl bg-[#0e192d] border border-slate-800/90 p-5 min-[800px]:p-8 shadow-2xl space-y-6">
          <div className="flex flex-col items-center text-center gap-3">
            {photoURL && !avatarFailed ? (
              <img
                src={photoURL}
                alt={displayName || 'Account avatar'}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-14 w-14 rounded-full object-cover border border-slate-700"
              />
            ) : (
              <div className="h-14 w-14 rounded-full bg-sky-500/20 text-sky-300 flex items-center justify-center text-xl font-bold">
                {initial}
              </div>
            )}
            <div>
              <h1 className="text-lg font-semibold text-white">{heading}</h1>
              <p className="text-xs text-slate-400 mt-1 truncate max-w-xs">
                {email || displayName || 'Protected secfactor vault'}
              </p>
              {requireBoth && (
                <p className="text-[11px] text-cyan-300/90 mt-1.5 inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Both secondary password and 6-digit 2FA required
                </p>
              )}
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {requirePin && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="secondary-unlock-input" className="text-slate-300 font-medium">
                    Secondary password ({SECONDARY_PIN_MIN}–{SECONDARY_PIN_MAX} digits)
                  </label>
                  <span className="font-mono tabular-nums text-slate-500">
                    {pin.length}/{SECONDARY_PIN_MAX}
                  </span>
                </div>
                <div className="relative">
                  <input
                    id="secondary-unlock-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="current-password"
                    maxLength={SECONDARY_PIN_MAX}
                    value={pin}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, SECONDARY_PIN_MAX);
                      setPin(digitsOnly);
                      if (error) setError(null);
                    }}
                    placeholder="Enter digits…"
                    autoFocus
                    className="w-full rounded-xl bg-[#08101e] border border-slate-700 pl-3.5 pr-12 py-3 text-base min-[800px]:text-sm font-mono tracking-wider text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none min-h-[48px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((s) => !s)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 h-10 w-10 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white active:scale-95"
                    aria-label={showPin ? 'Hide password' : 'Show password'}
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {requireTotp && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="secondary-totp-input" className="text-slate-300 font-medium">
                    2FA authenticator code (30s · 6 digits)
                  </label>
                  <CountdownRing
                    remainingInt={totpProgress.remainingInt}
                    fractionRemaining={totpProgress.fractionRemaining}
                    size={28}
                    strokeWidth={2.5}
                  />
                </div>
                <input
                  id="secondary-totp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={SECONDARY_TOTP_DIGITS}
                  value={totpCode}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, SECONDARY_TOTP_DIGITS);
                    setTotpCode(digitsOnly);
                    if (error) setError(null);
                  }}
                  placeholder="000000"
                  autoFocus={!requirePin}
                  className="w-full rounded-xl bg-[#08101e] border border-slate-700 px-3.5 py-3 text-center text-xl min-[800px]:text-lg font-mono font-semibold tracking-[0.4em] text-white placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none min-h-[52px]"
                />
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || cooldownRemaining > 0 || !pinReady || !totpReady}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 min-h-[48px] text-sm font-semibold text-slate-950 hover:bg-sky-400 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <Lock className="h-4 w-4" />
              {cooldownRemaining > 0
                ? `Wait ${cooldownRemaining}s…`
                : busy
                  ? 'Verifying…'
                  : 'Unlock Vault'}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-800/80 flex items-center justify-center">
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white transition-colors min-h-[36px]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out and switch account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
