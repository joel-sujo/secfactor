import { Check, Copy, Eye, EyeOff, Pencil, Pin, QrCode, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { TotpAccount } from '../types';
import { formatTotpCode, getPeriodProgress } from '../lib/totp';
import { CountdownRing } from './CountdownRing';

interface AccountCardProps {
  account: TotpAccount;
  code: string;
  now: number;
  privacyBlur: boolean;
  copied: boolean;
  layout: 'grid' | 'list';
  onCopy: (account: TotpAccount, code: string) => void;
  onTogglePin: (account: TotpAccount) => void;
  onShowQr: (account: TotpAccount) => void;
  onEdit: (account: TotpAccount) => void;
  onDelete: (account: TotpAccount) => void;
}

export function AccountCard({
  account,
  code,
  now,
  privacyBlur,
  copied,
  layout,
  onCopy,
  onTogglePin,
  onShowQr,
  onEdit,
  onDelete,
}: AccountCardProps) {
  const [revealed, setRevealed] = useState(false);
  const progress = getPeriodProgress(account.period, now);
  const formatted = formatTotpCode(code);
  const masked = account.digits === 8 ? '•••• ••••' : '••• •••';
  const showCode = !privacyBlur || revealed;
  const initials = account.issuer
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const codeColor =
    progress.remainingInt <= 5
      ? 'text-red-400'
      : progress.remainingInt <= 10
        ? 'text-amber-300'
        : 'text-white';

  const handleCodeTap = () => {
    if (privacyBlur && !revealed) {
      setRevealed(true);
      return;
    }
    onCopy(account, code);
  };

  if (layout === 'list') {
    return (
      <div className="group flex flex-col min-[800px]:flex-row min-[800px]:items-center justify-between gap-3 min-[800px]:gap-4 rounded-2xl min-[800px]:rounded-xl bg-[#0e192d] border border-slate-800/80 px-4 py-3.5 transition-colors hover:border-slate-700/90">
        {/* Identity */}
        <div className="flex items-center justify-between gap-3 min-w-0 flex-1">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div
              className="h-10 w-10 rounded-xl flex items-center justify-center text-sm font-bold shrink-0"
              style={{
                backgroundColor: `${account.accentColor}22`,
                color: account.accentColor,
              }}
            >
              {initials || '2F'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-white truncate">{account.issuer}</span>
                {account.pinned && (
                  <Pin className="h-3.5 w-3.5 text-cyan-400 fill-cyan-400/30 shrink-0" aria-label="Pinned" />
                )}
              </div>
              <div className="text-xs text-slate-400 truncate">
                {account.accountName} · {account.category}
              </div>
            </div>
          </div>

          <div className="min-[800px]:hidden shrink-0">
            <CountdownRing
              remainingInt={progress.remainingInt}
              fractionRemaining={progress.fractionRemaining}
              size={36}
              strokeWidth={3}
            />
          </div>
        </div>

        {/* Code + actions row */}
        <div className="flex items-center justify-between min-[800px]:justify-end gap-3 min-[800px]:gap-4 shrink-0 pt-2 min-[800px]:pt-0 border-t border-slate-800/60 min-[800px]:border-t-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCodeTap}
              onMouseEnter={() => privacyBlur && setRevealed(true)}
              onMouseLeave={() => privacyBlur && setRevealed(false)}
              className={`font-mono text-xl min-[800px]:text-2xl font-semibold tracking-[0.12em] tabular-nums transition-[color,transform] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg px-2 py-1.5 min-h-[44px] min-[800px]:min-h-0 flex items-center hover:bg-slate-800/60 ${
                copied ? 'text-emerald-400' : codeColor
              }`}
              title={showCode ? 'Click to copy code' : 'Tap to reveal code'}
            >
              {showCode ? formatted : masked}
            </button>

            <div className="hidden min-[800px]:block">
              <CountdownRing
                remainingInt={progress.remainingInt}
                fractionRemaining={progress.fractionRemaining}
                size={36}
                strokeWidth={3}
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-0.5 min-[800px]:gap-1 shrink-0">
            {privacyBlur && (
              <button
                type="button"
                onClick={() => setRevealed((r) => !r)}
                className="min-h-[44px] min-w-[44px] min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:h-9 min-[800px]:w-9 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
                aria-label={revealed ? 'Hide code' : 'Reveal code'}
              >
                {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => onCopy(account, code)}
              className="min-h-[44px] min-w-[44px] min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:h-9 min-[800px]:w-9 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              title="Copy code"
              aria-label={`Copy code for ${account.issuer}`}
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => onTogglePin(account)}
              className={`hidden min-[800px]:inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                account.pinned
                  ? 'text-cyan-400 hover:bg-cyan-500/10'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              title={account.pinned ? 'Unpin account' : 'Pin account'}
              aria-label={account.pinned ? `Unpin ${account.issuer}` : `Pin ${account.issuer}`}
            >
              <Pin className={`h-4 w-4 ${account.pinned ? 'fill-cyan-400/25' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => onShowQr(account)}
              className="min-h-[44px] min-w-[44px] min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:h-9 min-[800px]:w-9 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              title="View QR & secret"
              aria-label={`View QR code for ${account.issuer}`}
            >
              <QrCode className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onEdit(account)}
              className="min-h-[44px] min-w-[44px] min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:h-9 min-[800px]:w-9 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              title="Edit account"
              aria-label={`Edit ${account.issuer}`}
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(account)}
              className="min-h-[44px] min-w-[44px] min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:h-9 min-[800px]:w-9 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              title="Delete account"
              aria-label={`Delete ${account.issuer}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Grid Card layout
  return (
    <article
      className="group relative flex flex-col justify-between rounded-2xl bg-[#0e192d] border border-slate-800/85 p-4 min-[800px]:p-5 transition-colors hover:border-slate-700"
      onMouseEnter={() => privacyBlur && setRevealed(true)}
      onMouseLeave={() => privacyBlur && setRevealed(false)}
    >
      {/* Top row: Monogram + Issuer + Pin */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="h-11 w-11 rounded-xl flex items-center justify-center text-sm font-bold shrink-0"
            style={{
              backgroundColor: `${account.accentColor}22`,
              color: account.accentColor,
            }}
          >
            {initials || '2F'}
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-white truncate">{account.issuer}</h3>
            <p className="text-xs text-slate-400 truncate mt-0.5">{account.accountName}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onTogglePin(account)}
          className={`min-h-[44px] min-w-[44px] -mr-2 -mt-1 min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:mr-0 min-[800px]:mt-0 min-[800px]:h-8 min-[800px]:w-8 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg active:scale-95 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            account.pinned
              ? 'text-cyan-400 hover:bg-cyan-500/10'
              : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800/70'
          }`}
          title={account.pinned ? 'Unpin' : 'Pin to top'}
          aria-label={account.pinned ? `Unpin ${account.issuer}` : `Pin ${account.issuer}`}
        >
          <Pin className={`h-4 w-4 ${account.pinned ? 'fill-cyan-400/25' : ''}`} />
        </button>
      </div>

      {/* Focal TOTP code row */}
      <div className="my-4 min-[800px]:my-5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleCodeTap}
          className="flex-1 min-w-0 text-left group/code focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-xl -ml-2 px-2 py-2 min-h-[56px] active:scale-[0.98] transition-all hover:bg-slate-800/50"
          title={showCode ? 'Click to copy code' : 'Tap to reveal code'}
          aria-label={
            showCode
              ? `Copy verification code for ${account.issuer}`
              : `Reveal verification code for ${account.issuer}`
          }
        >
          <div
            className={`font-mono text-[28px] min-[800px]:text-3xl font-bold tracking-[0.12em] tabular-nums leading-none transition-colors ${
              copied ? 'text-emerald-400' : codeColor
            }`}
          >
            {showCode ? formatted : masked}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
            {copied ? (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                <Check className="h-3.5 w-3.5" />
                Copied to clipboard
              </span>
            ) : !showCode ? (
              <span className="inline-flex items-center gap-1 text-sky-300/90">
                <Eye className="h-3.5 w-3.5" />
                Tap to reveal
              </span>
            ) : (
              <span className="truncate">
                {account.category} · {account.algorithm} · {account.period}s
              </span>
            )}
          </div>
        </button>

        <CountdownRing
          remainingInt={progress.remainingInt}
          fractionRemaining={progress.fractionRemaining}
          size={44}
          strokeWidth={3.5}
        />
      </div>

      {/* Bottom utility actions */}
      <div className="pt-2.5 min-[800px]:pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onCopy(account, code)}
          className="inline-flex items-center gap-1.5 rounded-xl min-[800px]:rounded-lg px-3 min-[800px]:px-2.5 min-h-[44px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-semibold min-[800px]:font-medium text-sky-300 bg-sky-500/10 min-[800px]:bg-transparent hover:bg-sky-500/15 active:scale-[0.97] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {copied ? <Check className="h-4 min-[800px]:h-3.5 w-4 min-[800px]:w-3.5 text-emerald-400" /> : <Copy className="h-4 min-[800px]:h-3.5 w-4 min-[800px]:w-3.5" />}
          {copied ? 'Copied' : 'Copy Code'}
        </button>

        <div className="flex items-center gap-0.5">
          {privacyBlur && (
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              className="min-[800px]:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
              aria-label={revealed ? `Hide code for ${account.issuer}` : `Reveal code for ${account.issuer}`}
            >
              {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => onShowQr(account)}
            className="min-h-[44px] min-w-[44px] min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:h-8 min-[800px]:w-8 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="Show QR code & secret"
            aria-label={`Show QR code for ${account.issuer}`}
          >
            <QrCode className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(account)}
            className="min-h-[44px] min-w-[44px] min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:h-8 min-[800px]:w-8 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="Edit account"
            aria-label={`Edit ${account.issuer}`}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(account)}
            className="min-h-[44px] min-w-[44px] min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:h-8 min-[800px]:w-8 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            title="Delete account"
            aria-label={`Delete ${account.issuer}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
