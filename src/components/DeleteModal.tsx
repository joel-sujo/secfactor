import { Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { TotpAccount } from '../types';

interface DeleteModalProps {
  account: TotpAccount | null;
  onCancel: () => void;
  onConfirm: (account: TotpAccount) => Promise<void>;
}

export function DeleteModal({ account, onCancel, onConfirm }: DeleteModalProps) {
  const [deleting, setDeleting] = useState(false);

  if (!account) return null;

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onConfirm(account);
      onCancel();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#0e192d] border border-slate-700/80 shadow-2xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-400 shrink-0">
            <Trash2 className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2 id="delete-modal-title" className="mt-4 text-lg font-semibold text-white">
          Remove {account.issuer}?
        </h2>
        <p className="mt-2 text-sm text-slate-400 leading-relaxed">
          This removes the 2FA token for <span className="text-slate-200">{account.accountName}</span> from your secfactor vault. Make sure you have disabled 2FA on the service or saved another backup first.
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="rounded-lg px-4 py-2 text-sm text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={deleting}
            className="rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-400 disabled:opacity-50 transition-colors"
          >
            {deleting ? 'Removing…' : 'Remove Account'}
          </button>
        </div>
      </div>
    </div>
  );
}
