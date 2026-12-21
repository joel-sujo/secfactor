import jsQR from 'jsqr';
import { ArrowLeft, Camera, Dices, Eye, EyeOff, Link2, QrCode, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { TotpAccount, TotpAccountInput, TotpAlgorithm, TotpDigits, TotpPeriod } from '../types';
import {
  formatTotpCode,
  generateRandomBase32Secret,
  generateTotpCode,
  parseOtpAuthUri,
} from '../lib/totp';
import {
  ACCENT_COLORS,
  DEFAULT_CATEGORIES,
  FIELD_LIMITS,
  ISSUER_PRESETS,
  isValidBase32,
  sanitizeAccountInput,
  VALID_ALGORITHMS,
  VALID_DIGITS,
  VALID_PERIODS,
  validateAccountInput,
} from '../lib/validation';

interface AccountModalProps {
  open: boolean;
  initialTab?: 'manual' | 'qr' | 'uri';
  editingAccount: TotpAccount | null;
  inline?: boolean;
  onClose: () => void;
  onSave: (input: TotpAccountInput, existingId?: string) => Promise<void>;
}

const DEFAULT_FORM: TotpAccountInput = {
  issuer: '',
  accountName: '',
  secret: '',
  algorithm: 'SHA-1',
  digits: 6,
  period: 30,
  category: 'General',
  notes: '',
  accentColor: ACCENT_COLORS[0],
  pinned: false,
};

export function AccountModal({
  open,
  initialTab = 'manual',
  editingAccount,
  inline = false,
  onClose,
  onSave,
}: AccountModalProps) {
  const [tab, setTab] = useState<'manual' | 'qr' | 'uri'>(initialTab);
  const [form, setForm] = useState<TotpAccountInput>(DEFAULT_FORM);
  const [showSecret, setShowSecret] = useState(false);
  const [uriInput, setUriInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [qrStatus, setQrStatus] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewCode, setPreviewCode] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanFrameRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (scanFrameRef.current !== null) {
      window.cancelAnimationFrame(scanFrameRef.current);
      scanFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    setError(null);
    setQrStatus(null);
    setUriInput('');
    setShowSecret(false);

    if (editingAccount) {
      setTab('manual');
      setForm({
        issuer: editingAccount.issuer,
        accountName: editingAccount.accountName,
        secret: editingAccount.secret,
        algorithm: editingAccount.algorithm,
        digits: editingAccount.digits,
        period: editingAccount.period,
        category: editingAccount.category,
        notes: editingAccount.notes,
        accentColor: editingAccount.accentColor,
        pinned: editingAccount.pinned,
      });
    } else {
      setTab(initialTab);
      setForm(DEFAULT_FORM);
    }
  }, [open, editingAccount, initialTab, stopCamera]);

  useEffect(() => {
    if (tab !== 'qr') {
      stopCamera();
    }
  }, [tab, stopCamera]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Generate live preview code whenever a valid secret is entered
  useEffect(() => {
    if (!open || !isValidBase32(form.secret)) {
      setPreviewCode(null);
      return;
    }
    let active = true;
    const compute = () => {
      generateTotpCode(form.secret, form.algorithm, form.digits, form.period)
        .then((code) => {
          if (active) setPreviewCode(code);
        })
        .catch(() => {
          if (active) setPreviewCode(null);
        });
    };
    compute();
    const id = window.setInterval(compute, 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [open, form.secret, form.algorithm, form.digits, form.period]);

  const applyParsedUri = useCallback(
    (rawUri: string) => {
      const parsed = parseOtpAuthUri(rawUri);
      const matchedPreset = ISSUER_PRESETS.find(
        (preset) => preset.issuer.toLowerCase() === parsed.issuer.toLowerCase()
      );
      setForm((prev) => ({
        ...prev,
        issuer: parsed.issuer,
        accountName: parsed.accountName,
        secret: parsed.secret,
        algorithm: parsed.algorithm,
        digits: parsed.digits,
        period: parsed.period,
        category: matchedPreset?.category ?? prev.category,
        accentColor: matchedPreset?.accentColor ?? prev.accentColor,
      }));
      setError(null);
      setQrStatus(null);
      stopCamera();
      setTab('manual');
    },
    [stopCamera]
  );

  const startCameraScan = async () => {
    setError(null);
    setQrStatus('Requesting camera access…');
    if (!navigator.mediaDevices?.getUserMedia) {
      setQrStatus(null);
      setError('Camera scanning is not available in this browser. Upload a QR screenshot instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setQrStatus('Point your camera at a 2FA QR code…');

      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;

        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (qrResult?.data) {
              try {
                applyParsedUri(qrResult.data);
                return;
              } catch (err) {
                setError(
                  err instanceof Error
                    ? err.message
                    : 'QR code found, but it is not a valid otpauth://totp URI.'
                );
              }
            }
          }
        }
        scanFrameRef.current = window.requestAnimationFrame(tick);
      };

      window.setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().then(() => {
            scanFrameRef.current = window.requestAnimationFrame(tick);
          });
        }
      }, 50);
    } catch {
      setQrStatus(null);
      setError('Camera access was denied or unavailable. You can upload a QR image instead.');
    }
  };

  const handleImageUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setQrStatus('Scanning image for QR code…');

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setQrStatus(null);
          setError('Unable to decode image.');
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qrResult = jsQR(imageData.data, imageData.width, imageData.height);
        if (!qrResult?.data) {
          setQrStatus(null);
          setError('No QR code detected in that image. Try a clearer crop or manual entry.');
          return;
        }
        try {
          applyParsedUri(qrResult.data);
        } catch (err) {
          setQrStatus(null);
          setError(err instanceof Error ? err.message : 'Invalid QR code payload.');
        }
      };
      img.onerror = () => {
        setQrStatus(null);
        setError('Could not load the selected image file.');
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleParseUriSubmit = () => {
    setError(null);
    try {
      applyParsedUri(uriInput);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid otpauth URI.');
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const sanitized = sanitizeAccountInput(form);
    const validationErr = validateAccountInput(sanitized);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    try {
      await onSave(sanitized, editingAccount?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save account.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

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
            <h2 id="account-modal-title" className="text-base font-semibold text-white truncate">
              {editingAccount ? 'Edit 2FA Account' : 'Add 2FA Account'}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {editingAccount ? editingAccount.issuer : 'Manual key, QR scan, or URI'}
            </p>
          </div>
        </header>
      ) : (
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <h2 id="account-modal-title" className="text-lg font-semibold text-white">
              {editingAccount ? 'Edit 2FA Account' : 'Add 2FA Account'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {editingAccount
                ? 'Update account label, secret, or rotation parameters.'
                : 'Scan a QR code, paste an otpauth URI, or enter your key manually.'}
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

      {/* Mode tabs (only shown when adding) */}
      {!editingAccount && (
        <div className={inline ? 'px-3.5 pt-3.5 shrink-0' : 'px-6 pt-3.5 shrink-0'}>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#0e192d] p-1 border border-slate-800/80">
              <button
                type="button"
                onClick={() => setTab('manual')}
                className={`rounded-lg py-2.5 min-[800px]:py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === 'manual'
                    ? 'bg-[#152440] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Manual Key
              </button>
              <button
                type="button"
                onClick={() => setTab('qr')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 min-[800px]:py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === 'qr'
                    ? 'bg-[#152440] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <QrCode className="h-3.5 w-3.5" />
                Scan QR
              </button>
              <button
                type="button"
                onClick={() => setTab('uri')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2.5 min-[800px]:py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  tab === 'uri'
                    ? 'bg-[#152440] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                Paste URI
              </button>
            </div>
          </div>
        )}

        <div className={inline ? 'flex-1 px-3.5 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))]' : 'p-6 overflow-y-auto touch-scroll'}>
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-3 text-xs text-red-300"
            >
              {error}
            </div>
          )}

          {/* QR Scan Tab */}
          {tab === 'qr' && (
            <div className="space-y-4">
              <div className="relative overflow-hidden rounded-xl bg-[#08101e] border border-slate-800 aspect-[4/3] flex flex-col items-center justify-center p-4 text-center">
                {cameraActive ? (
                  <>
                    <video
                      ref={videoRef}
                      className="absolute inset-0 h-full w-full object-cover"
                      playsInline
                      muted
                    />
                    <div className="relative z-10 h-44 w-44 rounded-2xl border-2 border-cyan-400/80 shadow-[0_0_0_9999px_rgba(8,16,30,0.45)]" />
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
                      <QrCode className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Scan a 2FA setup QR code</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Use your device camera or upload a screenshot containing the QR code.
                      </p>
                    </div>
                  </div>
                )}
                <canvas ref={canvasRef} className="hidden" />
              </div>

              {qrStatus && <p className="text-xs text-sky-300 text-center">{qrStatus}</p>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={() => void startCameraScan()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
                  >
                    <Camera className="h-4 w-4" />
                    Open Camera
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700 transition-colors"
                  >
                    Stop Camera
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-slate-700 transition-colors"
                >
                  <Upload className="h-4 w-4" />
                  Upload Image
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </div>
            </div>
          )}

          {/* URI Paste Tab */}
          {tab === 'uri' && (
            <div className="space-y-4">
              <div>
                <label htmlFor="otpauth-uri" className="block text-xs font-medium text-slate-300 mb-1.5">
                  otpauth:// URI
                </label>
                <textarea
                  id="otpauth-uri"
                  value={uriInput}
                  onChange={(e) => setUriInput(e.target.value)}
                  rows={4}
                  placeholder="otpauth://totp/GitHub:user@example.com?secret=JBSWY3DPEHPK3PXP&issuer=GitHub"
                  className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3.5 py-2.5 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setTab('manual')}
                  className="rounded-lg px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleParseUriSubmit}
                  disabled={!uriInput.trim()}
                  className="rounded-lg bg-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition-colors"
                >
                  Parse URI
                </button>
              </div>
            </div>
          )}

          {/* Manual Entry Tab */}
          {tab === 'manual' && (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {/* Quick service presets */}
              {!editingAccount && (
                <div>
                  <div className="text-xs text-slate-400 mb-2">Quick fill</div>
                  <div className="flex flex-wrap gap-1.5">
                    {ISSUER_PRESETS.map((preset) => (
                      <button
                        key={preset.issuer}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            issuer: preset.issuer,
                            category: preset.category,
                            accentColor: preset.accentColor,
                          }))
                        }
                        className="rounded-lg bg-[#08101e] border border-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:border-sky-500/50 hover:text-white transition-colors whitespace-nowrap"
                      >
                        {preset.issuer}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="issuer-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Service / Issuer
                  </label>
                  <input
                    id="issuer-input"
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.ISSUER_MAX}
                    value={form.issuer}
                    onChange={(e) => setForm((prev) => ({ ...prev, issuer: e.target.value }))}
                    placeholder="e.g. GitHub"
                    className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="account-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Account / Email
                  </label>
                  <input
                    id="account-input"
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.ACCOUNT_NAME_MAX}
                    value={form.accountName}
                    onChange={(e) => setForm((prev) => ({ ...prev, accountName: e.target.value }))}
                    placeholder="e.g. alex@example.com"
                    className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="secret-input" className="text-xs font-medium text-slate-300">
                    Setup Key (Base32)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, secret: generateRandomBase32Secret(32) }))
                    }
                    className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 transition-colors"
                  >
                    <Dices className="h-3.5 w-3.5" />
                    Generate test key
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="secret-input"
                    type={showSecret ? 'text' : 'password'}
                    required
                    maxLength={FIELD_LIMITS.SECRET_MAX}
                    value={form.secret}
                    onChange={(e) => setForm((prev) => ({ ...prev, secret: e.target.value }))}
                    placeholder="JBSWY3DPEHPK3PXP"
                    spellCheck={false}
                    autoComplete="off"
                    className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 pl-3.5 pr-11 py-2.5 text-sm font-mono text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white"
                    aria-label={showSecret ? 'Hide secret key' : 'Show secret key'}
                  >
                    {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {previewCode && (
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                    <span>Live verification code</span>
                    <span className="font-mono font-semibold text-emerald-400 tabular-nums tracking-wider">
                      {formatTotpCode(previewCode)}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="algo-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Algorithm
                  </label>
                  <select
                    id="algo-select"
                    value={form.algorithm}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, algorithm: e.target.value as TotpAlgorithm }))
                    }
                    className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  >
                    {VALID_ALGORITHMS.map((algo) => (
                      <option key={algo} value={algo}>
                        {algo}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="digits-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Digits
                  </label>
                  <select
                    id="digits-select"
                    value={form.digits}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, digits: Number(e.target.value) as TotpDigits }))
                    }
                    className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  >
                    {VALID_DIGITS.map((d) => (
                      <option key={d} value={d}>
                        {d} digits
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="period-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Interval
                  </label>
                  <select
                    id="period-select"
                    value={form.period}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, period: Number(e.target.value) as TotpPeriod }))
                    }
                    className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  >
                    {VALID_PERIODS.map((p) => (
                      <option key={p} value={p}>
                        {p}s
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label htmlFor="category-select" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Category
                  </label>
                  <select
                    id="category-select"
                    value={form.category}
                    onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                    className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  >
                    {DEFAULT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-300 mb-2">Accent Color</span>
                  <div className="flex items-center gap-2">
                    {ACCENT_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, accentColor: color }))}
                        className={`h-6 w-6 rounded-full transition-transform ${
                          form.accentColor === color ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0e192d] scale-110' : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: color }}
                        aria-label={`Select color ${color}`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="notes-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Notes (optional)
                </label>
                <input
                  id="notes-input"
                  type="text"
                  maxLength={FIELD_LIMITS.NOTES_MAX}
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Optional hint or backup location"
                  className="w-full rounded-xl bg-[#08101e] border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.pinned}
                  onChange={(e) => setForm((prev) => ({ ...prev, pinned: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-700 bg-[#08101e] text-sky-500 focus:ring-sky-400"
                />
                Pin this account to the top of the vault
              </label>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl min-[800px]:rounded-lg px-4 min-h-[44px] min-[800px]:min-h-0 min-[800px]:py-2 text-sm text-slate-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-[800px]:flex-none rounded-xl min-[800px]:rounded-lg bg-sky-500 px-5 min-h-[44px] min-[800px]:min-h-0 min-[800px]:py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 active:scale-[0.98] disabled:opacity-50 transition-all"
                >
                  {saving ? 'Saving…' : editingAccount ? 'Save Changes' : 'Add Account'}
                </button>
              </div>
            </form>
          )}
        </div>
    </>
  );

  if (inline) {
    return (
      <section
        aria-labelledby="account-modal-title"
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
      aria-labelledby="account-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg rounded-2xl bg-[#0e192d] border border-slate-700/80 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        {contentInner}
      </div>
    </div>
  );
}
