'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Building2,
  Calendar,
  CreditCard,
  FolderLock,
  Headphones,
  Home,
  Landmark,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { LoginGate } from './LoginGate';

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

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, activeFlatId, switchFlat, logout } = useAuth();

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
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 flex-col border-r border-slate-200 bg-white md:flex">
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
      <div className="flex flex-1 flex-col pb-20 md:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
            {user.flatMappings.length > 0 ? (
              <select
                value={activeFlatId || ''}
                onChange={(e) => switchFlat(e.target.value)}
                aria-label="Select Flat"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
              >
                {user.flatMappings.map((m) => (
                  <option key={m.flatId} value={m.flatId}>
                    {m.flat.flatNumber} — {m.flat.society.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm font-semibold text-slate-800">
                Navjivan ERP
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/society/directory"
              className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
              title="Search Directory"
            >
              <Search className="h-5 w-5" />
            </Link>
            <button
              type="button"
              className="relative rounded-full p-2 text-slate-500 hover:bg-slate-100"
              title="Notifications"
            >
              <Bell className="h-5 w-5" />
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500" />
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

      {/* Mobile Bottom Navigation */}
      <nav className="fixed right-0 bottom-0 left-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white py-2 md:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
        {isAdmin && (
          <Link
            href="/admin"
            className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
              pathname.startsWith('/admin')
                ? 'text-emerald-600'
                : 'text-slate-500'
            }`}
          >
            <LayoutDashboard className="h-5 w-5" />
            Admin
          </Link>
        )}
      </nav>
    </div>
  );
}
