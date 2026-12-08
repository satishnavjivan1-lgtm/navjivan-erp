'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  BellRing,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  FolderLock,
  Headphones,
  Home,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';
import { LoginGate } from './LoginGate';

interface PendingRingItem {
  id: string;
  visitorName: string;
  visitorType: string;
  vehicleNumber: string | null;
  checkInAt: string;
  flat: { id: string; flatNumber: string };
  guard: { name: string } | null;
}

function playDoorbellChime(sharedCtx?: AudioContext | null) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = sharedCtx ?? new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    [783.99, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.22);
      gain.gain.setValueAtTime(0.001, now + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.24, now + idx * 0.22 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.22);
      osc.stop(now + idx * 0.22 + 0.46);
    });
  } catch {
    // Ignore audio autoplay block
  }
}

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/payments', label: 'My Bills', icon: CreditCard },
  { href: '/gate', label: 'Gate', icon: QrCode },
  { href: '/daily-help', label: 'Daily Help', icon: UserCheck },
  { href: '/forum', label: 'Forum', icon: MessageSquare },
  { href: '/helpdesk', label: 'Helpdesk', icon: Headphones },
  { href: '/amenities', label: 'Amenities', icon: Calendar },
  { href: '/documents', label: 'Documents', icon: FolderLock },
  { href: '/services', label: 'Services', icon: Wrench },
  { href: '/homes', label: 'Homes', icon: Building2 },
  { href: '/society', label: 'Society', icon: Building2 },
  { href: '/society/committee', label: 'Committee', icon: Shield },
  { href: '/society/directory', label: 'Directory', icon: Users },
];

