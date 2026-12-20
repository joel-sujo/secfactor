import type {
  DecryptedBackupAccount,
  TotpAlgorithm,
  TotpDigits,
  TotpPeriod,
} from '../types';
import { normalizeSecret, VALID_ALGORITHMS, VALID_DIGITS, VALID_PERIODS } from './validation';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32ToBytes(input: string): Uint8Array {
  const cleaned = normalizeSecret(input).replace(/=+$/, '');
  if (!cleaned) {
    throw new Error('Empty Base32 secret');
  }

  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) {
      throw new Error(`Invalid Base32 character: ${cleaned[i]}`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return new Uint8Array(output);
}

export function generateRandomBase32Secret(length = 32): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += BASE32_ALPHABET[bytes[i] % BASE32_ALPHABET.length];
  }
  return result;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Generates an RFC 6238 TOTP code using the browser's Web Crypto API.
 */
export async function generateTotpCode(
  secret: string,
  algorithm: TotpAlgorithm = 'SHA-1',
  digits: TotpDigits = 6,
  period: TotpPeriod = 30,
  timestampMs: number = Date.now()
): Promise<string> {
  const keyBytes = base32ToBytes(secret);
  const counter = Math.floor(timestampMs / 1000 / period);

  // 8-byte big-endian counter buffer
  const counterBuffer = new ArrayBuffer(8);
  const counterView = new DataView(counterBuffer);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterView.setUint32(0, high, false);
  counterView.setUint32(4, low, false);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(keyBytes),
    { name: 'HMAC', hash: { name: algorithm } },
    false,
    ['sign']
  );

  const hmacBuffer = await crypto.subtle.sign('HMAC', cryptoKey, counterBuffer);
  const hmac = new Uint8Array(hmacBuffer);

  // Dynamic truncation (RFC 4226 section 5.4)
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const modulo = digits === 8 ? 100000000 : 1000000;
  const code = (binary % modulo).toString().padStart(digits, '0');
  return code;
}

export function formatTotpCode(code: string): string {
  if (code.length === 6) {
    return `${code.slice(0, 3)} ${code.slice(3)}`;
  }
  if (code.length === 8) {
    return `${code.slice(0, 4)} ${code.slice(4)}`;
  }
  return code;
}

