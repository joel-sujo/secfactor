import { Check, Copy, Eye, Pencil, Pin, QrCode, Trash2 } from 'lucide-react';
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

  if (layout === 'list') {
    return (
      <div className="group flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 rounded-xl bg-[#0e192d] border border-slate-800/80 px-4 py-3.5 transition-colors hover:border-slate-700/90">
        {/* Identity */}
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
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

        {/* Code + countdown */}
        <div className="flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={() => onCopy(account, code)}
            onMouseEnter={() => setRevealed(true)}
            onMouseLeave={() => setRevealed(false)}
            onFocus={() => setRevealed(true)}
            onBlur={() => setRevealed(false)}
            className={`font-mono text-xl sm:text-2xl font-semibold tracking-[0.12em] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg px-2 py-1 hover:bg-slate-800/60 ${
              copied ? 'text-emerald-400' : codeColor
            }`}
            title="Click to copy code"
          >
            {showCode ? formatted : masked}
          </button>

          <CountdownRing
            remainingInt={progress.remainingInt}
            fractionRemaining={progress.fractionRemaining}
            size={36}
            strokeWidth={3}
          />
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onCopy(account, code)}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="Copy code"
            aria-label={`Copy code for ${account.issuer}`}
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => onTogglePin(account)}
            className={`h-9 w-9 inline-flex items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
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
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="View QR & secret"
            aria-label={`View QR code for ${account.issuer}`}
          >
            <QrCode className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(account)}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="Edit account"
            aria-label={`Edit ${account.issuer}`}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(account)}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            title="Delete account"
            aria-label={`Delete ${account.issuer}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  // Grid Card layout
  return (
    <article
      className="group relative flex flex-col justify-between rounded-2xl bg-[#0e192d] border border-slate-800/85 p-5 transition-colors hover:border-slate-700"
      onMouseEnter={() => privacyBlur && setRevealed(true)}
      onMouseLeave={() => privacyBlur && setRevealed(false)}
    >
      {/* Top row: Monogram + Issuer + Pin */}
      <div className="flex items-start justify-between gap-3">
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
          className={`h-8 w-8 inline-flex items-center justify-center rounded-lg transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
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
      <div className="my-5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onCopy(account, code)}
          className="text-left group/code focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg -ml-1.5 px-1.5 py-1 transition-colors hover:bg-slate-800/50"
          title="Click to copy code"
          aria-label={`Copy verification code for ${account.issuer}`}
        >
          <div
            className={`font-mono text-3xl font-bold tracking-[0.12em] tabular-nums leading-none transition-colors ${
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
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3.5 w-3.5" />
                Hover to reveal
              </span>
            ) : (
              <span>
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
      <div className="pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onCopy(account, code)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/10 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy Code'}
        </button>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onShowQr(account)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="Show QR code & secret"
            aria-label={`Show QR code for ${account.issuer}`}
          >
            <QrCode className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(account)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="Edit account"
            aria-label={`Edit ${account.issuer}`}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(account)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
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
