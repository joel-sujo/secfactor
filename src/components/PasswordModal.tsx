import { ArrowLeft, Eye, EyeOff, RefreshCw, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { PasswordEntry, PasswordEntryInput } from '../types';
import {
  ACCENT_COLORS,
  DEFAULT_CATEGORIES,
  FIELD_LIMITS,
  generateStrongPassword,
  getPasswordStrength,
  sanitizePasswordInput,
  validatePasswordInput,
} from '../lib/validation';

interface PasswordModalProps {
  open: boolean;
  editingEntry: PasswordEntry | null;
  inline?: boolean;
  onClose: () => void;
  onSave: (input: PasswordEntryInput, existingId?: string) => Promise<void>;
}

export function PasswordModal({
  open,
  editingEntry,
  inline = false,
  onClose,
  onSave,
}: PasswordModalProps) {
  const [title, setTitle] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [website, setWebsite] = useState('');
  const [category, setCategory] = useState<string>('General');
  const [notes, setNotes] = useState('');
  const [accentColor, setAccentColor] = useState<string>(ACCENT_COLORS[0]);
  const [pinned, setPinned] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [genLength, setGenLength] = useState(20);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingEntry) {
      setTitle(editingEntry.title);
      setUsername(editingEntry.username);
      setPassword(editingEntry.password);
      setWebsite(editingEntry.website);
      setCategory(editingEntry.category);
      setNotes(editingEntry.notes);
      setAccentColor(editingEntry.accentColor);
      setPinned(editingEntry.pinned);
    } else {
      setTitle('');
      setUsername('');
      setPassword('');
      setWebsite('');
      setCategory('General');
      setNotes('');
      setAccentColor(ACCENT_COLORS[Math.floor(Math.random() * ACCENT_COLORS.length)]);
      setPinned(false);
    }
    setShowPassword(false);
    setError(null);
  }, [open, editingEntry]);

  if (!open) return null;

  const strength = getPasswordStrength(password);

  const handleGenerate = () => {
    setPassword(generateStrongPassword(genLength));
    setShowPassword(true);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizePasswordInput({
      title,
      username,
      password,
      website,
      category,
      notes,
      accentColor,
      pinned,
    });
    const validationErr = validatePasswordInput(cleaned);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(cleaned, editingEntry?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save password.');
    } finally {
      setSaving(false);
    }
  };

  const contentInner = (
    <>
      {inline ? (
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-slate-800/80 bg-[#08101e]/95 backdrop-blur-md px-2 py-1.5 pt-[calc(0.375rem+env(safe-area-inset-top))] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-200 hover:bg-slate-800/70 active:scale-95 transition-all shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1 pr-2">
            <h2 id="pw-modal-title" className="text-base font-semibold text-white truncate">
              {editingEntry ? 'Edit Password' : 'Add Password'}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {editingEntry ? editingEntry.title : 'Synced privately to your vault'}
            </p>
          </div>
        </header>
      ) : (
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800 shrink-0">
          <div>
            <h2 id="pw-modal-title" className="text-lg font-semibold text-white">
              {editingEntry ? 'Edit Password' : 'Add Password'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Synced privately to your secfactor account.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className={inline ? 'flex-1 px-3.5 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))] space-y-4' : 'p-6 space-y-4 overflow-y-auto touch-scroll'}>
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-2.5 text-xs text-red-300"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="pw-title" className="text-xs font-medium text-slate-300">
                Title *
              </label>
              <input
                id="pw-title"
                type="text"
                maxLength={FIELD_LIMITS.PW_TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. GitHub, Bank, Gmail"
                required
                className="w-full rounded-xl bg-[#08101e] border border-slate-700 px-3 py-2.5 text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pw-category" className="text-xs font-medium text-slate-300">
                Category
              </label>
              <select
                id="pw-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-[#08101e] border border-slate-700 px-3 py-2.5 text-base sm:text-sm text-white focus:border-sky-400 focus:outline-none"
              >
                {DEFAULT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pw-username" className="text-xs font-medium text-slate-300">
              Username or Email
            </label>
            <input
              id="pw-username"
              type="text"
              maxLength={FIELD_LIMITS.PW_USERNAME_MAX}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="you@example.com"
              autoComplete="off"
              className="w-full rounded-xl bg-[#08101e] border border-slate-700 px-3 py-2.5 text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pw-value" className="text-xs font-medium text-slate-300">
                Password *
              </label>
              <div className="flex items-center gap-2">
                <label className="text-[11px] text-slate-500 font-mono" htmlFor="pw-gen-len">
                  {genLength} chars
                </label>
                <input
                  id="pw-gen-len"
                  type="range"
                  min={10}
                  max={40}
                  value={genLength}
                  onChange={(e) => setGenLength(Number(e.target.value))}
                  className="w-16 accent-sky-400"
                />
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-slate-700 transition-colors"
                >
                  <RefreshCw className="h-3 w-3" />
                  Generate
                </button>
              </div>
            </div>
            <div className="relative">
              <input
                id="pw-value"
                type={showPassword ? 'text' : 'password'}
                maxLength={FIELD_LIMITS.PW_VALUE_MAX}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter or generate a strong password"
                required
                autoComplete="new-password"
                className="w-full rounded-xl bg-[#08101e] border border-slate-700 pl-3 pr-10 py-2.5 text-base sm:text-sm font-mono text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {password && (
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${strength.tone}`}
                    style={{ width: `${(strength.score / 4) * 100}%` }}
                  />
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap">{strength.label}</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pw-website" className="text-xs font-medium text-slate-300">
              Website URL
            </label>
            <input
              id="pw-website"
              type="text"
              maxLength={FIELD_LIMITS.PW_WEBSITE_MAX}
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://example.com"
              className="w-full rounded-xl bg-[#08101e] border border-slate-700 px-3 py-2.5 text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pw-notes" className="text-xs font-medium text-slate-300">
              Notes
            </label>
            <textarea
              id="pw-notes"
              rows={2}
              maxLength={FIELD_LIMITS.PW_NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Security hints or recovery info…"
              className="w-full rounded-xl bg-[#08101e] border border-slate-700 px-3 py-2 text-base sm:text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none resize-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              {ACCENT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAccentColor(color)}
                  className={`h-6 w-6 rounded-full transition-transform ${
                    accentColor === color ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#0e192d]' : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Select color ${color}`}
                />
              ))}
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="rounded border-slate-600 bg-[#08101e] accent-sky-400"
              />
              Pin to top
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 min-h-[44px] text-sm font-medium text-slate-300 hover:bg-slate-800 active:scale-[0.98] transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-[800px]:flex-none rounded-xl bg-sky-500 px-5 min-h-[44px] text-sm font-semibold text-slate-950 hover:bg-sky-400 active:scale-[0.98] disabled:opacity-50 transition-all"
            >
              {saving ? 'Saving…' : editingEntry ? 'Save Changes' : 'Save Password'}
            </button>
          </div>
      </form>
    </>
  );

  if (inline) {
    return (
      <section
        aria-labelledby="pw-modal-title"
        className="min-h-[100dvh] w-full bg-[#08101e] flex flex-col mobile-page-enter"
      >
        {contentInner}
      </section>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 backdrop-fade-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pw-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#0e192d] border border-slate-700/80 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        {contentInner}
      </div>
    </div>
  );
}
