'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Camera,
  CheckCircle2,
  KeyRound,
  LogOut,
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface FlatItem {
  id: string;
  flatNumber: string;
  wing: { name: string };
  residents: Array<{
    residentType: string;
    user: { id: string; name: string; phone: string };
  }>;
}

interface VisitorItem {
  id: string;
  visitorName: string;
  visitorType: string;
  vehicleNumber: string | null;
  photoUrl?: string | null;
  status: string;
  flat: { flatNumber: string };
}

interface DailyHelpItem {
  id: string;
  name: string;
  category: string;
  isInside: boolean;
}

interface SosItem {
  id: string;
  alertType: string;
  message: string | null;
  status: string;
  flat: { flatNumber: string } | null;
  triggeredBy: { name: string; phone: string };
}

export default function GuardConsolePage() {
  const { token, user, societyId } = useAuth();

  const [pinInput, setPinInput] = useState('');
  const [flats, setFlats] = useState<FlatItem[]>([]);
  const [selectedWing, setSelectedWing] = useState<string>('ALL');
  const [flatSearch, setFlatSearch] = useState('');
  const [visitors, setVisitors] = useState<VisitorItem[]>([]);
  const [dailyHelp, setDailyHelp] = useState<DailyHelpItem[]>([]);
  const [alerts, setAlerts] = useState<SosItem[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittingWalkIn, setSubmittingWalkIn] = useState(false);
  const [submittingPin, setSubmittingPin] = useState(false);
  const [walkIn, setWalkIn] = useState({
    flatId: '',
    visitorName: '',
    visitorPhone: '',
    visitorType: 'DELIVERY',
    vehicleNumber: '',
    photoUrl: '',
  });

  const canAccessGuard =
    user?.role === 'SECURITY_GUARD' ||
    user?.role === 'COMMITTEE_ADMIN' ||
    user?.role === 'SUPER_ADMIN';

  const loadGuardData = useCallback(async () => {
    if (!token || !societyId || !canAccessGuard) return;
    const [dir, vis, dh, sos] = await Promise.all([
      apiFetch<{ flats: FlatItem[] }>(
        `/api/societies/${societyId}/directory`,
        { token },
      ),
      apiFetch<{ visitors: VisitorItem[] }>(
        `/api/gate/visitors?societyId=${societyId}`,
        { token },
      ),
      apiFetch<{ dailyHelp: DailyHelpItem[] }>(
        `/api/daily-help?societyId=${societyId}`,
        { token },
      ),
      apiFetch<{ alerts: SosItem[] }>(`/api/gate/sos?societyId=${societyId}`, {
        token,
      }),
    ]);
    setFlats(dir.flats);
    setVisitors(vis.visitors);
    setDailyHelp(dh.dailyHelp);
    setAlerts(sos.alerts.filter((a) => a.status === 'ACTIVE'));
    if (dir.flats[0] && !walkIn.flatId) {
      setWalkIn((prev) => ({ ...prev, flatId: dir.flats[0].id }));
    }
  }, [token, societyId, canAccessGuard, walkIn.flatId]);

  useEffect(() => {
    loadGuardData().catch(() => {});
    if (!token || !societyId || !canAccessGuard) return;
    const timer = setInterval(() => {
      loadGuardData().catch(() => {});
    }, 3500);
    return () => clearInterval(timer);
  }, [loadGuardData, token, societyId, canAccessGuard]);

  const wingNames = useMemo(() => {
    const names = Array.from(new Set(flats.map((f) => f.wing?.name).filter(Boolean)));
    return names.sort((a, b) => a.localeCompare(b));
  }, [flats]);

  const filteredFlats = useMemo(() => {
    const q = flatSearch.trim().toLowerCase();
    return flats.filter((f) => {
      const wingMatch =
        selectedWing === 'ALL' || f.wing?.name === selectedWing;
      const searchMatch =
        !q ||
        f.flatNumber.toLowerCase().includes(q) ||
        f.residents.some((r) => r.user.name.toLowerCase().includes(q));
      return wingMatch && searchMatch;
    });
  }, [flats, selectedWing, flatSearch]);

  useEffect(() => {
    if (
      filteredFlats.length > 0 &&
      !filteredFlats.some((f) => f.id === walkIn.flatId)
    ) {
      setWalkIn((prev) => ({ ...prev, flatId: filteredFlats[0].id }));
    }
  }, [filteredFlats, walkIn.flatId]);

  const selectedFlat = useMemo(
    () => flats.find((f) => f.id === walkIn.flatId) ?? null,
    [flats, walkIn.flatId],
  );

  if (!canAccessGuard) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Guard Console is for Security Guards or Committee Admins. Use Quick
        Demo Login &rarr; Gate Guard (`9825000999`) to test.
      </div>
    );
  }

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId || submittingPin) return;
    setSubmittingPin(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        visitorLog: { visitorName: string; flat: { flatNumber: string } };
      }>('/api/gate/guard/verify-pass', {
        method: 'POST',
        token,
        body: JSON.stringify({ societyId, pinOrToken: pinInput }),
      });
      setPinInput('');
      setStatusMsg(
        `Verified: ${res.visitorLog.visitorName} for Flat ${res.visitorLog.flat.flatNumber}`,
      );
      await loadGuardData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid pass');
    } finally {
      setSubmittingPin(false);
    }
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 640;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
          setWalkIn((prev) => ({ ...prev, photoUrl: dataUrl }));
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingWalkIn) return;
    if (!token || !societyId || !walkIn.flatId) {
      setErrorMsg('Please select a Block and Flat first');
      return;
    }
    setSubmittingWalkIn(true);
    setErrorMsg(null);
    try {
      await apiFetch('/api/gate/guard/walk-in', {
        method: 'POST',
        token,
        body: JSON.stringify({
          societyId,
          flatId: walkIn.flatId,
          visitorName: walkIn.visitorName,
          visitorPhone: walkIn.visitorPhone || undefined,
          visitorType: walkIn.visitorType,
          vehicleNumber: walkIn.vehicleNumber || undefined,
          photoUrl: walkIn.photoUrl || undefined,
        }),
      });
      const flatLabel = selectedFlat?.flatNumber || '';
      const residentNames = selectedFlat?.residents
        .map((r) => r.user.name)
        .join(', ');
      setWalkIn((prev) => ({
        ...prev,
        visitorName: '',
        visitorPhone: '',
        vehicleNumber: '',
        photoUrl: '',
      }));
      setStatusMsg(
        residentNames
          ? `Ring sent to ${residentNames} (Flat ${flatLabel})!`
          : `Ring sent for Flat ${flatLabel}!`,
      );
      await loadGuardData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to ring flat');
    } finally {
      setSubmittingWalkIn(false);
    }
  };

  const handleCheckout = async (logId: string) => {
    if (!token) return;
    await apiFetch(`/api/gate/visitors/${logId}/checkout`, {
      method: 'PATCH',
      token,
    });
    await loadGuardData();
  };

  const handleToggleDailyHelp = async (id: string) => {
    if (!token) return;
    await apiFetch(`/api/daily-help/${id}/toggle-attendance`, {
      method: 'POST',
      token,
    });
    await loadGuardData();
  };

  const handleResolveSos = async (id: string) => {
    if (!token) return;
    await apiFetch(`/api/gate/sos/${id}/resolve`, {
      method: 'PATCH',
      token,
    });
    await loadGuardData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Navjivan ERP — Gate Guard Console
          </h1>
          <p className="text-sm text-slate-500">
            Verify Passcodes, Log Walk-ins, Daily Help Attendance &amp; SOS
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {statusMsg && (
            <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
              {statusMsg}
            </span>
          )}
          {errorMsg && (
            <span className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700">
              {errorMsg}
            </span>
          )}
        </div>
      </div>

      {/* Active SOS Alerts */}
      {alerts.length > 0 && (
        <section className="space-y-2 rounded-2xl border-2 border-rose-400 bg-rose-50 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-800">
            <ShieldAlert className="h-5 w-5" /> ACTIVE SOS ALERTS
          </div>
          {alerts.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3"
            >
              <div>
                <div className="text-sm font-bold text-rose-700">
                  {a.alertType} — Flat {a.flat?.flatNumber || 'Society'}
                </div>
                <div className="text-xs text-slate-600">
                  {a.triggeredBy.name} ({a.triggeredBy.phone}) • {a.message}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleResolveSos(a.id)}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Mark Resolved
              </button>
            </div>
          ))}
        </section>
      )}

      {/* PIN Verify & Walk-in */}
      <div className="grid gap-5 md:grid-cols-2">
        <form
          onSubmit={handleVerifyPin}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <KeyRound className="h-4 w-4 text-emerald-600" /> Verify 6-Digit
            Passcode / QR
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter 6-digit PIN or QR token"
              required
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-sm"
            />
            <button
              type="submit"
              disabled={submittingPin}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submittingPin ? 'Checking...' : 'Verify'}
            </button>
          </div>
        </form>

        <form
          onSubmit={handleWalkIn}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <UserPlus className="h-4 w-4 text-amber-600" /> Walk-in Visitor
            Entry (Block &rarr; Flat &rarr; Ring)
          </h2>

          {/* Step 1: Block Selector + Quick Flat/Resident Search */}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedWing('ALL')}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  selectedWing === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                All ({flats.length})
              </button>
              {wingNames.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setSelectedWing(w)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    selectedWing === w
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-50 text-emerald-800'
                  }`}
                >
                  Block {w}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={flatSearch}
                onChange={(e) => setFlatSearch(e.target.value)}
                placeholder="Search flat no or resident (e.g. 101, Kirit, Satish)..."
                className="w-full rounded-xl border border-slate-200 py-1.5 pr-3 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={walkIn.flatId}
              onChange={(e) => setWalkIn({ ...walkIn, flatId: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium"
            >
              {filteredFlats.map((f) => {
                const resNames = f.residents.map((r) => r.user.name).join(', ');
                return (
                  <option key={f.id} value={f.id}>
                    {f.flatNumber}
                    {resNames ? ` (${resNames})` : ''}
                  </option>
                );
              })}
            </select>
            <select
              value={walkIn.visitorType}
              onChange={(e) =>
                setWalkIn({ ...walkIn, visitorType: e.target.value })
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="DELIVERY">Delivery</option>
              <option value="GUEST">Guest</option>
              <option value="CAB">Cab</option>
              <option value="SERVICE">Service</option>
            </select>
            <input
              type="text"
              placeholder="Visitor Name"
              value={walkIn.visitorName}
              onChange={(e) =>
                setWalkIn({ ...walkIn, visitorName: e.target.value })
              }
              required
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Vehicle No (optional)"
              value={walkIn.vehicleNumber}
              onChange={(e) =>
                setWalkIn({ ...walkIn, vehicleNumber: e.target.value })
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          {/* Visitor Photo Capture / Upload */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                <Camera className="h-4 w-4 text-slate-600" />
                {walkIn.photoUrl
                  ? 'Retake / Change Visitor Photo'
                  : 'Take / Upload Visitor Photo'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
              </label>
              {walkIn.photoUrl && (
                <button
                  type="button"
                  onClick={() => setWalkIn((prev) => ({ ...prev, photoUrl: '' }))}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <X className="h-3.5 w-3.5" /> Remove
                </button>
              )}
            </div>
            {walkIn.photoUrl && (
              <img
                src={walkIn.photoUrl}
                alt="Visitor preview"
                className="h-32 w-full rounded-xl border border-slate-200 object-cover"
              />
            )}
          </div>

          {/* Selected Flat Resident Ring Target Preview */}
          {selectedFlat && (
            <div
              className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs ${
                selectedFlat.residents.length > 0
                  ? 'bg-emerald-50 text-emerald-900'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-medium">
                <BellRing className="h-3.5 w-3.5" />
                {selectedFlat.residents.length > 0
                  ? `Ring goes to: ${selectedFlat.residents
                      .map((r) => `${r.user.name} (${r.user.phone})`)
                      .join(', ')}`
                  : `Flat ${selectedFlat.flatNumber}: No resident assigned yet`}
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={!walkIn.flatId || submittingWalkIn}
            className="w-full rounded-xl bg-amber-600 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            {submittingWalkIn ? 'Sending Ring...' : 'Ring Resident for Approval'}
          </button>
        </form>
      </div>

      {/* Live Visitors & Daily Help Attendance */}
      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Live Visitors
          </h2>
          <div className="mt-3 divide-y divide-slate-100">
            {visitors.slice(0, 10).map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    {v.visitorName}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      • Flat {v.flat.flatNumber}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">{v.status}</div>
                </div>
                {v.status === 'CHECKED_IN' && (
                  <button
                    type="button"
                    onClick={() => handleCheckout(v.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Out
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <UserCheck className="h-4 w-4 text-emerald-600" /> Daily Help
            Check-In / Out
          </h2>
          <div className="mt-3 divide-y divide-slate-100">
            {dailyHelp.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <div>
                  <div className="font-semibold text-slate-900">{d.name}</div>
                  <div className="text-xs text-slate-500">{d.category}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleDailyHelp(d.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    d.isInside
                      ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  {d.isInside ? 'Check Out' : 'Check In'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
