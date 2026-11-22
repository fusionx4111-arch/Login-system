'use client';

import React from 'react';
import { X, Shield, FileText } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  type: 'terms' | 'privacy';
}

export default function Modal({ isOpen, onClose, title, type }: ModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-800">
          <div className="flex items-center gap-2">
            {type === 'terms' ? (
              <FileText className="w-5 h-5 text-indigo-400" />
            ) : (
              <Shield className="w-5 h-5 text-emerald-400" />
            )}
            <h3 className="text-base font-bold text-white">{title}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
          {type === 'terms' ? (
            <>
              <p>
                Welcome to <strong>AuthPulse</strong>. By accessing our passwordless authentication platform, you agree
                to be bound by these Terms and Conditions.
              </p>
              <h4 className="font-semibold text-white text-sm">1. Account Security & OTP Delivery</h4>
              <p>
                You are responsible for maintaining the confidentiality of any verification codes sent to your phone
                number or email address. You agree never to share 6-digit one-time passcodes with unauthorized parties.
              </p>
              <h4 className="font-semibold text-white text-sm">2. Acceptable Use</h4>
              <p>
                You agree not to attempt brute-force attacks, tamper with rate limiting headers, or abuse OTP dispatch
                gateways. Accounts attempting fraudulent logins will be automatically restricted.
              </p>
              <h4 className="font-semibold text-white text-sm">3. Modifications</h4>
              <p>
                We reserve the right to revise these terms to reflect changes in cryptographic standards and regulatory
                requirements.
              </p>
            </>
          ) : (
            <>
              <p>
                At <strong>AuthPulse</strong>, we are committed to safeguarding your privacy and personal data through
                strict security measures.
              </p>
              <h4 className="font-semibold text-white text-sm">1. Data We Collect</h4>
              <p>
                We only collect the contact information required to authenticate your identity: your phone number, email
                address, and Google profile details (with explicit OAuth consent).
              </p>
              <h4 className="font-semibold text-white text-sm">2. Zero Plaintext OTP Storage</h4>
              <p>
                OTPs are hashed using salted HMAC-SHA256 with an isolated secret pepper. Neither staff nor database
                intruders can decipher your verification codes.
              </p>
              <h4 className="font-semibold text-white text-sm">3. Retention & Expiration</h4>
              <p>
                Active OTP hashes automatically expire and are purged from database records after 5 minutes.
              </p>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/40 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl transition-colors"
          >
            I Understand
          </button>
        </div>
      </div>
    </div>
  );
}
