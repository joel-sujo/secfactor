import QRCode from 'qrcode';
import { ArrowLeft, Check, Copy, Eye, EyeOff, Maximize2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { TotpAccount } from '../types';
import { buildOtpAuthUri, formatSecretGrouped } from '../lib/totp';
import { QrFullscreenOverlay } from './QrFullscreenOverlay';

interface QrExportModalProps {
  account: TotpAccount | null;
  inline?: boolean;
  onClose: () => void;
}

export function QrExportModal({ account, inline = false, onClose }: QrExportModalProps) {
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
            <h2 id="qr-modal-title" className="text-base font-semibold text-white truncate">
              {account.issuer}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {account.accountName} · {account.digits} digits · {account.period}s
            </p>
          </div>
        </header>
      ) : (
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800 shrink-0">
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
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all shrink-0"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className={inline ? 'flex-1 px-4 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))] space-y-6' : 'p-6 space-y-5 overflow-y-auto touch-scroll'}>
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
    </>
  );

  if (inline) {
    return (
      <section
        aria-labelledby="qr-modal-title"
        className="min-h-[100dvh] w-full bg-[#08101e] flex flex-col mobile-page-enter"
      >
        {contentInner}
        <QrFullscreenOverlay
          open={isFullscreen}
          dataUrl={qrDataUrl}
          title={account.issuer}
          subtitle={`${account.accountName} · ${account.algorithm} · ${account.digits} digits · ${account.period}s`}
          caption="Scan with any authenticator app to transfer this account. Keep this code private."
          onClose={() => setIsFullscreen(false)}
        />
      </section>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 backdrop-fade-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0e192d] border border-slate-700/80 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        {contentInner}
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
