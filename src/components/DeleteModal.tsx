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
      className="fixed inset-0 z-50 flex items-end min-[800px]:items-center justify-center bg-black/70 backdrop-blur-sm min-[800px]:p-4 backdrop-fade-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onCancel();
      }}
    >
      <div className="w-full min-[800px]:max-w-sm rounded-t-3xl min-[800px]:rounded-2xl bg-[#0e192d] border border-slate-700/80 shadow-2xl p-5 min-[800px]:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] min-[800px]:pb-6 mobile-sheet-enter">
        <div className="flex justify-center -mt-2.5 mb-3 min-[800px]:hidden" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-700/80" />
        </div>
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10 text-red-400 shrink-0">
            <Trash2 className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:mr-0 min-[800px]:mt-0 min-[800px]:h-8 min-[800px]:w-8 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all"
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

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="rounded-xl min-[800px]:rounded-lg px-4 min-h-[44px] min-[800px]:min-h-0 min-[800px]:py-2 text-sm text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={deleting}
            className="flex-1 min-[800px]:flex-none rounded-xl min-[800px]:rounded-lg bg-red-500 px-4 min-h-[44px] min-[800px]:min-h-0 min-[800px]:py-2 text-sm font-semibold text-white hover:bg-red-400 active:scale-[0.98] disabled:opacity-50 transition-all"
          >
            {deleting ? 'Removing…' : 'Remove Account'}
          </button>
        </div>
      </div>
    </div>
  );
}
