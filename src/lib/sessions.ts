import type { UserSession } from '../types';

export interface SessionBinding {
  userAgent: string;
  timezone: string;
  language: string;
  bindingHash: string;
  deviceLabel: string;
}

export interface StoredSessionRecord {
  sessionId: string;
  lastSignInTime: string;
}

const SESSION_ID_REGEX = /^ses_[a-f0-9]{24}$/;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function generateSessionId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `ses_${hex}`;
}

export function isValidSessionId(id: string): boolean {
  return SESSION_ID_REGEX.test(id);
}

export function formatShortSessionId(sessionId: string): string {
  if (!sessionId || sessionId.length <= 14) return sessionId;
  return `${sessionId.slice(0, 8)}…${sessionId.slice(-4)}`;
}

export function parseDeviceLabel(userAgent: string): string {
  const ua = userAgent || '';
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/Firefox\//i.test(ua) || /FxiOS\//i.test(ua)) browser = 'Firefox';
  else if (/Chrome\//i.test(ua) || /CriOS\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  let os = 'Device';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} · ${os}`.slice(0, 100);
}

export async function computeBindingHash(
  userAgent: string,
  timezone: string,
  language: string
): Promise<string> {
  const payload = `secfactor_bind_v1|${userAgent}|${timezone}|${language}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  return bytesToBase64(new Uint8Array(digest));
}

export async function captureSessionBinding(): Promise<SessionBinding> {
  const rawUa = (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : 'Unknown').trim();
  const userAgent = (rawUa || 'Unknown').slice(0, 512);

  let rawTz = 'UTC';
  try {
    rawTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    rawTz = 'UTC';
  }
  const timezone = (rawTz.trim() || 'UTC').slice(0, 100);

  const rawLang =
    (typeof navigator !== 'undefined' && (navigator.language || navigator.languages?.[0])) || 'en';
  const language = (rawLang.trim() || 'en').slice(0, 64);

  const bindingHash = await computeBindingHash(userAgent, timezone, language);
  const deviceLabel = parseDeviceLabel(userAgent);

  return {
    userAgent,
    timezone,
    language,
    bindingHash,
    deviceLabel,
  };
}

export function detectBindingMismatch(
  stored: Pick<UserSession, 'userAgent' | 'timezone' | 'language' | 'bindingHash'>,
  current: SessionBinding
): string | null {
  const changed: string[] = [];
  if (stored.userAgent !== current.userAgent) changed.push('user-agent');
  if (stored.timezone !== current.timezone) changed.push('timezone');
  if (stored.language !== current.language) changed.push('language');
  if (changed.length === 0 && stored.bindingHash !== current.bindingHash) {
    changed.push('binding hash');
  }
  if (changed.length === 0) return null;
  return `Binding mismatch: ${changed.join(', ')} changed`.slice(0, 200);
}

export function formatRelativeSessionTime(dateMs: number | null): string {
  if (!dateMs || !Number.isFinite(dateMs)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - dateMs) / 1000));
  if (diffSec < 45) return 'Active now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(dateMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getSessionStorageKey(uid: string): string {
  return `secfactor_session_rec_${uid}`;
}

export function getStoredSessionRecord(uid: string): StoredSessionRecord | null {
  try {
    const raw = sessionStorage.getItem(getSessionStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSessionRecord>;
    if (
      typeof parsed.sessionId === 'string' &&
      isValidSessionId(parsed.sessionId) &&
      typeof parsed.lastSignInTime === 'string'
    ) {
      return { sessionId: parsed.sessionId, lastSignInTime: parsed.lastSignInTime };
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredSessionRecord(uid: string, record: StoredSessionRecord): void {
  try {
    sessionStorage.setItem(getSessionStorageKey(uid), JSON.stringify(record));
  } catch {
    // ignore storage restrictions
  }
}

export function clearStoredSessionRecord(uid: string): void {
  try {
    sessionStorage.removeItem(getSessionStorageKey(uid));
  } catch {
    // ignore storage restrictions
  }
}
