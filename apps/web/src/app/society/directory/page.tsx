'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Phone, Search } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface DirectoryFlat {
  id: string;
  flatNumber: string;
  unitType: string;
  wing: { name: string };
  residents: Array<{
    id: string;
    residentType: string;
    committeeRole: string | null;
    user: { id: string; name: string; phone: string };
  }>;
}

export default function DirectoryPage() {
  const { token, activeMapping } = useAuth();
  const [search, setSearch] = useState('');
  const [flats, setFlats] = useState<DirectoryFlat[]>([]);
  const societyId = activeMapping?.flat.societyId;

  useEffect(() => {
    if (!token || !societyId) return;
    const timer = setTimeout(() => {
      apiFetch<{ flats: DirectoryFlat[] }>(
        `/api/societies/${societyId}/directory?search=${encodeURIComponent(search)}`,
        { token },
      )
        .then((res) => setFlats(res.flats))
        .catch(() => {});
    }, 150);
    return () => clearTimeout(timer);
  }, [token, societyId, search]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link
          href="/society"
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Society Directory
          </h1>
          <p className="text-xs text-slate-500">
            Flats &amp; Residents in {activeMapping?.flat.society.name}
          </p>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search flat number (e.g. A-101) or resident name..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="space-y-3">
        {flats.map((flat) => (
          <div
            key={flat.id}
            className="rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="text-sm font-bold text-slate-900">
                Flat {flat.flatNumber}{' '}
                <span className="text-xs font-normal text-slate-500">
                  • Wing {flat.wing.name} • {flat.unitType}
                </span>
              </div>
              <span className="text-xs text-slate-500">
                {flat.residents.length} member(s)
              </span>
            </div>
            <div className="mt-2.5 space-y-2">
              {flat.residents.map((res) => (
                <div
                  key={res.id}
                  className="flex items-center justify-between text-sm"
                >
                  <div>
                    <span className="font-medium text-slate-800">
                      {res.user.name}
                    </span>
                    <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {res.residentType}
                    </span>
                    {res.committeeRole && (
                      <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                        {res.committeeRole}
                      </span>
                    )}
                  </div>
                  <a
                    href={`tel:${res.user.phone}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                  >
                    <Phone className="h-3.5 w-3.5" /> {res.user.phone}
                  </a>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
