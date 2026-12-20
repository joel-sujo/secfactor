const PIN_ITERATIONS = 120000;
const PIN_MIN_DIGITS = 6;
const PIN_MAX_DIGITS = 100;
const PIN_DIGIT_REGEX = /^\d+$/;

export const SECONDARY_PIN_MIN = PIN_MIN_DIGITS;
export const SECONDARY_PIN_MAX = PIN_MAX_DIGITS;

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

export function getSecondaryUnlockKey(uid: string): string {
  return `secfactor_pin_unlocked_${uid}`;
}

export function isSessionUnlockedForPin(uid: string, storedHash: string): boolean {
  if (!storedHash) return true;
  try {
    return sessionStorage.getItem(getSecondaryUnlockKey(uid)) === storedHash;
  } catch {
    return false;
  }
}

export function markSessionUnlockedForPin(uid: string, storedHash: string): void {
  try {
    sessionStorage.setItem(getSecondaryUnlockKey(uid), storedHash);
  } catch {
    // ignore storage restriction
  }
}

export function clearSessionUnlocked(uid: string): void {
  try {
    sessionStorage.removeItem(getSecondaryUnlockKey(uid));
  } catch {
    // ignore storage restriction
  }
}