const MOBILE_PRIMARY_TABS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/payments', label: 'My Bills', icon: CreditCard },
  { href: '/society', label: 'Society', icon: Building2 },
  { href: '/forum', label: 'Forum', icon: MessageSquare },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { token, user, loading, activeFlatId, switchFlat, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingRings, setPendingRings] = useState<PendingRingItem[]>([]);
  const [ringModalOpen, setRingModalOpen] = useState(false);
  const [ringMuted, setRingMuted] = useState(false);
  const [busyRingId, setBusyRingId] = useState<string | null>(null);
  const seenRingIdsRef = useRef<Set<string>>(new Set());
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const unlockAudio = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        if (audioCtxRef.current.state === 'suspended') {
          void audioCtxRef.current.resume();
        }
      } catch {
        // Ignore
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    return () => window.removeEventListener('pointerdown', unlockAudio);
  }, []);

  const fetchPendingRings = useCallback(async () => {
    if (!token || !user || user.flatMappings.length === 0) return;
    try {
      const res = await apiFetch<{ rings: PendingRingItem[] }>(
        '/api/gate/my-pending-rings',
        { token },
      );
      setPendingRings(res.rings);
      if (res.rings.length === 0) {
        setRingModalOpen(false);
        setRingMuted(false);
        return;
      }
      let hasNew = false;
      for (const r of res.rings) {
        if (!seenRingIdsRef.current.has(r.id)) {
          seenRingIdsRef.current.add(r.id);
          hasNew = true;
        }
      }
      if (hasNew) {
        setRingMuted(false);
        setRingModalOpen(true);
        playDoorbellChime(audioCtxRef.current);
      }
    } catch {
      // Ignore transient poll errors
    }
  }, [token, user]);

  useEffect(() => {
    if (!ringModalOpen || ringMuted || pendingRings.length === 0) return;
    const chimeLoop = setInterval(() => {
      playDoorbellChime(audioCtxRef.current);
    }, 2400);
    return () => clearInterval(chimeLoop);
  }, [ringModalOpen, ringMuted, pendingRings.length]);

  useEffect(() => {
    if (!token || !user || user.flatMappings.length === 0) {
      setPendingRings([]);
      setRingModalOpen(false);
      return;
    }
    fetchPendingRings();
    const timer = setInterval(fetchPendingRings, 4000);
    return () => clearInterval(timer);
  }, [token, user, fetchPendingRings]);

  const handleRingDecision = async (
    logId: string,
    decision: 'APPROVED' | 'DENIED' | 'LEAVE_AT_GATE',
  ) => {
    if (!token || busyRingId) return;
    setBusyRingId(logId);
    try {
      await apiFetch(`/api/gate/visitors/${logId}/decision`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ decision }),
      });
      const remaining = pendingRings.filter((r) => r.id !== logId);
      setPendingRings(remaining);
      if (remaining.length === 0) {
        setRingModalOpen(false);
      }
    } finally {
      setBusyRingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-sm font-medium text-slate-500">
          Loading Navjivan ERP...
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginGate />;
  }

  const isAdmin =
    user.role === 'SUPER_ADMIN' || user.role === 'COMMITTEE_ADMIN';
  const canGuard = isAdmin || user.role === 'SECURITY_GUARD';

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900">
              Navjivan ERP
            </div>
            <div className="text-[11px] font-medium text-slate-500">
              {user.role.replace('_', ' ')}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}

          {canGuard && (
            <div className="pt-4">
              <div className="px-3.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Security &amp; Office
              </div>
              <Link
                href="/guard"
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  pathname.startsWith('/guard')
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Guard Console
              </Link>
              {isAdmin && (
                <>
                  <Link
                    href="/admin"
                    className={`mt-1 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                      pathname === '/admin'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    Admin Console
                  </Link>
                  <Link
                    href="/admin/accounting"
                    className={`mt-1 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                      pathname.startsWith('/admin/accounting')
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Landmark className="h-4 w-4" />
                    Accounting ERP
                  </Link>
                </>
              )}
            </div>
          )}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {user.name}
              </div>
              <div className="text-xs text-slate-500">{user.phone}</div>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Logout"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-3 sm:px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
            {user.flatMappings.length > 0 ? (
              <select
                value={activeFlatId || ''}
                onChange={(e) => switchFlat(e.target.value)}
                aria-label="Select Flat"
                className="max-w-[170px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none sm:max-w-none sm:px-2.5 sm:text-sm"
              >
                {user.flatMappings.map((m) => (
                  <option key={m.flatId} value={m.flatId}>
                    {m.flat.flatNumber} — {m.flat.society.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="truncate text-sm font-semibold text-slate-800">
                Navjivan ERP
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href="/society/directory"
              className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
              title="Search Directory"
            >
              <Search className="h-5 w-5" />
            </Link>
            <button
              type="button"
              onClick={() => {
                if (pendingRings.length > 0) {
                  setRingModalOpen(true);
                } else {
                  router.push('/gate');
                }
              }}
              className="relative rounded-full p-2 text-slate-500 hover:bg-slate-100"
              title="Visitor Ring Alerts"
            >
              {pendingRings.length > 0 ? (
                <BellRing className="h-5 w-5 animate-bounce text-amber-600" />
              ) : (
                <Bell className="h-5 w-5" />
              )}
              {pendingRings.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {pendingRings.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={logout}
              title="Logout"
              className="rounded-full p-2 text-slate-500 hover:bg-slate-100 md:hidden"
            >
              <LogOut className="h-5 w-5" />
            </button>
            <span className="hidden rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 sm:inline-block">
              N
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 p-4 md:p-6">
          {children}
        </main>
      </div>

      {/* Live Visitor Ring Modal for Resident across ALL screens */}
      {ringModalOpen && pendingRings.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md space-y-4 rounded-3xl border-2 border-amber-400 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                  <BellRing className="h-5 w-5 animate-bounce" />
                </div>
                <div>
                  <div className="text-base font-bold text-slate-900">
                    Visitor at Main Gate
                  </div>
                  <div className="text-xs font-medium text-amber-700">
                    Waiting for your approval
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRingMuted((m) => !m)}
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  {ringMuted ? 'Unmute' : 'Mute'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRingMuted(true);
                    setRingModalOpen(false);
                  }}
                  className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
                  title="Minimize to Bell"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {pendingRings.map((ring) => (
                <div
                  key={ring.id}
                  className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {ring.visitorName}
                      </span>
                      <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                        {ring.visitorType}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-700">
                      For Flat {ring.flat.flatNumber}
                      {ring.vehicleNumber
                        ? ` • Vehicle ${ring.vehicleNumber}`
                        : ''}
                    </div>
                    {ring.guard?.name && (
                      <div className="text-[11px] text-slate-500">
                        Ring from {ring.guard.name}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={busyRingId === ring.id}
                      onClick={() => handleRingDecision(ring.id, 'APPROVED')}
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyRingId === ring.id}
                      onClick={() =>
                        handleRingDecision(ring.id, 'LEAVE_AT_GATE')
                      }
                      className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Leave Gate
                    </button>
                    <button
                      type="button"
                      disabled={busyRingId === ring.id}
                      onClick={() => handleRingDecision(ring.id, 'DENIED')}
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Deny
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Drawer Sheet for All Modules + Admin + Guard */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="max-h-[82vh] overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="text-base font-bold text-slate-900">
                  {user.name}
                </div>
                <div className="text-xs text-slate-500">
                  {user.phone} • {user.role.replace('_', ' ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-full bg-slate-100 p-2 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center text-xs font-semibold ${
                      active
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                        : 'border-slate-100 bg-slate-50 text-slate-700'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {item.label}
                  </Link>
                );
              })}
              {canGuard && (
                <Link
                  href="/guard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-center text-xs font-semibold text-amber-800"
                >
                  <ShieldCheck className="h-5 w-5" />
                  Guard
                </Link>
              )}
              {isAdmin && (
                <>
                  <Link
                    href="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-center text-xs font-semibold text-emerald-800"
                  >
                    <LayoutDashboard className="h-5 w-5" />
                    Admin
                  </Link>
                  <Link
                    href="/admin/accounting"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-center text-xs font-semibold text-emerald-800"
                  >
                    <Landmark className="h-5 w-5" />
                    Accounting
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                logout();
              }}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-rose-50 py-3 text-sm font-bold text-rose-700"
            >
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation (5 Clean Tabs) */}
      <nav className="fixed right-0 bottom-0 left-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white py-2 md:hidden">
        {MOBILE_PRIMARY_TABS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
            mobileMenuOpen ? 'text-emerald-600' : 'text-slate-500'
          }`}
        >
          <Menu className="h-5 w-5" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
