'use client';

import React, { useRef, useEffect, KeyboardEvent, ClipboardEvent } from 'react';

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (otp: string) => void;
  length?: number;
  disabled?: boolean;
  hasError?: boolean;
}

export default function OtpInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  hasError = false,
}: OtpInputProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Array of single digit chars
  const digits = Array.from({ length }, (_, i) => value[i] || '');

  // Auto-focus first empty input on mount
  useEffect(() => {
    const firstEmptyIndex = digits.findIndex((d) => !d);
    const targetIdx = firstEmptyIndex === -1 ? 0 : firstEmptyIndex;
    inputRefs.current[targetIdx]?.focus();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>, index: number) => {
    const val = e.target.value.replace(/\D/g, ''); // keep only numbers
    if (!val) return;

    // In case user typed or browser auto-filled multiple characters into this single input
    if (val.length > 1) {
      handlePastedCode(val);
      return;
    }

    const newDigits = [...digits];
    newDigits[index] = val[0];
    const newOtp = newDigits.join('').slice(0, length);
    onChange(newOtp);

    // Auto-advance to next input if available
    if (index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newOtp.length === length && onComplete) {
      onComplete(newOtp);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const newDigits = [...digits];

      if (digits[index]) {
        // If current box has a value, clear it
        newDigits[index] = '';
        onChange(newDigits.join(''));
      } else if (index > 0) {
        // If current is empty, clear previous and move focus back
        newDigits[index - 1] = '';
        onChange(newDigits.join(''));
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text/plain').replace(/\D/g, '');
    if (pasted) {
      handlePastedCode(pasted);
    }
  };

  const handlePastedCode = (code: string) => {
    const sanitized = code.slice(0, length);
    onChange(sanitized);

    // Focus last filled or next empty
    const nextIdx = Math.min(sanitized.length, length - 1);
    inputRefs.current[nextIdx]?.focus();

    if (sanitized.length === length && onComplete) {
      onComplete(sanitized);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 sm:gap-3 w-full max-w-md mx-auto">
      {digits.map((digit, index) => {
        const isFilled = Boolean(digit);
        return (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            pattern="[0-9]*"
            maxLength={1}
            value={digit}
            disabled={disabled}
            onChange={(e) => handleChange(e, index)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            onPaste={handlePaste}
            aria-label={`Digit ${index + 1} of ${length}`}
            className={`w-11 h-13 sm:w-13 sm:h-16 text-center text-xl sm:text-2xl font-bold rounded-xl transition-all duration-200 outline-none select-none ${
              hasError
                ? 'border-2 border-rose-500 bg-rose-500/10 text-rose-200 shadow-sm shadow-rose-500/20'
                : isFilled
                ? 'border-2 border-indigo-500 bg-indigo-500/10 text-white shadow-md shadow-indigo-500/20'
                : 'border border-slate-700/80 bg-slate-900/60 text-slate-100 hover:border-slate-500 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/20'
            } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
          />
        );
      })}
    </div>
  );
}
