'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Phone, Shield } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface CommitteeMember {
  id: string;
  name: string;
  phone: string;
  flatNumber: string;
  committeeRole: string;
}

export default function CommitteePage() {
  const { token, activeMapping } = useAuth();
  const [committee, setCommittee] = useState<CommitteeMember[]>([]);
  const societyId = activeMapping?.flat.societyId;

  useEffect(() => {
    if (!token || !societyId) return;
    apiFetch<{ committee: CommitteeMember[] }>(
      `/api/societies/${societyId}/committee`,
      { token },
    )
      .then((res) => setCommittee(res.committee))
      .catch(() => {});
  }, [token, societyId]);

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
            Society Committee
          </h1>
          <p className="text-xs text-slate-500">
            VIEW BY: ALPHABETICAL ORDER
          </p>
        </div>
      </div>

      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
        {committee.map((member) => (
          <div
            key={member.id}
            className="flex items-center justify-between p-4"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-sm font-bold text-slate-600">
                {member.name.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {member.name}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded bg-sky-500 px-2 py-0.5 text-[11px] font-semibold lowercase text-white">
                    <Shield className="h-3 w-3" />
                    {member.committeeRole}
                  </span>
                  <span className="text-xs text-slate-500">
                    Flat {member.flatNumber}
                  </span>
                </div>
              </div>
            </div>
            <a
              href={`tel:${member.phone}`}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            >
              <Phone className="h-4 w-4" />
            </a>
          </div>
        ))}
        {committee.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            No committee members assigned yet.
          </div>
        )}
      </div>
    </div>
  );
}
