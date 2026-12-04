'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, Receipt, ShieldCheck, Trash2, Users } from 'lucide-react';
import { formatINR } from '@navjivan/shared';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface WingItem {
  id: string;
  name: string;
  _count: { flats: number };
}

interface FlatItem {
  id: string;
  flatNumber: string;
  unitType: string;
  floor: number;
  areaSqFt: number;
  wing: { name: string };
}

interface ResidentMappingItem {
  id: string;
  residentType: string;
  committeeRole: string | null;
  approvalStatus: string;
  user: { id: string; name: string; phone: string; role: string };
  flat: { id: string; flatNumber: string };
}

interface ContactItem {
  id: string;
  category: string;
  name: string;
  phone: string;
  roleTitle: string | null;
}

interface ProofItem {
  id: string;
  amountPaise: number;
  paymentMode: string;
  referenceNumber: string;
  proofUrl: string;
  status: string;
  flat: { flatNumber: string };
  submittedBy: { name: string; phone: string };
}

export default function AdminErpPage() {
  const { token, user, activeMapping } = useAuth();
  const societyId = activeMapping?.flat.societyId;

  const [wings, setWings] = useState<WingItem[]>([]);
  const [flats, setFlats] = useState<FlatItem[]>([]);
  const [residents, setResidents] = useState<ResidentMappingItem[]>([]);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [proofs, setProofs] = useState<ProofItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [bulkBill, setBulkBill] = useState({
    title: 'Monthly Maintenance',
    billingPeriod: 'Jan 2027',
    dueDate: '2027-01-15',
    baseAmountRupees: 1500,
    solarCreditRupees: 500,
  });

  const [newWingName, setNewWingName] = useState('');
  const [newFlat, setNewFlat] = useState({
    wingId: '',
    flatNumber: '',
    floor: 1,
    areaSqFt: 1110,
    unitType: '2 BHK',
  });
  const [newResident, setNewResident] = useState({
    name: '',
    phone: '',
    flatId: '',
    residentType: 'OWNER',
    committeeRole: '',
  });
  const [newContact, setNewContact] = useState({
    category: 'HOUSEKEEPING',
    name: '',
    phone: '',
    roleTitle: '',
  });

  const isAdmin =
    user?.role === 'SUPER_ADMIN' || user?.role === 'COMMITTEE_ADMIN';

  const loadAll = useCallback(async () => {
    if (!token || !societyId || !isAdmin) return;
    const [w, f, r, c, p] = await Promise.all([
      apiFetch<{ wings: WingItem[] }>(
        `/api/admin/societies/${societyId}/wings`,
        { token },
      ),
      apiFetch<{ flats: FlatItem[] }>(
        `/api/admin/societies/${societyId}/flats`,
        { token },
      ),
      apiFetch<{ residents: ResidentMappingItem[] }>(
        `/api/admin/societies/${societyId}/residents`,
        { token },
      ),
      apiFetch<{ contacts: ContactItem[] }>(
        `/api/societies/${societyId}/contacts`,
        { token },
      ),
      apiFetch<{ proofs: ProofItem[] }>(
        `/api/admin/societies/${societyId}/payment-proofs`,
        { token },
      ),
    ]);
    setWings(w.wings);
    setFlats(f.flats);
    setResidents(r.residents);
    setContacts(c.contacts);
    setProofs(p.proofs);
    if (w.wings[0] && !newFlat.wingId) {
      setNewFlat((prev) => ({ ...prev, wingId: w.wings[0].id }));
    }
    if (f.flats[0] && !newResident.flatId) {
      setNewResident((prev) => ({ ...prev, flatId: f.flats[0].id }));
    }
  }, [token, societyId, isAdmin, newFlat.wingId, newResident.flatId]);

  useEffect(() => {
    loadAll().catch(() => {});
  }, [loadAll]);

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        Access restricted to Society Committee Admins. Login with Chairman Admin
        demo account (`9825000001`) to test the Admin ERP Console.
      </div>
    );
  }

  const handleAddWing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId) return;
    await apiFetch(`/api/admin/societies/${societyId}/wings`, {
      method: 'POST',
      token,
      body: JSON.stringify({ name: newWingName }),
    });
    setNewWingName('');
    setMessage('Wing created');
    await loadAll();
  };

  const handleAddFlat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId) return;
    await apiFetch(`/api/admin/societies/${societyId}/flats`, {
      method: 'POST',
      token,
      body: JSON.stringify(newFlat),
    });
    setNewFlat((prev) => ({ ...prev, flatNumber: '' }));
    setMessage('Flat created');
    await loadAll();
  };

  const handleOnboardResident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId) return;
    await apiFetch(`/api/admin/societies/${societyId}/residents`, {
      method: 'POST',
      token,
      body: JSON.stringify({
        ...newResident,
        committeeRole: newResident.committeeRole || null,
      }),
    });
    setNewResident((prev) => ({
      ...prev,
      name: '',
      phone: '',
      committeeRole: '',
    }));
    setMessage('Resident onboarded & approved');
    await loadAll();
  };

  const handleRoleChange = async (
    mappingId: string,
    committeeRole: string,
  ) => {
    if (!token) return;
    await apiFetch(`/api/admin/residents/${mappingId}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ committeeRole: committeeRole || null }),
    });
    setMessage('Committee role updated');
    await loadAll();
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId) return;
    await apiFetch(`/api/admin/societies/${societyId}/contacts`, {
      method: 'POST',
      token,
      body: JSON.stringify(newContact),
    });
    setNewContact({
      category: 'HOUSEKEEPING',
      name: '',
      phone: '',
      roleTitle: '',
    });
    setMessage('Contact added');
    await loadAll();
  };

  const handleDeleteContact = async (contactId: string) => {
    if (!token) return;
    await apiFetch(`/api/admin/contacts/${contactId}`, {
      method: 'DELETE',
      token,
    });
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Navjivan ERP — Admin Console
          </h1>
          <p className="text-sm text-slate-500">
            Manage Wings, Flats, Residents, Committee Roles &amp; Society
            Contacts
          </p>
        </div>
        {message && (
          <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
            {message}
          </span>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Wings" value={wings.length} />
        <StatCard label="Flats" value={flats.length} />
        <StatCard label="Residents" value={residents.length} />
        <StatCard label="Contacts" value={contacts.length} />
      </div>

      {/* Wings & Flats Forms */}
      <div className="grid gap-4 md:grid-cols-2">
        <form
          onSubmit={handleAddWing}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Building2 className="h-4 w-4 text-emerald-600" /> Add Wing / Block
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={newWingName}
              onChange={(e) => setNewWingName(e.target.value)}
              placeholder="e.g. A, B, K"
              required
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {wings.map((w) => (
              <span
                key={w.id}
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                Wing {w.name} ({w._count.flats})
              </span>
            ))}
          </div>
        </form>

        <form
          onSubmit={handleAddFlat}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Building2 className="h-4 w-4 text-emerald-600" /> Add Flat
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newFlat.wingId}
              onChange={(e) =>
                setNewFlat({ ...newFlat, wingId: e.target.value })
              }
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              {wings.map((w) => (
                <option key={w.id} value={w.id}>
                  Wing {w.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newFlat.flatNumber}
              onChange={(e) =>
                setNewFlat({ ...newFlat, flatNumber: e.target.value })
              }
              placeholder="Flat No (e.g. J-203)"
              required
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              value={newFlat.areaSqFt}
              onChange={(e) =>
                setNewFlat({ ...newFlat, areaSqFt: Number(e.target.value) })
              }
              placeholder="Area sq.ft"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Create Flat
            </button>
          </div>
        </form>
      </div>

      {/* Resident Onboarding & Committee Role Assignment */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Users className="h-4 w-4 text-emerald-600" /> Onboard Resident &amp;
          Committee Roles
        </h2>
        <form
          onSubmit={handleOnboardResident}
          className="grid gap-2 sm:grid-cols-5"
        >
          <input
            type="text"
            placeholder="Full Name"
            value={newResident.name}
            onChange={(e) =>
              setNewResident({ ...newResident, name: e.target.value })
            }
            required
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="tel"
            placeholder="10-digit Phone"
            value={newResident.phone}
            onChange={(e) =>
              setNewResident({ ...newResident, phone: e.target.value })
            }
            required
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={newResident.flatId}
            onChange={(e) =>
              setNewResident({ ...newResident, flatId: e.target.value })
            }
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            {flats.map((f) => (
              <option key={f.id} value={f.id}>
                {f.flatNumber}
              </option>
            ))}
          </select>
          <select
            value={newResident.committeeRole}
            onChange={(e) =>
              setNewResident({ ...newResident, committeeRole: e.target.value })
            }
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">Regular Resident</option>
            <option value="CHAIRMAN">Chairman</option>
            <option value="SECRETARY">Secretary</option>
            <option value="TREASURER">Treasurer</option>
            <option value="MEMBER">Committee Member</option>
          </select>
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Onboard
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2">Name</th>
                <th className="py-2">Phone</th>
                <th className="py-2">Flat</th>
                <th className="py-2">Type</th>
                <th className="py-2">Committee Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {residents.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 font-medium text-slate-900">
                    {r.user.name}
                  </td>
                  <td className="py-2.5 text-slate-600">{r.user.phone}</td>
                  <td className="py-2.5 font-semibold text-slate-800">
                    {r.flat.flatNumber}
                  </td>
                  <td className="py-2.5 text-xs text-slate-600">
                    {r.residentType}
                  </td>
                  <td className="py-2.5">
                    <select
                      value={r.committeeRole || ''}
                      onChange={(e) => handleRoleChange(r.id, e.target.value)}
                      className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    >
                      <option value="">None</option>
                      <option value="CHAIRMAN">Chairman</option>
                      <option value="SECRETARY">Secretary</option>
                      <option value="TREASURER">Treasurer</option>
                      <option value="MEMBER">Member</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Society Contacts Manager */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-emerald-600" /> Manage Society
          Contacts
        </h2>
        <form
          onSubmit={handleAddContact}
          className="grid gap-2 sm:grid-cols-5"
        >
          <select
            value={newContact.category}
            onChange={(e) =>
              setNewContact({ ...newContact, category: e.target.value })
            }
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="EMERGENCY">Emergency</option>
            <option value="SECURITY">Security</option>
            <option value="HOUSEKEEPING">Housekeeping</option>
            <option value="CAR_CLEANING">Car Cleaning</option>
            <option value="MAINTENANCE">Maintenance</option>
          </select>
          <input
            type="text"
            placeholder="Name"
            value={newContact.name}
            onChange={(e) =>
              setNewContact({ ...newContact, name: e.target.value })
            }
            required
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="tel"
            placeholder="Phone"
            value={newContact.phone}
            onChange={(e) =>
              setNewContact({ ...newContact, phone: e.target.value })
            }
            required
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Role Title"
            value={newContact.roleTitle}
            onChange={(e) =>
              setNewContact({ ...newContact, roleTitle: e.target.value })
            }
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Add Contact
          </button>
        </form>

        <div className="divide-y divide-slate-100">
          {contacts.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between py-2.5 text-sm"
            >
              <div>
                <span className="font-semibold text-slate-900">{c.name}</span>{' '}
                <span className="text-slate-500">({c.phone})</span>
                <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                  {c.category}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteContact(c.id)}
                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Bulk Billing & Payment Proof Verification */}
      <div className="grid gap-4 md:grid-cols-2">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!token || !societyId) return;
            const res = await apiFetch<{ generatedCount: number }>(
              `/api/admin/societies/${societyId}/invoices/bulk-generate`,
              {
                method: 'POST',
                token,
                body: JSON.stringify({
                  title: bulkBill.title,
                  billingPeriod: bulkBill.billingPeriod,
                  dueDate: new Date(bulkBill.dueDate).toISOString(),
                  baseAmountPaise: Math.round(bulkBill.baseAmountRupees * 100),
                  solarCreditPaise: Math.round(bulkBill.solarCreditRupees * 100),
                }),
              },
            );
            setMessage(
              `Generated ${res.generatedCount} maintenance invoices!`,
            );
          }}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Receipt className="h-4 w-4 text-emerald-600" /> 1-Click Monthly
            Invoice Generator
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={bulkBill.title}
              onChange={(e) =>
                setBulkBill({ ...bulkBill, title: e.target.value })
              }
              placeholder="Bill Title"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={bulkBill.billingPeriod}
              onChange={(e) =>
                setBulkBill({ ...bulkBill, billingPeriod: e.target.value })
              }
              placeholder="Period (e.g. Jan 2027)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              value={bulkBill.baseAmountRupees}
              onChange={(e) =>
                setBulkBill({
                  ...bulkBill,
                  baseAmountRupees: Number(e.target.value),
                })
              }
              placeholder="Base Charge (₹)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="number"
              value={bulkBill.solarCreditRupees}
              onChange={(e) =>
                setBulkBill({
                  ...bulkBill,
                  solarCreditRupees: Number(e.target.value),
                })
              }
              placeholder="Solar Credit (₹)"
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Generate Bills for All Flats
          </button>
        </form>

        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">
            Payment Proof Verification Queue
          </h2>
          <div className="divide-y divide-slate-100">
            {proofs.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    Flat {p.flat.flatNumber} • {formatINR(p.amountPaise)}
                  </div>
                  <div className="text-xs text-slate-500">
                    {p.submittedBy.name} • {p.paymentMode} Ref:{' '}
                    {p.referenceNumber} ({p.status})
                  </div>
                </div>
                {p.status === 'PENDING' && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!token) return;
                        await apiFetch(
                          `/api/admin/payment-proofs/${p.id}/review`,
                          {
                            method: 'PATCH',
                            token,
                            body: JSON.stringify({ decision: 'APPROVED' }),
                          },
                        );
                        setMessage('Payment proof approved & ledger updated');
                        await loadAll();
                      }}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!token) return;
                        await apiFetch(
                          `/api/admin/payment-proofs/${p.id}/review`,
                          {
                            method: 'PATCH',
                            token,
                            body: JSON.stringify({ decision: 'REJECTED' }),
                          },
                        );
                        setMessage('Payment proof rejected');
                        await loadAll();
                      }}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
            {proofs.length === 0 && (
              <p className="py-3 text-xs text-slate-500">
                No payment proofs submitted yet.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
    </div>
  );
}
