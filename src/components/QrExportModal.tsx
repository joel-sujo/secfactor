import QRCode from 'qrcode';
import { Check, Copy, Eye, EyeOff, Maximize2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { TotpAccount } from '../types';
import { buildOtpAuthUri, formatSecretGrouped } from '../lib/totp';
import { QrFullscreenOverlay } from './QrFullscreenOverlay';

interface QrExportModalProps {
  account: TotpAccount | null;
  onClose: () => void;
}

export function QrExportModal({ account, onClose }: QrExportModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [showSecret, setShowSecret] = useState(false);
  const [copiedField, setCopiedField] = useState<'secret' | 'uri' | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const otpAuthUri = useMemo(() => {
    if (!account) return '';
    return buildOtpAuthUri({
      issuer: account.issuer,
      accountName: account.accountName,
      secret: account.secret,
      algorithm: account.algorithm,
      digits: account.digits,
      period: account.period,
    });
  }, [account]);

  useEffect(() => {
    if (!account || !otpAuthUri) {
      setQrDataUrl('');
      setShowSecret(false);
      setIsFullscreen(false);
      return;
    }
    let active = true;
    QRCode.toDataURL(otpAuthUri, {
      width: 560,
      margin: 2,
      color: {
        dark: '#08101e',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [account, otpAuthUri]);

  if (!account) return null;

  const handleCopy = async (text: string, field: 'secret' | 'uri') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end min-[800px]:items-center justify-center bg-black/70 backdrop-blur-sm min-[800px]:p-4 backdrop-fade-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full min-[800px]:max-w-md rounded-t-3xl min-[800px]:rounded-2xl bg-[#0e192d] border border-slate-700/80 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden mobile-sheet-enter">
        <div className="flex justify-center pt-2.5 pb-1 min-[800px]:hidden shrink-0" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-700/80" />
        </div>
        <div className="flex items-center justify-between gap-4 px-5 min-[800px]:px-6 py-3.5 min-[800px]:py-4 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <h2 id="qr-modal-title" className="text-lg font-semibold text-white truncate">
              {account.issuer}
            </h2>
            <p className="text-xs text-slate-400 truncate mt-0.5">
              {account.accountName} · {account.algorithm} · {account.digits} digits · {account.period}s
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:h-9 min-[800px]:w-9 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all shrink-0"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 min-[800px]:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] min-[800px]:pb-6 space-y-5 overflow-y-auto touch-scroll">
          <div className="flex flex-col items-center">
            <button
              type="button"
              disabled={!qrDataUrl}
              onClick={() => setIsFullscreen(true)}
              aria-label={`Open QR code for ${account.issuer} full screen`}
              title="Open full screen"
              className="group relative rounded-2xl bg-white p-3 shadow-inner cursor-zoom-in disabled:cursor-default active:scale-[0.98] transition-transform"
            >
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR code for ${account.issuer}`}
                  className="h-52 w-52 block"
                />
              ) : (
                <div className="h-52 w-52 flex items-center justify-center text-xs text-slate-500">
                  Generating QR…
                </div>
              )}
            </button>
            {qrDataUrl && (
              <button
                type="button"
                onClick={() => setIsFullscreen(true)}
                className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 min-h-[38px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-700/80 active:scale-95 transition-all"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>Full screen</span>
              </button>
            )}
            <p className="mt-2.5 text-xs text-slate-400 text-center">
              Scan with any authenticator app to transfer this account. Keep this code private.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-slate-300">Secret Key</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white transition-colors"
                  >
                    {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showSecret ? 'Hide' : 'Reveal'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(account.secret, 'secret')}
                    className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 transition-colors"
                  >
                    {copiedField === 'secret' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedField === 'secret' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <div className="rounded-xl bg-[#08101e] border border-slate-800 px-3.5 py-2.5 text-xs font-mono text-slate-200 break-all select-all">
                {showSecret ? formatSecretGrouped(account.secret) : '•••• •••• •••• ••••'}
              </div>
            </div>

            {account.notes && (
              <div>
                <span className="block text-xs font-medium text-slate-300 mb-1">Notes</span>
                <p className="rounded-xl bg-[#08101e] border border-slate-800 px-3.5 py-2.5 text-xs text-slate-300">
                  {account.notes}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleCopy(otpAuthUri, 'uri')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700 transition-colors"
            >
              {copiedField === 'uri' ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copiedField === 'uri' ? 'otpauth URI copied' : 'Copy otpauth:// URI'}
            </button>
          </div>
        </div>
      </div>
      <QrFullscreenOverlay
        open={isFullscreen}
        dataUrl={qrDataUrl}
        title={account.issuer}
        subtitle={`${account.accountName} · ${account.algorithm} · ${account.digits} digits · ${account.period}s`}
        caption="Scan with any authenticator app to transfer this account. Keep this code private."
        onClose={() => setIsFullscreen(false)}
      />
    </div>
  );
}
