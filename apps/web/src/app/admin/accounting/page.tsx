'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Landmark, Plus, Receipt } from 'lucide-react';
import { formatINR } from '@navjivan/shared';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface VendorItem {
  id: string;
  name: string;
  category: string;
  phone: string | null;
}

interface AccountingSummary {
  totalCollectedPaise: number;
  totalExpensesPaise: number;
  totalPendingDuesPaise: number;
  netBalancePaise: number;
  defaulters: Array<{
    flatId: string;
    flatNumber: string;
    duePaise: number;
    invoiceCount: number;
  }>;
  recentExpenses: Array<{
    id: string;
    category: string;
    title: string;
    amountPaise: number;
    refNumber: string | null;
    expenseDate: string;
    vendor: { name: string } | null;
  }>;
}

export default function AccountingErpPage() {
  const { token, user, activeMapping } = useAuth();
  const societyId = activeMapping?.flat.societyId;
  const isAdmin =
    user?.role === 'COMMITTEE_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [summary, setSummary] = useState<AccountingSummary | null>(null);
  const [vendors, setVendors] = useState<VendorItem[]>([]);
  const [vendorForm, setVendorForm] = useState({
    name: '',
    category: 'Maintenance',
    phone: '',
  });
  const [expenseForm, setExpenseForm] = useState({
    vendorId: '',
    category: 'Maintenance',
    title: '',
    amountRupees: 0,
    refNumber: '',
  });

  const loadData = useCallback(async () => {
    if (!token || !societyId || !isAdmin) return;
    const [s, v] = await Promise.all([
      apiFetch<AccountingSummary>(
        `/api/accounting/societies/${societyId}/summary`,
        { token },
      ),
      apiFetch<{ vendors: VendorItem[] }>(
        `/api/accounting/societies/${societyId}/vendors`,
        { token },
      ),
    ]);
    setSummary(s);
    setVendors(v.vendors);
  }, [token, societyId, isAdmin]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        Accounting ERP is restricted to Society Committee Admins.
      </div>
    );
  }

  const handleAddVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId) return;
    await apiFetch(`/api/accounting/societies/${societyId}/vendors`, {
      method: 'POST',
      token,
      body: JSON.stringify(vendorForm),
    });
    setVendorForm({ name: '', category: 'Maintenance', phone: '' });
    await loadData();
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId) return;
    await apiFetch(`/api/accounting/societies/${societyId}/expenses`, {
      method: 'POST',
      token,
      body: JSON.stringify({
        vendorId: expenseForm.vendorId || undefined,
        category: expenseForm.category,
        title: expenseForm.title,
        amountPaise: Math.round(expenseForm.amountRupees * 100),
        refNumber: expenseForm.refNumber || undefined,
      }),
    });
    setExpenseForm({
      vendorId: '',
      category: 'Maintenance',
      title: '',
      amountRupees: 0,
      refNumber: '',
    });
    await loadData();
  };

  const handleDownloadCsv = async () => {
    if (!token || !societyId) return;
    const baseUrl =
      process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    const res = await fetch(
      `${baseUrl}/api/accounting/societies/${societyId}/export/csv`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'navjivan-erp-audit.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Landmark className="h-6 w-6 text-emerald-600" /> Accounting ERP
          </h1>
          <p className="text-sm text-slate-500">
            Income, Society Expenses, Vendors, Defaulters &amp; Audit Export
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Download className="h-4 w-4" /> Export Audit CSV
        </button>
      </div>

      {/* Financial Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard
          label="Total Collected"
          value={formatINR(summary?.totalCollectedPaise ?? 0)}
          tone="emerald"
        />
        <MetricCard
          label="Pending Dues"
          value={formatINR(summary?.totalPendingDuesPaise ?? 0)}
          tone="amber"
        />
        <MetricCard
          label="Total Expenses"
          value={formatINR(summary?.totalExpensesPaise ?? 0)}
          tone="rose"
        />
        <MetricCard
          label="Net Balance"
          value={formatINR(summary?.netBalancePaise ?? 0)}
          tone="slate"
        />
      </div>

      {/* Vendor & Expense Forms */}
      <div className="grid gap-4 md:grid-cols-2">
        <form
          onSubmit={handleAddVendor}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <Plus className="h-4 w-4 text-emerald-600" /> Add Vendor
          </h2>
          <input
            type="text"
            placeholder="Vendor Name"
            value={vendorForm.name}
            onChange={(e) =>
              setVendorForm({ ...vendorForm, name: e.target.value })
            }
            required
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Category"
              value={vendorForm.category}
              onChange={(e) =>
                setVendorForm({ ...vendorForm, category: e.target.value })
              }
              required
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="tel"
              placeholder="Phone"
              value={vendorForm.phone}
              onChange={(e) =>
                setVendorForm({ ...vendorForm, phone: e.target.value })
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-600 py-2 text-sm font-semibold text-white"
          >
            Save Vendor
          </button>
        </form>

        <form
          onSubmit={handleAddExpense}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <Receipt className="h-4 w-4 text-rose-600" /> Record Expense
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={expenseForm.vendorId}
              onChange={(e) =>
                setExpenseForm({ ...expenseForm, vendorId: e.target.value })
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Direct / No Vendor</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Category"
              value={expenseForm.category}
              onChange={(e) =>
                setExpenseForm({ ...expenseForm, category: e.target.value })
              }
              required
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Expense Title"
              value={expenseForm.title}
              onChange={(e) =>
                setExpenseForm({ ...expenseForm, title: e.target.value })
              }
              required
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={1}
              placeholder="Amount (₹)"
              value={expenseForm.amountRupees || ''}
              onChange={(e) =>
                setExpenseForm({
                  ...expenseForm,
                  amountRupees: Number(e.target.value),
                })
              }
              required
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-rose-600 py-2 text-sm font-semibold text-white"
          >
            Post Expense
          </button>
        </form>
      </div>

      {/* Defaulters & Recent Expenses */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">
            Defaulters Report
          </h2>
          <div className="mt-3 divide-y divide-slate-100">
            {(summary?.defaulters ?? []).map((d) => (
              <div
                key={d.flatId}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <div>
                  <span className="font-bold text-slate-900">
                    Flat {d.flatNumber}
                  </span>{' '}
                  <span className="text-xs text-slate-500">
                    ({d.invoiceCount} invoice)
                  </span>
                </div>
                <span className="font-bold text-amber-700">
                  {formatINR(d.duePaise)}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">
            Recent Expenses
          </h2>
          <div className="mt-3 divide-y divide-slate-100">
            {(summary?.recentExpenses ?? []).map((e) => (
              <div
                key={e.id}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <div>
                  <div className="font-semibold text-slate-900">{e.title}</div>
                  <div className="text-xs text-slate-500">
                    {e.vendor?.name || 'Direct'} • {e.category}
                  </div>
                </div>
                <span className="font-bold text-rose-700">
                  {formatINR(e.amountPaise)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
}) {
  const colors = {
    emerald: 'text-emerald-700',
    amber: 'text-amber-700',
    rose: 'text-rose-700',
    slate: 'text-slate-900',
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-bold ${colors[tone]}`}>{value}</div>
    </div>
  );
}
