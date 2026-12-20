import { Check, Copy, ExternalLink, Eye, EyeOff, Pencil, Pin, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { PasswordEntry } from '../types';
import { getSafeExternalUrl } from '../lib/validation';

interface PasswordCardProps {
  entry: PasswordEntry;
  layout: 'grid' | 'list';
  privacyBlur: boolean;
  copiedKey: string | null;
  onCopy: (entry: PasswordEntry, field: 'username' | 'password', value: string) => void;
  onTogglePin: (entry: PasswordEntry) => void;
  onEdit: (entry: PasswordEntry) => void;
  onDelete: (entry: PasswordEntry) => void;
}

export function PasswordCard({
  entry,
  layout,
  privacyBlur,
  copiedKey,
  onCopy,
  onTogglePin,
  onEdit,
  onDelete,
}: PasswordCardProps) {
  const [revealed, setRevealed] = useState(false);
  const initials = entry.title.trim().slice(0, 2).toUpperCase() || 'PW';
  const safeUrl = getSafeExternalUrl(entry.website);
  const displayPassword = revealed && !privacyBlur ? entry.password : '••••••••••••';
  const userCopied = copiedKey === `${entry.id}:username`;
  const passCopied = copiedKey === `${entry.id}:password`;

  if (layout === 'list') {
    return (
      <div className="rounded-2xl bg-[#0e192d] border border-slate-800/85 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-slate-700 transition-colors">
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

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <span
            className={`font-mono text-xs sm:text-sm text-sky-300 truncate max-w-[140px] sm:max-w-[180px] ${
              privacyBlur ? 'blur-xs select-none' : ''
            }`}
          >
            {displayPassword}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label={revealed ? 'Hide password' : 'Show password'}
              title={revealed ? 'Hide password' : 'Show password'}
            >
              {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => onCopy(entry, 'password', entry.password)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-sky-400 hover:text-white hover:bg-slate-800 transition-colors"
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
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Edit password"
              title="Edit"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(entry)}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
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
    <article className="rounded-2xl bg-[#0e192d] border border-slate-800/85 p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-slate-700 transition-colors min-w-0">
      <div className="flex items-start justify-between gap-3 min-w-0">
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
          className={`h-9 w-9 inline-flex items-center justify-center rounded-lg transition-colors shrink-0 ${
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
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-slate-500 leading-none mb-1">Username</div>
              <div className="text-xs sm:text-sm text-slate-200 truncate">{entry.username}</div>
            </div>
            <button
              type="button"
              onClick={() => onCopy(entry, 'username', entry.username)}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
              aria-label="Copy username"
              title="Copy username"
            >
              {userCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#08101e] border border-slate-800/80 px-3 py-2 min-w-0">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] text-slate-500 leading-none mb-1">Password</div>
            <div
              className={`font-mono text-xs sm:text-sm text-sky-300 truncate ${
                privacyBlur ? 'blur-xs select-none' : ''
              }`}
            >
              {displayPassword}
            </div>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setRevealed((r) => !r)}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label={revealed ? 'Hide password' : 'Show password'}
              title={revealed ? 'Hide' : 'Show'}
            >
              {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onCopy(entry, 'password', entry.password)}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-sky-400 hover:text-white hover:bg-slate-800 transition-colors"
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
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Edit password"
            title="Edit"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(entry)}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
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
