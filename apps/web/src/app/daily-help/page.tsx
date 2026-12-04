'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Pencil, Plus, Search, Trash2, UserCheck } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface DailyHelpItem {
  id: string;
  name: string;
  phone: string | null;
  category: string;
  experienceYears: number;
  isVerified: boolean;
  isInside: boolean;
  _count: { assignments: number };
}

const CATEGORIES = ['ALL', 'COOK', 'MAID', 'NANNY', 'STAFF', 'MILKMAN'];

export default function DailyHelpPage() {
  const { token, activeMapping } = useAuth();
  const societyId = activeMapping?.flat.societyId;

  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<DailyHelpItem[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editingItem, setEditingItem] = useState<{
    id: string;
    name: string;
    phone: string;
    category: string;
    experienceYears: number;
  } | null>(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    category: 'MAID',
    experienceYears: 2,
  });

  const loadItems = useCallback(async () => {
    if (!token || !societyId) return;
    const res = await apiFetch<{ dailyHelp: DailyHelpItem[] }>(
      `/api/daily-help?societyId=${societyId}&category=${category}&search=${encodeURIComponent(search)}`,
      { token },
    );
    setItems(res.dailyHelp);
  }, [token, societyId, category, search]);

  useEffect(() => {
    loadItems().catch(() => {});
  }, [loadItems]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId) return;
    await apiFetch('/api/daily-help', {
      method: 'POST',
      token,
      body: JSON.stringify({ societyId, ...form }),
    });
    setForm({ name: '', phone: '', category: 'MAID', experienceYears: 2 });
    setShowAdd(false);
    await loadItems();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingItem) return;
    await apiFetch(`/api/daily-help/${editingItem.id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        name: editingItem.name.trim(),
        phone: editingItem.phone.trim() || undefined,
        category: editingItem.category,
        experienceYears: Number(editingItem.experienceYears),
      }),
    });
    setEditingItem(null);
    await loadItems();
  };

  const handleDelete = async (item: DailyHelpItem) => {
    if (!token || !window.confirm(`Delete "${item.name}"?`)) return;
    await apiFetch(`/api/daily-help/${item.id}`, {
      method: 'DELETE',
      token,
    });
    await loadItems();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Find Daily Help</h1>
          <p className="text-sm text-slate-500">
            Verified cooks, maids, nannies, milkmen &amp; society staff
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Add daily help
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-5"
        >
          <input
            type="text"
            placeholder="Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="tel"
            placeholder="Phone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="COOK">Cook</option>
            <option value="MAID">Maid</option>
            <option value="NANNY">Nanny</option>
            <option value="STAFF">Staff</option>
            <option value="MILKMAN">Milkman</option>
          </select>
          <input
            type="number"
            min={0}
            value={form.experienceYears}
            onChange={(e) =>
              setForm({ ...form, experienceYears: Number(e.target.value) })
            }
            placeholder="Exp (yrs)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Save
          </button>
        </form>
      )}

      <div className="relative">
        <Search className="absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search category or name..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              category === cat
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) =>
          editingItem?.id === item.id ? (
            <form
              key={item.id}
              onSubmit={handleSaveEdit}
              className="space-y-2 rounded-2xl border border-emerald-300 bg-emerald-50/40 p-4"
            >
              <input
                type="text"
                value={editingItem.name}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, name: e.target.value })
                }
                required
                placeholder="Name"
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="tel"
                  value={editingItem.phone}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, phone: e.target.value })
                  }
                  placeholder="Phone"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={editingItem.experienceYears}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      experienceYears: Number(e.target.value),
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <select
                value={editingItem.category}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, category: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="COOK">Cook</option>
                <option value="MAID">Maid</option>
                <option value="NANNY">Nanny</option>
                <option value="STAFF">Staff</option>
                <option value="MILKMAN">Milkman</option>
              </select>
              <div className="flex justify-end gap-1.5">
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-700">
                    {item.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      {item.name}
                      {item.isVerified && (
                        <BadgeCheck className="h-4 w-4 text-sky-500" />
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.category} • {item.experienceYears}+ years
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    item.isInside
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {item.isInside ? 'INSIDE' : 'OUT'}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                  {item._count.assignments} Homes
                </span>
                <div className="flex items-center gap-2">
                  <span>{item.phone || 'Verified Staff'}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingItem({
                        id: item.id,
                        name: item.name,
                        phone: item.phone || '',
                        category: item.category,
                        experienceYears: item.experienceYears,
                      })
                    }
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    className="rounded p-1 text-rose-500 hover:bg-rose-50"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
