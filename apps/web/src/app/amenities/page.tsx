'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { formatINR } from '@navjivan/shared';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface AmenityItem {
  id: string;
  name: string;
  description: string | null;
  feePaise: number;
  maxCapacity: number;
  bookings: Array<{
    id: string;
    bookingDate: string;
    timeSlot: string;
    flat: { flatNumber: string };
  }>;
}

export default function AmenitiesPage() {
  const { token, user, activeFlatId, activeMapping } = useAuth();
  const societyId = activeMapping?.flat.societyId;
  const isAdmin =
    user?.role === 'COMMITTEE_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [amenities, setAmenities] = useState<AmenityItem[]>([]);
  const [newName, setNewName] = useState('');
  const [newFeeRupees, setNewFeeRupees] = useState(0);
  const [bookingDate, setBookingDate] = useState('2027-01-25');
  const [timeSlot, setTimeSlot] = useState('18:00 - 20:00');
  const [notice, setNotice] = useState<string | null>(null);
  const [editingAmenity, setEditingAmenity] = useState<{
    id: string;
    name: string;
    feeRupees: number;
    maxCapacity: number;
    description: string;
  } | null>(null);

  const loadAmenities = useCallback(async () => {
    if (!token || !societyId) return;
    const res = await apiFetch<{ amenities: AmenityItem[] }>(
      `/api/community/amenities?societyId=${societyId}`,
      { token },
    );
    setAmenities(res.amenities);
  }, [token, societyId]);

  useEffect(() => {
    loadAmenities().catch(() => {});
  }, [loadAmenities]);

  const handleAddAmenity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId) return;
    await apiFetch('/api/community/amenities', {
      method: 'POST',
      token,
      body: JSON.stringify({
        societyId,
        name: newName,
        feePaise: Math.round(newFeeRupees * 100),
      }),
    });
    setNewName('');
    setNewFeeRupees(0);
    await loadAmenities();
  };

  const handleBook = async (amenityId: string) => {
    if (!token || !activeFlatId) return;
    await apiFetch(`/api/community/amenities/${amenityId}/book`, {
      method: 'POST',
      token,
      body: JSON.stringify({
        flatId: activeFlatId,
        bookingDate: new Date(bookingDate).toISOString(),
        timeSlot,
      }),
    });
    setNotice('Amenity slot booked!');
    await loadAmenities();
  };

  const handleSaveAmenity = async () => {
    if (!token || !editingAmenity) return;
    await apiFetch(`/api/community/amenities/${editingAmenity.id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        name: editingAmenity.name.trim(),
        feePaise: Math.round(Number(editingAmenity.feeRupees) * 100),
        maxCapacity: Number(editingAmenity.maxCapacity),
        description: editingAmenity.description.trim() || undefined,
      }),
    });
    setEditingAmenity(null);
    setNotice('Amenity updated');
    await loadAmenities();
  };

  const handleDeleteAmenity = async (a: AmenityItem) => {
    if (!token || !window.confirm(`Delete amenity "${a.name}"?`)) return;
    await apiFetch(`/api/community/amenities/${a.id}`, {
      method: 'DELETE',
      token,
    });
    setNotice(`Deleted ${a.name}`);
    await loadAmenities();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <Calendar className="h-6 w-6 text-emerald-600" /> Amenities Booking
        </h1>
        <p className="text-sm text-slate-500">
          Book clubhouse, banquet hall, gym &amp; shared spaces
        </p>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">
          {notice}
        </div>
      )}

      {isAdmin && (
        <form
          onSubmit={handleAddAmenity}
          className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-4"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Amenity Name (e.g. Clubhouse)"
            required
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            value={newFeeRupees}
            onChange={(e) => setNewFeeRupees(Number(e.target.value))}
            placeholder="Fee (₹)"
            className="w-28 rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Add Amenity
          </button>
        </form>
      )}

      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <input
          type="date"
          value={bookingDate}
          onChange={(e) => setBookingDate(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <select
          value={timeSlot}
          onChange={(e) => setTimeSlot(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="07:00 - 09:00">07:00 - 09:00</option>
          <option value="18:00 - 20:00">18:00 - 20:00</option>
          <option value="20:00 - 22:00">20:00 - 22:00</option>
        </select>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {amenities.map((a) =>
          editingAmenity?.id === a.id ? (
            <div
              key={a.id}
              className="space-y-2 rounded-2xl border border-emerald-300 bg-emerald-50/40 p-5"
            >
              <input
                type="text"
                value={editingAmenity.name}
                onChange={(e) =>
                  setEditingAmenity({ ...editingAmenity, name: e.target.value })
                }
                placeholder="Amenity Name"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  value={editingAmenity.feeRupees}
                  onChange={(e) =>
                    setEditingAmenity({
                      ...editingAmenity,
                      feeRupees: Number(e.target.value),
                    })
                  }
                  placeholder="Fee (₹)"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  value={editingAmenity.maxCapacity}
                  onChange={(e) =>
                    setEditingAmenity({
                      ...editingAmenity,
                      maxCapacity: Number(e.target.value),
                    })
                  }
                  placeholder="Capacity"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveAmenity}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Check className="h-3.5 w-3.5" /> Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingAmenity(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600"
                >
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              </div>
            </div>
          ) : (
            <div
              key={a.id}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-base font-bold text-slate-900">
                    {a.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    Fee: {a.feePaise > 0 ? formatINR(a.feePaise) : 'Free'} •
                    Capacity {a.maxCapacity}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingAmenity({
                            id: a.id,
                            name: a.name,
                            feeRupees: Math.round(a.feePaise / 100),
                            maxCapacity: a.maxCapacity,
                            description: a.description || '',
                          })
                        }
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"
                        title="Edit Amenity"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAmenity(a)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                        title="Delete Amenity"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleBook(a.id)}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Book Slot
                  </button>
                </div>
              </div>
              {a.bookings.length > 0 && (
                <div className="border-t border-slate-100 pt-2 text-xs text-slate-600">
                  Upcoming:{' '}
                  {a.bookings
                    .slice(0, 3)
                    .map(
                      (b) =>
                        `${b.flat.flatNumber} (${new Date(b.bookingDate).toLocaleDateString()} ${b.timeSlot})`,
                    )
                    .join(', ')}
                </div>
              )}
            </div>
          ),
        )}
      </div>
    </div>
  );
}
