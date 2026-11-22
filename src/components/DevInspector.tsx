'use client';

import React, { useState, useEffect } from 'react';
import { Terminal, Copy, Check, ChevronUp, ChevronDown, RefreshCw } from 'lucide-react';
import { useToast } from './Toast';

interface DevMessage {
  id: string;
  to: string;
  type: 'email' | 'sms';
  otp: string;
  timestamp: string;
}

export default function DevInspector() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<DevMessage[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const { toast } = useToast();

  const fetchMessages = async () => {
    try {
      const res = await fetch('/api/dev/last-otp');
      const data = await res.json();
      if (data.success && data.messages) {
        setMessages(data.messages);
      }
    } catch {
      // Ignore in dev
    }
  };

  useEffect(() => {
    fetchMessages();
    const interval = setInterval(fetchMessages, 2500);
    return () => clearInterval(interval);
  }, []);

  const handleCopy = (otp: string, id: string) => {
    navigator.clipboard.writeText(otp);
    setCopiedId(id);
    toast({
      type: 'info',
      title: 'Copied to Clipboard',
      message: `OTP ${otp} copied!`,
      duration: 2000,
    });
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="fixed bottom-4 left-4 z-40 max-w-sm w-full">
      <div className="bg-slate-900/95 border border-indigo-500/40 rounded-2xl shadow-2xl backdrop-blur-xl overflow-hidden transition-all duration-300">
        {/* Toggle Bar */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="w-full flex items-center justify-between px-3.5 py-2.5 bg-indigo-950/60 hover:bg-indigo-900/60 text-indigo-200 text-xs font-semibold transition-colors"
        >
          <div className="flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5 text-indigo-400" />
            <span>Dev OTP Inspector</span>
            {messages.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-indigo-300">
            <span>{messages.length} sent</span>
            {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </div>
        </button>

        {/* Expandable list */}
        {isOpen && (
          <div className="p-3 max-h-56 overflow-y-auto space-y-2 border-t border-slate-800 text-xs">
            <div className="flex items-center justify-between text-[11px] text-slate-400 pb-1 border-b border-slate-800/80">
              <span>Live OTP Dispatch Log</span>
              <button
                onClick={fetchMessages}
                className="hover:text-indigo-300 flex items-center gap-1"
                title="Refresh"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
            </div>

            {messages.length === 0 ? (
              <div className="text-center py-4 text-slate-500 text-[11px]">
                No OTPs sent yet. Request an OTP to see it appear here.
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="p-2 rounded-lg bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] font-bold uppercase px-1.5 py-0.2 rounded ${
                          m.type === 'sms'
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/30'
                            : 'bg-indigo-950 text-indigo-400 border border-indigo-500/30'
                        }`}
                      >
                        {m.type}
                      </span>
                      <span className="truncate text-slate-300 font-mono text-[11px]">{m.to}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{m.timestamp}</div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-sm font-bold text-white bg-slate-800 px-2 py-0.5 rounded border border-slate-700 tracking-wider">
                      {m.otp}
                    </span>
                    <button
                      onClick={() => handleCopy(m.otp, m.id)}
                      className="p-1 rounded bg-indigo-600/30 hover:bg-indigo-600 text-indigo-200 hover:text-white transition-colors"
                      title="Copy OTP"
                    >
                      {copiedId === m.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
