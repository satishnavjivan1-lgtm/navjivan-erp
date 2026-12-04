'use client';

import React, { useState } from 'react';
import { Building2, KeyRound, Phone, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

export function LoginGate() {
  const { requestOtp, loginWithOtp } = useAuth();
  const [phone, setPhone] = useState('9825000202');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleRequestOtp = async (targetPhone = phone) => {
    setError(null);
    setBusy(true);
    try {
      const devOtp = await requestOtp(targetPhone);
      setPhone(targetPhone);
      setOtpSent(true);
      setDevOtpHint(devOtp);
      if (devOtp) setOtp(devOtp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await loginWithOtp(phone, otp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (demoPhone: string) => {
    setError(null);
    setBusy(true);
    try {
      const devOtp = await requestOtp(demoPhone);
      await loginWithOtp(demoPhone, devOtp || '123456');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quick login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-slate-100 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Navjivan ERP</h1>
            <p className="text-xs text-slate-500">
              Society Portal, Gate Security &amp; Accounting
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleVerify} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Mobile Number
            </label>
            <div className="relative mt-1">
              <Phone className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9825000202"
                className="w-full rounded-xl border border-slate-300 py-2.5 pr-3 pl-9 text-sm focus:border-emerald-500 focus:outline-none"
                required
              />
            </div>
          </div>

          {!otpSent ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleRequestOtp(phone)}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {busy ? 'Sending OTP...' : 'Send OTP'}
            </button>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Enter 6-digit OTP
                </label>
                <div className="relative mt-1">
                  <KeyRound className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="123456"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pr-3 pl-9 text-sm tracking-widest focus:border-emerald-500 focus:outline-none"
                    required
                  />
                </div>
                {devOtpHint && (
                  <p className="mt-1 text-xs text-emerald-700">
                    Dev Mode OTP: <span className="font-mono font-bold">{devOtpHint}</span>
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
              >
                {busy ? 'Verifying...' : 'Verify & Login'}
              </button>
            </>
          )}
        </form>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5" /> Quick Demo Login
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => quickLogin('9825000202')}
              className="rounded-lg border border-slate-200 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Resident 1 (A-101)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => quickLogin('9825000203')}
              className="rounded-lg border border-slate-200 px-2 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Resident 2 (C-101)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => quickLogin('9825000001')}
              className="rounded-lg border border-emerald-200 bg-emerald-50/50 px-2 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
            >
              Chairman Admin
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => quickLogin('9825000999')}
              className="rounded-lg border border-amber-200 bg-amber-50/50 px-2 py-2 text-xs font-medium text-amber-800 hover:bg-amber-50"
            >
              Gate Guard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
