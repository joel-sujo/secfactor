import { linkWithPopup, unlink, type User } from 'firebase/auth';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Maximize2,
  MonitorSmartphone,
  Shield,
  ShieldCheck,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { QrFullscreenOverlay } from './QrFullscreenOverlay';
import { auth, githubProvider, googleProvider } from '../lib/firebase';
import {
  SECONDARY_PIN_MAX,
  SECONDARY_PIN_MIN,
  SECONDARY_TOTP_DIGITS,
  SECONDARY_TOTP_PERIOD,
  validateSecondaryPin,
  verifySecondaryPin,
  verifySecondaryTotpCode,
} from '../lib/secondaryPassword';
import {
  buildOtpAuthUri,
  formatSecretGrouped,
  generateRandomBase32Secret,
  getPeriodProgress,
} from '../lib/totp';
import { CountdownRing } from './CountdownRing';
import type { UserSession } from '../types';
import { formatRelativeSessionTime, formatShortSessionId } from '../lib/sessions';

interface AccountSettingsModalProps {
  open: boolean;
  user: User | null;
  secondaryPinHash: string;
  secondaryPinSalt: string;
  secondaryTotpSecret: string;
  secondaryTotpEnabled: boolean;
  currentSessionId: string;
  sessions: UserSession[];
  loadingSessions: boolean;
  onRevokeSession: (sessionId: string) => Promise<void>;
  onRevokeOtherSessions: () => Promise<void>;
  onDeleteSessionRecord: (sessionId: string) => Promise<void>;
  onClose: () => void;
  onUserUpdated: () => void;
  onSaveSecondaryPin: (newPin: string) => Promise<void>;
  onRemoveSecondaryPin: () => Promise<void>;
  onEnableSecondaryTotp: (secret: string) => Promise<void>;
  onDisableSecondaryTotp: () => Promise<void>;
  onLockVault: () => void;
  onDeleteAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

const PROVIDERS = [
  { id: 'google.com', label: 'Google', key: 'google' as const },
  { id: 'github.com', label: 'GitHub', key: 'github' as const },
] as const;

export function AccountSettingsModal({
  open,
  user,
  secondaryPinHash,
  secondaryPinSalt,
  secondaryTotpSecret,
  secondaryTotpEnabled,
  currentSessionId,
  sessions,
  loadingSessions,
  onRevokeSession,
  onRevokeOtherSessions,
  onDeleteSessionRecord,
  onClose,
  onUserUpdated,
  onSaveSecondaryPin,
  onRemoveSecondaryPin,
  onEnableSecondaryTotp,
  onDisableSecondaryTotp,
  onLockVault,
  onDeleteAccount,
  onSignOut,
}: AccountSettingsModalProps) {
  const [sessionBusyId, setSessionBusyId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [showSessionHistory, setShowSessionHistory] = useState(false);
  const [heldActiveSessions, setHeldActiveSessions] = useState<
    Record<string, { session: UserSession; index: number; phase: 'revoking' | 'exiting' }>
  >({});
  const [heldHistorySessions, setHeldHistorySessions] = useState<
    Record<string, { session: UserSession; index: number; phase: 'clearing' | 'exiting' }>
  >({});
  const sessionTimersRef = useRef<number[]>([]);
  const [busyProvider, setBusyProvider] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  const scheduleSessionTimer = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      sessionTimersRef.current = sessionTimersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    sessionTimersRef.current.push(id);
    return id;
  };

  useEffect(() => {
    return () => {
      sessionTimersRef.current.forEach((id) => window.clearTimeout(id));
      sessionTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!open) {
      sessionTimersRef.current.forEach((id) => window.clearTimeout(id));
      sessionTimersRef.current = [];
      setHeldActiveSessions({});
      setHeldHistorySessions({});
      setSessionBusyId(null);
      setSessionError(null);
    }
  }, [open]);

  // Secondary password state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPins, setShowPins] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinNotice, setPinNotice] = useState<string | null>(null);

  // Secondary 2FA TOTP state
  const [pendingTotpSecret, setPendingTotpSecret] = useState('');
  const [pendingTotpQrUrl, setPendingTotpQrUrl] = useState('');
  const [totpQrFullscreen, setTotpQrFullscreen] = useState(false);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [totpDisableOpen, setTotpDisableOpen] = useState(false);
  const [totpDisableCode, setTotpDisableCode] = useState('');
  const [totpCopiedSecret, setTotpCopiedSecret] = useState(false);
  const [totpBusy, setTotpBusy] = useState(false);
  const [totpError, setTotpError] = useState<string | null>(null);
  const [totpNotice, setTotpNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Delete account state
  const [deleteStepOpen, setDeleteStepOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || (!pendingTotpSecret && !totpDisableOpen)) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [open, pendingTotpSecret, totpDisableOpen]);

  useEffect(() => {
    if (!pendingTotpSecret || !user) {
      setPendingTotpQrUrl('');
      return;
    }
    let cancelled = false;
    const uri = buildOtpAuthUri({
      issuer: 'secfactor',
      accountName: user.email || user.displayName || user.uid,
      secret: pendingTotpSecret,
      algorithm: 'SHA-1',
      digits: 6,
      period: 30,
    });
    QRCode.toDataURL(uri, {
      width: 560,
      margin: 2,
      color: { dark: '#08101e', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setPendingTotpQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setPendingTotpQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [pendingTotpSecret, user]);

  if (!open || !user) return null;

  const hasSecondaryPin = Boolean(secondaryPinHash && secondaryPinSalt);
  const hasSecondaryTotp = Boolean(secondaryTotpEnabled && secondaryTotpSecret);
  const hasAnyProtection = hasSecondaryPin || hasSecondaryTotp;
  const protectionModeLabel =
    hasSecondaryPin && hasSecondaryTotp
      ? 'Password + 2FA required'
      : hasSecondaryPin
        ? 'Password only'
        : hasSecondaryTotp
          ? '2FA code only'
          : 'Not enabled';
  const totpProgress = getPeriodProgress(SECONDARY_TOTP_PERIOD, now);

  const linkedProviders = new Map(
    user.providerData.map((info) => [info.providerId, info])
  );
  const linkedCount = PROVIDERS.filter((p) => linkedProviders.has(p.id)).length;

  const resetAndClose = () => {
    setDeleteStepOpen(false);
    setDeleteConfirmText('');
    setDeleteError(null);
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinError(null);
    setPinNotice(null);
    setPendingTotpSecret('');
    setPendingTotpQrUrl('');
    setTotpQrFullscreen(false);
    setTotpVerifyCode('');
    setTotpDisableOpen(false);
    setTotpDisableCode('');
    setTotpError(null);
    setTotpNotice(null);
    setSessionError(null);
    setError(null);
    setNotice(null);
    onClose();
  };

  const activeSessions = sessions.filter((s) => s.status === 'active');
  const inactiveSessions = sessions.filter((s) => s.status !== 'active');
  const otherActiveCount = activeSessions.filter((s) => s.sessionId !== currentSessionId).length;

  const isReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Keep held/animating active rows anchored at their original index even after
  // Firestore latency compensation immediately moves them to inactiveSessions.
  const displayedActiveSessions: Array<{
    session: UserSession;
    phase: 'idle' | 'revoking' | 'exiting';
  }> = (() => {
    const activeIds = new Set(activeSessions.map((s) => s.sessionId));
    const list: Array<{ session: UserSession; phase: 'idle' | 'revoking' | 'exiting' }> =
      activeSessions.map((session) => ({
        session,
        phase: heldActiveSessions[session.sessionId]?.phase ?? 'idle',
      }));

    const departed = Object.values(heldActiveSessions)
      .filter((entry) => !activeIds.has(entry.session.sessionId))
      .sort((a, b) => a.index - b.index);

    for (const entry of departed) {
      const insertAt = Math.min(Math.max(entry.index, 0), list.length);
      list.splice(insertAt, 0, { session: entry.session, phase: entry.phase });
    }
    return list;
  })();

  // Hide sessions that are still gliding out of Active sessions so they do not
  // appear duplicated in the history list during the collapse animation.
  const displayedInactiveSessions: Array<{
    session: UserSession;
    phase: 'idle' | 'clearing' | 'exiting';
  }> = (() => {
    const visibleRaw = inactiveSessions.filter((s) => !(s.sessionId in heldActiveSessions));
    const visibleIds = new Set(visibleRaw.map((s) => s.sessionId));
    const list: Array<{ session: UserSession; phase: 'idle' | 'clearing' | 'exiting' }> =
      visibleRaw.map((session) => ({
        session,
        phase: heldHistorySessions[session.sessionId]?.phase ?? 'idle',
      }));

    const departed = Object.values(heldHistorySessions)
      .filter((entry) => !visibleIds.has(entry.session.sessionId))
      .sort((a, b) => a.index - b.index);

    for (const entry of departed) {
      const insertAt = Math.min(Math.max(entry.index, 0), list.length);
      list.splice(insertAt, 0, { session: entry.session, phase: entry.phase });
    }
    return list;
  })();

  const handleRevokeOne = async (sessionId: string) => {
    const idx = activeSessions.findIndex((s) => s.sessionId === sessionId);
    const target = idx >= 0 ? activeSessions[idx] : undefined;
    const isCurrent = sessionId === currentSessionId;
    setSessionError(null);
    setSessionBusyId(sessionId);

    if (target) {
      setHeldActiveSessions((prev) => ({
        ...prev,
        [sessionId]: { session: target, index: idx, phase: 'revoking' },
      }));
    }

    try {
      if (isCurrent) {
        if (!isReducedMotion()) {
          await new Promise<void>((resolve) => scheduleSessionTimer(resolve, 200));
        }
        await onRevokeSession(sessionId);
        return;
      }

      await onRevokeSession(sessionId);
      const reduced = isReducedMotion();
      if (target && !reduced) {
        // Brief beat so the rose highlight & "Revoked" confirmation feel deliberate
        setHeldActiveSessions((prev) => ({
          ...prev,
          [sessionId]: { session: target, index: idx, phase: 'exiting' },
        }));
        scheduleSessionTimer(() => {
          setHeldActiveSessions((prev) => {
            const next = { ...prev };
            delete next[sessionId];
            return next;
          });
          setSessionBusyId((curr) => (curr === sessionId ? null : curr));
        }, 380);
      } else {
        setHeldActiveSessions((prev) => {
          const next = { ...prev };
          delete next[sessionId];
          return next;
        });
        setSessionBusyId(null);
      }
    } catch (err) {
      setHeldActiveSessions((prev) => {
        const next = { ...prev };
        delete next[sessionId];
        return next;
      });
      setSessionError(err instanceof Error ? err.message : 'Could not revoke session.');
      setSessionBusyId(null);
    }
  };

  const handleRevokeOthers = async () => {
    const others = activeSessions
      .map((session, index) => ({ session, index }))
      .filter(({ session }) => session.sessionId !== currentSessionId);
    if (others.length === 0) return;

    setSessionError(null);
    setSessionBusyId('__others__');
    setHeldActiveSessions((prev) => {
      const next = { ...prev };
      others.forEach(({ session, index }) => {
        next[session.sessionId] = { session, index, phase: 'revoking' };
      });
      return next;
    });

    try {
      await onRevokeOtherSessions();
      const reduced = isReducedMotion();
      if (reduced) {
        setHeldActiveSessions((prev) => {
          const next = { ...prev };
          others.forEach(({ session }) => {
            delete next[session.sessionId];
          });
          return next;
        });
        setSessionBusyId(null);
        return;
      }

      // Cascade-collapse revoked rows smoothly with a light stagger
      const maxStagger = 270;
      const step = others.length > 1 ? Math.min(50, maxStagger / (others.length - 1)) : 0;
      others.forEach(({ session, index }, order) => {
        const startDelay = Math.round(order * step);
        scheduleSessionTimer(() => {
          setHeldActiveSessions((prev) => ({
            ...prev,
            [session.sessionId]: { session, index, phase: 'exiting' },
          }));
        }, startDelay);
        scheduleSessionTimer(() => {
          setHeldActiveSessions((prev) => {
            const next = { ...prev };
            delete next[session.sessionId];
            return next;
          });
        }, startDelay + 380);
      });

      const totalDone = Math.round((others.length - 1) * step) + 390;
      scheduleSessionTimer(() => {
        setSessionBusyId((curr) => (curr === '__others__' ? null : curr));
      }, totalDone);
    } catch (err) {
      setHeldActiveSessions((prev) => {
        const next = { ...prev };
        others.forEach(({ session }) => {
          delete next[session.sessionId];
        });
        return next;
      });
      setSessionError(err instanceof Error ? err.message : 'Could not revoke other sessions.');
      setSessionBusyId(null);
    }
  };

  const handleClearRecord = async (sessionId: string) => {
    const visibleRaw = inactiveSessions.filter((s) => !(s.sessionId in heldActiveSessions));
    const idx = visibleRaw.findIndex((s) => s.sessionId === sessionId);
    const target = idx >= 0 ? visibleRaw[idx] : undefined;

    setSessionError(null);
    setSessionBusyId(`del:${sessionId}`);
    if (target) {
      setHeldHistorySessions((prev) => ({
        ...prev,
        [sessionId]: { session: target, index: idx, phase: 'clearing' },
      }));
    }

    try {
      await onDeleteSessionRecord(sessionId);
      const reduced = isReducedMotion();
      if (target && !reduced) {
        setHeldHistorySessions((prev) => ({
          ...prev,
          [sessionId]: { session: target, index: idx, phase: 'exiting' },
        }));
        scheduleSessionTimer(() => {
          setHeldHistorySessions((prev) => {
            const next = { ...prev };
            delete next[sessionId];
            return next;
          });
          setSessionBusyId((curr) => (curr === `del:${sessionId}` ? null : curr));
        }, 360);
      } else {
        setHeldHistorySessions((prev) => {
          const next = { ...prev };
          delete next[sessionId];
          return next;
        });
        setSessionBusyId(null);
      }
    } catch (err) {
      setHeldHistorySessions((prev) => {
        const next = { ...prev };
        delete next[sessionId];
        return next;
      });
      setSessionError(err instanceof Error ? err.message : 'Could not remove session record.');
      setSessionBusyId(null);
    }
  };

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

  const handleSavePinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinNotice(null);

    if (hasSecondaryPin) {
      if (!currentPin) {
        setPinError('Enter your current secondary password first.');
        return;
      }
      setPinBusy(true);
      const validCurrent = await verifySecondaryPin(currentPin, secondaryPinHash, secondaryPinSalt);
      if (!validCurrent) {
        setPinBusy(false);
        setPinError('Current secondary password is incorrect.');
        return;
      }
    }

    const validationError = validateSecondaryPin(newPin);
    if (validationError) {
      setPinBusy(false);
      setPinError(validationError);
      return;
    }
    if (newPin !== confirmPin) {
      setPinBusy(false);
      setPinError('New secondary passwords do not match.');
      return;
    }

    setPinBusy(true);
    try {
      await onSaveSecondaryPin(newPin);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinNotice(
        hasSecondaryPin
          ? 'Secondary protection password updated.'
          : 'Secondary protection password enabled. It will be required after future sign-ins.'
      );
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Could not save secondary password.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleRemovePin = async () => {
    setPinError(null);
    setPinNotice(null);
    if (!currentPin) {
      setPinError('Enter your current secondary password to remove it.');
      return;
    }
    setPinBusy(true);
    try {
      const validCurrent = await verifySecondaryPin(currentPin, secondaryPinHash, secondaryPinSalt);
      if (!validCurrent) {
        setPinError('Current secondary password is incorrect.');
        return;
      }
      await onRemoveSecondaryPin();
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinNotice('Secondary protection password removed.');
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Could not remove secondary password.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleStartTotpSetup = () => {
    setTotpError(null);
    setTotpNotice(null);
    setTotpDisableOpen(false);
    setTotpDisableCode('');
    setTotpVerifyCode('');
    setPendingTotpSecret(generateRandomBase32Secret(32));
  };

  const handleCopyTotpSecret = async () => {
    if (!pendingTotpSecret) return;
    try {
      await navigator.clipboard.writeText(pendingTotpSecret);
      if (typeof navigator.vibrate === 'function') navigator.vibrate(10);
      setTotpCopiedSecret(true);
      window.setTimeout(() => setTotpCopiedSecret(false), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleConfirmEnableTotp = async (e: FormEvent) => {
    e.preventDefault();
    setTotpError(null);
    setTotpNotice(null);
    const cleaned = totpVerifyCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setTotpError('Enter the 6-digit code shown in your authenticator app.');
      return;
    }
    setTotpBusy(true);
    try {
      const ok = await verifySecondaryTotpCode(pendingTotpSecret, cleaned);
      if (!ok) {
        setTotpError('Code does not match. Confirm the secret was added correctly and try again.');
        return;
      }
      await onEnableSecondaryTotp(pendingTotpSecret);
      setPendingTotpSecret('');
      setPendingTotpQrUrl('');
      setTotpVerifyCode('');
      setTotpNotice(
        hasSecondaryPin
          ? 'Secondary 2FA enabled. Both password and 2FA code are now required after sign-in.'
          : 'Secondary 2FA enabled. A 6-digit code is now required after sign-in.'
      );
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : 'Could not enable secondary 2FA.');
    } finally {
      setTotpBusy(false);
    }
  };

  const handleConfirmDisableTotp = async (e: FormEvent) => {
    e.preventDefault();
    setTotpError(null);
    setTotpNotice(null);
    const cleaned = totpDisableCode.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setTotpError('Enter the current 6-digit code from your authenticator app to disable 2FA.');
      return;
    }
    setTotpBusy(true);
    try {
      const ok = await verifySecondaryTotpCode(secondaryTotpSecret, cleaned);
      if (!ok) {
        setTotpError('Invalid 6-digit code. Secondary 2FA was not disabled.');
        return;
      }
      await onDisableSecondaryTotp();
      setTotpDisableOpen(false);
      setTotpDisableCode('');
      setTotpNotice(
        hasSecondaryPin
          ? 'Secondary 2FA disabled. Your secondary password remains active.'
          : 'Secondary 2FA disabled.'
      );
    } catch (err) {
      setTotpError(err instanceof Error ? err.message : 'Could not disable secondary 2FA.');
    } finally {
      setTotpBusy(false);
    }
  };

  const handleImmediateDelete = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Type DELETE to confirm immediate account deletion.');
      return;
    }
    setDeleteError(null);
    setDeleteBusy(true);
    try {
      await onDeleteAccount();
      resetAndClose();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setDeleteError('Re-authentication was canceled. Your account was not deleted.');
      } else if (code === 'auth/popup-blocked') {
        setDeleteError('Popup blocked during verification. Allow popups and try again.');
      } else {
        setDeleteError(
          err instanceof Error
            ? err.message
            : 'Could not delete account right now. Please try again.'
        );
      }
    } finally {
      setDeleteBusy(false);
    }
  };

  const initial = (user.displayName || user.email || 'U').slice(0, 1).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end min-[800px]:items-center justify-center bg-black/70 backdrop-blur-sm min-[800px]:p-4 backdrop-fade-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
    >
      <div className="w-full min-[800px]:max-w-lg rounded-t-3xl min-[800px]:rounded-2xl bg-[#0e192d] border border-slate-700/80 shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden mobile-sheet-enter">
        <div className="flex justify-center pt-2.5 pb-1 min-[800px]:hidden shrink-0" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-700/80" />
        </div>
        <div className="flex items-center justify-between gap-4 px-5 min-[800px]:px-6 py-3.5 min-[800px]:py-4 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <h2 id="account-settings-title" className="text-lg font-semibold text-white">
              Account Center
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              Manage linked logins, secondary protection, and account deletion.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="min-h-[44px] min-w-[44px] min-[800px]:min-h-0 min-[800px]:min-w-0 min-[800px]:h-9 min-[800px]:w-9 inline-flex items-center justify-center rounded-xl min-[800px]:rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 active:scale-95 transition-all shrink-0"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 min-[800px]:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] min-[800px]:pb-6 space-y-6 overflow-y-auto touch-scroll">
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
                  <div key={provider.id} className="py-3.5 flex items-center justify-between gap-4">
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

          {/* Secondary Protection (Password, 2FA Code, or Both) */}
          <div className="space-y-4 pt-1">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Secondary protection</h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Add a secondary password, a 30s 6-digit 2FA code, or use both together after Google or GitHub sign-in.
                </p>
                <p className={`text-xs font-medium mt-1.5 ${hasAnyProtection ? 'text-cyan-300' : 'text-slate-500'}`}>
                  Active mode: {protectionModeLabel}
                </p>
              </div>
              {hasAnyProtection && (
                <button
                  type="button"
                  onClick={() => {
                    resetAndClose();
                    onLockVault();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 min-h-[38px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 active:scale-95 transition-all"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Lock now
                </button>
              )}
            </div>

            {/* Option A: Secondary Password */}
            <div className="rounded-xl bg-[#08101e] border border-slate-800 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-sky-400" />
                    <h4 className="text-sm font-semibold text-white">Secondary password</h4>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    {hasSecondaryPin
                      ? `Enabled (${SECONDARY_PIN_MIN}–${SECONDARY_PIN_MAX} digits).`
                      : `Numeric lock (${SECONDARY_PIN_MIN}–${SECONDARY_PIN_MAX} digits).`}
                  </p>
                </div>
                <span className={`text-xs font-medium shrink-0 ${hasSecondaryPin ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {hasSecondaryPin ? 'On' : 'Off'}
                </span>
              </div>

              {pinError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-300"
                >
                  {pinError}
                </div>
              )}
              {pinNotice && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>{pinNotice}</span>
                </div>
              )}

              <form onSubmit={(e) => void handleSavePinSubmit(e)} className="space-y-3">
                {hasSecondaryPin && (
                  <div className="space-y-1">
                    <label htmlFor="sec-pin-current" className="text-xs text-slate-300">
                      Current secondary password
                    </label>
                    <input
                      id="sec-pin-current"
                      type={showPins ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={SECONDARY_PIN_MAX}
                      value={currentPin}
                      onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, SECONDARY_PIN_MAX))}
                      placeholder="Enter current digits"
                      className="w-full rounded-lg bg-[#0e192d] border border-slate-700 px-3 py-2 text-base min-[800px]:text-sm font-mono text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none min-h-[44px] min-[800px]:min-h-0"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="sec-pin-new" className="text-slate-300">
                      {hasSecondaryPin ? 'New password' : 'Password'} ({SECONDARY_PIN_MIN}–{SECONDARY_PIN_MAX} digits)
                    </label>
                    <span className="font-mono tabular-nums text-slate-500">
                      {newPin.length}/{SECONDARY_PIN_MAX}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      id="sec-pin-new"
                      type={showPins ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={SECONDARY_PIN_MAX}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, SECONDARY_PIN_MAX))}
                      placeholder={`Digits only (min ${SECONDARY_PIN_MIN}, max ${SECONDARY_PIN_MAX})`}
                      className="w-full rounded-lg bg-[#0e192d] border border-slate-700 pl-3 pr-11 py-2 text-base min-[800px]:text-sm font-mono text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none min-h-[44px] min-[800px]:min-h-0"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPins((s) => !s)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white"
                      aria-label={showPins ? 'Hide passwords' : 'Show passwords'}
                    >
                      {showPins ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="sec-pin-confirm" className="text-xs text-slate-300">
                    Confirm {hasSecondaryPin ? 'new password' : 'password'}
                  </label>
                  <input
                    id="sec-pin-confirm"
                    type={showPins ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={SECONDARY_PIN_MAX}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, SECONDARY_PIN_MAX))}
                    placeholder="Re-enter digits"
                    className="w-full rounded-lg bg-[#0e192d] border border-slate-700 px-3 py-2 text-base min-[800px]:text-sm font-mono text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none min-h-[44px] min-[800px]:min-h-0"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {hasSecondaryPin ? (
                    <button
                      type="button"
                      disabled={pinBusy}
                      onClick={() => void handleRemovePin()}
                      className="rounded-lg border border-slate-700 px-3 min-h-[40px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-medium text-slate-300 hover:text-red-300 hover:border-red-500/40 disabled:opacity-50 transition-colors"
                    >
                      Remove password
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500">Salted PBKDF2-SHA256 hash.</span>
                  )}
                  <button
                    type="submit"
                    disabled={pinBusy}
                    className="rounded-lg bg-sky-500 px-3.5 min-h-[40px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition-colors"
                  >
                    {pinBusy
                      ? 'Saving…'
                      : hasSecondaryPin
                        ? 'Update password'
                        : 'Set password'}
                  </button>
                </div>
              </form>
            </div>

            {/* Option B: Secondary 2FA (30s · 6-digit TOTP) */}
            <div className="rounded-xl bg-[#08101e] border border-slate-800 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-cyan-400" />
                    <h4 className="text-sm font-semibold text-white">Secondary 2FA code</h4>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    {hasSecondaryTotp
                      ? 'Active · 30s 6-digit TOTP code required to unlock.'
                      : 'Time-based 30s 6-digit code from any authenticator app.'}
                  </p>
                </div>
                <span className={`text-xs font-medium shrink-0 ${hasSecondaryTotp ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {hasSecondaryTotp ? 'On' : 'Off'}
                </span>
              </div>

              {totpError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-300"
                >
                  {totpError}
                </div>
              )}
              {totpNotice && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>{totpNotice}</span>
                </div>
              )}

              {!hasSecondaryTotp && !pendingTotpSecret && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-slate-500">RFC 6238 · SHA-1 · 6 digits · 30s</span>
                  <button
                    type="button"
                    onClick={handleStartTotpSetup}
                    className="rounded-lg bg-cyan-500 px-3.5 min-h-[40px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 active:scale-95 transition-all whitespace-nowrap shrink-0"
                  >
                    Set up 2FA code
                  </button>
                </div>
              )}

              {!hasSecondaryTotp && pendingTotpSecret && (
                <form onSubmit={(e) => void handleConfirmEnableTotp(e)} className="space-y-3.5 pt-1 border-t border-slate-800/80">
                  <p className="text-xs text-slate-300 leading-relaxed pt-2">
                    1. Scan this QR code (or copy the key) into your authenticator app:
                  </p>
                  <div className="flex flex-col min-[800px]:flex-row items-center gap-4">
                    <button
                      type="button"
                      disabled={!pendingTotpQrUrl}
                      onClick={() => setTotpQrFullscreen(true)}
                      aria-label="Open secondary 2FA QR code full screen"
                      title="Open full screen"
                      className="rounded-xl bg-white p-2.5 shrink-0 cursor-zoom-in disabled:cursor-default active:scale-[0.98] transition-transform"
                    >
                      {pendingTotpQrUrl ? (
                        <img
                          src={pendingTotpQrUrl}
                          alt="Secondary 2FA setup QR code"
                          className="h-36 w-36 block"
                        />
                      ) : (
                        <div className="h-36 w-36 flex items-center justify-center text-xs text-slate-600">
                          Generating…
                        </div>
                      )}
                    </button>
                    <div className="w-full space-y-2 min-w-0">
                      <div className="text-[11px] text-slate-400">Manual setup key (30s · 6 digits):</div>
                      <div className="rounded-lg bg-[#0e192d] border border-slate-700 px-3 py-2 font-mono text-xs text-cyan-200 break-all leading-relaxed">
                        {formatSecretGrouped(pendingTotpSecret)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyTotpSecret()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 min-h-[38px] text-xs font-medium text-slate-200 hover:bg-slate-800 active:scale-95 transition-all"
                        >
                          {totpCopiedSecret ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              Copied key
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copy key
                            </>
                          )}
                        </button>
                        {pendingTotpQrUrl && (
                          <button
                            type="button"
                            onClick={() => setTotpQrFullscreen(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 min-h-[38px] text-xs font-medium text-slate-200 hover:bg-slate-800 active:scale-95 transition-all"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                            Full screen
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label htmlFor="sec-totp-verify" className="text-slate-300">
                        2. Enter the 6-digit code to activate
                      </label>
                      <CountdownRing
                        remainingInt={totpProgress.remainingInt}
                        fractionRemaining={totpProgress.fractionRemaining}
                        size={26}
                        strokeWidth={2.5}
                      />
                    </div>
                    <input
                      id="sec-totp-verify"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={SECONDARY_TOTP_DIGITS}
                      value={totpVerifyCode}
                      onChange={(e) => {
                        setTotpVerifyCode(e.target.value.replace(/\D/g, '').slice(0, SECONDARY_TOTP_DIGITS));
                        if (totpError) setTotpError(null);
                      }}
                      placeholder="000000"
                      className="w-full rounded-lg bg-[#0e192d] border border-slate-700 px-3 py-2 text-center text-lg min-[800px]:text-base font-mono font-semibold tracking-[0.35em] text-white placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none min-h-[46px]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={totpBusy}
                      onClick={() => {
                        setPendingTotpSecret('');
                        setPendingTotpQrUrl('');
                        setTotpVerifyCode('');
                        setTotpError(null);
                      }}
                      className="rounded-lg border border-slate-700 px-3 min-h-[40px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={totpBusy || totpVerifyCode.length !== SECONDARY_TOTP_DIGITS}
                      className="rounded-lg bg-cyan-500 px-3.5 min-h-[40px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors"
                    >
                      {totpBusy ? 'Verifying…' : 'Enable 2FA'}
                    </button>
                  </div>
                </form>
              )}

              {hasSecondaryTotp && !totpDisableOpen && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-500">
                    {hasSecondaryPin ? 'Used together with your secondary password.' : 'Used alone to unlock your vault.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTotpDisableOpen(true);
                      setTotpDisableCode('');
                      setTotpError(null);
                      setTotpNotice(null);
                    }}
                    className="rounded-lg border border-slate-700 px-3 min-h-[38px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-medium text-slate-300 hover:text-red-300 hover:border-red-500/40 transition-colors whitespace-nowrap shrink-0"
                  >
                    Disable 2FA
                  </button>
                </div>
              )}

              {hasSecondaryTotp && totpDisableOpen && (
                <form onSubmit={(e) => void handleConfirmDisableTotp(e)} className="space-y-3 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label htmlFor="sec-totp-disable" className="text-slate-300">
                      Enter current 6-digit code to disable 2FA
                    </label>
                    <CountdownRing
                      remainingInt={totpProgress.remainingInt}
                      fractionRemaining={totpProgress.fractionRemaining}
                      size={26}
                      strokeWidth={2.5}
                    />
                  </div>
                  <input
                    id="sec-totp-disable"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={SECONDARY_TOTP_DIGITS}
                    value={totpDisableCode}
                    onChange={(e) => {
                      setTotpDisableCode(e.target.value.replace(/\D/g, '').slice(0, SECONDARY_TOTP_DIGITS));
                      if (totpError) setTotpError(null);
                    }}
                    placeholder="000000"
                    className="w-full rounded-lg bg-[#0e192d] border border-slate-700 px-3 py-2 text-center text-lg min-[800px]:text-base font-mono font-semibold tracking-[0.35em] text-white placeholder:text-slate-600 focus:border-red-400 focus:outline-none min-h-[46px]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={totpBusy}
                      onClick={() => {
                        setTotpDisableOpen(false);
                        setTotpDisableCode('');
                        setTotpError(null);
                      }}
                      className="rounded-lg border border-slate-700 px-3 min-h-[40px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={totpBusy || totpDisableCode.length !== SECONDARY_TOTP_DIGITS}
                      className="rounded-lg bg-red-600 px-3.5 min-h-[40px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                    >
                      {totpBusy ? 'Disabling…' : 'Confirm disable'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Active & Bound Login Sessions */}
          <div className="space-y-3 pt-1">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <MonitorSmartphone className="h-4 w-4 text-sky-400" />
                  <h3 className="text-sm font-semibold text-white">Active sessions</h3>
                </div>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Each sign-in creates a unique session bound to your browser user-agent, timezone, and language. Changing any bound attribute flags and signs out that session.
                </p>
              </div>
              {otherActiveCount > 0 && (
                <button
                  type="button"
                  disabled={sessionBusyId !== null}
                  onClick={() => void handleRevokeOthers()}
                  className="rounded-lg border border-slate-700 px-2.5 min-h-[36px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-medium text-slate-200 hover:text-red-300 hover:border-red-500/40 whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
                >
                  {sessionBusyId === '__others__' ? 'Revoking…' : `Revoke others (${otherActiveCount})`}
                </button>
              )}
            </div>

            {sessionError && (
              <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2.5 text-xs text-red-300">
                {sessionError}
              </div>
            )}

            <div className="rounded-xl bg-[#08101e] border border-slate-800 overflow-hidden transition-colors">
              {loadingSessions ? (
                <div className="px-4 py-4 text-xs text-slate-400">Loading active sessions…</div>
              ) : displayedActiveSessions.length === 0 ? (
                <div className="px-4 py-4 text-xs text-slate-400 session-row-enter">
                  No active sessions recorded.
                </div>
              ) : (
                displayedActiveSessions.map(({ session: sess, phase }, idx) => {
                  const isCurrent = sess.sessionId === currentSessionId;
                  const lastSeenMs = sess.lastSeenAt ? sess.lastSeenAt.toMillis() : null;
                  const isRevoking = phase === 'revoking';
                  const isExiting = phase === 'exiting';
                  return (
                    <div
                      key={sess.id}
                      data-state={phase === 'idle' ? undefined : phase}
                      className="session-row-shell"
                    >
                      <div className="session-row-inner">
                        <div
                          className={`session-row-content p-3.5 flex flex-col min-[800px]:flex-row min-[800px]:items-start justify-between gap-3 transition-colors duration-200 ${
                            idx > 0 ? 'border-t border-slate-800/80' : ''
                          }`}
                        >
                          <div className="min-w-0 space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-white">
                                {sess.deviceLabel}
                              </span>
                              {isCurrent && (
                                <span className="text-[11px] font-medium text-emerald-400">
                                  This device
                                </span>
                              )}
                              {isExiting && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-300 session-row-enter">
                                  <Check className="h-3 w-3" />
                                  Revoked
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                              <span className="font-mono text-slate-300" title={sess.sessionId}>
                                {formatShortSessionId(sess.sessionId)}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Globe className="h-3 w-3 text-slate-500" />
                                {sess.timezone} · {sess.language}
                              </span>
                              <span>{formatRelativeSessionTime(lastSeenMs)}</span>
                            </div>
                            <div
                              className="text-[11px] text-slate-500 truncate max-w-full"
                              title={sess.userAgent}
                            >
                              {sess.userAgent}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={sessionBusyId !== null || phase !== 'idle'}
                            onClick={() => void handleRevokeOne(sess.sessionId)}
                            className={`self-start min-[800px]:self-center inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 min-h-[38px] min-[800px]:min-h-0 min-[800px]:py-1.5 text-xs font-medium whitespace-nowrap shrink-0 active:scale-95 transition-all duration-200 ${
                              isExiting
                                ? 'border-red-500/40 bg-red-500/15 text-red-200'
                                : isRevoking
                                  ? 'border-red-500/35 bg-red-500/10 text-red-200 opacity-90'
                                  : 'border-slate-700 text-slate-200 hover:text-red-300 hover:border-red-500/40 disabled:opacity-50'
                            }`}
                          >
                            {isRevoking ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                {isCurrent ? 'Signing out…' : 'Revoking…'}
                              </>
                            ) : isExiting ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                Revoked
                              </>
                            ) : isCurrent ? (
                              'Sign out'
                            ) : (
                              'Revoke'
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {displayedInactiveSessions.length > 0 && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowSessionHistory((prev) => !prev)}
                  aria-expanded={showSessionHistory}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
                >
                  <ChevronDown
                    data-open={showSessionHistory ? 'true' : 'false'}
                    className="h-3.5 w-3.5 session-chevron"
                  />
                  <span>
                    {showSessionHistory ? 'Hide' : 'Show'} revoked & flagged sessions (
                    {displayedInactiveSessions.length})
                  </span>
                </button>
                <div
                  className="session-history-shell"
                  data-open={showSessionHistory ? 'true' : 'false'}
                  aria-hidden={!showSessionHistory}
                >
                  <div className="overflow-hidden min-h-0">
                    <div className="rounded-xl bg-[#08101e] border border-slate-800/80 overflow-hidden">
                      {displayedInactiveSessions.map(({ session: sess, phase }, idx) => {
                        const isFlagged = sess.status === 'flagged';
                        const isClearing = phase === 'clearing';
                        const isExiting = phase === 'exiting';
                        return (
                          <div
                            key={sess.id}
                            data-state={isExiting ? 'exiting-neutral' : isClearing ? 'revoking' : undefined}
                            className="session-row-shell session-row-enter"
                          >
                            <div className="session-row-inner">
                              <div
                                className={`session-row-content px-3.5 py-3 flex items-start justify-between gap-3 transition-colors duration-200 ${
                                  idx > 0 ? 'border-t border-slate-800/70' : ''
                                }`}
                              >
                                <div className="min-w-0 space-y-1 flex-1">
                                  <div className="flex flex-wrap items-center gap-2 text-xs">
                                    {isFlagged ? (
                                      <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                                        <AlertTriangle className="h-3.5 w-3.5" />
                                        Flagged
                                      </span>
                                    ) : (
                                      <span className="font-medium text-slate-400">Revoked</span>
                                    )}
                                    <span className="text-slate-300 truncate">{sess.deviceLabel}</span>
                                    <span className="font-mono text-[11px] text-slate-500">
                                      {formatShortSessionId(sess.sessionId)}
                                    </span>
                                  </div>
                                  {sess.flagReason && (
                                    <div className="text-[11px] text-slate-400">{sess.flagReason}</div>
                                  )}
                                  <div className="text-[11px] text-slate-500">
                                    {sess.timezone} · {sess.language}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={sessionBusyId !== null || phase !== 'idle'}
                                  tabIndex={showSessionHistory ? 0 : -1}
                                  onClick={() => void handleClearRecord(sess.sessionId)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 px-2.5 min-h-[34px] min-[800px]:min-h-0 min-[800px]:py-1 text-[11px] text-slate-400 hover:text-white hover:bg-slate-800 shrink-0 disabled:opacity-50 transition-colors"
                                >
                                  {isClearing ? (
                                    <>
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                      Removing…
                                    </>
                                  ) : (
                                    'Clear'
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Delete Account Danger Zone */}
          <div className="rounded-xl border border-red-500/25 bg-red-500/5 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-red-300">Delete account</h3>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Immediately and permanently deletes your secfactor account, profile, secondary protection, sessions, and all synced 2FA tokens and passwords.
                </p>
              </div>
              {!deleteStepOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteStepOpen(true);
                    setDeleteConfirmText('');
                    setDeleteError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
            </div>

            {deleteStepOpen && (
              <div className="space-y-3 pt-2 border-t border-red-500/20">
                <p className="text-xs text-red-200">
                  This action cannot be undone. Type <strong className="font-mono">DELETE</strong> below to delete your account immediately.
                </p>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="Type DELETE to confirm"
                  autoComplete="off"
                  className="w-full rounded-lg bg-[#08101e] border border-red-500/40 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-red-400 focus:outline-none"
                />
                {deleteError && (
                  <div role="alert" className="text-xs text-red-300">
                    {deleteError}
                  </div>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={deleteBusy}
                    onClick={() => {
                      setDeleteStepOpen(false);
                      setDeleteConfirmText('');
                      setDeleteError(null);
                    }}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleteBusy || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                    onClick={() => void handleImmediateDelete()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deleteBusy ? 'Deleting…' : 'Delete immediately'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={async () => {
                resetAndClose();
                await onSignOut();
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
            <button
              type="button"
              onClick={resetAndClose}
              className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </div>
      <QrFullscreenOverlay
        open={totpQrFullscreen && Boolean(pendingTotpQrUrl)}
        dataUrl={pendingTotpQrUrl}
        title="secfactor — Secondary 2FA"
        subtitle={`${user.email || user.displayName || user.uid} · 6 digits · 30s`}
        caption="Scan this QR code with your authenticator app, then close this view and enter the 6-digit code to activate."
        onClose={() => setTotpQrFullscreen(false)}
      />
    </div>
  );
}
