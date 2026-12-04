'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Star, Tag, Trash2, Wrench } from 'lucide-react';
import { formatINR } from '@navjivan/shared';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface ServiceCategory {
  id: string;
  name: string;
  slug: string;
  basePricePaise: number;
  rating: number;
  description: string | null;
}

interface BookingItem {
  id: string;
  flatNumber: string;
  scheduledDate: string;
  timeSlot: string;
  couponCode: string | null;
  finalPaise: number;
  status: string;
  category: { name: string };
}

export default function ServicesPage() {
  const { token, activeMapping } = useAuth();
  const [services, setServices] = useState<ServiceCategory[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [selectedService, setSelectedService] =
    useState<ServiceCategory | null>(null);
  const [couponCode, setCouponCode] = useState('NEWCLEAN10');
  const [scheduledDate, setScheduledDate] = useState('2027-01-22');
  const [timeSlot, setTimeSlot] = useState('10:00 AM - 12:00 PM');
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    const [s, b] = await Promise.all([
      apiFetch<{ services: ServiceCategory[] }>('/api/marketplace/services', {
        token,
      }),
      apiFetch<{ bookings: BookingItem[] }>('/api/marketplace/bookings', {
        token,
      }),
    ]);
    setServices(s.services);
    setBookings(b.bookings);
  }, [token]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedService) return;
    await apiFetch('/api/marketplace/bookings', {
      method: 'POST',
      token,
      body: JSON.stringify({
        categoryId: selectedService.id,
        flatNumber: activeMapping?.flat.flatNumber || 'A-101',
        scheduledDate: new Date(scheduledDate).toISOString(),
        timeSlot,
        couponCode,
      }),
    });
    setNotice(`Booked ${selectedService.name}!`);
    setSelectedService(null);
    await loadData();
  };

  const handleDeleteBooking = async (bookingId: string) => {
    if (!token || !window.confirm('Cancel and remove this booking?')) return;
    await apiFetch(`/api/marketplace/bookings/${bookingId}`, {
      method: 'DELETE',
      token,
    });
    setNotice('Booking cancelled');
    await loadData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <Wrench className="h-6 w-6 text-emerald-600" /> Home Services
        </h1>
        <p className="text-sm text-slate-500">
          Cleaning, Painting, AC &amp; Appliance Repair, Plumbing &amp; Packers
        </p>
      </div>

      {/* Promo Coupon Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
        <div className="flex items-center gap-3">
          <Tag className="h-5 w-5 text-emerald-700" />
          <div>
            <div className="text-sm font-bold text-emerald-900">
              10% off on your first booking!
            </div>
            <div className="text-xs text-emerald-700">
              Use code <span className="font-mono font-bold">NEWCLEAN10</span>{' '}
              at checkout
            </div>
          </div>
        </div>
        <span className="rounded-lg border border-emerald-300 bg-white px-3 py-1 font-mono text-xs font-bold text-emerald-800">
          NEWCLEAN10
        </span>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> {notice}
        </div>
      )}

      {/* Services Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {services.map((s) => (
          <div
            key={s.id}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-slate-900">
                  {s.name}
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  {s.rating.toFixed(1)}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">{s.description}</p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-sm font-bold text-slate-900">
                Starting @ {formatINR(s.basePricePaise, false)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedService(s)}
                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Book Now
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Booking Modal/Form */}
      {selectedService && (
        <form
          onSubmit={handleBook}
          className="space-y-3 rounded-2xl border-2 border-emerald-300 bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Schedule: {selectedService.name}
            </h2>
            <button
              type="button"
              onClick={() => setSelectedService(null)}
              className="text-xs font-semibold text-slate-500"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="10:00 AM - 12:00 PM">10:00 AM - 12:00 PM</option>
              <option value="02:00 PM - 04:00 PM">02:00 PM - 04:00 PM</option>
              <option value="04:00 PM - 06:00 PM">04:00 PM - 06:00 PM</option>
            </select>
            <input
              type="text"
              placeholder="Coupon Code"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
          >
            Confirm Booking
          </button>
        </form>
      )}

      {/* My Bookings */}
      {bookings.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">My Bookings</h2>
          <div className="mt-3 divide-y divide-slate-100">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    {b.category.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    Flat {b.flatNumber} •{' '}
                    {new Date(b.scheduledDate).toLocaleDateString()} •{' '}
                    {b.timeSlot}
                    {b.couponCode ? ` • Coupon ${b.couponCode}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-emerald-700">
                    {formatINR(b.finalPaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteBooking(b.id)}
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                    title="Cancel Booking"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
