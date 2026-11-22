'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Phone, ChevronDown, Search, ArrowRight, Loader2, Check } from 'lucide-react';
import { COUNTRIES, DEFAULT_COUNTRY } from '@/lib/countries';
import { Country } from '@/lib/types';
import { useToast } from './Toast';

interface PhoneAuthProps {
  onOtpSent: (phone: string, retryAfter: number, devOtp?: string) => void;
}

export default function PhoneAuth({ onOtpSent }: PhoneAuthProps) {
  const [selectedCountry, setSelectedCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isDropdownOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    } else {
      setSearchQuery('');
    }
  }, [isDropdownOpen]);

  const filteredCountries = COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.dialCode.includes(searchQuery) ||
      c.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Keep numbers and spaces
    const val = e.target.value.replace(/[^\d\s]/g, '');
    setPhoneNumber(val);
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawDigits = phoneNumber.replace(/\s+/g, '');

    if (!rawDigits || rawDigits.length < 6) {
      toast({
        type: 'error',
        title: 'Invalid Phone Number',
        message: 'Please enter a valid mobile number with at least 6 digits.',
      });
      return;
    }

    const fullPhoneNumber = `${selectedCountry.dialCode}${rawDigits}`;
    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'phone',
          identifier: fullPhoneNumber,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        toast({
          type: 'error',
          title: 'Failed to Send OTP',
          message: data.message || 'Unable to send OTP. Please try again.',
        });
        setIsLoading(false);
        return;
      }

      toast({
        type: 'success',
        title: 'OTP Sent Successfully',
        message: `6-digit verification code sent to ${fullPhoneNumber}`,
      });

      onOtpSent(fullPhoneNumber, data.retryAfter || 30, data.devOtp);
    } catch {
      toast({
        type: 'error',
        title: 'Network Error',
        message: 'Could not connect to the server. Please check your network.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSendOtp} className="space-y-4">
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
          Mobile Phone Number
        </label>
        <div className="relative flex items-center rounded-xl bg-slate-900/80 border border-slate-700/80 hover:border-slate-600 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all shadow-inner">
          {/* Country Selector Button */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center gap-1.5 px-3.5 py-3.5 text-slate-200 border-r border-slate-700/70 hover:bg-slate-800/60 rounded-l-xl transition-colors select-none text-sm font-medium"
              aria-haspopup="listbox"
              aria-expanded={isDropdownOpen}
              aria-label="Select Country Code"
            >
              <span className="text-xl leading-none">{selectedCountry.flag}</span>
              <span className="text-slate-300 font-semibold">{selectedCountry.dialCode}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-0.5" />
            </button>

            {/* Country Selector Dropdown */}
            {isDropdownOpen && (
              <div className="absolute left-0 top-full mt-2 w-72 bg-slate-900/95 border border-slate-700/90 rounded-xl shadow-2xl backdrop-blur-xl z-50 overflow-hidden py-1 animate-fadeIn">
                <div className="p-2 border-b border-slate-800">
                  <div className="relative flex items-center">
                    <Search className="w-4 h-4 text-slate-400 absolute left-2.5" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      placeholder="Search country or code..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-slate-800/80 text-xs text-white pl-8 pr-3 py-1.5 rounded-lg border border-slate-700 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700">
                  {filteredCountries.length === 0 ? (
                    <div className="p-3 text-xs text-slate-400 text-center">No countries found</div>
                  ) : (
                    filteredCountries.map((c) => (
                      <button
                        key={`${c.code}-${c.dialCode}`}
                        type="button"
                        onClick={() => {
                          setSelectedCountry(c);
                          setIsDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs text-left transition-colors ${
                          selectedCountry.code === c.code && selectedCountry.dialCode === c.dialCode
                            ? 'bg-indigo-600/30 text-indigo-300 font-semibold'
                            : 'text-slate-200 hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-base">{c.flag}</span>
                          <span className="truncate max-w-[130px]">{c.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-400 font-mono">
                          <span>{c.dialCode}</span>
                          {selectedCountry.code === c.code && selectedCountry.dialCode === c.dialCode && (
                            <Check className="w-3.5 h-3.5 text-indigo-400" />
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Phone Input */}
          <input
            type="tel"
            inputMode="tel"
            placeholder={selectedCountry.format || '98765 43210'}
            value={phoneNumber}
            onChange={handlePhoneChange}
            disabled={isLoading}
            className="flex-1 bg-transparent px-3.5 py-3.5 text-sm sm:text-base text-white placeholder-slate-500 outline-none font-medium tracking-wide"
            autoComplete="tel"
          />

          <div className="pr-3 text-slate-500">
            <Phone className="w-4 h-4" />
          </div>
        </div>
        <p className="mt-1.5 text-[11px] text-slate-400 flex items-center justify-between">
          <span>Standard SMS carrier rates may apply.</span>
          <span className="text-indigo-400 font-medium">Default: India (+91)</span>
        </p>
      </div>

      <button
        type="submit"
        disabled={isLoading || !phoneNumber.trim()}
        className="group relative w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-indigo-500 via-indigo-600 to-indigo-700 text-white font-semibold text-sm shadow-lg shadow-indigo-600/30 hover:shadow-indigo-600/50 hover:from-indigo-400 hover:to-indigo-600 transition-all duration-200 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none disabled:shadow-none"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-white" />
            <span>Sending 6-Digit OTP...</span>
          </>
        ) : (
          <>
            <span>Send OTP</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </>
        )}
      </button>
    </form>
  );
}
