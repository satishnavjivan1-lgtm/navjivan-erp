'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Calendar,
  ChevronRight,
  CreditCard,
  FileText,
  Home,
  Megaphone,
  MessageSquare,
  PhoneCall,
  QrCode,
  Receipt,
  ShieldAlert,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { formatINR } from '@navjivan/shared';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

type QuickTab = 'VISITORS' | 'MY_BILLS' | 'SOCIETY' | 'SERVICES';

interface OverviewResponse {
  society: { id: string; name: string; address: string; city: string };
  user: { profileCompletion: number };
  dueSummary: { totalDuePaise: number; dueCount: number };
  recentNotices: Array<{ id: string; content: string; createdAt: string }>;
}

const QUICK_TABS: Array<{ id: QuickTab; label: string }> = [
  { id: 'VISITORS', label: 'Visitors' },
  { id: 'MY_BILLS', label: 'My Bills' },
  { id: 'SOCIETY', label: 'Society' },
  { id: 'SERVICES', label: 'Services' },
];

export default function HomeDashboardPage() {
  const { token, user, activeMapping, activeFlatId, societyId } = useAuth();
  const [activeTab, setActiveTab] = useState<QuickTab>('VISITORS');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);

  useEffect(() => {
    if (!token || !societyId) return;
    apiFetch<OverviewResponse>(
      `/api/societies/${societyId}/overview?flatId=${activeFlatId || ''}`,
      { token },
    )
      .then(setOverview)
      .catch(() => {});
  }, [token, societyId, activeFlatId]);

  const duePaise = overview?.dueSummary.totalDuePaise ?? 0;

  return (
    <div className="space-y-5">
      {/* Society Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 p-6 text-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
              <Building2 className="h-3.5 w-3.5" />
              {activeMapping?.flat.society.name || 'Navjivan Flats'}
            </div>
            <h1 className="mt-3 text-2xl font-bold">
              Welcome to Navjivan ERP
            </h1>
            <p className="mt-1 text-sm text-emerald-50">
              {activeMapping
                ? `Flat ${activeMapping.flat.flatNumber} • ${activeMapping.flat.unitType}`
                : user?.role === 'SECURITY_GUARD'
                  ? 'Main Gate Security Console'
                  : 'Society Resident Portal'}{' '}
              • {overview?.society.city || activeMapping?.flat.society.city || 'Ahmedabad'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 self-start">
            {(user?.role === 'SECURITY_GUARD' ||
              user?.role === 'COMMITTEE_ADMIN' ||
              user?.role === 'SUPER_ADMIN') && (
              <Link
                href="/guard"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-900 shadow-sm transition hover:bg-amber-300"
              >
                <ShieldAlert className="h-4 w-4" /> Guard Console
              </Link>
            )}
            <Link
              href="/society"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-50"
            >
              My Society <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* 4 Quick Switch Tabs */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-4 gap-2 border-b border-slate-100 pb-3">
          {QUICK_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl px-2 py-2.5 text-center text-xs font-semibold transition sm:text-sm ${
                  active
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {activeTab === 'VISITORS' && (
            <>
              <QuickActionTile
                href="/gate"
                icon={UserPlus}
                label="Pre-Approve"
                tone="emerald"
              />
              <QuickActionTile
                href="/daily-help"
                icon={UserCheck}
                label="Daily Help"
                tone="teal"
              />
              <QuickActionTile
                href="/gate"
                icon={QrCode}
                label="Gate Pass"
                tone="slate"
              />
            </>
          )}

          {activeTab === 'MY_BILLS' && (
            <>
              <QuickActionTile
                href="/payments"
                icon={Receipt}
                label="Maintenance Bill"
                tone="emerald"
              />
              <QuickActionTile
                href="/payments"
                icon={CreditCard}
                label="Utility"
                tone="amber"
              />
              <QuickActionTile
                href="/payments"
                icon={Home}
                label="Pay Rent"
                tone="slate"
              />
            </>
          )}

          {activeTab === 'SOCIETY' && (
            <>
              <QuickActionTile
                href="/society/committee"
                icon={Users}
                label="Committee"
                tone="emerald"
              />
              <QuickActionTile
                href="/society/directory"
                icon={Building2}
                label="Directory"
                tone="teal"
              />
              <QuickActionTile
                href="/society"
                icon={Calendar}
                label="Amenities"
                tone="amber"
              />
              <QuickActionTile
                href="/society"
                icon={Megaphone}
                label="Notices"
                tone="rose"
              />
            </>
          )}

          {activeTab === 'SERVICES' && (
            <>
              <QuickActionTile
                href="/services"
                icon={Sparkles}
                label="Cleaning"
                tone="emerald"
              />
              <QuickActionTile
                href="/services"
                icon={Wrench}
                label="Plumbing & Elec"
                tone="amber"
              />
              <QuickActionTile
                href="/homes"
                icon={FileText}
                label="Post Property"
                tone="slate"
              />
            </>
          )}
        </div>
      </section>

      {/* Inline Maintenance Bill Due Strip */}
      <Link
        href="/payments"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-white px-5 py-4 shadow-xs transition hover:border-emerald-300"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <Wrench className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <span>{formatINR(duePaise)}</span>
              <span className="text-slate-400">|</span>
              <span>Maintenance Bill</span>
              <span className="rounded bg-emerald-700 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                {duePaise > 0 ? 'DUE' : 'PAID'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {overview?.dueSummary.dueCount ?? 0} pending invoice(s) for{' '}
              {activeMapping?.flat.flatNumber || 'your flat'}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700">
          Pay now <ChevronRight className="h-4 w-4" />
        </span>
      </Link>

      {/* Your To-dos & Quick Actions */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Your To-do&apos;s
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {overview?.dueSummary.dueCount ?? 0}
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            {duePaise > 0 ? (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3 text-sm">
                <span className="font-medium text-slate-700">
                  Clear pending maintenance dues ({formatINR(duePaise)})
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
            ) : (
              <p className="text-sm text-slate-500">All caught up!</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Your actions</h2>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            <Link
              href="/gate"
              className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-100 bg-slate-50 p-3 text-center text-xs font-medium text-slate-700 hover:bg-emerald-50"
            >
              <ShieldAlert className="h-5 w-5 text-rose-600" />
              SOS &amp; Gate
            </Link>
            <Link
              href="/society/committee"
              className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-100 bg-slate-50 p-3 text-center text-xs font-medium text-slate-700 hover:bg-emerald-50"
            >
              <PhoneCall className="h-5 w-5 text-emerald-600" />
              Contacts
            </Link>
            <Link
              href="/society/directory"
              className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-100 bg-slate-50 p-3 text-center text-xs font-medium text-slate-700 hover:bg-emerald-50"
            >
              <MessageSquare className="h-5 w-5 text-slate-700" />
              Directory
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

function QuickActionTile({
  href,
  icon: Icon,
  label,
  tone,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  tone: 'emerald' | 'teal' | 'amber' | 'rose' | 'slate';
}) {
  const toneClasses: Record<typeof tone, string> = {
    emerald: 'bg-emerald-50 text-emerald-700',
    teal: 'bg-teal-50 text-teal-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    slate: 'bg-slate-100 text-slate-700',
  };

  return (
    <Link
      href={href}
      className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-100 bg-white p-3 text-center transition hover:border-emerald-200 hover:bg-emerald-50/30"
    >
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-full ${toneClasses[tone]}`}
      >
        <Icon className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium text-slate-700">{label}</span>
    </Link>
  );
}
