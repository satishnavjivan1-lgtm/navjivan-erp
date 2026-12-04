'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  History,
  Receipt,
  Upload,
} from 'lucide-react';
import { formatINR } from '@navjivan/shared';
import { useAuth } from '@/lib/auth-context';
import { apiFetch, uploadFile } from '@/lib/api';

interface LineItem {
  id: string;
  label: string;
  amountPaise: number;
}

interface InvoiceItem {
  id: string;
  invoiceNumber: string;
  title: string;
  billingPeriod: string;
  dueDate: string;
  totalPaise: number;
  remainingPaise: number;
  status: string;
  lineItems: LineItem[];
}

interface LedgerEntryItem {
  id: string;
  entryDate: string;
  title: string;
  refNumber: string;
  direction: 'DEBIT' | 'CREDIT';
  entryType: string;
  amountPaise: number;
  balanceAfterPaise: number;
}

interface HistoryResponse {
  transactions: Array<{
    id: string;
    amountPaise: number;
    paymentMethod: string;
    receiptNumber: string;
    status: string;
    paidAt: string;
  }>;
  proofs: Array<{
    id: string;
    amountPaise: number;
    paymentMode: string;
    referenceNumber: string;
    status: string;
    createdAt: string;
  }>;
}

type PaymentTab = 'DUES' | 'LEDGER' | 'ADVANCE';

