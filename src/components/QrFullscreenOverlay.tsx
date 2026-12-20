import { X } from 'lucide-react';
import { useEffect } from 'react';

interface QrFullscreenOverlayProps {
  open: boolean;
  dataUrl: string;
  title: string;
  subtitle?: string;
  caption?: string;
  onClose: () => void;
}

export function QrFullscreenOverlay({
  open,
  dataUrl,
  title,
  subtitle,
  caption = 'Scan with any authenticator app',
  onClose,
}: QrFullscreenOverlayProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose]);

  if (!open || !dataUrl) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-[#050a14]/96 backdrop-blur-md backdrop-fade-enter pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
      role="dialog"
      aria-modal="true"
      aria-label={`Full-screen QR code for ${title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex items-center justify-between gap-4 px-5 min-[800px]:px-8 py-4 shrink-0">
        <div className="min-w-0">
          <div className="text-base min-[800px]:text-lg font-semibold text-white truncate">
            {title}
          </div>
          {subtitle && (
            <div className="text-xs text-slate-400 truncate mt-0.5">{subtitle}</div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          autoFocus
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600/80 bg-slate-800/90 px-4 min-h-[44px] min-w-[44px] text-sm font-semibold text-white hover:bg-slate-700 hover:border-slate-500 active:scale-95 transition-all shrink-0 shadow-lg"
          aria-label="Close full-screen QR code"
        >
          <X className="h-4 w-4" />
          <span>Close</span>
        </button>
      </div>

      <div
        className="flex-1 flex flex-col items-center justify-center px-6 pb-8 min-h-0"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="qr-fullscreen-pop rounded-3xl bg-white p-4 min-[800px]:p-6 shadow-2xl">
          <img
            src={dataUrl}
            alt={`Full-screen QR code for ${title}`}
            className="block w-[min(80vw,60dvh,480px)] h-[min(80vw,60dvh,480px)] object-contain"
          />
        </div>
        <p className="mt-5 text-xs min-[800px]:text-sm text-slate-300 text-center max-w-sm">
          {caption}
        </p>
      </div>
    </div>
  );
}
