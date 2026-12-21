import { ArrowLeft, Download, Lock, Upload, X } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import type { DecryptedBackupAccount, TotpAccount, TotpAccountInput } from '../types';
import {
  decryptBackup,
  encryptBackup,
  type EncryptedBackupPayload,
  type PlainBackupPayload,
} from '../lib/totp';
import { ACCENT_COLORS, sanitizeAccountInput, validateAccountInput } from '../lib/validation';

interface BackupModalProps {
  open: boolean;
  accounts: TotpAccount[];
  inline?: boolean;
  onClose: () => void;
  onImportAccounts: (accounts: TotpAccountInput[]) => Promise<number>;
}

function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function BackupModal({ open, accounts, inline = false, onClose, onImportAccounts }: BackupModalProps) {
  const [tab, setTab] = useState<'export' | 'import'>('export');
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [importFileText, setImportFileText] = useState<string | null>(null);
  const [importFileName, setImportFileName] = useState<string>('');
  const [needsPassphrase, setNeedsPassphrase] = useState(false);
  const [importPassphrase, setImportPassphrase] = useState('');
  const [pendingAccounts, setPendingAccounts] = useState<TotpAccountInput[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const toExportable = (): DecryptedBackupAccount[] =>
    accounts.map((acc) => ({
      issuer: acc.issuer,
      accountName: acc.accountName,
      secret: acc.secret,
      algorithm: acc.algorithm,
      digits: acc.digits,
      period: acc.period,
      category: acc.category,
      notes: acc.notes,
      accentColor: acc.accentColor,
      pinned: acc.pinned,
    }));

  const handleEncryptedExport = async () => {
    setError(null);
    setSuccessMsg(null);
    if (passphrase.length < 8) {
      setError('Use a passphrase of at least 8 characters to encrypt your backup.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setError('Passphrases do not match.');
      return;
    }
    setBusy(true);
    try {
      const payload = await encryptBackup(toExportable(), passphrase);
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadJson(payload, `secfactor-backup-${dateStr}.encrypted.json`);
      setSuccessMsg(`Exported ${accounts.length} encrypted account${accounts.length === 1 ? '' : 's'}.`);
      setPassphrase('');
      setConfirmPassphrase('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Encryption failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePlainExport = () => {
    setError(null);
    setSuccessMsg(null);
    const payload: PlainBackupPayload = {
      app: 'secfactor',
      version: 1,
      encrypted: false,
      exportedAt: new Date().toISOString(),
      accounts: toExportable(),
    };
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadJson(payload, `secfactor-backup-${dateStr}.json`);
    setSuccessMsg(`Exported ${accounts.length} account${accounts.length === 1 ? '' : 's'} as JSON.`);
  };

  const normalizeImportedList = (list: DecryptedBackupAccount[]): TotpAccountInput[] => {
    const valid: TotpAccountInput[] = [];
    list.forEach((raw, idx) => {
      const candidate = sanitizeAccountInput({
        issuer: String(raw.issuer || 'Imported'),
        accountName: String(raw.accountName || `account-${idx + 1}`),
        secret: String(raw.secret || ''),
        algorithm: raw.algorithm ?? 'SHA-1',
        digits: raw.digits ?? 6,
        period: raw.period ?? 30,
        category: raw.category ?? 'General',
        notes: raw.notes ?? '',
        accentColor: raw.accentColor ?? ACCENT_COLORS[idx % ACCENT_COLORS.length],
        pinned: Boolean(raw.pinned),
      });
      if (!validateAccountInput(candidate)) {
        valid.push(candidate);
      }
    });
    return valid;
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setSuccessMsg(null);
    setPendingAccounts(null);
    setImportPassphrase('');
    setImportFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setImportFileText(text);
      try {
        const parsed: unknown = JSON.parse(text);
        if (Array.isArray(parsed)) {
          setNeedsPassphrase(false);
          const valid = normalizeImportedList(parsed as DecryptedBackupAccount[]);
          if (valid.length === 0) {
            setError('No valid TOTP accounts found in this JSON array.');
          } else {
            setPendingAccounts(valid);
          }
        } else if (parsed && typeof parsed === 'object') {
          const obj = parsed as Partial<EncryptedBackupPayload> & {
            encrypted?: boolean;
            accounts?: DecryptedBackupAccount[];
          };
          if (obj.encrypted === true && obj.ciphertext && obj.salt && obj.iv) {
            setNeedsPassphrase(true);
          } else if (Array.isArray(obj.accounts)) {
            setNeedsPassphrase(false);
            const valid = normalizeImportedList(obj.accounts);
            if (valid.length === 0) {
              setError('No valid TOTP accounts found in this file.');
            } else {
              setPendingAccounts(valid);
            }
          } else {
            setNeedsPassphrase(false);
            setError('Unrecognized backup format.');
          }
        } else {
          setNeedsPassphrase(false);
          setError('Unrecognized backup format.');
        }
      } catch {
        setNeedsPassphrase(false);
        setError('Could not parse file as JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleDecryptFile = async () => {
    if (!importFileText) return;
    setError(null);
    setBusy(true);
    try {
      const payload = JSON.parse(importFileText) as EncryptedBackupPayload;
      const decrypted = await decryptBackup(payload, importPassphrase);
      const valid = normalizeImportedList(decrypted);
      if (valid.length === 0) {
        setError('Decrypted backup contained no valid accounts.');
      } else {
        setPendingAccounts(valid);
        setNeedsPassphrase(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to decrypt backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingAccounts || pendingAccounts.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      const importedCount = await onImportAccounts(pendingAccounts);
      setSuccessMsg(`Imported ${importedCount} account${importedCount === 1 ? '' : 's'} into your vault.`);
      setPendingAccounts(null);
      setImportFileText(null);
      setImportFileName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import accounts.');
    } finally {
      setBusy(false);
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
            <h2 id="backup-modal-title" className="text-base font-semibold text-white truncate">
              Backup & Restore
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              Encrypted locally in your browser
            </p>
          </div>
        </header>
      ) : (
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <h2 id="backup-modal-title" className="text-lg font-semibold text-white">
              Backup & Restore
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              AES-256-GCM encrypted vault exports performed locally in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all shrink-0"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className={inline ? 'px-3.5 pt-3.5 shrink-0' : 'px-6 pt-3.5 shrink-0'}>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0e192d] p-1 border border-slate-800/80">
          <button
            type="button"
            onClick={() => {
              setTab('export');
              setError(null);
              setSuccessMsg(null);
            }}
            className={`rounded-lg py-2.5 min-[800px]:py-2 text-xs font-medium transition-colors ${
              tab === 'export' ? 'bg-[#152440] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Export Vault ({accounts.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('import');
              setError(null);
              setSuccessMsg(null);
            }}
            className={`rounded-lg py-2.5 min-[800px]:py-2 text-xs font-medium transition-colors ${
              tab === 'import' ? 'bg-[#152440] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Import Backup
          </button>
        </div>
      </div>

      <div className={inline ? 'flex-1 px-3.5 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))] space-y-4' : 'p-6 space-y-4 overflow-y-auto touch-scroll'}>
          {error && (
            <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-3 text-xs text-red-300">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 text-xs text-emerald-300">
              {successMsg}
            </div>
          )}

          {tab === 'export' && (
            <div className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-medium text-white">
                  <Lock className="h-4 w-4 text-cyan-400" />
                  Encrypted Export (Recommended)
                </div>
                <input
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Choose backup passphrase (min 8 chars)"
                  className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
                <input
                  type="password"
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  placeholder="Confirm passphrase"
                  className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleEncryptedExport()}
                  disabled={busy || accounts.length === 0}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition-colors"
                >
                  <Download className="h-4 w-4" />
                  {busy ? 'Encrypting…' : 'Download Encrypted Backup'}
                </button>
              </div>

              <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-4">
                <div className="text-xs text-slate-400">
                  Unencrypted JSON exposes raw secrets if the file is leaked.
                </div>
                <button
                  type="button"
                  onClick={handlePlainExport}
                  disabled={accounts.length === 0}
                  className="rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                >
                  Plain JSON
                </button>
              </div>
            </div>
          )}

          {tab === 'import' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border border-dashed border-slate-700 bg-[#08101e] px-6 py-8 text-center hover:border-sky-500/60 transition-colors"
              >
                <Upload className="mx-auto h-6 w-6 text-sky-400 mb-2" />
                <div className="text-sm font-medium text-white">
                  {importFileName || 'Choose backup JSON file'}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  Supports encrypted and plain secfactor backup files
                </div>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />

              {needsPassphrase && (
                <div className="space-y-3">
                  <label htmlFor="import-passphrase" className="block text-xs font-medium text-slate-300">
                    Enter backup passphrase to decrypt
                  </label>
                  <input
                    id="import-passphrase"
                    type="password"
                    value={importPassphrase}
                    onChange={(e) => setImportPassphrase(e.target.value)}
                    placeholder="Passphrase"
                    className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDecryptFile()}
                    disabled={busy || !importPassphrase}
                    className="w-full rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition-colors"
                  >
                    {busy ? 'Decrypting…' : 'Decrypt & Preview'}
                  </button>
                </div>
              )}

              {pendingAccounts && (
                <div className="space-y-3">
                  <div className="text-xs font-medium text-slate-300">
                    Ready to import {pendingAccounts.length} account{pendingAccounts.length === 1 ? '' : 's'}:
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-800/80 rounded-xl bg-[#08101e] border border-slate-800 px-3">
                    {pendingAccounts.map((acc, i) => (
                      <div key={`${acc.issuer}-${acc.accountName}-${i}`} className="py-2 text-xs flex justify-between gap-3">
                        <span className="font-medium text-white truncate">{acc.issuer}</span>
                        <span className="text-slate-400 truncate">{acc.accountName}</span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleConfirmImport()}
                    disabled={busy}
                    className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors"
                  >
                    {busy ? 'Importing…' : `Import ${pendingAccounts.length} Account${pendingAccounts.length === 1 ? '' : 's'}`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
    </>
  );

  if (inline) {
    return (
      <section
        aria-labelledby="backup-modal-title"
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
      aria-labelledby="backup-modal-title"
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
