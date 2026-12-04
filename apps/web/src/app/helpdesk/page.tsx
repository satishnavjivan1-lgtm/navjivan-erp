'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Headphones, Plus } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface TicketItem {
  id: string;
  category: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  resolutionNote: string | null;
  createdAt: string;
  flat: { flatNumber: string };
  createdBy: { name: string };
}

export default function HelpdeskPage() {
  const { token, user, activeFlatId, activeMapping } = useAuth();
  const societyId = activeMapping?.flat.societyId;
  const isAdmin =
    user?.role === 'COMMITTEE_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [form, setForm] = useState({
    category: 'Plumbing',
    title: '',
    description: '',
    priority: 'MEDIUM',
  });

  const loadTickets = useCallback(async () => {
    if (!token || !societyId) return;
    const query = isAdmin
      ? `societyId=${societyId}`
      : `flatId=${activeFlatId || ''}`;
    const res = await apiFetch<{ tickets: TicketItem[] }>(
      `/api/community/tickets?${query}`,
      { token },
    );
    setTickets(res.tickets);
  }, [token, societyId, isAdmin, activeFlatId]);

  useEffect(() => {
    loadTickets().catch(() => {});
  }, [loadTickets]);

  const handleRaise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeFlatId) return;
    await apiFetch('/api/community/tickets', {
      method: 'POST',
      token,
      body: JSON.stringify({ flatId: activeFlatId, ...form }),
    });
    setForm({
      category: 'Plumbing',
      title: '',
      description: '',
      priority: 'MEDIUM',
    });
    await loadTickets();
  };

  const handleStatusChange = async (ticketId: string, status: string) => {
    if (!token) return;
    await apiFetch(`/api/community/tickets/${ticketId}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status }),
    });
    await loadTickets();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <Headphones className="h-6 w-6 text-emerald-600" /> Helpdesk &amp;
          Complaints
        </h1>
        <p className="text-sm text-slate-500">
          Raise society maintenance issues and track resolution status
        </p>
      </div>

      {activeFlatId && (
        <form
          onSubmit={handleRaise}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <Plus className="h-4 w-4 text-emerald-600" /> Raise New Complaint
          </h2>
          <div className="grid gap-2 sm:grid-cols-3">
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="Plumbing">Plumbing</option>
              <option value="Electrical">Electrical</option>
              <option value="Lift">Lift / Elevator</option>
              <option value="Housekeeping">Housekeeping</option>
              <option value="Security">Security</option>
            </select>
            <input
              type="text"
              placeholder="Short Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="LOW">Low Priority</option>
              <option value="MEDIUM">Medium Priority</option>
              <option value="HIGH">High Priority</option>
              <option value="URGENT">Urgent</option>
            </select>
          </div>
          <textarea
            rows={2}
            placeholder="Describe the issue..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            required
            className="w-full rounded-xl border border-slate-200 p-3 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Submit Ticket
          </button>
        </form>
      )}

      <div className="space-y-3">
        {tickets.map((t) => (
          <div
            key={t.id}
            className="rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {t.title}{' '}
                  <span className="ml-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold">
                    {t.category}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  Flat {t.flat.flatNumber} • {t.priority} •{' '}
                  {new Date(t.createdAt).toLocaleDateString()}
                </div>
              </div>
              {isAdmin ? (
                <select
                  value={t.status}
                  onChange={(e) => handleStatusChange(t.id, e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold"
                >
                  <option value="OPEN">OPEN</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="RESOLVED">RESOLVED</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              ) : (
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                  {t.status}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-slate-700">{t.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
