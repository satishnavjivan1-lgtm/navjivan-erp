'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Plus } from 'lucide-react';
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
        {amenities.map((a) => (
          <div
            key={a.id}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-base font-bold text-slate-900">
                  {a.name}
                </div>
                <div className="text-xs text-slate-500">
                  Fee: {a.feePaise > 0 ? formatINR(a.feePaise) : 'Free'} •
                  Capacity {a.maxCapacity}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleBook(a.id)}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Book Slot
              </button>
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
        ))}
      </div>
    </div>
  );
}