export default function PaymentsPage() {
  const { token, activeFlatId } = useAuth();
  const [tab, setTab] = useState<PaymentTab>('DUES');
  const [showHistory, setShowHistory] = useState(false);

  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [ledger, setLedger] = useState<{
    openingBalancePaise: number;
    closingBalancePaise: number;
    entries: LedgerEntryItem[];
  }>({ openingBalancePaise: 0, closingBalancePaise: 0, entries: [] });

  const [advancePaise, setAdvancePaise] = useState(0);
  const [history, setHistory] = useState<HistoryResponse>({
    transactions: [],
    proofs: [],
  });

  const [showProofForm, setShowProofForm] = useState(false);
  const [proofForm, setProofForm] = useState({
    paymentMode: 'UPI',
    referenceNumber: '',
    proofUrl: 'https://navjivan-erp.local/proof-receipt.png',
    notes: '',
  });

  const [showCheckout, setShowCheckout] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<
    'UPI' | 'CARD' | 'NETBANKING' | 'WALLET'
  >('UPI');
  const [upiApp, setUpiApp] = useState('Google Pay');
  const [notice, setNotice] = useState<string | null>(null);

  const loadPaymentsData = useCallback(async () => {
    if (!token || !activeFlatId) return;
    const [duesRes, ledgerRes, advRes, histRes] = await Promise.all([
      apiFetch<{ totalDuePaise: number; invoices: InvoiceItem[] }>(
        `/api/payments/dues?flatId=${activeFlatId}`,
        { token },
      ),
      apiFetch<{
        openingBalancePaise: number;
        closingBalancePaise: number;
        entries: LedgerEntryItem[];
      }>(`/api/payments/ledger?flatId=${activeFlatId}`, { token }),
      apiFetch<{ flat: { advancePaise: number } | null }>(
        `/api/payments/advance?flatId=${activeFlatId}`,
        { token },
      ),
      apiFetch<HistoryResponse>(
        `/api/payments/history?flatId=${activeFlatId}`,
        { token },
      ),
    ]);
    setInvoices(duesRes.invoices);
    setSelectedIds(duesRes.invoices.map((i) => i.id));
    setLedger(ledgerRes);
    setAdvancePaise(advRes.flat?.advancePaise ?? 0);
    setHistory(histRes);
  }, [token, activeFlatId]);

  useEffect(() => {
    loadPaymentsData().catch(() => {});
  }, [loadPaymentsData]);

  const selectedTotalPaise = invoices
    .filter((i) => selectedIds.includes(i.id))
    .reduce((sum, i) => sum + i.remainingPaise, 0);

  const toggleInvoice = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleCheckout = async () => {
    if (!token || !activeFlatId || selectedIds.length === 0) return;
    const res = await apiFetch<{ transaction: { receiptNumber: string } }>(
      '/api/payments/checkout',
      {
        method: 'POST',
        token,
        body: JSON.stringify({
          flatId: activeFlatId,
          invoiceIds: selectedIds,
          paymentMethod,
          upiApp: paymentMethod === 'UPI' ? upiApp : undefined,
        }),
      },
    );
    setShowCheckout(false);
    setNotice(
      `Payment Successful! Receipt ${res.transaction.receiptNumber} generated & Ledger updated.`,
    );
    await loadPaymentsData();
  };

  const handleUploadProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeFlatId || selectedIds.length === 0) return;
    await apiFetch('/api/payments/proof', {
      method: 'POST',
      token,
      body: JSON.stringify({
        flatId: activeFlatId,
        invoiceIds: selectedIds,
        amountPaise: selectedTotalPaise,
        ...proofForm,
      }),
    });
    setShowProofForm(false);
    setProofForm({
      paymentMode: 'UPI',
      referenceNumber: '',
      proofUrl: 'https://navjivan-erp.local/proof-receipt.png',
      notes: '',
    });
    setNotice('Payment proof submitted for Society Admin verification.');
    await loadPaymentsData();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
          <p className="text-sm text-slate-500">
            Maintenance Dues, Ledger (with Solar Credits) &amp; Receipts
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <History className="h-4 w-4" />{' '}
          {showHistory ? 'Back to Bills' : 'History'}
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> {notice}
        </div>
      )}

      {showHistory ? (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">
              Payment Receipts
            </h2>
            <div className="mt-3 divide-y divide-slate-100">
              {history.transactions.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between py-3 text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {t.receiptNumber} ({t.paymentMethod})
                    </div>
                    <div className="text-xs text-slate-500">
                      {new Date(t.paidAt).toLocaleDateString()} • {t.status}
                    </div>
                  </div>
                  <div className="font-bold text-emerald-700">
                    {formatINR(t.amountPaise)}
                  </div>
                </div>
              ))}
              {history.transactions.length === 0 && (
                <p className="py-4 text-sm text-slate-500">
                  No completed transactions yet.
                </p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">
              Uploaded Payment Proofs
            </h2>
            <div className="mt-3 divide-y divide-slate-100">
              {history.proofs.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between py-3 text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      Ref: {p.referenceNumber} ({p.paymentMode})
                    </div>
                    <div className="text-xs text-slate-500">
                      Submitted {new Date(p.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-900">
                      {formatINR(p.amountPaise)}
                    </div>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                      {p.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <>
          {/* DUES / LEDGER / ADVANCE Tabs */}
          <div className="grid grid-cols-3 border-b border-slate-200 bg-white rounded-t-2xl">
            {(['DUES', 'LEDGER', 'ADVANCE'] as PaymentTab[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`border-b-2 py-3.5 text-xs font-bold tracking-wider transition ${
                  tab === t
                    ? 'border-rose-600 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {tab === 'DUES' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-700">
                    <Receipt className="h-5 w-5" />
                  </div>
                  <span className="text-sm font-semibold text-amber-800">
                    Total Dues
                  </span>
                </div>
                <span className="text-2xl font-bold text-slate-900">
                  {formatINR(
                    invoices.reduce((s, i) => s + i.remainingPaise, 0),
                  )}
                </span>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  INVOICE
                </div>
                {invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <label className="flex cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(inv.id)}
                          onChange={() => toggleInvoice(inv.id)}
                          className="mt-1 h-4 w-4 accent-emerald-700"
                        />
                        <div>
                          <div className="text-sm font-semibold text-slate-800">
                            {inv.title}
                          </div>
                          <div className="mt-0.5 text-lg font-bold text-slate-900">
                            {formatINR(inv.remainingPaise)}
                          </div>
                          <span className="mt-1 inline-block rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                            Due by{' '}
                            {new Date(inv.dueDate).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </span>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(expandedId === inv.id ? null : inv.id)
                        }
                        className="text-xs font-bold text-emerald-700 hover:underline"
                      >
                        {expandedId === inv.id ? 'HIDE BREAKUP' : 'VIEW BREAKUP'}
                      </button>
                    </div>

                    {expandedId === inv.id && (
                      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                        {inv.lineItems.map((li) => (
                          <div key={li.id} className="flex justify-between">
                            <span>{li.label}</span>
                            <span className="font-semibold">
                              {formatINR(li.amountPaise)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {invoices.length === 0 && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-sm font-semibold text-emerald-800">
                    All maintenance dues are paid!
                  </div>
                )}
              </div>

              {invoices.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">
                      Already Paid your dues?
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowProofForm((v) => !v)}
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 underline"
                    >
                      <Upload className="h-3.5 w-3.5" /> Upload Proof
                    </button>
                  </div>

                  {showProofForm && (
                    <form
                      onSubmit={handleUploadProof}
                      className="space-y-2.5 border-t border-slate-100 pt-3"
                    >
                      <div className="grid gap-2 sm:grid-cols-2">
                        <select
                          value={proofForm.paymentMode}
                          onChange={(e) =>
                            setProofForm({
                              ...proofForm,
                              paymentMode: e.target.value,
                            })
                          }
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        >
                          <option value="UPI">UPI</option>
                          <option value="NEFT">NEFT / IMPS</option>
                          <option value="CHEQUE">Cheque</option>
                          <option value="CASH">Cash</option>
                        </select>
                        <input
                          type="text"
                          placeholder="UTR / Reference Number"
                          value={proofForm.referenceNumber}
                          onChange={(e) =>
                            setProofForm({
                              ...proofForm,
                              referenceNumber: e.target.value,
                            })
                          }
                          required
                          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="block text-xs font-medium text-slate-600">
                          Upload Receipt Image / PDF (or paste URL)
                        </label>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file || !token) return;
                            const url = await uploadFile(file, token);
                            setProofForm((prev) => ({ ...prev, proofUrl: url }));
                            setNotice('Receipt uploaded! Ready to submit.');
                          }}
                          className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:font-semibold file:text-emerald-700"
                        />
                        <input
                          type="text"
                          placeholder="Receipt Image URL"
                          value={proofForm.proofUrl}
                          onChange={(e) =>
                            setProofForm({
                              ...proofForm,
                              proofUrl: e.target.value,
                            })
                          }
                          required
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full rounded-xl bg-slate-800 py-2.5 text-sm font-semibold text-white hover:bg-slate-900"
                      >
                        Submit Proof ({formatINR(selectedTotalPaise)})
                      </button>
                    </form>
                  )}

                  <button
                    type="button"
                    disabled={selectedTotalPaise <= 0}
                    onClick={() => setShowCheckout((v) => !v)}
                    className="w-full rounded-xl bg-emerald-700 py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-50"
                  >
                    Pay {formatINR(selectedTotalPaise)}
                  </button>

                  {showCheckout && (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                          <CreditCard className="h-4 w-4 text-emerald-700" />{' '}
                          Choose Payment Method
                        </span>
                        <span className="font-bold text-slate-900">
                          {formatINR(selectedTotalPaise)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {(['UPI', 'CARD', 'NETBANKING', 'WALLET'] as const).map(
                          (m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setPaymentMethod(m)}
                              className={`rounded-lg border py-2 text-xs font-bold ${
                                paymentMethod === m
                                  ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-white text-slate-700'
                              }`}
                            >
                              {m}
                            </button>
                          ),
                        )}
                      </div>
                      {paymentMethod === 'UPI' && (
                        <div className="flex flex-wrap gap-2">
                          {['Google Pay', 'PhonePe', 'BHIM', 'Paytm', 'Scan QR'].map(
                            (app) => (
                              <button
                                key={app}
                                type="button"
                                onClick={() => setUpiApp(app)}
                                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                                  upiApp === app
                                    ? 'border-rose-500 bg-rose-50 text-rose-700'
                                    : 'border-slate-200 bg-white text-slate-600'
                                }`}
                              >
                                {app}
                              </button>
                            ),
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={handleCheckout}
                        className="w-full rounded-xl bg-rose-600 py-3 text-sm font-bold text-white hover:bg-rose-700"
                      >
                        Confirm &amp; Pay {formatINR(selectedTotalPaise)}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'LEDGER' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">
                <span>Opening Balance:</span>
                <span>{formatINR(ledger.openingBalancePaise)}</span>
              </div>

              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                {ledger.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-3 p-4"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {new Date(entry.entryDate).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                      <div className="mt-0.5 text-sm text-slate-700">
                        {entry.title}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Ref Number : {entry.refNumber}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {formatINR(entry.amountPaise)}
                      </span>
                      {entry.direction === 'CREDIT' ? (
                        <ArrowUpRight className="h-4 w-4 text-rose-600" />
                      ) : (
                        <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-900">
                <span>Closing Balance:</span>
                <span>{formatINR(ledger.closingBalancePaise)}</span>
              </div>
            </div>
          )}

          {tab === 'ADVANCE' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
              <div className="text-xs font-semibold uppercase text-slate-500">
                Advance Credit Balance
              </div>
              <div className="mt-2 text-3xl font-bold text-emerald-700">
                {formatINR(advancePaise)}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Any advance payments or excess solar credits appear here.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
