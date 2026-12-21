import type { Timestamp } from 'firebase/firestore';

export type TotpAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-512';
export type TotpDigits = 6 | 8;
export type TotpPeriod = 30 | 60;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  secondaryPinHash?: string;
  secondaryPinSalt?: string;
  secondaryTotpSecret?: string;
  secondaryTotpEnabled?: boolean;
  autoLockSeconds?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TotpAccount {
  id: string;
  userId: string;
  issuer: string;
  accountName: string;
  secret: string;
  algorithm: TotpAlgorithm;
  digits: TotpDigits;
  period: TotpPeriod;
  category: string;
  notes: string;
  accentColor: string;
  pinned: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TotpAccountInput {
  issuer: string;
  accountName: string;
  secret: string;
  algorithm: TotpAlgorithm;
  digits: TotpDigits;
  period: TotpPeriod;
  category: string;
  notes: string;
  accentColor: string;
  pinned: boolean;
}

export interface DecryptedBackupAccount {
  issuer: string;
  accountName: string;
  secret: string;
  algorithm?: TotpAlgorithm;
  digits?: TotpDigits;
  period?: TotpPeriod;
  category?: string;
  notes?: string;
  accentColor?: string;
  pinned?: boolean;
}

export interface PasswordEntry {
  id: string;
  userId: string;
  title: string;
  username: string;
  password: string;
  website: string;
  category: string;
  notes: string;
  accentColor: string;
  pinned: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PasswordEntryInput {
  title: string;
  username: string;
  password: string;
  website: string;
  category: string;
  notes: string;
  accentColor: string;
  pinned: boolean;
}

export type SessionStatus = 'active' | 'flagged' | 'revoked';

export interface UserSession {
  id: string;
  userId: string;
  sessionId: string;
  userAgent: string;
  timezone: string;
  language: string;
  bindingHash: string;
  deviceLabel: string;
  status: SessionStatus;
  flagReason: string;
  createdAt: Timestamp | null;
  lastSeenAt: Timestamp | null;
  updatedAt: Timestamp | null;
}
