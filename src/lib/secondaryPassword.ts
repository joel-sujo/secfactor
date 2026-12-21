import { generateTotpCode } from './totp';

const PIN_ITERATIONS = 120000;
const PIN_MIN_DIGITS = 6;
const PIN_MAX_DIGITS = 100;
const PIN_DIGIT_REGEX = /^\d+$/;
const TOTP_CODE_REGEX = /^\d{6}$/;

export const SECONDARY_PIN_MIN = PIN_MIN_DIGITS;
export const SECONDARY_PIN_MAX = PIN_MAX_DIGITS;
export const SECONDARY_TOTP_DIGITS = 6;
export const SECONDARY_TOTP_PERIOD = 30;
export const AUTO_LOCK_MIN_SECONDS = 30;
export const AUTO_LOCK_MAX_SECONDS = 7200;
export const AUTO_LOCK_DEFAULT_SECONDS = 300;
export const AUTO_LOCK_STEPS = [
  30, 45, 60, 90, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200,
] as const;

export function sanitizeAutoLockSeconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  if (rounded <= 0) return 0;
  return Math.min(AUTO_LOCK_MAX_SECONDS, Math.max(AUTO_LOCK_MIN_SECONDS, rounded));
}

export function autoLockSecondsToStep(seconds: number): number {
  const safe = seconds > 0 ? sanitizeAutoLockSeconds(seconds) : AUTO_LOCK_DEFAULT_SECONDS;
  let bestIdx = 0;
  let bestDiff = Math.abs(AUTO_LOCK_STEPS[0] - safe);
  for (let i = 1; i < AUTO_LOCK_STEPS.length; i++) {
    const diff = Math.abs(AUTO_LOCK_STEPS[i] - safe);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function formatAutoLockDuration(seconds: number): string {
  const safe = sanitizeAutoLockSeconds(seconds);
  if (safe === 0) return 'Off';
  if (safe < 60) return `${safe} sec`;
  if (safe < 3600) {
    const mins = Math.floor(safe / 60);
    const rem = safe % 60;
    return rem > 0 ? `${mins}m ${rem}s` : `${mins} min`;
  }
  const hrs = Math.floor(safe / 3600);
  const remMins = Math.round((safe % 3600) / 60);
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs} hr`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function validateSecondaryPin(pin: string): string | null {
  if (!pin) return `Enter a password between ${PIN_MIN_DIGITS} and ${PIN_MAX_DIGITS} digits.`;
  if (!PIN_DIGIT_REGEX.test(pin)) return 'Secondary password must contain digits only (0–9).';
  if (pin.length < PIN_MIN_DIGITS) return `Secondary password must be at least ${PIN_MIN_DIGITS} digits.`;
  if (pin.length > PIN_MAX_DIGITS) return `Secondary password must be at most ${PIN_MAX_DIGITS} digits.`;
  return null;
}

async function derivePinHashBytes(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PIN_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return new Uint8Array(bits);
}

export async function hashSecondaryPin(pin: string): Promise<{ hash: string; salt: string }> {
  const err = validateSecondaryPin(pin);
  if (err) throw new Error(err);
  const saltBuf = new ArrayBuffer(16);
  const salt = new Uint8Array(saltBuf);
  crypto.getRandomValues(salt);
  const derived = await derivePinHashBytes(pin, salt);
  return {
    hash: bytesToBase64(derived),
    salt: bytesToBase64(salt),
  };
}

export async function verifySecondaryPin(
  pin: string,
  storedHash: string,
  storedSalt: string
): Promise<boolean> {
  if (!storedHash || !storedSalt || !PIN_DIGIT_REGEX.test(pin)) return false;
  if (pin.length < PIN_MIN_DIGITS || pin.length > PIN_MAX_DIGITS) return false;
  try {
    const salt = base64ToBytes(storedSalt);
    const expected = base64ToBytes(storedHash);
    const actual = await derivePinHashBytes(pin, salt);
    if (actual.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) {
      diff |= actual[i] ^ expected[i];
    }
    return diff === 0;
  } catch {
    return false;
  }
}

function constantTimeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifySecondaryTotpCode(
  secret: string,
  code: string,
  timestampMs: number = Date.now()
): Promise<boolean> {
  const cleaned = code.trim();
  if (!secret || !TOTP_CODE_REGEX.test(cleaned)) return false;
  const periodMs = SECONDARY_TOTP_PERIOD * 1000;
  try {
    for (const stepOffset of [0, -1, 1]) {
      const candidate = await generateTotpCode(
        secret,
        'SHA-1',
        6,
        30,
        timestampMs + stepOffset * periodMs
      );
      if (constantTimeEqualString(cleaned, candidate)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export async function computeSecondaryUnlockToken(
  uid: string,
  pinHash: string,
  pinSalt: string,
  totpSecret: string,
  totpEnabled: boolean
): Promise<string> {
  const hasPin = Boolean(pinHash && pinSalt);
  const hasTotp = Boolean(totpEnabled && totpSecret);
  if (!hasPin && !hasTotp) return '';
  const payload = `secfactor_unlock_v2|${uid}|${hasPin ? pinHash : ''}|${hasTotp ? totpSecret : ''}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  return bytesToBase64(new Uint8Array(digest));
}

export function getSecondaryUnlockKey(uid: string): string {
  return `secfactor_vault_unlocked_${uid}`;
}

export function isSessionUnlockedForToken(uid: string, token: string): boolean {
  if (!token) return true;
  try {
    return sessionStorage.getItem(getSecondaryUnlockKey(uid)) === token;
  } catch {
    return false;
  }
}

export function markSessionUnlockedForToken(uid: string, token: string): void {
  try {
    sessionStorage.setItem(getSecondaryUnlockKey(uid), token);
  } catch {
    // ignore storage restriction
  }
}

export function clearSessionUnlocked(uid: string): void {
  try {
    sessionStorage.removeItem(getSecondaryUnlockKey(uid));
    sessionStorage.removeItem(`secfactor_pin_unlocked_${uid}`);
  } catch {
    // ignore storage restriction
  }
}
