'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  QrCode,
  ShieldAlert,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface GatePassItem {
  id: string;
  visitorName: string;
  visitorPhone: string | null;
  visitorType: string;
  pinCode: string;
  qrToken: string;
  frequency: string;
  leaveAtGate: boolean;
  status: string;
  validUntil: string;
}

interface VisitorLogItem {
  id: string;
  visitorName: string;
  visitorType: string;
  vehicleNumber: string | null;
  status: string;
  checkInAt: string;
  flat: { flatNumber: string };
}

export default function GatePage() {
  const { token, activeFlatId, activeMapping } = useAuth();
  const societyId = activeMapping?.flat.societyId;

  const [passes, setPasses] = useState<GatePassItem[]>([]);
  const [visitors, setVisitors] = useState<VisitorLogItem[]>([]);
  const [form, setForm] = useState({
    visitorName: '',
    visitorPhone: '',
    visitorType: 'GUEST',
    frequency: 'ONCE',
    leaveAtGate: false,
  });
  const [notice, setNotice] = useState<string | null>(null);

  const loadGateData = useCallback(async () => {
    if (!token || !activeFlatId) return;
    const [p, v] = await Promise.all([
      apiFetch<{ passes: GatePassItem[] }>(
        `/api/gate/passes?flatId=${activeFlatId}`,
        { token },
      ),
      apiFetch<{ visitors: VisitorLogItem[] }>(
        `/api/gate/visitors?flatId=${activeFlatId}`,
        { token },
      ),
    ]);
    setPasses(p.passes);
    setVisitors(v.visitors);
  }, [token, activeFlatId]);

  useEffect(() => {
    loadGateData().catch(() => {});
    if (!token || !activeFlatId) return;
    const timer = setInterval(() => {
      loadGateData().catch(() => {});
    }, 4000);
    return () => clearInterval(timer);
  }, [loadGateData, token, activeFlatId]);

  const handleCreatePass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeFlatId) return;
    const res = await apiFetch<{ pass: GatePassItem }>('/api/gate/passes', {
      method: 'POST',
      token,
      body: JSON.stringify({ flatId: activeFlatId, ...form }),
    });
    setForm({
      visitorName: '',
      visitorPhone: '',
      visitorType: 'GUEST',
      frequency: 'ONCE',
      leaveAtGate: false,
    });
    setNotice(`Gate Pass created! PIN: ${res.pass.pinCode}`);
    await loadGateData();
  };

  const handleDecision = async (
    logId: string,
    decision: 'APPROVED' | 'DENIED' | 'LEAVE_AT_GATE',
  ) => {
    if (!token) return;
    await apiFetch(`/api/gate/visitors/${logId}/decision`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ decision }),
    });
    await loadGateData();
  };

  const handleTriggerSos = async (
    alertType: 'MEDICAL' | 'FIRE' | 'SECURITY',
  ) => {
    if (!token || !societyId) return;
    await apiFetch('/api/gate/sos', {
      method: 'POST',
      token,
      body: JSON.stringify({
        societyId,
        flatId: activeFlatId || undefined,
        alertType,
        message: `Emergency ${alertType} alert from ${activeMapping?.flat.flatNumber || 'Resident'}`,
      }),
    });
    setNotice(`SOS ${alertType} Alert sent to Main Gate Security!`);
  };

  const pendingApprovals = visitors.filter(
    (v) => v.status === 'PENDING_APPROVAL',
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Gate Security &amp; Visitors
          </h1>
          <p className="text-sm text-slate-500">
            Pre-approve guests, manage Gate Passes &amp; respond to gate alerts
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => handleTriggerSos('MEDICAL')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            <ShieldAlert className="h-4 w-4" /> SOS Medical
          </button>
          <button
            type="button"
            onClick={() => handleTriggerSos('SECURITY')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
          >
            <ShieldAlert className="h-4 w-4" /> SOS Security
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          {notice}
        </div>
      )}

      {/* Pending Walk-in Approvals */}
      {pendingApprovals.length > 0 && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
          <h2 className="text-base font-bold text-amber-900">
            Visitor Waiting at Gate
          </h2>
          <div className="mt-3 space-y-3">
            {pendingApprovals.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {v.visitorName}{' '}
                    <span className="ml-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold">
                      {v.visitorType}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    For Flat {v.flat.flatNumber}
                    {v.vehicleNumber ? ` • Vehicle ${v.vehicleNumber}` : ''}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleDecision(v.id, 'APPROVED')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision(v.id, 'LEAVE_AT_GATE')}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Leave at Gate
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision(v.id, 'DENIED')}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Deny
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pre-Approve Form + Gate Passes */}
      <div className="grid gap-5 md:grid-cols-2">
        <form
          onSubmit={handleCreatePass}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <UserPlus className="h-4 w-4 text-emerald-600" /> Pre-Approve
            Visitor
          </h2>
          <input
            type="text"
            placeholder="Visitor / Delivery Name"
            value={form.visitorName}
            onChange={(e) => setForm({ ...form, visitorName: e.target.value })}
            required
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="tel"
              placeholder="Phone (optional)"
              value={form.visitorPhone}
              onChange={(e) =>
                setForm({ ...form, visitorPhone: e.target.value })
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={form.visitorType}
              onChange={(e) =>
                setForm({ ...form, visitorType: e.target.value })
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="GUEST">Guest</option>
              <option value="DELIVERY">Delivery</option>
              <option value="CAB">Cab / Auto</option>
              <option value="SERVICE">Service Visit</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={form.leaveAtGate}
              onChange={(e) =>
                setForm({ ...form, leaveAtGate: e.target.checked })
              }
            />
            Leave parcel at gate
          </label>
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Generate 6-Digit Pass &amp; QR
          </button>
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <QrCode className="h-4 w-4 text-emerald-600" /> Active Gate Passes
          </h2>
          <div className="mt-3 space-y-2.5">
            {passes.slice(0, 6).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {p.visitorName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {p.visitorType} • {p.status}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-base font-bold tracking-wider text-emerald-700">
                    {p.pinCode}
                  </div>
                  <div className="text-[10px] text-slate-400">{p.qrToken}</div>
                </div>
              </div>
            ))}
            {passes.length === 0 && (
              <p className="text-sm text-slate-500">No gate passes yet.</p>
            )}
          </div>
        </section>
      </div>

      {/* Visitor History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Clock className="h-4 w-4 text-slate-600" /> Recent Gate Activity
        </h2>
        <div className="mt-3 divide-y divide-slate-100">
          {visitors.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between py-2.5 text-sm"
            >
              <div>
                <span className="font-semibold text-slate-900">
                  {v.visitorName}
                </span>{' '}
                <span className="text-xs text-slate-500">
                  ({v.visitorType})
                </span>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                {v.status}
              </span>
            </div>
          ))}
          {visitors.length === 0 && (
            <p className="py-4 text-sm text-slate-500">
              No visitor entries logged yet.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
