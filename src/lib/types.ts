export type AuthMethod = 'phone' | 'email' | 'google';
export type AuthMode = 'login' | 'signup';

export interface User {
  id: string;
  name?: string;
  username?: string;
  email?: string;
  phone?: string;
  avatar?: string;
  bio?: string;
  course?: string;
  examTarget?: string;
  profileCompleted: boolean;
  authMethod: AuthMethod;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  createdAt: string;
  lastLoginAt: string;
}

export interface CompleteProfileRequest {
  name: string;
  username: string;
  bio?: string;
  course?: string;
  examTarget?: string;
}

export interface StudentProfileInput {
  displayName: string;
  targetExam: string;
  school: string;
  targetScore: string;
  dailyGoal: number;
  focusSubjects: string;
}

export interface StudentProfile extends StudentProfileInput {
  updatedAt: string;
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
  mode?: AuthMode;
  name?: string;
}

export interface GoogleAuthRequest {
  credential?: string; // ID token from Google Identity Services
  mode?: AuthMode;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  user?: User;
  hasDefaultRedirect?: boolean;
  expiresIn?: number;
  retryAfter?: number;
}
