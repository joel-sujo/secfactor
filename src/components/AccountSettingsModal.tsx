import { linkWithPopup, unlink, type User } from 'firebase/auth';
import { Check, Copy, Link2, LogOut, ShieldCheck, Unlink, X } from 'lucide-react';
import { useState } from 'react';
import { auth, githubProvider, googleProvider } from '../lib/firebase';

interface AccountSettingsModalProps {
  open: boolean;
  user: User | null;
  onClose: () => void;
  onUserUpdated: () => void;
  onSignOut: () => Promise<void>;
}

const PROVIDERS = [
  { id: 'google.com', label: 'Google', key: 'google' as const },
  { id: 'github.com', label: 'GitHub', key: 'github' as const },
] as const;

export function AccountSettingsModal({
  open,
  user,
  onClose,
  onUserUpdated,
  onSignOut,
}: AccountSettingsModalProps) {
  const [busyProvider, setBusyProvider] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  if (!open || !user) return null;

  const linkedProviders = new Map(
    user.providerData.map((info) => [info.providerId, info])
  );
  const linkedCount = PROVIDERS.filter((p) => linkedProviders.has(p.id)).length;

  const handleLink = async (providerKey: 'google' | 'github', label: string) => {
    const current = auth.currentUser;
    if (!current) return;
    setError(null);
    setNotice(null);
    setBusyProvider(providerKey);
    try {
      const provider = providerKey === 'github' ? githubProvider : googleProvider;
      await linkWithPopup(current, provider);
      await current.reload();
      onUserUpdated();
      setNotice(`${label} is now linked to your secfactor account.`);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const projectId = auth.app.options.projectId || 'unknown-project';
      if (code === 'auth/credential-already-in-use') {
        setError(
          `That ${label} account is already linked to a different secfactor account. Sign in to that account instead, or link a different ${label} account.`
        );
      } else if (code === 'auth/provider-already-linked') {
        onUserUpdated();
        setNotice(`${label} is already linked.`);
      } else if (code === 'auth/popup-closed-by-user') {
        setError('Linking was canceled.');
      } else if (code === 'auth/popup-blocked') {
        setError('Popup was blocked by your browser. Please allow popups and try again.');
      } else if (code === 'auth/operation-not-allowed') {
        setError(
          `${label} sign-in is not enabled yet in Firebase project "${projectId}". Enable it under Authentication → Sign-in method.`
        );
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          `Domain "${window.location.hostname}" is not authorized in Firebase project "${projectId}".`
        );
      } else if (code === 'auth/requires-recent-login') {
        setError('For security, please sign out and sign back in before linking another provider.');
      } else {
        setError(`Could not link ${label} (${code || 'error'}). Please try again.`);
      }
    } finally {
      setBusyProvider(null);
    }
  };

  const handleUnlink = async (providerId: string, label: string) => {
    const current = auth.currentUser;
    if (!current || linkedCount <= 1) return;
    setError(null);
    setNotice(null);
    setBusyProvider(providerId);
    try {
      await unlink(current, providerId);
      await current.reload();
      onUserUpdated();
      setNotice(`${label} was unlinked from your account.`);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        setError('For security, please sign out and sign back in before unlinking a provider.');
      } else {
        setError(`Could not unlink ${label} (${code || 'error'}). Please try again.`);
      }
    } finally {
      setBusyProvider(null);
    }
  };

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const initial = (user.displayName || user.email || 'U').slice(0, 1).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-settings-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#0e192d] border border-slate-700/80 shadow-2xl my-auto">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800">
          <div>
            <h2 id="account-settings-title" className="text-lg font-semibold text-white">
              Account
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Manage your profile and linked sign-in providers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Profile header */}
          <div className="flex items-center gap-4 pb-5 border-b border-slate-800/80">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account avatar'}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-full object-cover border border-slate-700 shrink-0"
              />
            ) : (
              <div className="h-14 w-14 rounded-full bg-sky-500/20 text-sky-300 flex items-center justify-center text-xl font-bold shrink-0">
                {initial}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-base font-semibold text-white truncate">
                {user.displayName || 'Account User'}
              </div>
              <div className="text-xs text-slate-400 truncate mt-0.5">
                {user.email || 'No public email'}
              </div>
              <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
                <span className="font-mono truncate max-w-[200px]" title={user.uid}>
                  UID: {user.uid}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyUid()}
                  className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 transition-colors shrink-0"
                  aria-label="Copy UID"
                >
                  {copiedUid ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-3 text-xs text-red-300 leading-relaxed"
            >
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* Linked Sign-In Providers */}
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Sign-in methods</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Link Google and GitHub to access the same synced 2FA vault with either provider.
              </p>
            </div>

            <div className="divide-y divide-slate-800/80 border-t border-b border-slate-800/80">
              {PROVIDERS.map((provider) => {
                const linkedInfo = linkedProviders.get(provider.id);
                const isLinked = Boolean(linkedInfo);
                const isBusy = busyProvider === provider.key || busyProvider === provider.id;
                const canUnlink = isLinked && linkedCount > 1;

                return (
                  <div key={provider.id} className="py-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-[#08101e] border border-slate-800 flex items-center justify-center shrink-0">
                        {provider.key === 'google' ? (
                          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                          </svg>
                        ) : (
                          <svg className="h-5 w-5 fill-slate-100" viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.06 11.06 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14 0 1.54-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                          </svg>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">{provider.label}</div>
                        <div className="text-xs text-slate-400 truncate">
                          {isLinked
                            ? `Connected${linkedInfo?.email ? ` · ${linkedInfo.email}` : ''}`
                            : 'Not linked'}
                        </div>
                      </div>
                    </div>

                    {isLinked ? (
                      <button
                        type="button"
                        disabled={!canUnlink || busyProvider !== null}
                        onClick={() => void handleUnlink(provider.id, provider.label)}
                        title={
                          canUnlink
                            ? `Unlink ${provider.label}`
                            : 'Link another provider before unlinking this one'
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                        {isBusy ? 'Unlinking…' : 'Unlink'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyProvider !== null}
                        onClick={() => void handleLink(provider.key, provider.label)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        {isBusy ? 'Linking…' : `Link ${provider.label}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={async () => {
                onClose();
                await onSignOut();
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
