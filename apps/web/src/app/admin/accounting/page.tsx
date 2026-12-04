'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Download, Landmark, Pencil, Plus, Receipt, Trash2, X } from 'lucide-react';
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
    vendorId: string | null;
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
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [editingVendor, setEditingVendor] = useState<{
    id: string;
    name: string;
    category: string;
    phone: string;
  } | null>(null);
  const [editingExpense, setEditingExpense] = useState<{
    id: string;
    vendorId: string;
    category: string;
    title: string;
    amountRupees: number;
    refNumber: string;
  } | null>(null);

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
    setStatusMsg('Vendor added');
    await loadData();
  };

  const handleSaveVendor = async () => {
    if (!token || !editingVendor) return;
    await apiFetch(`/api/accounting/vendors/${editingVendor.id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        name: editingVendor.name.trim(),
        category: editingVendor.category.trim(),
        phone: editingVendor.phone.trim() || undefined,
      }),
    });
    setEditingVendor(null);
    setStatusMsg('Vendor updated');
    await loadData();
  };

  const handleDeleteVendor = async (v: VendorItem) => {
    if (!token || !window.confirm(`Delete vendor "${v.name}"?`)) return;
    await apiFetch(`/api/accounting/vendors/${v.id}`, {
      method: 'DELETE',
      token,
    });
    setStatusMsg('Vendor deleted');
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
    setStatusMsg('Expense posted');
    await loadData();
  };

  const handleSaveExpense = async () => {
    if (!token || !editingExpense) return;
    await apiFetch(`/api/accounting/expenses/${editingExpense.id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        vendorId: editingExpense.vendorId || undefined,
        category: editingExpense.category.trim(),
        title: editingExpense.title.trim(),
        amountPaise: Math.round(Number(editingExpense.amountRupees) * 100),
        refNumber: editingExpense.refNumber.trim() || undefined,
      }),
    });
    setEditingExpense(null);
    setStatusMsg('Expense updated');
    await loadData();
  };

  const handleDeleteExpense = async (expenseId: string, title: string) => {
    if (!token || !window.confirm(`Delete expense "${title}"?`)) return;
    await apiFetch(`/api/accounting/expenses/${expenseId}`, {
      method: 'DELETE',
      token,
    });
    setStatusMsg('Expense deleted');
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
        <div className="flex items-center gap-2">
          {statusMsg && (
            <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              {statusMsg}
            </span>
          )}
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-4 w-4" /> Export Audit CSV
          </button>
        </div>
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

      {/* Vendors Directory with Edit & Delete */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-bold text-slate-900">
          Registered Vendors ({vendors.length})
        </h2>
        <div className="mt-3 divide-y divide-slate-100">
          {vendors.length === 0 ? (
            <p className="py-2 text-xs text-slate-500">No vendors added yet.</p>
          ) : (
            vendors.map((v) =>
              editingVendor?.id === v.id ? (
                <div
                  key={v.id}
                  className="grid gap-2 bg-emerald-50/40 py-2.5 sm:grid-cols-4"
                >
                  <input
                    type="text"
                    value={editingVendor.name}
                    onChange={(e) =>
                      setEditingVendor({ ...editingVendor, name: e.target.value })
                    }
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={editingVendor.category}
                    onChange={(e) =>
                      setEditingVendor({
                        ...editingVendor,
                        category: e.target.value,
                      })
                    }
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="tel"
                    value={editingVendor.phone}
                    onChange={(e) =>
                      setEditingVendor({
                        ...editingVendor,
                        phone: e.target.value,
                      })
                    }
                    placeholder="Phone"
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={handleSaveVendor}
                      className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingVendor(null)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  key={v.id}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div>
                    <span className="font-semibold text-slate-900">
                      {v.name}
                    </span>{' '}
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {v.category}
                    </span>
                    {v.phone && (
                      <span className="ml-2 text-xs text-slate-500">
                        {v.phone}
                      </span>
                    )}
                  </div>
                  <div className="inline-flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingVendor({
                          id: v.id,
                          name: v.name,
                          category: v.category,
                          phone: v.phone || '',
                        })
                      }
                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-emerald-700"
                      title="Edit Vendor"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVendor(v)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                      title="Delete Vendor"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ),
            )
          )}
        </div>
      </section>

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
            {(summary?.recentExpenses ?? []).map((e) =>
              editingExpense?.id === e.id ? (
                <div
                  key={e.id}
                  className="space-y-2 bg-rose-50/40 p-2.5 text-xs"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={editingExpense.title}
                      onChange={(ev) =>
                        setEditingExpense({
                          ...editingExpense,
                          title: ev.target.value,
                        })
                      }
                      placeholder="Title"
                      className="rounded border border-slate-300 bg-white px-2 py-1"
                    />
                    <input
                      type="number"
                      min={1}
                      value={editingExpense.amountRupees}
                      onChange={(ev) =>
                        setEditingExpense({
                          ...editingExpense,
                          amountRupees: Number(ev.target.value),
                        })
                      }
                      placeholder="Amount (₹)"
                      className="rounded border border-slate-300 bg-white px-2 py-1"
                    />
                    <select
                      value={editingExpense.vendorId}
                      onChange={(ev) =>
                        setEditingExpense({
                          ...editingExpense,
                          vendorId: ev.target.value,
                        })
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1"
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
                      value={editingExpense.category}
                      onChange={(ev) =>
                        setEditingExpense({
                          ...editingExpense,
                          category: ev.target.value,
                        })
                      }
                      placeholder="Category"
                      className="rounded border border-slate-300 bg-white px-2 py-1"
                    />
                  </div>
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={handleSaveExpense}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                    >
                      <Check className="h-3 w-3" /> Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingExpense(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-600"
                    >
                      <X className="h-3 w-3" /> Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  key={e.id}
                  className="flex items-center justify-between py-2.5 text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {e.title}
                    </div>
                    <div className="text-xs text-slate-500">
                      {e.vendor?.name || 'Direct'} • {e.category}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-rose-700">
                      {formatINR(e.amountPaise)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingExpense({
                          id: e.id,
                          vendorId: e.vendorId || '',
                          category: e.category,
                          title: e.title,
                          amountRupees: Math.round(e.amountPaise / 100),
                          refNumber: e.refNumber || '',
                        })
                      }
                      className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"
                      title="Edit Expense"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteExpense(e.id, e.title)}
                      className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                      title="Delete Expense"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ),
            )}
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
