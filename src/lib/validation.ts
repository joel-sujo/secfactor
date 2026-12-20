import type {
  PasswordEntryInput,
  TotpAccountInput,
  TotpAlgorithm,
  TotpDigits,
  TotpPeriod,
} from '../types';

// Constants synchronized verbatim with firebase-blueprint.json and firestore.rules
export const FIELD_LIMITS = {
  UID_MAX: 128,
  EMAIL_MAX: 254,
  DISPLAY_NAME_MAX: 100,
  PHOTO_URL_MAX: 500,
  ISSUER_MIN: 1,
  ISSUER_MAX: 80,
  ACCOUNT_NAME_MIN: 1,
  ACCOUNT_NAME_MAX: 120,
  SECRET_MIN: 8,
  SECRET_MAX: 256,
  CATEGORY_MIN: 1,
  CATEGORY_MAX: 40,
  NOTES_MAX: 300,
  PW_TITLE_MAX: 80,
  PW_USERNAME_MAX: 120,
  PW_VALUE_MAX: 256,
  PW_WEBSITE_MAX: 300,
  PW_NOTES_MAX: 500,
} as const;

export const REGEX_PATTERNS = {
  ID: /^[a-zA-Z0-9_\-]+$/,
  BASE32_SECRET: /^[A-Z2-7=]+$/,
  HEX_COLOR: /^#[0-9a-fA-F]{6}$/,
} as const;

export const VALID_ALGORITHMS: readonly TotpAlgorithm[] = ['SHA-1', 'SHA-256', 'SHA-512'];
export const VALID_DIGITS: readonly TotpDigits[] = [6, 8];
export const VALID_PERIODS: readonly TotpPeriod[] = [30, 60];

export const DEFAULT_CATEGORIES = [
  'General',
  'Work',
  'Development',
  'Finance',
  'Social',
] as const;

export const ACCENT_COLORS = [
  '#06b6d4', // Cyan (brand shield)
  '#2563eb', // Electric Blue (brand shield)
  '#10b981', // Emerald (brand shield)
  '#6366f1', // Indigo
  '#0ea5e9', // Sky
  '#14b8a6', // Teal
  '#f59e0b', // Amber
  '#ec4899', // Pink
] as const;

export const ISSUER_PRESETS = [
  { issuer: 'GitHub', category: 'Development', accentColor: '#0ea5e9' },
  { issuer: 'Google', category: 'General', accentColor: '#2563eb' },
  { issuer: 'AWS', category: 'Work', accentColor: '#f59e0b' },
  { issuer: 'Cloudflare', category: 'Development', accentColor: '#06b6d4' },
  { issuer: 'Stripe', category: 'Finance', accentColor: '#6366f1' },
  { issuer: 'Discord', category: 'Social', accentColor: '#14b8a6' },
  { issuer: 'Slack', category: 'Work', accentColor: '#10b981' },
  { issuer: 'Microsoft', category: 'Work', accentColor: '#2563eb' },
] as const;

export function normalizeSecret(input: string): string {
  return input.replace(/[\s\-_]/g, '').toUpperCase();
}

export function isValidBase32(secret: string): boolean {
  const normalized = normalizeSecret(secret);
  if (normalized.length < FIELD_LIMITS.SECRET_MIN || normalized.length > FIELD_LIMITS.SECRET_MAX) {
    return false;
  }
  return REGEX_PATTERNS.BASE32_SECRET.test(normalized);
}

export function sanitizeAccountInput(raw: TotpAccountInput): TotpAccountInput {
  const issuer = raw.issuer.trim().slice(0, FIELD_LIMITS.ISSUER_MAX);
  const accountName = raw.accountName.trim().slice(0, FIELD_LIMITS.ACCOUNT_NAME_MAX);
  const secret = normalizeSecret(raw.secret).slice(0, FIELD_LIMITS.SECRET_MAX);
  const algorithm: TotpAlgorithm = VALID_ALGORITHMS.includes(raw.algorithm)
    ? raw.algorithm
    : 'SHA-1';
  const digits: TotpDigits = VALID_DIGITS.includes(raw.digits) ? raw.digits : 6;
  const period: TotpPeriod = VALID_PERIODS.includes(raw.period) ? raw.period : 30;
  const category = (raw.category.trim() || 'General').slice(0, FIELD_LIMITS.CATEGORY_MAX);
  const notes = raw.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX);
  const accentColor = REGEX_PATTERNS.HEX_COLOR.test(raw.accentColor)
    ? raw.accentColor
    : ACCENT_COLORS[0];

  return {
    issuer,
    accountName,
    secret,
    algorithm,
    digits,
    period,
    category,
    notes,
    accentColor,
    pinned: Boolean(raw.pinned),
  };
}

