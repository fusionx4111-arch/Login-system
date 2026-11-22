export type AuthMethod = 'phone' | 'email' | 'google';

export interface User {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  avatar?: string;
  authMethod: AuthMethod;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  createdAt: string;
  lastLoginAt: string;
}

export interface StoredOtp {
  id: string;
  identifier: string; // E.164 phone or lowercase email
  type: 'phone' | 'email';
  hashedOtp: string;
  salt: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: number; // timestamp ms
  createdAt: number;
  lastSentAt: number;
}

export interface RateLimitEntry {
  identifier: string;
  count: number;
  resetAt: number;
}

export interface Country {
  name: string;
  code: string; // ISO 2-letter
  dialCode: string; // e.g. +91
  flag: string; // emoji flag
  format?: string;
}

export interface SendOtpRequest {
  type: 'phone' | 'email';
  identifier: string;
}

export interface VerifyOtpRequest {
  type: 'phone' | 'email';
  identifier: string;
  otp: string;
  name?: string;
}

export interface GoogleAuthRequest {
  credential?: string; // ID token from Google Identity Services
  demoUser?: {
    name: string;
    email: string;
    picture: string;
  };
}

export interface AuthResponse {
  success: boolean;
  message: string;
  user?: User;
  token?: string;
  expiresIn?: number;
  retryAfter?: number;
  devOtp?: string; // only in dev mode if enabled
}
