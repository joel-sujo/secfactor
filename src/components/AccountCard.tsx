import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Pin,
  QrCode,
  Trash2,
} from 'lucide-react';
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
  isMobile?: boolean;
  confirmingDelete?: boolean;
  deleting?: boolean;
  onCopy: (account: TotpAccount, code: string) => void;
  onTogglePin: (account: TotpAccount) => void;
  onShowQr: (account: TotpAccount) => void;
  onEdit: (account: TotpAccount) => void;
  onDelete: (account: TotpAccount) => void;
  onCancelDelete?: () => void;
  onConfirmDelete?: (account: TotpAccount) => void;
}

export function AccountCard({
  account,
  code,
  now,
  privacyBlur,
  copied,
  layout,
  isMobile = false,
  confirmingDelete = false,
  deleting = false,
  onCopy,
  onTogglePin,
  onShowQr,
  onEdit,
  onDelete,
  onCancelDelete,
  onConfirmDelete,
}: AccountCardProps) {
  const [revealed, setRevealed] = useState(false);
  const [actionsExpanded, setActionsExpanded] = useState(false);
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

  // Unified native-app mobile list row (< 800px) with inline two-step delete
  if (isMobile) {
    const showActionRow = layout === 'grid' || actionsExpanded;
    return (
      <div
        className={`transition-colors duration-200 ${
          confirmingDelete ? 'bg-red-500/[0.06]' : 'bg-transparent active:bg-slate-800/30'
        }`}
      >
        <div className="px-3.5 py-3 flex items-center gap-3">
          {/* Identity (tap expands/collapses actions in compact mode) */}
          <button
            type="button"
            onClick={() => {
              if (layout === 'list') setActionsExpanded((v) => !v);
              else handleCodeTap();
            }}
            className="flex items-center gap-3 min-w-0 flex-1 text-left min-h-[48px]"
          >
            <div
              className="h-10 w-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
              style={{
                backgroundColor: `${account.accentColor}24`,
                color: account.accentColor,
              }}
            >
              {initials || '2F'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[15px] font-semibold text-white truncate">
                  {account.issuer}
                </span>
                {account.pinned && (
                  <Pin className="h-3 w-3 text-cyan-400 fill-cyan-400/25 shrink-0" aria-label="Pinned" />
                )}
              </div>
              <div className="text-xs text-slate-400 truncate mt-0.5">
                {copied ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <Check className="h-3 w-3" />
                    Copied code
                  </span>
                ) : (
                  account.accountName
                )}
              </div>
            </div>
          </button>

          {/* Code + Ring tap-to-copy */}
          <button
            type="button"
            onClick={handleCodeTap}
            className="flex items-center gap-2.5 shrink-0 min-h-[48px] pl-1 rounded-xl active:scale-[0.96] transition-transform"
            aria-label={
              showCode
                ? `Copy verification code for ${account.issuer}`
                : `Reveal verification code for ${account.issuer}`
            }
          >
            <span
              className={`font-mono text-[19px] font-bold tracking-[0.08em] tabular-nums leading-none transition-colors ${
                copied ? 'text-emerald-400' : codeColor
              }`}
            >
              {showCode ? formatted : masked}
            </span>
            <CountdownRing
              remainingInt={progress.remainingInt}
              fractionRemaining={progress.fractionRemaining}
              size={32}
              strokeWidth={2.75}
            />
          </button>

          {layout === 'list' && (
            <button
              type="button"
              onClick={() => setActionsExpanded((v) => !v)}
              aria-expanded={actionsExpanded}
              aria-label={actionsExpanded ? `Hide actions for ${account.issuer}` : `More actions for ${account.issuer}`}
              className="min-h-[44px] min-w-[36px] -mr-1.5 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-200 active:scale-95 transition-all shrink-0"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  actionsExpanded ? 'rotate-180 text-sky-300' : ''
                }`}
              />
            </button>
          )}
        </div>

        {/* Inline action strip (expanded by default in detailed view, toggled in compact view) */}
        <div
          className="inline-confirm-shell"
          data-open={showActionRow && !confirmingDelete ? 'true' : 'false'}
          aria-hidden={!(showActionRow && !confirmingDelete)}
        >
          <div className="inline-confirm-inner">
            <div className="px-3.5 pb-2.5 pt-0.5 flex items-center justify-between gap-1 border-t border-slate-800/45">
              <div className="flex items-center gap-1 min-w-0 text-[11px] text-slate-500 truncate">
                <span>{account.category}</span>
                <span>·</span>
                <span className="font-mono">{account.algorithm}</span>
                <span>·</span>
                <span className="font-mono">{account.period}s</span>
              </div>
              <div className="flex items-center shrink-0">
                {privacyBlur && (
                  <button
                    type="button"
                    tabIndex={showActionRow && !confirmingDelete ? 0 : -1}
                    onClick={() => setRevealed((r) => !r)}
                    className="min-h-[44px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-slate-400 active:bg-slate-800 active:scale-95 transition-all"
                    aria-label={revealed ? `Hide code for ${account.issuer}` : `Reveal code for ${account.issuer}`}
                  >
                    {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                )}
                <button
                  type="button"
                  tabIndex={showActionRow && !confirmingDelete ? 0 : -1}
                  onClick={() => onTogglePin(account)}
                  className={`min-h-[44px] min-w-[42px] inline-flex items-center justify-center rounded-xl active:bg-slate-800 active:scale-95 transition-all ${
                    account.pinned ? 'text-cyan-400' : 'text-slate-400'
                  }`}
                  aria-label={account.pinned ? `Unpin ${account.issuer}` : `Pin ${account.issuer}`}
                >
                  <Pin className={`h-4 w-4 ${account.pinned ? 'fill-cyan-400/25' : ''}`} />
                </button>
                <button
                  type="button"
                  tabIndex={showActionRow && !confirmingDelete ? 0 : -1}
                  onClick={() => onShowQr(account)}
                  className="min-h-[44px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-slate-400 active:bg-slate-800 active:scale-95 transition-all"
                  aria-label={`View QR code for ${account.issuer}`}
                >
                  <QrCode className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  tabIndex={showActionRow && !confirmingDelete ? 0 : -1}
                  onClick={() => onEdit(account)}
                  className="min-h-[44px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-slate-400 active:bg-slate-800 active:scale-95 transition-all"
                  aria-label={`Edit ${account.issuer}`}
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  tabIndex={showActionRow && !confirmingDelete ? 0 : -1}
                  onClick={() => onDelete(account)}
                  className="min-h-[44px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-red-400 active:bg-red-500/15 active:text-red-300 active:scale-95 transition-all"
                  aria-label={`Delete ${account.issuer}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Inline two-step delete confirmation */}
        <div
          className="inline-confirm-shell"
          data-open={confirmingDelete ? 'true' : 'false'}
          aria-hidden={!confirmingDelete}
        >
          <div className="inline-confirm-inner">
            <div className="px-3.5 py-2.5 border-t border-red-500/20 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-red-200 truncate">
                  Remove {account.issuer}?
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  This removes the token from your vault.
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={deleting}
                  tabIndex={confirmingDelete ? 0 : -1}
                  onClick={() => onCancelDelete?.()}
                  className="rounded-xl border border-slate-700 px-3 min-h-[40px] text-xs font-medium text-slate-200 active:scale-95 disabled:opacity-50 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  tabIndex={confirmingDelete ? 0 : -1}
                  onClick={() => onConfirmDelete?.(account)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 min-h-[40px] text-xs font-semibold text-white active:scale-95 disabled:opacity-60 transition-all"
                >
                  {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {deleting ? 'Removing…' : 'Remove'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (layout === 'list') {
    return (
      <div className="group flex flex-row items-center justify-between gap-4 rounded-xl bg-[#0e192d] border border-slate-800/80 px-4 py-3.5 transition-colors hover:border-slate-700/90">
        {/* Identity */}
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

        {/* Code + actions row */}
        <div className="flex items-center justify-end gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCodeTap}
              onMouseEnter={() => privacyBlur && setRevealed(true)}
              onMouseLeave={() => privacyBlur && setRevealed(false)}
              className={`font-mono text-2xl font-semibold tracking-[0.12em] tabular-nums transition-[color,transform] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg px-2 py-1.5 flex items-center hover:bg-slate-800/60 ${
                copied ? 'text-emerald-400' : codeColor
              }`}
              title={showCode ? 'Click to copy code' : 'Tap to reveal code'}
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
            {privacyBlur && (
              <button
                type="button"
                onClick={() => setRevealed((r) => !r)}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
                aria-label={revealed ? 'Hide code' : 'Reveal code'}
              >
                {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => onCopy(account, code)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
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
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              title="View QR & secret"
              aria-label={`View QR code for ${account.issuer}`}
            >
              <QrCode className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onEdit(account)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              title="Edit account"
              aria-label={`Edit ${account.issuer}`}
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(account)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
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

  // Desktop Grid Card layout
  return (
    <article
      className="group relative flex flex-col justify-between rounded-2xl bg-[#0e192d] border border-slate-800/85 p-5 transition-colors hover:border-slate-700"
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
          className={`h-8 w-8 inline-flex items-center justify-center rounded-lg active:scale-95 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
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
      <div className="pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onCopy(account, code)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/15 active:scale-[0.97] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy Code'}
        </button>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onShowQr(account)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="Show QR code & secret"
            aria-label={`Show QR code for ${account.issuer}`}
          >
            <QrCode className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(account)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="Edit account"
            aria-label={`Edit ${account.issuer}`}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(account)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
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
