'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FolderLock, Plus } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch, uploadFile } from '@/lib/api';

interface DocumentItem {
  id: string;
  title: string;
  category: string;
  fileUrl: string;
  createdAt: string;
}

export default function DocumentsPage() {
  const { token, user, activeMapping } = useAuth();
  const societyId = activeMapping?.flat.societyId;
  const isAdmin =
    user?.role === 'COMMITTEE_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [form, setForm] = useState({
    title: '',
    category: 'BYE_LAWS',
    fileUrl: 'https://navjivan-erp.local/society-document.pdf',
  });

  const loadDocs = useCallback(async () => {
    if (!token || !societyId) return;
    const res = await apiFetch<{ documents: DocumentItem[] }>(
      `/api/community/documents?societyId=${societyId}`,
      { token },
    );
    setDocs(res.documents);
  }, [token, societyId]);

  useEffect(() => {
    loadDocs().catch(() => {});
  }, [loadDocs]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId) return;
    await apiFetch('/api/community/documents', {
      method: 'POST',
      token,
      body: JSON.stringify({ societyId, ...form }),
    });
    setForm({
      title: '',
      category: 'BYE_LAWS',
      fileUrl: 'https://navjivan-erp.local/society-document.pdf',
    });
    await loadDocs();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <FolderLock className="h-6 w-6 text-emerald-600" /> Document
          Repository
        </h1>
        <p className="text-sm text-slate-500">
          Society Bye-Laws, AGM Minutes, Audit Reports &amp; Circulars
        </p>
      </div>

      {isAdmin && (
        <form
          onSubmit={handleAdd}
          className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
        >
          <input
            type="text"
            placeholder="Document Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="BYE_LAWS">Bye-Laws</option>
            <option value="AGM_MINUTES">AGM Minutes</option>
            <option value="AUDIT_REPORT">Audit Report</option>
            <option value="CIRCULAR">Circular</option>
          </select>
          <div className="flex flex-col gap-1">
            <input
              type="file"
              accept="application/pdf,image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file || !token) return;
                const url = await uploadFile(file, token);
                setForm((prev) => ({ ...prev, fileUrl: url }));
              }}
              className="text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-2.5 file:py-1 file:font-semibold file:text-emerald-700"
            />
            <input
              type="text"
              placeholder="Document URL"
              value={form.fileUrl}
              onChange={(e) => setForm({ ...form, fileUrl: e.target.value })}
              required
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Upload
          </button>
        </form>
      )}

      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
        {docs.map((d) => (
          <div
            key={d.id}
            className="flex items-center justify-between p-4 text-sm"
          >
            <div>
              <div className="font-semibold text-slate-900">{d.title}</div>
              <div className="text-xs text-slate-500">
                {d.category} • {new Date(d.createdAt).toLocaleDateString()}
              </div>
            </div>
            <a
              href={d.fileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              View <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ))}
        {docs.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-500">
            No documents uploaded yet.
          </div>
        )}
      </div>
    </div>
  );
}
