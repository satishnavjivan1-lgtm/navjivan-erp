'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Calculator, Check, Home, Pencil, Phone, Plus, Trash2, X } from 'lucide-react';
import { formatINR } from '@navjivan/shared';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface ListingItem {
  id: string;
  postedById: string;
  propertyCategory: 'RESIDENTIAL' | 'COMMERCIAL';
  intent: string;
  bhk: string | null;
  buildingType: string | null;
  commercialType: string | null;
  city: string;
  pricePaise: number;
  description: string;
  contactPhone: string;
  postedBy: { name: string };
}

const BHK_OPTIONS = ['1 RK', '1 BHK', '2 BHK', '3 BHK', '4 BHK', '4+ BHK'];
const COMMERCIAL_TYPES = [
  'Office Space',
  'Co-working',
  'Shop',
  'Showroom',
  'Godown/Warehouse',
  'Industrial Shed',
  'Industrial Building',
];
const CITIES = [
  'Ahmedabad',
  'Bangalore',
  'Mumbai',
  'Pune',
  'Chennai',
  'Gurgaon',
  'Hyderabad',
  'Delhi',
];

export default function HomesPage() {
  const { token, user, activeFlatId, activeMapping } = useAuth();
  const societyId = activeMapping?.flat.societyId;

  const [listings, setListings] = useState<ListingItem[]>([]);
  const [intentFilter, setIntentFilter] = useState('ALL');
  const [showPostForm, setShowPostForm] = useState(false);
  const [editingListing, setEditingListing] = useState<{
    id: string;
    intent: 'SALE' | 'RENT' | 'FLATMATES';
    bhk: string;
    city: string;
    priceRupees: number;
    description: string;
    contactPhone: string;
  } | null>(null);
  const isAdmin =
    user?.role === 'COMMITTEE_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [form, setForm] = useState({
    propertyCategory: 'RESIDENTIAL' as 'RESIDENTIAL' | 'COMMERCIAL',
    intent: 'RENT' as 'SALE' | 'RENT' | 'FLATMATES',
    bhk: '2 BHK',
    buildingType: 'Apartment',
    commercialType: 'Office Space',
    city: 'Ahmedabad',
    availableFrom: '2027-01-01',
    priceRupees: 25000,
    description: '',
    contactPhone: user?.phone || '',
  });

  const [rentCalc, setRentCalc] = useState<{
    minRentPaise: number;
    maxRentPaise: number;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    const [propsRes, estRes] = await Promise.all([
      apiFetch<{ listings: ListingItem[] }>(
        `/api/marketplace/properties?intent=${intentFilter}`,
        { token },
      ),
      apiFetch<{ minRentPaise: number; maxRentPaise: number }>(
        `/api/marketplace/rent-estimate?bhk=2%20BHK&areaSqFt=1110&city=Ahmedabad`,
        { token },
      ),
    ]);
    setListings(propsRes.listings);
    setRentCalc(estRes);
  }, [token, intentFilter]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    await apiFetch('/api/marketplace/properties', {
      method: 'POST',
      token,
      body: JSON.stringify({
        societyId,
        flatId: activeFlatId || undefined,
        propertyCategory: form.propertyCategory,
        intent: form.intent,
        bhk: form.propertyCategory === 'RESIDENTIAL' ? form.bhk : undefined,
        buildingType: form.buildingType,
        commercialType:
          form.propertyCategory === 'COMMERCIAL'
            ? form.commercialType
            : undefined,
        city: form.city,
        availableFrom: new Date(form.availableFrom).toISOString(),
        pricePaise: Math.round(form.priceRupees * 100),
        description: form.description,
        contactPhone: form.contactPhone || user?.phone || '9825000202',
      }),
    });
    setShowPostForm(false);
    setForm((prev) => ({ ...prev, description: '' }));
    await loadData();
  };

  const handleSaveEdit = async () => {
    if (!token || !editingListing) return;
    await apiFetch(`/api/marketplace/properties/${editingListing.id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        intent: editingListing.intent,
        bhk: editingListing.bhk || undefined,
        city: editingListing.city.trim(),
        pricePaise: Math.round(Number(editingListing.priceRupees) * 100),
        description: editingListing.description.trim(),
        contactPhone: editingListing.contactPhone.trim(),
      }),
    });
    setEditingListing(null);
    await loadData();
  };

  const handleDelete = async (id: string) => {
    if (!token || !window.confirm('Delete this property listing?')) return;
    await apiFetch(`/api/marketplace/properties/${id}`, {
      method: 'DELETE',
      token,
    });
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Home className="h-6 w-6 text-emerald-600" /> Navjivan Homes
          </h1>
          <p className="text-sm text-slate-500">
            0% Brokerage Society &amp; Neighborhood Buy / Rent Listings
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPostForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Post Your Property
        </button>
      </div>

      {/* Fair Rent Calculator */}
      {rentCalc && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-800 p-5 text-white">
          <div className="flex items-center gap-3">
            <Calculator className="h-6 w-6 text-emerald-400" />
            <div>
              <div className="text-sm font-bold">
                Fair Rent Estimator (2 BHK • Ahmedabad)
              </div>
              <div className="text-xs text-slate-300">
                Expected monthly rent range for Navjivan Flats
              </div>
            </div>
          </div>
          <div className="text-lg font-bold text-emerald-400">
            {formatINR(rentCalc.minRentPaise, false)} –{' '}
            {formatINR(rentCalc.maxRentPaise, false)} / mo
          </div>
        </div>
      )}

      {/* Post Property Wizard */}
      {showPostForm && (
        <form
          onSubmit={handlePublish}
          className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-5"
        >
          <h2 className="text-base font-bold text-slate-900">
            Post Your Property
          </h2>

          <div className="flex gap-2">
            {(['RESIDENTIAL', 'COMMERCIAL'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    propertyCategory: cat,
                    buildingType:
                      cat === 'RESIDENTIAL' ? 'Apartment' : 'Business Park',
                  })
                }
                className={`rounded-xl border px-4 py-2 text-xs font-bold ${
                  form.propertyCategory === cat
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            {(form.propertyCategory === 'RESIDENTIAL'
              ? (['SALE', 'RENT', 'FLATMATES'] as const)
              : (['SALE', 'RENT'] as const)
            ).map((intent) => (
              <button
                key={intent}
                type="button"
                onClick={() => setForm({ ...form, intent })}
                className={`rounded-xl border px-4 py-2 text-xs font-bold ${
                  form.intent === intent
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                {intent}
              </button>
            ))}
          </div>

          {form.propertyCategory === 'RESIDENTIAL' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {BHK_OPTIONS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setForm({ ...form, bhk: b })}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      form.bhk === b
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {['Apartment', 'Independent House/Villa', 'Gated Community'].map(
                  (bt) => (
                    <button
                      key={bt}
                      type="button"
                      onClick={() => setForm({ ...form, buildingType: bt })}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                        form.buildingType === bt
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {bt}
                    </button>
                  ),
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                value={form.commercialType}
                onChange={(e) =>
                  setForm({ ...form, commercialType: e.target.value })
                }
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {COMMERCIAL_TYPES.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </select>
              <select
                value={form.buildingType}
                onChange={(e) =>
                  setForm({ ...form, buildingType: e.target.value })
                }
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {[
                  'Independent House',
                  'Business Park',
                  'Mall',
                  'Standalone Building',
                  'Independent Shop',
                ].map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={form.availableFrom}
                onChange={(e) =>
                  setForm({ ...form, availableFrom: e.target.value })
                }
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-3">
            <select
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Price / Monthly Rent (₹)"
              value={form.priceRupees || ''}
              onChange={(e) =>
                setForm({ ...form, priceRupees: Number(e.target.value) })
              }
              required
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="tel"
              placeholder="Contact Phone"
              value={form.contactPhone}
              onChange={(e) =>
                setForm({ ...form, contactPhone: e.target.value })
              }
              required
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <textarea
            rows={2}
            placeholder="Describe facing, furnishing, sq. yards, parking..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            required
            className="w-full rounded-xl border border-slate-200 p-3 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
          >
            Publish Property
          </button>
        </form>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {['ALL', 'RENT', 'SALE', 'FLATMATES'].map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setIntentFilter(f)}
            className={`rounded-full border px-4 py-1.5 text-xs font-semibold ${
              intentFilter === f
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Listings */}
      <div className="grid gap-4 md:grid-cols-2">
        {listings.map((item) => {
          const canModify = isAdmin || item.postedById === user?.id;
          return editingListing?.id === item.id ? (
            <div
              key={item.id}
              className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50/40 p-5"
            >
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={editingListing.intent}
                  onChange={(e) =>
                    setEditingListing({
                      ...editingListing,
                      intent: e.target.value as 'SALE' | 'RENT' | 'FLATMATES',
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="RENT">RENT</option>
                  <option value="SALE">SALE</option>
                  <option value="FLATMATES">FLATMATES</option>
                </select>
                <select
                  value={editingListing.city}
                  onChange={(e) =>
                    setEditingListing({
                      ...editingListing,
                      city: e.target.value,
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  value={editingListing.priceRupees}
                  onChange={(e) =>
                    setEditingListing({
                      ...editingListing,
                      priceRupees: Number(e.target.value),
                    })
                  }
                  placeholder="Price (₹)"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="tel"
                  value={editingListing.contactPhone}
                  onChange={(e) =>
                    setEditingListing({
                      ...editingListing,
                      contactPhone: e.target.value,
                    })
                  }
                  placeholder="Phone"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={editingListing.description}
                onChange={(e) =>
                  setEditingListing({
                    ...editingListing,
                    description: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Check className="h-3.5 w-3.5" /> Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingListing(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600"
                >
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              </div>
            </div>
          ) : (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    <Building2 className="h-3 w-3" /> {item.propertyCategory} •{' '}
                    {item.intent}
                  </span>
                  <h3 className="mt-2 text-base font-bold text-slate-900">
                    {item.bhk || item.commercialType} in {item.city}
                  </h3>
                </div>
                <div className="text-right text-base font-bold text-emerald-700">
                  {formatINR(item.pricePaise, false)}
                </div>
              </div>
              <p className="mt-2 text-sm text-slate-600">{item.description}</p>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>
                  Posted by {item.postedBy.name} • {item.buildingType}
                </span>
                <div className="flex items-center gap-1.5">
                  {canModify && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingListing({
                            id: item.id,
                            intent: item.intent as 'SALE' | 'RENT' | 'FLATMATES',
                            bhk: item.bhk || '2 BHK',
                            city: item.city,
                            priceRupees: Math.round(item.pricePaise / 100),
                            description: item.description,
                            contactPhone: item.contactPhone,
                          })
                        }
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"
                        title="Edit Listing"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                        title="Delete Listing"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <a
                    href={`tel:${item.contactPhone}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700"
                  >
                    <Phone className="h-3.5 w-3.5" /> Contact
                  </a>
                </div>
              </div>
            </div>
          );
        })}
        {listings.length === 0 && (
          <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No property listings yet. Click &ldquo;Post Your Property&rdquo; to
            add one!
          </div>
        )}
      </div>
    </div>
  );
}
