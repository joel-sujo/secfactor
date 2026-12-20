import { Eye, EyeOff, Lock, LogOut } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  SECONDARY_PIN_MAX,
  SECONDARY_PIN_MIN,
  verifySecondaryPin,
} from '../lib/secondaryPassword';
import { BrandMark } from './BrandMark';

interface SecondaryLockViewProps {
  displayName: string;
  email: string;
  photoURL: string;
  pinHash: string;
  pinSalt: string;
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
  onUnlock,
  onSignOut,
}: SecondaryLockViewProps) {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [avatarFailed, setAvatarFailed] = useState(false);

  const cooldownRemaining = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || cooldownRemaining > 0) return;

    const cleaned = pin.trim();
    if (!/^\d+$/.test(cleaned)) {
      setError('Enter digits only (0–9).');
      return;
    }
    if (cleaned.length < SECONDARY_PIN_MIN || cleaned.length > SECONDARY_PIN_MAX) {
      setError(`Password must be between ${SECONDARY_PIN_MIN} and ${SECONDARY_PIN_MAX} digits.`);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const ok = await verifySecondaryPin(cleaned, pinHash, pinSalt);
      if (ok) {
        setPin('');
        setAttempts(0);
        onUnlock();
      } else {
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);
        if (nextAttempts >= MAX_ATTEMPTS) {
          const until = Date.now() + COOLDOWN_SECONDS * 1000;
          setCooldownUntil(until);
          setNow(Date.now());
          setAttempts(0);
          setError(`Too many incorrect attempts. Try again in ${COOLDOWN_SECONDS}s.`);
        } else {
          setError(`Incorrect secondary password. ${MAX_ATTEMPTS - nextAttempts} attempt${MAX_ATTEMPTS - nextAttempts === 1 ? '' : 's'} left before cooldown.`);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const initial = (displayName || email || 'U').slice(0, 1).toUpperCase();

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
              <h1 className="text-lg font-semibold text-white">Enter secondary password</h1>
              <p className="text-xs text-slate-400 mt-1 truncate max-w-xs">
                {email || displayName || 'Protected secfactor vault'}
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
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

            {error && (
              <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || cooldownRemaining > 0 || pin.length < SECONDARY_PIN_MIN}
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
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white transition-colors"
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