export function formatSecretGrouped(secret: string): string {
  const clean = normalizeSecret(secret);
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

export function getPeriodProgress(period: TotpPeriod, timestampMs: number = Date.now()) {
  const totalSeconds = timestampMs / 1000;
  const elapsed = totalSeconds % period;
  const remaining = Math.max(0, period - elapsed);
  const remainingInt = Math.ceil(remaining);
  const fractionRemaining = Math.max(0, Math.min(1, remaining / period));
  const stepIndex = Math.floor(totalSeconds / period);
  return { remaining, remainingInt, fractionRemaining, stepIndex };
}

export function buildOtpAuthUri(params: {
  issuer: string;
  accountName: string;
  secret: string;
  algorithm: TotpAlgorithm;
  digits: TotpDigits;
  period: TotpPeriod;
}): string {
  const issuer = params.issuer.trim();
  const account = params.accountName.trim();
  const label = issuer ? `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}` : encodeURIComponent(account);
  const algoParam = params.algorithm.replace('-', '');
  const query = new URLSearchParams({
    secret: normalizeSecret(params.secret),
    issuer: issuer || account,
    algorithm: algoParam,
    digits: String(params.digits),
    period: String(params.period),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

export interface ParsedOtpAuth {
  issuer: string;
  accountName: string;
  secret: string;
  algorithm: TotpAlgorithm;
  digits: TotpDigits;
  period: TotpPeriod;
}

export function parseOtpAuthUri(uri: string): ParsedOtpAuth {
  const trimmed = uri.trim();
  if (!trimmed.toLowerCase().startsWith('otpauth://totp/')) {
    throw new Error('URI must start with otpauth://totp/');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid otpauth URI format.');
  }

  const secretParam = parsed.searchParams.get('secret') ?? '';
  const secret = normalizeSecret(secretParam);
  if (secret.length < 8) {
    throw new Error('Missing or invalid Base32 secret in URI.');
  }

  const rawLabel = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  let labelIssuer = '';
  let accountName = rawLabel;
  if (rawLabel.includes(':')) {
    const colonIdx = rawLabel.indexOf(':');
    labelIssuer = rawLabel.slice(0, colonIdx).trim();
    accountName = rawLabel.slice(colonIdx + 1).trim();
  }

  const issuer = (parsed.searchParams.get('issuer')?.trim() || labelIssuer || 'Unknown Service').slice(0, 80);
  const finalAccountName = (accountName || issuer).slice(0, 120);

  const rawAlgo = (parsed.searchParams.get('algorithm') || 'SHA1').toUpperCase().replace(/[^A-Z0-9]/g, '');
  let algorithm: TotpAlgorithm = 'SHA-1';
  if (rawAlgo === 'SHA256') algorithm = 'SHA-256';
  else if (rawAlgo === 'SHA512') algorithm = 'SHA-512';
  else if (rawAlgo === 'SHA1') algorithm = 'SHA-1';
  if (!VALID_ALGORITHMS.includes(algorithm)) algorithm = 'SHA-1';

  const digitsNum = Number(parsed.searchParams.get('digits') || 6);
  const digits: TotpDigits = VALID_DIGITS.includes(digitsNum as TotpDigits)
    ? (digitsNum as TotpDigits)
    : 6;

  const periodNum = Number(parsed.searchParams.get('period') || 30);
  const period: TotpPeriod = VALID_PERIODS.includes(periodNum as TotpPeriod)
    ? (periodNum as TotpPeriod)
    : 30;

  return {
    issuer,
    accountName: finalAccountName,
    secret,
    algorithm,
    digits,
    period,
  };
}

// --- Encrypted Vault Backups (AES-256-GCM + PBKDF2-SHA256) ---

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(enc.encode(passphrase)),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations: 150000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedBackupPayload {
  app: 'secfactor';
  version: 1;
  encrypted: true;
  kdf: 'PBKDF2-SHA256';
  iterations: 150000;
  cipher: 'AES-256-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
  exportedAt: string;
  count: number;
}

export interface PlainBackupPayload {
  app: 'secfactor';
  version: 1;
  encrypted: false;
  exportedAt: string;
  accounts: DecryptedBackupAccount[];
}

export async function encryptBackup(
  accounts: DecryptedBackupAccount[],
  passphrase: string
): Promise<EncryptedBackupPayload> {
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify({ accounts }));
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(plaintext)
  );

  return {
    app: 'secfactor',
    version: 1,
    encrypted: true,
    kdf: 'PBKDF2-SHA256',
    iterations: 150000,
    cipher: 'AES-256-GCM',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    exportedAt: new Date().toISOString(),
    count: accounts.length,
  };
}

export async function decryptBackup(
  payload: EncryptedBackupPayload,
  passphrase: string
): Promise<DecryptedBackupAccount[]> {
  const salt = base64ToBytes(payload.salt);
  const iv = base64ToBytes(payload.iv);
  const ciphertext = base64ToBytes(payload.ciphertext);

  const key = await deriveAesKey(passphrase, salt);
  let decryptedBuffer: ArrayBuffer;
  try {
    decryptedBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext)
    );
  } catch {
    throw new Error('Incorrect passphrase or corrupted backup file.');
  }

  const parsed = JSON.parse(new TextDecoder().decode(decryptedBuffer)) as {
    accounts?: DecryptedBackupAccount[];
  };
  if (!Array.isArray(parsed.accounts)) {
    throw new Error('Backup payload does not contain an accounts list.');
  }
  return parsed.accounts;
}
