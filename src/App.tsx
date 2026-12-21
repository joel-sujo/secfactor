import {
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  Archive,
  Check,
  Eye,
  EyeOff,
  Folder,
  KeyRound,
  LayoutGrid,
  List,
  LogOut,
  Pin,
  Plus,
  QrCode,
  Search,
  Shield,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  PasswordEntry,
  PasswordEntryInput,
  TotpAccount,
  TotpAccountInput,
  UserSession,
} from './types';
import {
  auth,
  db,
  githubProvider,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { generateTotpCode, getPeriodProgress } from './lib/totp';
import {
  DEFAULT_CATEGORIES,
  FIELD_LIMITS,
  sanitizeAccountInput,
  sanitizePasswordInput,
  sanitizeUserField,
  validateAccountInput,
  validatePasswordInput,
} from './lib/validation';
import { AccountCard } from './components/AccountCard';
import { AccountModal } from './components/AccountModal';
import { AccountSettingsModal } from './components/AccountSettingsModal';
import { BackupModal } from './components/BackupModal';
import { BrandMark } from './components/BrandMark';
import { DeleteModal } from './components/DeleteModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PasswordCard } from './components/PasswordCard';
import { PasswordModal } from './components/PasswordModal';
import { QrExportModal } from './components/QrExportModal';
import { SecondaryLockView } from './components/SecondaryLockView';
import { SignInView } from './components/SignInView';
import {
  clearSessionUnlocked,
  computeSecondaryUnlockToken,
  formatAutoLockDuration,
  hashSecondaryPin,
  isSessionUnlockedForToken,
  markSessionUnlockedForToken,
  sanitizeAutoLockSeconds,
} from './lib/secondaryPassword';
import {
  captureSessionBinding,
  clearStoredSessionRecord,
  detectBindingMismatch,
  generateSessionId,
  getStoredSessionRecord,
  setStoredSessionRecord,
} from './lib/sessions';
import { useIsMobile } from './lib/useIsMobile';

type FilterKey = 'all' | 'pinned' | (typeof DEFAULT_CATEGORIES)[number];

interface ToastState {
  message: string;
  tone: 'success' | 'info' | 'error';
}

function generateAccountId(): string {
  const randomBytes = new Uint8Array(12);
  crypto.getRandomValues(randomBytes);
  const hex = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `acc_${hex}`;
}

function generatePasswordId(): string {
  const randomBytes = new Uint8Array(12);
  crypto.getRandomValues(randomBytes);
  const hex = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `pwd_${hex}`;
}

function SecfactorApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [secondaryPinHash, setSecondaryPinHash] = useState('');
  const [secondaryPinSalt, setSecondaryPinSalt] = useState('');
  const [secondaryTotpSecret, setSecondaryTotpSecret] = useState('');
  const [secondaryTotpEnabled, setSecondaryTotpEnabled] = useState(false);
  const [autoLockSeconds, setAutoLockSeconds] = useState(0);
  const [unlockToken, setUnlockToken] = useState('');
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState('');
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [signingInProvider, setSigningInProvider] = useState<'google' | 'github' | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [activeSection, setActiveSection] = useState<'totp' | 'passwords'>('totp');
  const [accounts, setAccounts] = useState<TotpAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [passwords, setPasswords] = useState<PasswordEntry[]>([]);
  const [loadingPasswords, setLoadingPasswords] = useState(false);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [now, setNow] = useState(() => Date.now());

  const [filter, setFilter] = useState<FilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [privacyBlur, setPrivacyBlur] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalTab, setAccountModalTab] = useState<'manual' | 'qr' | 'uri'>('manual');
  const [editingAccount, setEditingAccount] = useState<TotpAccount | null>(null);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [editingPassword, setEditingPassword] = useState<PasswordEntry | null>(null);
  const [deletePasswordTarget, setDeletePasswordTarget] = useState<PasswordEntry | null>(null);
  const [deletingPassword, setDeletingPassword] = useState(false);
  const [qrAccount, setQrAccount] = useState<TotpAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TotpAccount | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  const [, setUserRefreshTick] = useState(0);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedPasswordKey, setCopiedPasswordKey] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  const isMobile = useIsMobile();
  const [confirmDeleteTotpId, setConfirmDeleteTotpId] = useState<string | null>(null);
  const [deletingTotpId, setDeletingTotpId] = useState<string | null>(null);
  const [confirmDeletePwId, setConfirmDeletePwId] = useState<string | null>(null);
  const [deletingPwId, setDeletingPwId] = useState<string | null>(null);
  const savedScrollRef = useRef(0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const deletingAccountRef = useRef(false);
  const endingSessionRef = useRef(false);
  const currentSessionDataRef = useRef<Pick<UserSession, 'userAgent' | 'timezone' | 'language' | 'bindingHash'> | null>(null);
  const freshLoginRef = useRef(false);

  if (asyncError) {
    throw asyncError;
  }

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'success') => {
    setToast({ message, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Auth readiness subscription
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAvatarFailed(false);
      setProfileReady(false);
      setSecondaryPinHash('');
      setSecondaryPinSalt('');
      setSecondaryTotpSecret('');
      setSecondaryTotpEnabled(false);
      setAutoLockSeconds(0);
      setUnlockToken('');
      setVaultUnlocked(false);
      setCurrentSessionId('');
      setSessions([]);
      setLoadingSessions(false);
      currentSessionDataRef.current = null;
      setAuthReady(true);
      if (!nextUser) {
        endingSessionRef.current = false;
        setAccounts([]);
        setPasswords([]);
        setCodes({});
        setLoadingAccounts(false);
        setLoadingPasswords(false);
      }
    });
    return unsubscribe;
  }, []);

  // Ensure private user profile document exists after sign-in (skipping no-op writes)
  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid || !user) return;

    let cancelled = false;
    const ensureProfile = async () => {
      const path = `users/${uid}`;
      const userRef = doc(db, 'users', uid);
      try {
        const snap = await getDoc(userRef);
        const safeEmail = sanitizeUserField(user.email || '', FIELD_LIMITS.EMAIL_MAX);
        const safeName = sanitizeUserField(
          user.displayName || (safeEmail ? safeEmail.split('@')[0] : '') || 'Account User',
          FIELD_LIMITS.DISPLAY_NAME_MAX
        );
        const safePhoto = sanitizeUserField(user.photoURL || '', FIELD_LIMITS.PHOTO_URL_MAX);

        let nextHash = '';
        let nextSalt = '';
        let nextTotpSecret = '';
        let nextTotpEnabled = false;
        let nextAutoLockSeconds = 0;
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid,
            email: safeEmail,
            displayName: safeName,
            photoURL: safePhoto,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const existing = snap.data();
          nextHash = typeof existing.secondaryPinHash === 'string' ? existing.secondaryPinHash : '';
          nextSalt = typeof existing.secondaryPinSalt === 'string' ? existing.secondaryPinSalt : '';
          nextTotpSecret =
            typeof existing.secondaryTotpSecret === 'string' ? existing.secondaryTotpSecret : '';
          nextTotpEnabled = Boolean(existing.secondaryTotpEnabled && nextTotpSecret);
          nextAutoLockSeconds = sanitizeAutoLockSeconds(existing.autoLockSeconds);
          if (
            existing.displayName !== safeName ||
            existing.photoURL !== safePhoto ||
            existing.email !== safeEmail
          ) {
            await updateDoc(userRef, {
              email: safeEmail,
              displayName: safeName,
              photoURL: safePhoto,
              updatedAt: serverTimestamp(),
            });
          }
        }
        // Ensure unique per-login session bound to userAgent, timezone, and language
        const liveBinding = await captureSessionBinding();
        const lastSignInTime = user.metadata.lastSignInTime || '';
        const storedRec = freshLoginRef.current ? null : getStoredSessionRecord(uid);
        freshLoginRef.current = false;

        let activeSessionId = '';
        if (storedRec && storedRec.lastSignInTime === lastSignInTime) {
          const existingSessRef = doc(db, 'users', uid, 'sessions', storedRec.sessionId);
          const existingSessSnap = await getDoc(existingSessRef);
          if (existingSessSnap.exists()) {
            const sData = existingSessSnap.data();
            const storedBinding = {
              userAgent: String(sData.userAgent ?? ''),
              timezone: String(sData.timezone ?? ''),
              language: String(sData.language ?? ''),
              bindingHash: String(sData.bindingHash ?? ''),
            };
            const mismatch = detectBindingMismatch(storedBinding, liveBinding);
            if (sData.status !== 'active') {
              clearStoredSessionRecord(uid);
              clearSessionUnlocked(uid);
              endingSessionRef.current = true;
              if (!cancelled) {
                setAuthError(
                  sData.status === 'flagged'
                    ? `Your session was flagged and logged out${sData.flagReason ? `: ${String(sData.flagReason)}` : '.'}`
                    : 'This session has been revoked. Please sign in again.'
                );
              }
              await signOut(auth);
              return;
            }
            if (mismatch) {
              try {
                await updateDoc(existingSessRef, {
                  status: 'flagged',
                  flagReason: mismatch,
                  updatedAt: serverTimestamp(),
                });
              } catch {
                // proceed to log out regardless
              }
              clearStoredSessionRecord(uid);
              clearSessionUnlocked(uid);
              endingSessionRef.current = true;
              if (!cancelled) {
                setAuthError(`Session flagged and logged out. ${mismatch}.`);
              }
              await signOut(auth);
              return;
            }
            activeSessionId = storedRec.sessionId;
            currentSessionDataRef.current = storedBinding;
            await updateDoc(existingSessRef, {
              lastSeenAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        if (!activeSessionId) {
          activeSessionId = generateSessionId();
          const newSessRef = doc(db, 'users', uid, 'sessions', activeSessionId);
          await setDoc(newSessRef, {
            userId: uid,
            sessionId: activeSessionId,
            userAgent: liveBinding.userAgent,
            timezone: liveBinding.timezone,
            language: liveBinding.language,
            bindingHash: liveBinding.bindingHash,
            deviceLabel: liveBinding.deviceLabel,
            status: 'active',
            flagReason: '',
            createdAt: serverTimestamp(),
            lastSeenAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setStoredSessionRecord(uid, {
            sessionId: activeSessionId,
            lastSignInTime,
          });
          currentSessionDataRef.current = {
            userAgent: liveBinding.userAgent,
            timezone: liveBinding.timezone,
            language: liveBinding.language,
            bindingHash: liveBinding.bindingHash,
          };
        }

        const nextToken = await computeSecondaryUnlockToken(
          uid,
          nextHash,
          nextSalt,
          nextTotpSecret,
          nextTotpEnabled
        );
        if (!cancelled) {
          setCurrentSessionId(activeSessionId);
          setSecondaryPinHash(nextHash);
          setSecondaryPinSalt(nextSalt);
          setSecondaryTotpSecret(nextTotpSecret);
          setSecondaryTotpEnabled(nextTotpEnabled);
          setAutoLockSeconds(nextAutoLockSeconds);
          setUnlockToken(nextToken);
          setVaultUnlocked(!nextToken || isSessionUnlockedForToken(uid, nextToken));
          setProfileReady(true);
        }
      } catch (err) {
        if (!cancelled && !deletingAccountRef.current && !endingSessionRef.current) {
          try {
            handleFirestoreError(err, OperationType.WRITE, path);
          } catch (wrapped) {
            setAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      }
    };

    void ensureProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Live Firestore subscription for user's TOTP accounts (only after secondary password unlock)
  const uid = user?.uid;

  // Enforce current session revocation and environment binding (user-agent, timezone, language)
  const forceFlagAndSignOut = useCallback(
    async (targetUid: string, targetSessionId: string, reason: string) => {
      if (endingSessionRef.current || deletingAccountRef.current) return;
      endingSessionRef.current = true;
      try {
        await updateDoc(doc(db, 'users', targetUid, 'sessions', targetSessionId), {
          status: 'flagged',
          flagReason: reason,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // still force local logout if already terminated or offline
      }
      clearStoredSessionRecord(targetUid);
      clearSessionUnlocked(targetUid);
      setAccountSettingsOpen(false);
      setAuthError(`Session flagged and logged out. ${reason}.`);
      setFilter('all');
      setSearchQuery('');
      await signOut(auth);
    },
    []
  );

  useEffect(() => {
    if (!authReady || !uid || !profileReady || !currentSessionId) return;
    const sessRef = doc(db, 'users', uid, 'sessions', currentSessionId);

    const unsubscribe = onSnapshot(
      sessRef,
      (snap) => {
        if (endingSessionRef.current || deletingAccountRef.current) return;
        if (!snap.exists()) {
          endingSessionRef.current = true;
          clearStoredSessionRecord(uid);
          clearSessionUnlocked(uid);
          setAccountSettingsOpen(false);
          setAuthError('Your session was ended. Please sign in again.');
          void signOut(auth);
          return;
        }
        const data = snap.data();
        const storedBinding = {
          userAgent: String(data.userAgent ?? ''),
          timezone: String(data.timezone ?? ''),
          language: String(data.language ?? ''),
          bindingHash: String(data.bindingHash ?? ''),
        };
        currentSessionDataRef.current = storedBinding;
        if (data.status !== 'active') {
          endingSessionRef.current = true;
          clearStoredSessionRecord(uid);
          clearSessionUnlocked(uid);
          setAccountSettingsOpen(false);
          setAuthError(
            data.status === 'flagged'
              ? `Your session was flagged and logged out${data.flagReason ? `: ${String(data.flagReason)}` : '.'}`
              : 'Your session was revoked from another device or Account Center.'
          );
          void signOut(auth);
          return;
        }
        void captureSessionBinding().then((live) => {
          const mismatch = detectBindingMismatch(storedBinding, live);
          if (mismatch) {
            void forceFlagAndSignOut(uid, currentSessionId, mismatch);
          }
        });
      },
      () => {
        // Ignore listener errors during sign-out or account deletion
      }
    );

    const checkLiveBinding = () => {
      const bound = currentSessionDataRef.current;
      if (!bound || endingSessionRef.current || deletingAccountRef.current) return;
      void captureSessionBinding().then((live) => {
        const mismatch = detectBindingMismatch(bound, live);
        if (mismatch) {
          void forceFlagAndSignOut(uid, currentSessionId, mismatch);
        }
      });
    };

    const intervalId = window.setInterval(checkLiveBinding, 15000);
    window.addEventListener('focus', checkLiveBinding);
    window.addEventListener('languagechange', checkLiveBinding);
    document.addEventListener('visibilitychange', checkLiveBinding);

    return () => {
      unsubscribe();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkLiveBinding);
      window.removeEventListener('languagechange', checkLiveBinding);
      document.removeEventListener('visibilitychange', checkLiveBinding);
    };
  }, [authReady, uid, profileReady, currentSessionId, forceFlagAndSignOut]);

  // Live Active Sessions list (loaded only while Account Center is open)
  useEffect(() => {
    if (!authReady || !uid || !accountSettingsOpen || deletingAccountRef.current) return;

    setLoadingSessions(true);
    const sessionsQuery = query(
      collection(db, 'users', uid, 'sessions'),
      where('userId', '==', uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      sessionsQuery,
      (snapshot) => {
        const list: UserSession[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const status =
            data.status === 'flagged' || data.status === 'revoked' ? data.status : 'active';
          return {
            id: docSnap.id,
            userId: String(data.userId),
            sessionId: String(data.sessionId ?? docSnap.id),
            userAgent: String(data.userAgent ?? 'Unknown'),
            timezone: String(data.timezone ?? 'UTC'),
            language: String(data.language ?? 'en'),
            bindingHash: String(data.bindingHash ?? ''),
            deviceLabel: String(data.deviceLabel ?? 'Browser · Device'),
            status,
            flagReason: String(data.flagReason ?? ''),
            createdAt: (data.createdAt as Timestamp) ?? null,
            lastSeenAt: (data.lastSeenAt as Timestamp) ?? null,
            updatedAt: (data.updatedAt as Timestamp) ?? null,
          };
        });
        list.sort((a, b) => {
          if (a.status === 'active' && b.status !== 'active') return -1;
          if (a.status !== 'active' && b.status === 'active') return 1;
          const aMs = a.lastSeenAt ? a.lastSeenAt.toMillis() : 0;
          const bMs = b.lastSeenAt ? b.lastSeenAt.toMillis() : 0;
          return bMs - aMs;
        });
        setSessions(list);
        setLoadingSessions(false);
      },
      (error) => {
        setLoadingSessions(false);
        if (deletingAccountRef.current || endingSessionRef.current) return;
        try {
          handleFirestoreError(error, OperationType.LIST, `users/${uid}/sessions`);
        } catch (wrapped) {
          setAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return unsubscribe;
  }, [authReady, uid, accountSettingsOpen]);

  useEffect(() => {
    if (!authReady || !uid || !profileReady || !vaultUnlocked || deletingAccountRef.current) return;

    setLoadingAccounts(true);
    const collectionPath = `users/${uid}/accounts`;
    const accountsQuery = query(
      collection(db, 'users', uid, 'accounts'),
      where('userId', '==', uid),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      accountsQuery,
      (snapshot) => {
        const list: TotpAccount[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            userId: String(data.userId),
            issuer: String(data.issuer),
            accountName: String(data.accountName),
            secret: String(data.secret),
            algorithm: data.algorithm,
            digits: data.digits,
            period: data.period,
            category: String(data.category),
            notes: String(data.notes ?? ''),
            accentColor: String(data.accentColor),
            pinned: Boolean(data.pinned),
            createdAt: data.createdAt as Timestamp,
            updatedAt: data.updatedAt as Timestamp,
          };
        });
        list.sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return a.issuer.localeCompare(b.issuer);
        });
        setAccounts(list);
        setLoadingAccounts(false);
      },
      (error) => {
        setLoadingAccounts(false);
        if (deletingAccountRef.current) return;
        try {
          handleFirestoreError(error, OperationType.LIST, collectionPath);
        } catch (wrapped) {
          setAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return unsubscribe;
  }, [authReady, uid, profileReady, vaultUnlocked]);

  // Live Firestore subscription for user's saved passwords (only after secondary password unlock)
  useEffect(() => {
    if (!authReady || !uid || !profileReady || !vaultUnlocked || deletingAccountRef.current) return;

    setLoadingPasswords(true);
    const collectionPath = `users/${uid}/passwords`;
    const passwordsQuery = query(
      collection(db, 'users', uid, 'passwords'),
      where('userId', '==', uid),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      passwordsQuery,
      (snapshot) => {
        const list: PasswordEntry[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            userId: String(data.userId),
            title: String(data.title),
            username: String(data.username ?? ''),
            password: String(data.password ?? ''),
            website: String(data.website ?? ''),
            category: String(data.category ?? 'General'),
            notes: String(data.notes ?? ''),
            accentColor: String(data.accentColor ?? '#06b6d4'),
            pinned: Boolean(data.pinned),
            createdAt: data.createdAt as Timestamp,
            updatedAt: data.updatedAt as Timestamp,
          };
        });
        list.sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return a.title.localeCompare(b.title);
        });
        setPasswords(list);
        setLoadingPasswords(false);
      },
      (error) => {
        setLoadingPasswords(false);
        if (deletingAccountRef.current) return;
        try {
          handleFirestoreError(error, OperationType.LIST, collectionPath);
        } catch (wrapped) {
          setAsyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return unsubscribe;
  }, [authReady, uid, profileReady, vaultUnlocked]);

  // Smooth wall-clock ticker for countdown rings
  useEffect(() => {
    if (!user) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [user]);

  const step30 = Math.floor(now / 1000 / 30);
  const step60 = Math.floor(now / 1000 / 60);

  // Recompute TOTP codes when time steps advance or accounts change
  useEffect(() => {
    if (accounts.length === 0) {
      setCodes({});
      return;
    }

    let cancelled = false;
    const computeAll = async () => {
      const entries = await Promise.all(
        accounts.map(async (acc) => {
          try {
            const code = await generateTotpCode(
              acc.secret,
              acc.algorithm,
              acc.digits,
              acc.period,
              now
            );
            return [acc.id, code] as const;
          } catch {
            return [acc.id, acc.digits === 8 ? '--------' : '------'] as const;
          }
        })
      );
      if (!cancelled) {
        setCodes(Object.fromEntries(entries));
      }
    };

    void computeAll();
    return () => {
      cancelled = true;
    };
  }, [accounts, step30, step60]);

  // Keyboard shortcut: '/' focuses search
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === '/' &&
        !accountModalOpen &&
        !passwordModalOpen &&
        !deletePasswordTarget &&
        !backupOpen &&
        !accountSettingsOpen &&
        !qrAccount &&
        !deleteTarget &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [accountModalOpen, passwordModalOpen, deletePasswordTarget, backupOpen, accountSettingsOpen, qrAccount, deleteTarget]);

  const handleSignIn = async (providerKey: 'google' | 'github') => {
    setAuthError(null);
    setAuthNotice(null);
    freshLoginRef.current = true;
    endingSessionRef.current = false;
    setSigningInProvider(providerKey);
    try {
      await signInWithPopup(auth, providerKey === 'github' ? githubProvider : googleProvider);
    } catch (err) {
      freshLoginRef.current = false;
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : '';
      const message =
        code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')
          ? 'Sign-in was canceled.'
          : code === 'auth/popup-blocked' || msg.includes('popup-blocked')
            ? 'Popup was blocked by your browser. Please allow popups and try again.'
            : code === 'auth/operation-not-allowed'
              ? `${providerKey === 'github' ? 'GitHub' : 'Google'} sign-in is not enabled yet in Firebase Console → Authentication → Sign-in method.`
              : code === 'auth/account-exists-with-different-credential'
                ? 'An account already exists with this email using a different sign-in provider. Please sign in with that provider instead.'
                : `Unable to sign in with ${providerKey === 'github' ? 'GitHub' : 'Google'} right now (${code || 'error'}).`;
      setAuthError(message);
    } finally {
      setSigningInProvider(null);
    }
  };

  const handleSignOut = async () => {
    endingSessionRef.current = true;
    if (uid && currentSessionId) {
      try {
        await updateDoc(doc(db, 'users', uid, 'sessions', currentSessionId), {
          status: 'revoked',
          flagReason: 'Signed out by user',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // still complete local sign-out
      }
    }
    if (uid) {
      clearStoredSessionRecord(uid);
      clearSessionUnlocked(uid);
    }
    await signOut(auth);
    setFilter('all');
    setSearchQuery('');
  };

  const handleRevokeSession = async (targetSessionId: string) => {
    if (!uid) return;
    if (targetSessionId === currentSessionId) {
      setAccountSettingsOpen(false);
      await handleSignOut();
      return;
    }
    await updateDoc(doc(db, 'users', uid, 'sessions', targetSessionId), {
      status: 'revoked',
      flagReason: 'Revoked from Account Center',
      updatedAt: serverTimestamp(),
    });
    showToast('Session revoked', 'info');
  };

  const handleRevokeOtherSessions = async () => {
    if (!uid) return;
    const others = sessions.filter(
      (s) => s.status === 'active' && s.sessionId !== currentSessionId
    );
    if (others.length === 0) return;
    const batch = writeBatch(db);
    others.forEach((s) => {
      batch.update(doc(db, 'users', uid, 'sessions', s.sessionId), {
        status: 'revoked',
        flagReason: 'Revoked all other sessions',
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    showToast(`Revoked ${others.length} other session${others.length === 1 ? '' : 's'}`, 'info');
  };

  const handleDeleteSessionRecord = async (targetSessionId: string) => {
    if (!uid || targetSessionId === currentSessionId) return;
    await deleteDoc(doc(db, 'users', uid, 'sessions', targetSessionId));
    showToast('Session record removed', 'info');
  };

  const handleSaveSecondaryPin = async (newPin: string) => {
    if (!uid) throw new Error('Not signed in.');
    const { hash, salt } = await hashSecondaryPin(newPin);
    await updateDoc(doc(db, 'users', uid), {
      secondaryPinHash: hash,
      secondaryPinSalt: salt,
      updatedAt: serverTimestamp(),
    });
    const nextToken = await computeSecondaryUnlockToken(
      uid,
      hash,
      salt,
      secondaryTotpSecret,
      secondaryTotpEnabled
    );
    setSecondaryPinHash(hash);
    setSecondaryPinSalt(salt);
    setUnlockToken(nextToken);
    if (nextToken) markSessionUnlockedForToken(uid, nextToken);
    setVaultUnlocked(true);
    showToast('Secondary password saved');
  };

  const handleRemoveSecondaryPin = async () => {
    if (!uid) throw new Error('Not signed in.');
    await updateDoc(doc(db, 'users', uid), {
      secondaryPinHash: '',
      secondaryPinSalt: '',
      updatedAt: serverTimestamp(),
    });
    const nextToken = await computeSecondaryUnlockToken(
      uid,
      '',
      '',
      secondaryTotpSecret,
      secondaryTotpEnabled
    );
    setSecondaryPinHash('');
    setSecondaryPinSalt('');
    setUnlockToken(nextToken);
    if (nextToken) {
      markSessionUnlockedForToken(uid, nextToken);
    } else {
      clearSessionUnlocked(uid);
    }
    setVaultUnlocked(true);
    showToast('Secondary password removed', 'info');
  };

  const handleEnableSecondaryTotp = async (secret: string) => {
    if (!uid) throw new Error('Not signed in.');
    await updateDoc(doc(db, 'users', uid), {
      secondaryTotpSecret: secret,
      secondaryTotpEnabled: true,
      updatedAt: serverTimestamp(),
    });
    const nextToken = await computeSecondaryUnlockToken(
      uid,
      secondaryPinHash,
      secondaryPinSalt,
      secret,
      true
    );
    setSecondaryTotpSecret(secret);
    setSecondaryTotpEnabled(true);
    setUnlockToken(nextToken);
    if (nextToken) markSessionUnlockedForToken(uid, nextToken);
    setVaultUnlocked(true);
    showToast('Secondary 2FA enabled');
  };

  const handleDisableSecondaryTotp = async () => {
    if (!uid) throw new Error('Not signed in.');
    await updateDoc(doc(db, 'users', uid), {
      secondaryTotpSecret: '',
      secondaryTotpEnabled: false,
      updatedAt: serverTimestamp(),
    });
    const nextToken = await computeSecondaryUnlockToken(
      uid,
      secondaryPinHash,
      secondaryPinSalt,
      '',
      false
    );
    setSecondaryTotpSecret('');
    setSecondaryTotpEnabled(false);
    setUnlockToken(nextToken);
    if (nextToken) {
      markSessionUnlockedForToken(uid, nextToken);
    } else {
      clearSessionUnlocked(uid);
    }
    setVaultUnlocked(true);
    showToast('Secondary 2FA disabled', 'info');
  };

  const handleSaveAutoLockSeconds = async (seconds: number) => {
    if (!uid) throw new Error('Not signed in.');
    const safeSeconds = sanitizeAutoLockSeconds(seconds);
    if (safeSeconds === autoLockSeconds) return;
    await updateDoc(doc(db, 'users', uid), {
      autoLockSeconds: safeSeconds,
      updatedAt: serverTimestamp(),
    });
    setAutoLockSeconds(safeSeconds);
    showToast(
      safeSeconds > 0
        ? `Auto-lock set to ${formatAutoLockDuration(safeSeconds)}`
        : 'Auto-lock turned off',
      'info'
    );
  };

  const handleLockVault = useCallback(
    (reason?: 'inactivity') => {
      const hasProtection =
        Boolean(secondaryPinHash && secondaryPinSalt) ||
        Boolean(secondaryTotpEnabled && secondaryTotpSecret);
      if (!uid || !hasProtection) return;
      clearSessionUnlocked(uid);
      setAccounts([]);
      setPasswords([]);
      setCodes({});
      setAccountModalOpen(false);
      setPasswordModalOpen(false);
      setQrAccount(null);
      setBackupOpen(false);
      setAccountSettingsOpen(false);
      setDeleteTarget(null);
      setDeletePasswordTarget(null);
      setConfirmDeleteTotpId(null);
      setConfirmDeletePwId(null);
      setVaultUnlocked(false);
      if (reason === 'inactivity') {
        showToast('Vault locked after inactivity', 'info');
      }
    },
    [uid, secondaryPinHash, secondaryPinSalt, secondaryTotpEnabled, secondaryTotpSecret]
  );

  // Automatic vault lock after user-configured inactivity timeout (30s to 2h)
  const lastActivityRef = useRef<number>(Date.now());
  useEffect(() => {
    const hasProtection =
      Boolean(secondaryPinHash && secondaryPinSalt) ||
      Boolean(secondaryTotpEnabled && secondaryTotpSecret);
    if (!authReady || !uid || !profileReady || !vaultUnlocked || !hasProtection || autoLockSeconds <= 0) {
      return;
    }

    const timeoutMs = autoLockSeconds * 1000;
    lastActivityRef.current = Date.now();
    let timerId: number | null = null;
    let lastResetMs = Date.now();

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleCheck = () => {
      clearTimer();
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = timeoutMs - elapsed;
      if (remaining <= 0) {
        handleLockVault('inactivity');
        return;
      }
      timerId = window.setTimeout(() => {
        if (Date.now() - lastActivityRef.current >= timeoutMs) {
          handleLockVault('inactivity');
        } else {
          scheduleCheck();
        }
      }, Math.min(remaining, 2147483647));
    };

    const onActivity = () => {
      const nowMs = Date.now();
      // Ignore spam while keeping exact inactivity window accurate
      if (nowMs - lastResetMs < 1000) return;
      lastResetMs = nowMs;
      lastActivityRef.current = nowMs;
      scheduleCheck();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - lastActivityRef.current >= timeoutMs) {
          handleLockVault('inactivity');
        } else {
          scheduleCheck();
        }
      }
    };

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'mousemove',
      'scroll',
      'touchstart',
      'wheel',
    ];
    events.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onVisibilityChange);
    scheduleCheck();

    return () => {
      clearTimer();
      events.forEach((evt) => window.removeEventListener(evt, onActivity));
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [
    authReady,
    uid,
    profileReady,
    vaultUnlocked,
    secondaryPinHash,
    secondaryPinSalt,
    secondaryTotpEnabled,
    secondaryTotpSecret,
    autoLockSeconds,
    handleLockVault,
  ]);

  const handleDeleteAccount = async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('No active session.');
    const targetUid = current.uid;

    // Re-authenticate before deleting any Firestore data if the session is older than 4 minutes
    const lastSignInMs = current.metadata.lastSignInTime
      ? Date.parse(current.metadata.lastSignInTime)
      : 0;
    const isFreshSession = lastSignInMs > 0 && Date.now() - lastSignInMs < 4 * 60 * 1000;
    const primaryProviderId = current.providerData[0]?.providerId;
    const reauthProvider =
      primaryProviderId === 'github.com' ? githubProvider : googleProvider;

    if (!isFreshSession) {
      await reauthenticateWithPopup(current, reauthProvider);
    }

    deletingAccountRef.current = true;
    try {
      // Delete all 2FA accounts, saved passwords, and login sessions in batches of 100
      for (const subName of ['accounts', 'passwords', 'sessions'] as const) {
        while (true) {
          const q = query(
            collection(db, 'users', targetUid, subName),
            where('userId', '==', targetUid),
            limit(100)
          );
          const snap = await getDocs(q);
          if (snap.empty) break;
          const batch = writeBatch(db);
          snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
          await batch.commit();
        }
      }

      // Delete user profile document
      await deleteDoc(doc(db, 'users', targetUid));
      clearStoredSessionRecord(targetUid);
      clearSessionUnlocked(targetUid);

      // Immediately delete Firebase Auth user
      try {
        await deleteUser(current);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/requires-recent-login') {
          await reauthenticateWithPopup(current, reauthProvider);
          await deleteUser(current);
        } else {
          throw err;
        }
      }

      setAccounts([]);
      setPasswords([]);
      setCodes({});
      setFilter('all');
      setSearchQuery('');
      setAuthError(null);
      setAuthNotice('Your account and all synced data have been permanently deleted.');
    } finally {
      deletingAccountRef.current = false;
    }
  };

  const handleSaveAccount = async (rawInput: TotpAccountInput, existingId?: string) => {
    if (!uid) return;
    const sanitized = sanitizeAccountInput(rawInput);
    const validationErr = validateAccountInput(sanitized);
    if (validationErr) {
      throw new Error(validationErr);
    }

    if (existingId) {
      const path = `users/${uid}/accounts/${existingId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'accounts', existingId), {
          issuer: sanitized.issuer,
          accountName: sanitized.accountName,
          secret: sanitized.secret,
          algorithm: sanitized.algorithm,
          digits: sanitized.digits,
          period: sanitized.period,
          category: sanitized.category,
          notes: sanitized.notes,
          accentColor: sanitized.accentColor,
          pinned: sanitized.pinned,
          updatedAt: serverTimestamp(),
        });
        showToast(`Updated ${sanitized.issuer}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      const newId = generateAccountId();
      const path = `users/${uid}/accounts/${newId}`;
      try {
        await setDoc(doc(db, 'users', uid, 'accounts', newId), {
          userId: uid,
          issuer: sanitized.issuer,
          accountName: sanitized.accountName,
          secret: sanitized.secret,
          algorithm: sanitized.algorithm,
          digits: sanitized.digits,
          period: sanitized.period,
          category: sanitized.category,
          notes: sanitized.notes,
          accentColor: sanitized.accentColor,
          pinned: sanitized.pinned,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Added ${sanitized.issuer}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    }
  };

  const handleImportAccounts = async (list: TotpAccountInput[]): Promise<number> => {
    if (!uid) return 0;
    const path = `users/${uid}/accounts`;
    const valid = list
      .map(sanitizeAccountInput)
      .filter((item) => !validateAccountInput(item));

    if (valid.length === 0) return 0;

    // Firestore writeBatch supports up to 500 writes
    const chunkSize = 100;
    let imported = 0;
    try {
      for (let i = 0; i < valid.length; i += chunkSize) {
        const chunk = valid.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const newId = generateAccountId();
          const ref = doc(db, 'users', uid, 'accounts', newId);
          batch.set(ref, {
            userId: uid,
            issuer: item.issuer,
            accountName: item.accountName,
            secret: item.secret,
            algorithm: item.algorithm,
            digits: item.digits,
            period: item.period,
            category: item.category,
            notes: item.notes,
            accentColor: item.accentColor,
            pinned: item.pinned,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          imported++;
        }
        await batch.commit();
      }
      showToast(`Imported ${imported} account${imported === 1 ? '' : 's'}`);
      return imported;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  };

  const handleTogglePin = async (account: TotpAccount) => {
    if (!uid) return;
    const path = `users/${uid}/accounts/${account.id}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'accounts', account.id), {
        pinned: !account.pinned,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeleteConfirm = async (account: TotpAccount) => {
    if (!uid) return;
    const path = `users/${uid}/accounts/${account.id}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'accounts', account.id));
      showToast(`Removed ${account.issuer}`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleCopyCode = async (account: TotpAccount, code: string) => {
    if (!code || code.includes('-')) return;
    try {
      await navigator.clipboard.writeText(code);
      if (typeof navigator.vibrate === 'function') navigator.vibrate(10);
      setCopiedId(account.id);
      showToast(`Copied ${account.issuer} code`);
      window.setTimeout(() => {
        setCopiedId((current) => (current === account.id ? null : current));
      }, 1800);
    } catch {
      showToast('Clipboard copy blocked by browser', 'error');
    }
  };

  const handleSavePassword = async (rawInput: PasswordEntryInput, existingId?: string) => {
    if (!uid) return;
    const sanitized = sanitizePasswordInput(rawInput);
    const validationErr = validatePasswordInput(sanitized);
    if (validationErr) throw new Error(validationErr);

    if (existingId) {
      const path = `users/${uid}/passwords/${existingId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'passwords', existingId), {
          title: sanitized.title,
          username: sanitized.username,
          password: sanitized.password,
          website: sanitized.website,
          category: sanitized.category,
          notes: sanitized.notes,
          accentColor: sanitized.accentColor,
          pinned: sanitized.pinned,
          updatedAt: serverTimestamp(),
        });
        showToast(`Updated ${sanitized.title}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      const newId = generatePasswordId();
      const path = `users/${uid}/passwords/${newId}`;
      try {
        await setDoc(doc(db, 'users', uid, 'passwords', newId), {
          userId: uid,
          title: sanitized.title,
          username: sanitized.username,
          password: sanitized.password,
          website: sanitized.website,
          category: sanitized.category,
          notes: sanitized.notes,
          accentColor: sanitized.accentColor,
          pinned: sanitized.pinned,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Saved ${sanitized.title}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    }
  };

  const handleTogglePasswordPin = async (entry: PasswordEntry) => {
    if (!uid) return;
    const path = `users/${uid}/passwords/${entry.id}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'passwords', entry.id), {
        pinned: !entry.pinned,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeletePasswordConfirm = async (entry: PasswordEntry) => {
    if (!uid) return;
    const path = `users/${uid}/passwords/${entry.id}`;
    setDeletingPassword(true);
    try {
      await deleteDoc(doc(db, 'users', uid, 'passwords', entry.id));
      setDeletePasswordTarget(null);
      showToast(`Removed ${entry.title}`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setDeletingPassword(false);
    }
  };

  const handleCopyPasswordField = async (
    entry: PasswordEntry,
    field: 'username' | 'password',
    value: string
  ) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (typeof navigator.vibrate === 'function') navigator.vibrate(10);
      const key = `${entry.id}:${field}`;
      setCopiedPasswordKey(key);
      showToast(`Copied ${entry.title} ${field}`);
      window.setTimeout(() => {
        setCopiedPasswordKey((cur) => (cur === key ? null : cur));
      }, 1800);
    } catch {
      showToast('Clipboard copy blocked by browser', 'error');
    }
  };

  const openAddModal = (tab: 'manual' | 'qr' | 'uri' = 'manual') => {
    if (isMobile) savedScrollRef.current = window.scrollY;
    setConfirmDeleteTotpId(null);
    setConfirmDeletePwId(null);
    setEditingAccount(null);
    setAccountModalTab(tab);
    setAccountModalOpen(true);
    setMobileMenuOpen(false);
    if (isMobile) window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openAddPasswordModal = () => {
    if (isMobile) savedScrollRef.current = window.scrollY;
    setConfirmDeleteTotpId(null);
    setConfirmDeletePwId(null);
    setEditingPassword(null);
    setPasswordModalOpen(true);
    setMobileMenuOpen(false);
    if (isMobile) window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const restoreMobileScroll = () => {
    if (!isMobile) return;
    const y = savedScrollRef.current;
    window.requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'auto' }));
  };

  const handleInlineDeleteTotpConfirm = async (account: TotpAccount) => {
    setDeletingTotpId(account.id);
    try {
      await handleDeleteConfirm(account);
      setConfirmDeleteTotpId(null);
    } finally {
      setDeletingTotpId(null);
    }
  };

  const handleInlineDeletePwConfirm = async (entry: PasswordEntry) => {
    setDeletingPwId(entry.id);
    try {
      await handleDeletePasswordConfirm(entry);
      setConfirmDeletePwId(null);
    } finally {
      setDeletingPwId(null);
    }
  };

  const activeItems = activeSection === 'totp' ? accounts : passwords;

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: activeItems.length,
      pinned: activeItems.filter((a) => a.pinned).length,
    };
    for (const cat of DEFAULT_CATEGORIES) {
      counts[cat] = activeItems.filter((a) => a.category === cat).length;
    }
    return counts;
  }, [activeItems]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (filter === 'pinned' && !acc.pinned) return false;
      if (filter !== 'all' && filter !== 'pinned' && acc.category !== filter) return false;
      if (!q) return true;
      return (
        acc.issuer.toLowerCase().includes(q) ||
        acc.accountName.toLowerCase().includes(q) ||
        acc.category.toLowerCase().includes(q) ||
        acc.notes.toLowerCase().includes(q)
      );
    });
  }, [accounts, filter, searchQuery]);

  const filteredPasswords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return passwords.filter((pw) => {
      if (filter === 'pinned' && !pw.pinned) return false;
      if (filter !== 'all' && filter !== 'pinned' && pw.category !== filter) return false;
      if (!q) return true;
      return (
        pw.title.toLowerCase().includes(q) ||
        pw.username.toLowerCase().includes(q) ||
        pw.website.toLowerCase().includes(q) ||
        pw.category.toLowerCase().includes(q) ||
        pw.notes.toLowerCase().includes(q)
      );
    });
  }, [passwords, filter, searchQuery]);

  const globalProgress = getPeriodProgress(30, now);

  // Loading auth state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#08101e] flex flex-col items-center justify-center gap-4">
        <BrandMark size="md" />
        <p className="text-xs text-slate-400">Initializing secure session…</p>
      </div>
    );
  }

  // Unauthenticated view
  if (!user) {
    return (
      <SignInView
        onSignIn={handleSignIn}
        signingInProvider={signingInProvider}
        authError={authError}
        notice={authNotice}
      />
    );
  }

  // Wait for profile check so we know if a secondary password is enabled
  if (!profileReady) {
    return (
      <div className="min-h-screen bg-[#08101e] flex flex-col items-center justify-center gap-4">
        <BrandMark size="md" />
        <p className="text-xs text-slate-400">Checking vault protection…</p>
      </div>
    );
  }

  // Secondary protection gate (password, 30s 6-digit 2FA, or both together)
  const needsSecondaryLock =
    (Boolean(secondaryPinHash && secondaryPinSalt) ||
      Boolean(secondaryTotpEnabled && secondaryTotpSecret)) &&
    !vaultUnlocked;
  if (needsSecondaryLock) {
    return (
      <SecondaryLockView
        displayName={user.displayName || ''}
        email={user.email || ''}
        photoURL={user.photoURL || ''}
        pinHash={secondaryPinHash}
        pinSalt={secondaryPinSalt}
        totpSecret={secondaryTotpSecret}
        totpEnabled={secondaryTotpEnabled}
        onUnlock={() => {
          if (unlockToken) markSessionUnlockedForToken(user.uid, unlockToken);
          setVaultUnlocked(true);
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        {/* Brand */}
        <div className="flex items-center justify-between px-1">
          <BrandMark size="sm" />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="min-[800px]:hidden min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-white active:scale-95 transition-all"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Section Switcher: 2FA Codes vs Passwords */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#08101e] border border-slate-800/80 p-1">
          <button
            type="button"
            onClick={() => {
              setActiveSection('totp');
              setFilter('all');
              setMobileMenuOpen(false);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
              activeSection === 'totp'
                ? 'bg-[#12223d] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="h-3.5 w-3.5 text-cyan-400" />
            2FA Codes
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSection('passwords');
              setFilter('all');
              setMobileMenuOpen(false);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
              activeSection === 'passwords'
                ? 'bg-[#12223d] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 text-sky-400" />
            Passwords
          </button>
        </div>

        {/* Primary Add CTA */}
        <button
          type="button"
          onClick={() => (activeSection === 'totp' ? openAddModal('manual') : openAddPasswordModal())}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <Plus className="h-4 w-4" />
          {activeSection === 'totp' ? 'Add Account' : 'Add Password'}
        </button>

        {/* Navigation */}
        <nav className="space-y-1" aria-label="Vault filters">
          <div className="px-3 pb-1 text-xs font-medium text-slate-500">
            {activeSection === 'totp' ? '2FA Vault' : 'Password Vault'}
          </div>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
              filter === 'all'
                ? 'bg-[#12223d] text-white font-medium'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              {activeSection === 'totp' ? (
                <Shield className="h-4 w-4 text-cyan-400" />
              ) : (
                <KeyRound className="h-4 w-4 text-sky-400" />
              )}
              {activeSection === 'totp' ? 'All Accounts' : 'All Passwords'}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {categoryCounts.all}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilter('pinned');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
              filter === 'pinned'
                ? 'bg-[#12223d] text-white font-medium'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Pin className="h-4 w-4 text-sky-400" />
              Pinned
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {categoryCounts.pinned}
            </span>
          </button>

          <div className="px-3 pt-5 pb-1 text-xs font-medium text-slate-500">Categories</div>
          {DEFAULT_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => {
                setFilter(category);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors ${
                filter === category
                  ? 'bg-[#12223d] text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Folder className="h-4 w-4 text-slate-500" />
                {category}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {categoryCounts[category] ?? 0}
              </span>
            </button>
          ))}
        </nav>

        {/* Tools */}
        <div className="space-y-1 pt-4 border-t border-slate-800/80">
          <div className="px-3 pb-1 text-xs font-medium text-slate-500">Tools</div>
          <button
            type="button"
            onClick={() => openAddModal('qr')}
            className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-400 hover:text-white hover:bg-slate-800/40 transition-colors"
          >
            <QrCode className="h-4 w-4 text-slate-500" />
            Scan QR Code
          </button>
          <button
            type="button"
            onClick={() => {
              setBackupOpen(true);
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-400 hover:text-white hover:bg-slate-800/40 transition-colors"
          >
            <Archive className="h-4 w-4 text-slate-500" />
            Backup & Restore
          </button>
          <button
            type="button"
            onClick={() => setPrivacyBlur((prev) => !prev)}
            className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
              privacyBlur
                ? 'bg-emerald-500/10 text-emerald-300'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
            }`}
          >
            {privacyBlur ? (
              <EyeOff className="h-4 w-4 text-emerald-400" />
            ) : (
              <Eye className="h-4 w-4 text-slate-500" />
            )}
            {privacyBlur ? 'Codes Hidden' : 'Hide Codes'}
          </button>
        </div>
      </div>

      {/* Signed-in Profile / Account */}
      <div className="pt-4 mt-6 border-t border-slate-800/80 space-y-2.5">
        <button
          type="button"
          onClick={() => {
            setAccountSettingsOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-800/50 transition-colors"
        >
          {user.photoURL && !avatarFailed ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Account avatar'}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="h-9 w-9 rounded-full object-cover border border-slate-700 shrink-0"
            />
          ) : (
            <div className="h-9 w-9 rounded-full bg-sky-500/20 text-sky-300 flex items-center justify-center text-sm font-semibold shrink-0">
              {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-white truncate">
              {user.displayName || 'Account'}
            </div>
            <div className="text-xs text-slate-400 truncate">
              {user.email || 'Manage linked logins'}
            </div>
          </div>
          <UserCog className="h-4 w-4 text-slate-500 shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-800 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800/60 transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  const isMobileAccountTab = isMobile && accountSettingsOpen;
  const isMobileInlineSubView =
    isMobile && (accountModalOpen || passwordModalOpen || Boolean(qrAccount) || backupOpen);

  const toastNode = toast && (
    <div
      role="status"
      className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] min-[800px]:bottom-5 left-4 right-4 min-[800px]:left-auto min-[800px]:right-5 z-50 inline-flex items-center justify-center min-[800px]:justify-start gap-2 rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg border mobile-sheet-enter ${
        toast.tone === 'error'
          ? 'bg-red-950/95 border-red-700/60 text-red-200'
          : toast.tone === 'info'
            ? 'bg-[#12223d] border-slate-700 text-slate-100'
            : 'bg-[#0f2428] border-emerald-500/35 text-emerald-200'
      }`}
    >
      {toast.tone === 'success' && <Check className="h-4 w-4 text-emerald-400" />}
      {toast.message}
    </div>
  );

  // Full-page inline mobile sub-views (< 800px) — zero popup backdrops
  if (isMobileInlineSubView) {
    return (
      <div className="min-h-[100dvh] bg-[#08101e] text-slate-100 flex flex-col overflow-x-clip">
        {accountModalOpen && (
          <AccountModal
            open={accountModalOpen}
            inline
            initialTab={accountModalTab}
            editingAccount={editingAccount}
            onClose={() => {
              setAccountModalOpen(false);
              setEditingAccount(null);
              restoreMobileScroll();
            }}
            onSave={handleSaveAccount}
          />
        )}
        {passwordModalOpen && (
          <PasswordModal
            open={passwordModalOpen}
            inline
            editingEntry={editingPassword}
            onClose={() => {
              setPasswordModalOpen(false);
              setEditingPassword(null);
              restoreMobileScroll();
            }}
            onSave={handleSavePassword}
          />
        )}
        {qrAccount && (
          <QrExportModal
            account={qrAccount}
            inline
            onClose={() => {
              setQrAccount(null);
              restoreMobileScroll();
            }}
          />
        )}
        {backupOpen && (
          <BackupModal
            open={backupOpen}
            inline
            accounts={accounts}
            onClose={() => {
              setBackupOpen(false);
              restoreMobileScroll();
            }}
            onImportAccounts={handleImportAccounts}
          />
        )}
        {toastNode}
      </div>
    );
  }

  const viewTitle = isMobileAccountTab
    ? 'Account Center'
    : filter === 'all'
      ? activeSection === 'totp'
        ? 'All Accounts'
        : 'Passwords'
      : filter === 'pinned'
        ? activeSection === 'totp'
          ? 'Pinned Accounts'
          : 'Pinned Passwords'
        : filter;

  return (
    <div className="min-h-[100dvh] bg-[#08101e] text-slate-100 flex overflow-x-clip">
      {/* Desktop Sidebar (>= 800px) */}
      <aside className="hidden min-[800px]:block w-60 lg:w-64 shrink-0 border-r border-slate-800/80 bg-[#0a1324] p-4 lg:p-5 sticky top-0 h-[100dvh] overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar (compact <= 54px on mobile for 15% sticky chrome cap) */}
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#08101e]/95 backdrop-blur-md pt-[env(safe-area-inset-top)]">
          <div className="flex items-center justify-between gap-2.5 min-[800px]:gap-3 px-4 min-[800px]:px-8 py-2 min-[800px]:py-4 min-h-[52px]">
            <div className="flex items-center gap-2 min-[800px]:gap-3 min-w-0">
              <div className="min-w-0">
                <h1 className="text-[17px] min-[800px]:text-xl font-semibold text-white truncate leading-tight">
                  {viewTitle}
                </h1>
                {!isMobileAccountTab && (
                  <p className="text-[11px] min-[800px]:text-xs text-slate-400 truncate mt-0.5">
                    {activeSection === 'totp' ? (
                      <>
                        {accounts.length} account{accounts.length === 1 ? '' : 's'} · 30s cycle{' '}
                        <span className="font-mono tabular-nums text-slate-300">
                          {globalProgress.remainingInt}s
                        </span>
                      </>
                    ) : (
                      <>
                        {passwords.length} password{passwords.length === 1 ? '' : 's'} saved
                      </>
                    )}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 min-[800px]:gap-3 shrink-0">
              {/* Search bar (desktop >= 800px) */}
              <div className="hidden min-[800px]:block relative w-56 lg:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={activeSection === 'totp' ? 'Search vault… (/)' : 'Search passwords… (/)'}
                  className="w-full rounded-xl bg-[#0e192d] border border-slate-800 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>

              {/* Layout toggle (desktop >= 800px) */}
              <div className="hidden min-[800px]:inline-flex items-center rounded-xl bg-[#0e192d] border border-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setLayout('grid')}
                  className={`h-7 w-7 inline-flex items-center justify-center rounded-lg transition-colors ${
                    layout === 'grid'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title="Grid view"
                  aria-label="Grid view"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('list')}
                  className={`h-7 w-7 inline-flex items-center justify-center rounded-lg transition-colors ${
                    layout === 'list'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title="List view"
                  aria-label="List view"
                >
                  <List className="h-4 w-4" />
                </button>
              </div>

              {/* Hide toggle (mobile quick action < 800px) */}
              {!isMobileAccountTab && (
                <button
                  type="button"
                  onClick={() => setPrivacyBlur((prev) => !prev)}
                  className={`min-[800px]:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border active:scale-95 transition-all shrink-0 ${
                    privacyBlur
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-slate-800 bg-[#0e192d] text-slate-300'
                  }`}
                  aria-label={privacyBlur ? 'Show secrets' : 'Hide secrets'}
                >
                  {privacyBlur ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              )}

              {/* Primary Add Button */}
              {!isMobileAccountTab && (
                <button
                  type="button"
                  onClick={() => (activeSection === 'totp' ? openAddModal('manual') : openAddPasswordModal())}
                  className="inline-flex items-center gap-1.5 min-[800px]:gap-2 rounded-xl bg-sky-500 px-3 min-[800px]:px-4 min-h-[40px] min-[800px]:h-10 text-sm font-semibold text-slate-950 hover:bg-sky-400 active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden min-[800px]:inline">
                    {activeSection === 'totp' ? 'Add Account' : 'Add Password'}
                  </span>
                  <span className="min-[800px]:hidden">Add</span>
                </button>
              )}
            </div>
          </div>

          {/* Subtle global 30s rotation bar (visible on 2FA section) */}
          {activeSection === 'totp' && !isMobileAccountTab && (
            <div className="h-[2px] w-full bg-slate-900 overflow-hidden">
              <div
                className="h-full origin-left transition-transform duration-200 ease-linear"
                style={{
                  transform: `scaleX(${globalProgress.fractionRemaining})`,
                  background:
                    globalProgress.remainingInt <= 5
                      ? '#ef4444'
                      : globalProgress.remainingInt <= 10
                        ? '#f59e0b'
                        : 'linear-gradient(90deg, #06b6d4, #2563eb, #10b981)',
                }}
              />
            </div>
          )}
        </header>

        {/* Mobile Toolbar: Search + clear + density toggle (< 800px, hidden on Account tab) */}
        {!isMobileAccountTab && (
        <div className="min-[800px]:hidden px-3.5 pt-3 space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <input
                type="search"
                enterKeyHint="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeSection === 'totp'
                    ? 'Search issuer or account…'
                    : 'Search saved passwords…'
                }
                className="w-full min-h-[44px] rounded-xl bg-[#0e192d] border border-slate-800 pl-9 pr-10 py-2 text-base text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white active:scale-95"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLayout((l) => (l === 'grid' ? 'list' : 'grid'))}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#0e192d] border border-slate-800 text-slate-300 active:scale-95 transition-all shrink-0"
              aria-label={layout === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
              title={layout === 'grid' ? 'List view' : 'Grid view'}
            >
              {layout === 'grid' ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
            </button>
          </div>

          {/* Horizontal swipeable quick filter strip */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-3.5 px-3.5 snap-x"
            role="tablist"
            aria-label="Filter categories"
          >
            {(['all', 'pinned', ...DEFAULT_CATEGORIES] as FilterKey[]).map((key) => {
              const active = filter === key;
              const label = key === 'all' ? 'All' : key === 'pinned' ? 'Pinned' : key;
              const count = categoryCounts[key] ?? 0;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (typeof navigator.vibrate === 'function') navigator.vibrate(6);
                    setFilter(key);
                  }}
                  className={`snap-start inline-flex items-center gap-1.5 rounded-xl px-3.5 min-h-[38px] text-xs font-medium whitespace-nowrap shrink-0 border active:scale-[0.96] transition-all ${
                    active
                      ? 'bg-[#12223d] border-sky-500/50 text-white'
                      : 'bg-[#0e192d]/80 border-slate-800/80 text-slate-400'
                  }`}
                >
                  <span>{label}</span>
                  <span className={`font-mono tabular-nums text-[11px] ${active ? 'text-sky-300' : 'text-slate-500'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        )}

        {/* Vault Viewport (or inline Account Center tab on mobile) */}
        {isMobileAccountTab ? (
          <main className="flex-1 flex flex-col">
            <AccountSettingsModal
              open
              inline
              user={auth.currentUser || user}
              secondaryPinHash={secondaryPinHash}
              secondaryPinSalt={secondaryPinSalt}
              secondaryTotpSecret={secondaryTotpSecret}
              secondaryTotpEnabled={secondaryTotpEnabled}
              autoLockSeconds={autoLockSeconds}
              currentSessionId={currentSessionId}
              sessions={sessions}
              loadingSessions={loadingSessions}
              privacyBlur={privacyBlur}
              onTogglePrivacy={() => setPrivacyBlur((prev) => !prev)}
              onOpenQrScan={() => openAddModal('qr')}
              onOpenBackup={() => {
                if (isMobile) savedScrollRef.current = window.scrollY;
                setBackupOpen(true);
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              onRevokeSession={handleRevokeSession}
              onRevokeOtherSessions={handleRevokeOtherSessions}
              onDeleteSessionRecord={handleDeleteSessionRecord}
              onClose={() => setAccountSettingsOpen(false)}
              onUserUpdated={() => setUserRefreshTick((t) => t + 1)}
              onSaveSecondaryPin={handleSaveSecondaryPin}
              onRemoveSecondaryPin={handleRemoveSecondaryPin}
              onEnableSecondaryTotp={handleEnableSecondaryTotp}
              onDisableSecondaryTotp={handleDisableSecondaryTotp}
              onSaveAutoLockSeconds={handleSaveAutoLockSeconds}
              onLockVault={() => handleLockVault()}
              onDeleteAccount={handleDeleteAccount}
              onSignOut={handleSignOut}
            />
          </main>
        ) : (
        <main key={isMobile ? activeSection : 'vault'} className={`flex-1 px-3.5 min-[800px]:px-8 pt-3.5 pb-[calc(6rem+env(safe-area-inset-bottom))] min-[800px]:py-8 ${isMobile ? 'mobile-tab-enter' : ''}`}>
          {activeSection === 'passwords' ? (
            loadingPasswords ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-44 rounded-2xl bg-[#0e192d] border border-slate-800/80 p-5 animate-pulse"
                  />
                ))}
              </div>
            ) : passwords.length === 0 ? (
              <div className="mx-auto max-w-xl rounded-2xl bg-[#0e192d] border border-slate-800/85 p-6 sm:p-10 text-center my-6">
                <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
                  <KeyRound className="h-7 w-7" />
                </div>
                <h2 className="text-xl font-semibold text-white">No saved passwords yet</h2>
                <p className="mt-2 text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
                  Store your logins, generate strong random passwords, and keep them synced with your secfactor account.
                </p>
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={openAddPasswordModal}
                    className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    Add Password
                  </button>
                </div>
              </div>
            ) : filteredPasswords.length === 0 ? (
              <div className="mx-auto max-w-md rounded-2xl bg-[#0e192d] border border-slate-800/80 p-8 text-center my-8">
                <h2 className="text-base font-semibold text-white">No matching passwords</h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  Try clearing your search or switching to All Passwords.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilter('all');
                  }}
                  className="mt-5 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 transition-colors"
                >
                  Reset filters
                </button>
              </div>
            ) : isMobile ? (
              <div className="mobile-grouped-list">
                {filteredPasswords.map((entry) => (
                  <PasswordCard
                    key={entry.id}
                    entry={entry}
                    layout={layout}
                    isMobile
                    privacyBlur={privacyBlur}
                    copiedKey={copiedPasswordKey}
                    confirmingDelete={confirmDeletePwId === entry.id}
                    deleting={deletingPwId === entry.id}
                    onCopy={(item, field, val) => void handleCopyPasswordField(item, field, val)}
                    onTogglePin={(item) => void handleTogglePasswordPin(item)}
                    onEdit={(item) => {
                      savedScrollRef.current = window.scrollY;
                      setConfirmDeletePwId(null);
                      setEditingPassword(item);
                      setPasswordModalOpen(true);
                      window.scrollTo({ top: 0, behavior: 'auto' });
                    }}
                    onDelete={(item) => {
                      setConfirmDeleteTotpId(null);
                      setConfirmDeletePwId((cur) => (cur === item.id ? null : item.id));
                    }}
                    onCancelDelete={() => setConfirmDeletePwId(null)}
                    onConfirmDelete={(item) => void handleInlineDeletePwConfirm(item)}
                  />
                ))}
              </div>
            ) : layout === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {filteredPasswords.map((entry) => (
                  <PasswordCard
                    key={entry.id}
                    entry={entry}
                    layout="grid"
                    privacyBlur={privacyBlur}
                    copiedKey={copiedPasswordKey}
                    onCopy={(item, field, val) => void handleCopyPasswordField(item, field, val)}
                    onTogglePin={(item) => void handleTogglePasswordPin(item)}
                    onEdit={(item) => {
                      setEditingPassword(item);
                      setPasswordModalOpen(true);
                    }}
                    onDelete={(item) => setDeletePasswordTarget(item)}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-3 max-w-5xl">
                {filteredPasswords.map((entry) => (
                  <PasswordCard
                    key={entry.id}
                    entry={entry}
                    layout="list"
                    privacyBlur={privacyBlur}
                    copiedKey={copiedPasswordKey}
                    onCopy={(item, field, val) => void handleCopyPasswordField(item, field, val)}
                    onTogglePin={(item) => void handleTogglePasswordPin(item)}
                    onEdit={(item) => {
                      setEditingPassword(item);
                      setPasswordModalOpen(true);
                    }}
                    onDelete={(item) => setDeletePasswordTarget(item)}
                  />
                ))}
              </div>
            )
          ) : loadingAccounts ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-48 rounded-2xl bg-[#0e192d] border border-slate-800/80 p-5 animate-pulse"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-xl bg-slate-800" />
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-28 rounded bg-slate-800" />
                      <div className="h-3 w-40 rounded bg-slate-800/70" />
                    </div>
                  </div>
                  <div className="mt-8 h-8 w-36 rounded bg-slate-800" />
                </div>
              ))}
            </div>
          ) : accounts.length === 0 ? (
            /* Empty Vault State */
            <div className="mx-auto max-w-xl rounded-2xl bg-[#0e192d] border border-slate-800/85 p-8 sm:p-10 text-center my-8">
              <div className="mx-auto mb-5 flex justify-center">
                <BrandMark size="lg" showWordmark={false} />
              </div>
              <h2 className="text-xl font-semibold text-white">Your secfactor vault is empty</h2>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
                Add your first two-factor authentication account to start generating time-based one-time codes synced with your Google account.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => openAddModal('manual')}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  Add Manually
                </button>
                <button
                  type="button"
                  onClick={() => openAddModal('qr')}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-700 transition-colors"
                >
                  <QrCode className="h-4 w-4" />
                  Scan QR Code
                </button>
                <button
                  type="button"
                  onClick={() => setBackupOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
                >
                  <Archive className="h-4 w-4" />
                  Import Backup
                </button>
              </div>
            </div>
          ) : filteredAccounts.length === 0 ? (
            /* Empty Search / Filter Result */
            <div className="mx-auto max-w-md rounded-2xl bg-[#0e192d] border border-slate-800/80 p-8 text-center my-8">
              <h2 className="text-base font-semibold text-white">No matching accounts</h2>
              <p className="mt-1.5 text-sm text-slate-400">
                Try clearing your search or switching to All Accounts.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFilter('all');
                }}
                className="mt-5 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 transition-colors"
              >
                Reset filters
              </button>
            </div>
          ) : isMobile ? (
            <div className="mobile-grouped-list">
              {filteredAccounts.map((account) => (
                <AccountCard
                  key={account.id}
                  account={account}
                  code={codes[account.id] || (account.digits === 8 ? '--------' : '------')}
                  now={now}
                  privacyBlur={privacyBlur}
                  copied={copiedId === account.id}
                  layout={layout}
                  isMobile
                  confirmingDelete={confirmDeleteTotpId === account.id}
                  deleting={deletingTotpId === account.id}
                  onCopy={(acc, c) => void handleCopyCode(acc, c)}
                  onTogglePin={(acc) => void handleTogglePin(acc)}
                  onShowQr={(acc) => {
                    savedScrollRef.current = window.scrollY;
                    setConfirmDeleteTotpId(null);
                    setQrAccount(acc);
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  onEdit={(acc) => {
                    savedScrollRef.current = window.scrollY;
                    setConfirmDeleteTotpId(null);
                    setEditingAccount(acc);
                    setAccountModalTab('manual');
                    setAccountModalOpen(true);
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  onDelete={(acc) => {
                    setConfirmDeletePwId(null);
                    setConfirmDeleteTotpId((cur) => (cur === acc.id ? null : acc.id));
                  }}
                  onCancelDelete={() => setConfirmDeleteTotpId(null)}
                  onConfirmDelete={(acc) => void handleInlineDeleteTotpConfirm(acc)}
                />
              ))}
            </div>
          ) : layout === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredAccounts.map((account) => (
                <AccountCard
                  key={account.id}
                  account={account}
                  code={codes[account.id] || (account.digits === 8 ? '--------' : '------')}
                  now={now}
                  privacyBlur={privacyBlur}
                  copied={copiedId === account.id}
                  layout="grid"
                  onCopy={(acc, c) => void handleCopyCode(acc, c)}
                  onTogglePin={(acc) => void handleTogglePin(acc)}
                  onShowQr={(acc) => setQrAccount(acc)}
                  onEdit={(acc) => {
                    setEditingAccount(acc);
                    setAccountModalTab('manual');
                    setAccountModalOpen(true);
                  }}
                  onDelete={(acc) => setDeleteTarget(acc)}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-3 max-w-5xl">
              {filteredAccounts.map((account) => (
                <AccountCard
                  key={account.id}
                  account={account}
                  code={codes[account.id] || (account.digits === 8 ? '--------' : '------')}
                  now={now}
                  privacyBlur={privacyBlur}
                  copied={copiedId === account.id}
                  layout="list"
                  onCopy={(acc, c) => void handleCopyCode(acc, c)}
                  onTogglePin={(acc) => void handleTogglePin(acc)}
                  onShowQr={(acc) => setQrAccount(acc)}
                  onEdit={(acc) => {
                    setEditingAccount(acc);
                    setAccountModalTab('manual');
                    setAccountModalOpen(true);
                  }}
                  onDelete={(acc) => setDeleteTarget(acc)}
                />
              ))}
            </div>
          )}
        </main>
        )}
      </div>

      {/* Desktop Modals (>= 800px only — mobile uses inline views & inline two-step deletes) */}
      {!isMobile && (
        <>
          <AccountModal
            open={accountModalOpen}
            initialTab={accountModalTab}
            editingAccount={editingAccount}
            onClose={() => {
              setAccountModalOpen(false);
              setEditingAccount(null);
            }}
            onSave={handleSaveAccount}
          />

          <QrExportModal account={qrAccount} onClose={() => setQrAccount(null)} />

          <BackupModal
            open={backupOpen}
            accounts={accounts}
            onClose={() => setBackupOpen(false)}
            onImportAccounts={handleImportAccounts}
          />

          <DeleteModal
            account={deleteTarget}
            onCancel={() => setDeleteTarget(null)}
            onConfirm={handleDeleteConfirm}
          />

          <AccountSettingsModal
            open={accountSettingsOpen}
            user={auth.currentUser || user}
            secondaryPinHash={secondaryPinHash}
            secondaryPinSalt={secondaryPinSalt}
            secondaryTotpSecret={secondaryTotpSecret}
            secondaryTotpEnabled={secondaryTotpEnabled}
            autoLockSeconds={autoLockSeconds}
            currentSessionId={currentSessionId}
            sessions={sessions}
            loadingSessions={loadingSessions}
            onRevokeSession={handleRevokeSession}
            onRevokeOtherSessions={handleRevokeOtherSessions}
            onDeleteSessionRecord={handleDeleteSessionRecord}
            onClose={() => setAccountSettingsOpen(false)}
            onUserUpdated={() => setUserRefreshTick((t) => t + 1)}
            onSaveSecondaryPin={handleSaveSecondaryPin}
            onRemoveSecondaryPin={handleRemoveSecondaryPin}
            onEnableSecondaryTotp={handleEnableSecondaryTotp}
            onDisableSecondaryTotp={handleDisableSecondaryTotp}
            onSaveAutoLockSeconds={handleSaveAutoLockSeconds}
            onLockVault={() => handleLockVault()}
            onDeleteAccount={handleDeleteAccount}
            onSignOut={handleSignOut}
          />

          <PasswordModal
            open={passwordModalOpen}
            editingEntry={editingPassword}
            onClose={() => {
              setPasswordModalOpen(false);
              setEditingPassword(null);
            }}
            onSave={handleSavePassword}
          />

          {deletePasswordTarget && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 backdrop-fade-enter"
              role="dialog"
              aria-modal="true"
              onClick={(e) => {
                if (e.target === e.currentTarget && !deletingPassword) setDeletePasswordTarget(null);
              }}
            >
              <div className="w-full max-w-sm rounded-2xl bg-[#0e192d] border border-slate-700/80 p-6 shadow-2xl space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/15 text-red-400">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    Remove {deletePasswordTarget.title}?
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-400">
                    This saved login will be permanently deleted from your synced password vault.
                  </p>
                </div>
                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={deletingPassword}
                    onClick={() => setDeletePasswordTarget(null)}
                    className="rounded-xl border border-slate-700 px-4 min-h-[40px] text-sm font-medium text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deletingPassword}
                    onClick={() => void handleDeletePasswordConfirm(deletePasswordTarget)}
                    className="rounded-xl bg-red-600 px-4 min-h-[40px] text-sm font-semibold text-white hover:bg-red-500 active:scale-[0.98] disabled:opacity-50 transition-all"
                  >
                    {deletingPassword ? 'Removing…' : 'Remove'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Mobile Bottom Navigation Bar (< 800px) */}
      <nav
        aria-label="Primary mobile navigation"
        className="min-[800px]:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-slate-800/90 bg-[#0a1324]/95 backdrop-blur-md grid grid-cols-4 px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))]"
      >
        <button
          type="button"
          onClick={() => {
            if (typeof navigator.vibrate === 'function') navigator.vibrate(8);
            setConfirmDeleteTotpId(null);
            setConfirmDeletePwId(null);
            setAccountSettingsOpen(false);
            setActiveSection('totp');
            setFilter('all');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl text-[11px] font-medium active:scale-95 transition-all ${
            !isMobileAccountTab && activeSection === 'totp'
              ? 'text-cyan-400 bg-cyan-500/10'
              : 'text-slate-400'
          }`}
        >
          <Shield className="h-5 w-5" />
          <span>2FA</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (typeof navigator.vibrate === 'function') navigator.vibrate(8);
            setConfirmDeleteTotpId(null);
            setConfirmDeletePwId(null);
            setAccountSettingsOpen(false);
            setActiveSection('passwords');
            setFilter('all');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl text-[11px] font-medium active:scale-95 transition-all ${
            !isMobileAccountTab && activeSection === 'passwords'
              ? 'text-sky-400 bg-sky-500/10'
              : 'text-slate-400'
          }`}
        >
          <KeyRound className="h-5 w-5" />
          <span>Passwords</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (typeof navigator.vibrate === 'function') navigator.vibrate(8);
            if (!isMobileAccountTab && activeSection === 'passwords') openAddPasswordModal();
            else openAddModal('manual');
          }}
          className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl text-[11px] font-medium text-slate-300 active:scale-95 transition-all"
        >
          <Plus className="h-5 w-5 text-sky-400" />
          <span>Add</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (typeof navigator.vibrate === 'function') navigator.vibrate(8);
            setConfirmDeleteTotpId(null);
            setConfirmDeletePwId(null);
            setAccountSettingsOpen(true);
            window.scrollTo({ top: 0, behavior: isMobileAccountTab ? 'smooth' : 'auto' });
          }}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl text-[11px] font-medium active:scale-95 transition-all ${
            isMobileAccountTab ? 'text-sky-400 bg-sky-500/10' : 'text-slate-400'
          }`}
        >
          <UserCog className="h-5 w-5" />
          <span>Account</span>
        </button>
      </nav>

      {/* Subtle Toast */}
      {toastNode}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SecfactorApp />
    </ErrorBoundary>
  );
}