export function validateAccountInput(input: TotpAccountInput): string | null {
  if (input.issuer.length < FIELD_LIMITS.ISSUER_MIN || input.issuer.length > FIELD_LIMITS.ISSUER_MAX) {
    return `Service name must be between ${FIELD_LIMITS.ISSUER_MIN} and ${FIELD_LIMITS.ISSUER_MAX} characters.`;
  }
  if (
    input.accountName.length < FIELD_LIMITS.ACCOUNT_NAME_MIN ||
    input.accountName.length > FIELD_LIMITS.ACCOUNT_NAME_MAX
  ) {
    return `Account name must be between ${FIELD_LIMITS.ACCOUNT_NAME_MIN} and ${FIELD_LIMITS.ACCOUNT_NAME_MAX} characters.`;
  }
  if (!isValidBase32(input.secret)) {
    return 'Secret key must be valid Base32 (letters A–Z and digits 2–7, at least 8 characters).';
  }
  if (!VALID_ALGORITHMS.includes(input.algorithm)) {
    return 'Unsupported HMAC algorithm.';
  }
  if (!VALID_DIGITS.includes(input.digits)) {
    return 'Digits must be 6 or 8.';
  }
  if (!VALID_PERIODS.includes(input.period)) {
    return 'Rotation period must be 30 or 60 seconds.';
  }
  if (
    input.category.length < FIELD_LIMITS.CATEGORY_MIN ||
    input.category.length > FIELD_LIMITS.CATEGORY_MAX
  ) {
    return `Category must be between ${FIELD_LIMITS.CATEGORY_MIN} and ${FIELD_LIMITS.CATEGORY_MAX} characters.`;
  }
  if (input.notes.length > FIELD_LIMITS.NOTES_MAX) {
    return `Notes cannot exceed ${FIELD_LIMITS.NOTES_MAX} characters.`;
  }
  if (!REGEX_PATTERNS.HEX_COLOR.test(input.accentColor)) {
    return 'Accent color must be a valid hex code.';
  }
  return null;
}

export function sanitizeUserField(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function isValidDocumentId(id: string): boolean {
  return id.length >= 1 && id.length <= FIELD_LIMITS.UID_MAX && REGEX_PATTERNS.ID.test(id);
}

export function sanitizePasswordInput(raw: PasswordEntryInput): PasswordEntryInput {
  return {
    title: raw.title.trim().slice(0, FIELD_LIMITS.PW_TITLE_MAX),
    username: raw.username.trim().slice(0, FIELD_LIMITS.PW_USERNAME_MAX),
    password: raw.password.slice(0, FIELD_LIMITS.PW_VALUE_MAX),
    website: raw.website.trim().slice(0, FIELD_LIMITS.PW_WEBSITE_MAX),
    category: (raw.category.trim() || 'General').slice(0, FIELD_LIMITS.CATEGORY_MAX),
    notes: raw.notes.trim().slice(0, FIELD_LIMITS.PW_NOTES_MAX),
    accentColor: REGEX_PATTERNS.HEX_COLOR.test(raw.accentColor)
      ? raw.accentColor
      : ACCENT_COLORS[0],
    pinned: Boolean(raw.pinned),
  };
}

export function validatePasswordInput(input: PasswordEntryInput): string | null {
  if (input.title.length < 1 || input.title.length > FIELD_LIMITS.PW_TITLE_MAX) {
    return `Title must be between 1 and ${FIELD_LIMITS.PW_TITLE_MAX} characters.`;
  }
  if (input.username.length > FIELD_LIMITS.PW_USERNAME_MAX) {
    return `Username cannot exceed ${FIELD_LIMITS.PW_USERNAME_MAX} characters.`;
  }
  if (input.password.length < 1 || input.password.length > FIELD_LIMITS.PW_VALUE_MAX) {
    return `Password must be between 1 and ${FIELD_LIMITS.PW_VALUE_MAX} characters.`;
  }
  if (input.website.length > FIELD_LIMITS.PW_WEBSITE_MAX) {
    return `Website URL cannot exceed ${FIELD_LIMITS.PW_WEBSITE_MAX} characters.`;
  }
  if (input.category.length < 1 || input.category.length > FIELD_LIMITS.CATEGORY_MAX) {
    return `Category must be between 1 and ${FIELD_LIMITS.CATEGORY_MAX} characters.`;
  }
  if (input.notes.length > FIELD_LIMITS.PW_NOTES_MAX) {
    return `Notes cannot exceed ${FIELD_LIMITS.PW_NOTES_MAX} characters.`;
  }
  if (!REGEX_PATTERNS.HEX_COLOR.test(input.accentColor)) {
    return 'Accent color must be a valid hex code.';
  }
  return null;
}

export function getSafeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function generateStrongPassword(
  length = 20,
  opts: { upper?: boolean; lower?: boolean; digits?: boolean; symbols?: boolean } = {}
): string {
  const upper = opts.upper !== false ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : '';
  const lower = opts.lower !== false ? 'abcdefghijkmnopqrstuvwxyz' : '';
  const digits = opts.digits !== false ? '23456789' : '';
  const symbols = opts.symbols !== false ? '!@#$%^&*()-_=+[]{}?' : '';
  const pool = upper + lower + digits + symbols || 'abcdefghijkmnopqrstuvwxyz23456789';
  const clamped = Math.max(8, Math.min(64, Math.floor(length)));
  const buf = new Uint32Array(clamped);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < clamped; i++) {
    out += pool[buf[i] % pool.length];
  }
  return out;
}

export function getPasswordStrength(value: string): { label: string; score: number; tone: string } {
  if (!value) return { label: '', score: 0, tone: 'bg-slate-700' };
  let score = 0;
  if (value.length >= 8) score += 1;
  if (value.length >= 12) score += 1;
  if (value.length >= 16) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^a-zA-Z0-9]/.test(value)) score += 1;
  if (score <= 2) return { label: 'Weak', score: 1, tone: 'bg-red-500' };
  if (score <= 4) return { label: 'Fair', score: 2, tone: 'bg-amber-400' };
  if (score === 5) return { label: 'Strong', score: 3, tone: 'bg-sky-400' };
  return { label: 'Very strong', score: 4, tone: 'bg-emerald-400' };
}
