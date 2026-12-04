'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Calendar,
  FileText,
  FolderLock,
  Headphones,
  Phone,
  QrCode,
  Shield,
  ShieldAlert,
  Store,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface ContactItem {
  id: string;
  category: string;
  name: string;
  phone: string;
  roleTitle: string | null;
}

const CONTACT_CATEGORIES = [
  { id: 'ALL', label: 'All' },
  { id: 'EMERGENCY', label: 'Emergency' },
  { id: 'SECURITY', label: 'Security' },
  { id: 'HOUSEKEEPING', label: 'Housekeeping' },
  { id: 'CAR_CLEANING', label: 'Car Cleaning' },
];

export default function SocietyPage() {
  const { token, user, activeMapping } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [contacts, setContacts] = useState<ContactItem[]>([]);

  const society = activeMapping?.flat.society;

  useEffect(() => {
    if (!token || !society?.id) return;
    apiFetch<{ contacts: ContactItem[] }>(
      `/api/societies/${society.id}/contacts?category=${selectedCategory}`,
      { token },
    )
      .then((res) => setContacts(res.contacts))
      .catch(() => {});
  }, [token, society?.id, selectedCategory]);

  return (
    <div className="space-y-5">
      {/* Top Society Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-800 to-emerald-900 p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">
              {society?.name || 'Navjivan Flats'}
            </h1>
            <p className="mt-1 text-sm text-slate-200">{society?.address}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-white/10 px-4 py-2 text-center">
              <div className="text-lg font-bold text-emerald-300">
                {user?.profileCompletion ?? 100}%
              </div>
              <div className="text-[11px] text-slate-200">Profile</div>
            </div>
            <a
              href={`tel:${society?.emergencyPhone || '112'}`}
              className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
            >
              <ShieldAlert className="h-4 w-4" /> SOS
            </a>
            <a
              href={`tel:${society?.guardPhone || '9825000999'}`}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Phone className="h-4 w-4" /> Call Guard
            </a>
          </div>
        </div>
      </div>

      {/* Society Actions Grid */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-slate-900">Society Actions</h2>
        <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
          <ActionCard icon={UserPlus} label="Pre-Approve" href="/gate" />
          <ActionCard icon={Headphones} label="Helpdesk" href="/helpdesk" />
          <ActionCard icon={QrCode} label="Gate Pass" href="/gate" />
          <ActionCard icon={UserCheck} label="Daily Helps" href="/daily-help" />
          <ActionCard
            icon={Users}
            label="Directory"
            href="/society/directory"
          />
          <ActionCard icon={Calendar} label="Amenities" href="/amenities" />
          <ActionCard icon={Store} label="Forum" href="/forum" />
          <ActionCard icon={FileText} label="My Bills" href="/payments" />
          <ActionCard
            icon={FolderLock}
            label="Documents"
            href="/documents"
          />
          <Link
            href="/society/committee"
            className="flex flex-col items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-center hover:bg-emerald-50"
          >
            <Shield className="h-5 w-5 text-emerald-700" />
            <span className="text-xs font-semibold text-emerald-800">
              Committee
            </span>
          </Link>
        </div>
      </section>

      {/* Society Contacts */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Society Contacts
          </h2>
          <span className="text-xs font-medium text-slate-500">
            {contacts.length} contact(s)
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {CONTACT_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedCategory === cat.id
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="mt-4 divide-y divide-slate-100">
          {contacts.map((contact) => (
            <div
              key={contact.id}
              className="flex items-center justify-between py-3"
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-700">
                  {contact.name.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {contact.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {contact.phone} • {contact.roleTitle || contact.category}
                  </div>
                </div>
              </div>
              <a
                href={`tel:${contact.phone}`}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                title={`Call ${contact.name}`}
              >
                <Phone className="h-4 w-4" />
              </a>
            </div>
          ))}
          {contacts.length === 0 && (
            <div className="py-6 text-center text-sm text-slate-500">
              No contacts found in this category.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function ActionCard({
  icon: Icon,
  label,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-center transition hover:border-emerald-200 hover:bg-emerald-50/40"
    >
      <Icon className="h-5 w-5 text-slate-700" />
      <span className="text-xs font-medium text-slate-700">{label}</span>
    </Link>
  );
}
