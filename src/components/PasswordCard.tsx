import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Pin,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { PasswordEntry } from '../types';
import { getSafeExternalUrl } from '../lib/validation';

interface PasswordCardProps {
  entry: PasswordEntry;
  layout: 'grid' | 'list';
  privacyBlur: boolean;
  copiedKey: string | null;
  isMobile?: boolean;
  confirmingDelete?: boolean;
  deleting?: boolean;
  onCopy: (entry: PasswordEntry, field: 'username' | 'password', value: string) => void;
  onTogglePin: (entry: PasswordEntry) => void;
  onEdit: (entry: PasswordEntry) => void;
  onDelete: (entry: PasswordEntry) => void;
  onCancelDelete?: () => void;
  onConfirmDelete?: (entry: PasswordEntry) => void;
}

export function PasswordCard({
  entry,
  layout,
  privacyBlur,
  copiedKey,
  isMobile = false,
  confirmingDelete = false,
  deleting = false,
  onCopy,
  onTogglePin,
  onEdit,
  onDelete,
  onCancelDelete,
  onConfirmDelete,
}: PasswordCardProps) {
  const [revealed, setRevealed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const initials = entry.title.trim().slice(0, 2).toUpperCase() || 'PW';
  const safeUrl = getSafeExternalUrl(entry.website);
  const displayPassword = revealed ? entry.password : '••••••••••••';
  const userCopied = copiedKey === `${entry.id}:username`;
  const passCopied = copiedKey === `${entry.id}:password`;

  // Unified native-app mobile list row (< 800px) with inline two-step delete
  if (isMobile) {
    const showDetails = layout === 'grid' || expanded;
    return (
      <div
        className={`transition-colors duration-200 ${
          confirmingDelete ? 'bg-red-500/[0.06]' : 'bg-transparent active:bg-slate-800/30'
        }`}
      >
        <div className="px-3.5 py-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (layout === 'list') setExpanded((v) => !v);
              else onCopy(entry, 'password', entry.password);
            }}
            className="flex items-center gap-3 min-w-0 flex-1 text-left min-h-[48px]"
          >
            <div
              className="h-10 w-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
              style={{ backgroundColor: `${entry.accentColor}26`, color: entry.accentColor }}
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[15px] font-semibold text-white truncate">{entry.title}</span>
                {entry.pinned && (
                  <Pin className="h-3 w-3 text-sky-400 fill-sky-400/25 shrink-0" aria-label="Pinned" />
                )}
              </div>
              <div className="text-xs text-slate-400 truncate mt-0.5">
                {passCopied ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <Check className="h-3 w-3" />
                    Copied password
                  </span>
                ) : userCopied ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <Check className="h-3 w-3" />
                    Copied username
                  </span>
                ) : (
                  entry.username || entry.category
                )}
              </div>
            </div>
          </button>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onCopy(entry, 'password', entry.password)}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-sky-400 active:bg-sky-500/15 active:scale-95 transition-all"
              aria-label={`Copy password for ${entry.title}`}
            >
              {passCopied ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
            {layout === 'list' && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                aria-label={expanded ? `Hide details for ${entry.title}` : `Show details for ${entry.title}`}
                className="min-h-[44px] min-w-[36px] -mr-1.5 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-200 active:scale-95 transition-all"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    expanded ? 'rotate-180 text-sky-300' : ''
                  }`}
                />
              </button>
            )}
          </div>
        </div>

        {/* Clean hairline-divided detail rows (no nested boxes) */}
        <div
          className="inline-confirm-shell"
          data-open={showDetails && !confirmingDelete ? 'true' : 'false'}
          aria-hidden={!(showDetails && !confirmingDelete)}
        >
          <div className="inline-confirm-inner">
            <div className="px-3.5 pb-2.5 border-t border-slate-800/45 divide-y divide-slate-800/40">
              {entry.username && (
                <div className="flex items-center justify-between gap-2 py-1.5">
                  <button
                    type="button"
                    tabIndex={showDetails && !confirmingDelete ? 0 : -1}
                    onClick={() => onCopy(entry, 'username', entry.username)}
                    className="min-w-0 flex-1 text-left py-1 active:opacity-80"
                  >
                    <div className="text-[11px] text-slate-500">Username</div>
                    <div className="text-sm text-slate-200 truncate">{entry.username}</div>
                  </button>
                  <button
                    type="button"
                    tabIndex={showDetails && !confirmingDelete ? 0 : -1}
                    onClick={() => onCopy(entry, 'username', entry.username)}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 active:bg-slate-800"
                    aria-label="Copy username"
                  >
                    {userCopied ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 py-1.5">
                <button
                  type="button"
                  tabIndex={showDetails && !confirmingDelete ? 0 : -1}
                  onClick={() => onCopy(entry, 'password', entry.password)}
                  className="min-w-0 flex-1 text-left py-1 active:opacity-80"
                >
                  <div className="text-[11px] text-slate-500">Password</div>
                  <div
                    className={`font-mono text-sm text-sky-300 truncate ${
                      privacyBlur && !revealed ? 'blur-xs select-none' : ''
                    }`}
                  >
                    {displayPassword}
                  </div>
                </button>
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    tabIndex={showDetails && !confirmingDelete ? 0 : -1}
                    onClick={() => setRevealed((r) => !r)}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 active:bg-slate-800"
                    aria-label={revealed ? 'Hide password' : 'Show password'}
                  >
                    {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    tabIndex={showDetails && !confirmingDelete ? 0 : -1}
                    onClick={() => onCopy(entry, 'password', entry.password)}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-sky-400 active:bg-sky-500/15"
                    aria-label="Copy password"
                  >
                    {passCopied ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      tabIndex={showDetails && !confirmingDelete ? 0 : -1}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-sky-300 truncate max-w-full min-h-[36px]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{entry.website.replace(/^https?:\/\//i, '')}</span>
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-500 truncate block">
                      {entry.notes || entry.category}
                    </span>
                  )}
                </div>
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    tabIndex={showDetails && !confirmingDelete ? 0 : -1}
                    onClick={() => onTogglePin(entry)}
                    className={`min-h-[44px] min-w-[42px] inline-flex items-center justify-center rounded-xl active:bg-slate-800 active:scale-95 transition-all ${
                      entry.pinned ? 'text-sky-400' : 'text-slate-400'
                    }`}
                    aria-label={entry.pinned ? `Unpin ${entry.title}` : `Pin ${entry.title}`}
                  >
                    <Pin className={`h-4 w-4 ${entry.pinned ? 'fill-sky-400/25' : ''}`} />
                  </button>
                  <button
                    type="button"
                    tabIndex={showDetails && !confirmingDelete ? 0 : -1}
                    onClick={() => onEdit(entry)}
                    className="min-h-[44px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-slate-400 active:bg-slate-800 active:scale-95 transition-all"
                    aria-label={`Edit ${entry.title}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    tabIndex={showDetails && !confirmingDelete ? 0 : -1}
                    onClick={() => onDelete(entry)}
                    className="min-h-[44px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-red-400 active:bg-red-500/15 active:text-red-300 active:scale-95 transition-all"
                    aria-label={`Delete ${entry.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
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
                  Remove {entry.title}?
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  Deletes this saved login permanently.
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
                  onClick={() => onConfirmDelete?.(entry)}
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
      <div className="rounded-2xl bg-[#0e192d] border border-slate-800/85 px-5 py-3.5 flex flex-row items-center justify-between gap-4 hover:border-slate-700 transition-colors">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div
            className="h-10 w-10 rounded-xl flex items-center justify-center text-xs font-bold shrink-0"
            style={{ backgroundColor: `${entry.accentColor}26`, color: entry.accentColor }}
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-white truncate">{entry.title}</span>
              {entry.pinned && <Pin className="h-3.5 w-3.5 text-sky-400 shrink-0" />}
            </div>
            <div className="text-xs text-slate-400 truncate mt-0.5">
              {entry.username || entry.category}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onCopy(entry, 'password', entry.password)}
            className={`font-mono text-sm text-sky-300 truncate max-w-[180px] text-left px-1 active:scale-[0.97] transition-all ${
              privacyBlur && !revealed ? 'blur-xs select-none' : ''
            }`}
            title="Click to copy password"
          >
            {displayPassword}
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
              aria-label={revealed ? 'Hide password' : 'Show password'}
              title={revealed ? 'Hide password' : 'Show password'}
            >
              {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => onCopy(entry, 'password', entry.password)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-sky-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
              aria-label="Copy password"
              title="Copy password"
            >
              {passCopied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => onTogglePin(entry)}
              className={`h-9 w-9 inline-flex items-center justify-center rounded-lg transition-colors ${
                entry.pinned ? 'text-sky-400 bg-sky-500/10' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              aria-label={entry.pinned ? 'Unpin' : 'Pin'}
              title={entry.pinned ? 'Unpin' : 'Pin'}
            >
              <Pin className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onEdit(entry)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
              aria-label="Edit password"
              title="Edit"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(entry)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 active:scale-95 transition-all"
              aria-label="Delete password"
              title="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <article className="rounded-2xl bg-[#0e192d] border border-slate-800/85 p-5 flex flex-col justify-between gap-4 hover:border-slate-700 transition-colors min-w-0">
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="h-11 w-11 rounded-xl flex items-center justify-center text-sm font-bold shrink-0"
            style={{ backgroundColor: `${entry.accentColor}26`, color: entry.accentColor }}
          >
            {initials}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h3 className="text-base font-semibold text-white truncate">{entry.title}</h3>
              {entry.pinned && <Pin className="h-3.5 w-3.5 text-sky-400 shrink-0" />}
            </div>
            <p className="text-xs text-slate-400 truncate mt-0.5">{entry.category}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onTogglePin(entry)}
          className={`h-9 w-9 inline-flex items-center justify-center rounded-lg active:scale-95 transition-all shrink-0 ${
            entry.pinned
              ? 'text-sky-400 bg-sky-500/10'
              : 'text-slate-500 hover:text-white hover:bg-slate-800'
          }`}
          aria-label={entry.pinned ? 'Unpin entry' : 'Pin entry'}
          title={entry.pinned ? 'Unpin' : 'Pin'}
        >
          <Pin className="h-4 w-4" />
        </button>
      </div>

      {/* Username & Password rows */}
      <div className="space-y-2.5 min-w-0">
        {entry.username && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#08101e] border border-slate-800/80 px-3 py-2 min-w-0">
            <button
              type="button"
              onClick={() => onCopy(entry, 'username', entry.username)}
              className="min-w-0 flex-1 text-left flex flex-col justify-center active:opacity-80"
              aria-label="Copy username"
            >
              <div className="text-[11px] text-slate-500 leading-none mb-1">Username</div>
              <div className="text-sm text-slate-200 truncate">{entry.username}</div>
            </button>
            <button
              type="button"
              onClick={() => onCopy(entry, 'username', entry.username)}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all shrink-0"
              aria-label="Copy username"
              title="Copy username"
            >
              {userCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-1 rounded-xl bg-[#08101e] border border-slate-800/80 px-3 py-2 min-w-0">
          <button
            type="button"
            onClick={() => onCopy(entry, 'password', entry.password)}
            className="min-w-0 flex-1 text-left flex flex-col justify-center active:opacity-80"
            aria-label="Copy password"
          >
            <div className="text-[11px] text-slate-500 leading-none mb-1">Password</div>
            <div
              className={`font-mono text-sm text-sky-300 truncate ${
                privacyBlur && !revealed ? 'blur-xs select-none' : ''
              }`}
            >
              {displayPassword}
            </div>
          </button>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
              aria-label={revealed ? 'Hide password' : 'Show password'}
              title={revealed ? 'Hide' : 'Show'}
            >
              {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onCopy(entry, 'password', entry.password)}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-sky-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
              aria-label="Copy password"
              title="Copy password"
            >
              {passCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800/80 min-w-0">
        <div className="min-w-0 flex-1">
          {safeUrl ? (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-sky-300 truncate max-w-full transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{entry.website.replace(/^https?:\/\//i, '')}</span>
            </a>
          ) : entry.notes ? (
            <span className="text-xs text-slate-500 truncate block">{entry.notes}</span>
          ) : (
            <span className="text-xs text-slate-600">Saved login</span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onEdit(entry)}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
            aria-label="Edit password"
            title="Edit"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(entry)}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 active:scale-95 transition-all"
            aria-label="Delete password"
            title="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
