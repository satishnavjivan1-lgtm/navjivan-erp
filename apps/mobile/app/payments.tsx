import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { formatINR } from '@navjivan/shared';
import { useMobileAuth } from '../src/lib/auth-context';
import { apiFetch } from '../src/lib/api';

interface InvoiceItem {
  id: string;
  title: string;
  remainingPaise: number;
  dueDate: string;
}

interface LedgerItem {
  id: string;
  entryDate: string;
  title: string;
  refNumber: string;
  direction: 'DEBIT' | 'CREDIT';
  amountPaise: number;
}

export default function MobilePaymentsScreen() {
  const { token, activeFlatId } = useMobileAuth();
  const [tab, setTab] = useState<'DUES' | 'LEDGER' | 'ADVANCE'>('DUES');
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [totalDuePaise, setTotalDuePaise] = useState(0);
  const [ledger, setLedger] = useState<{
    openingBalancePaise: number;
    closingBalancePaise: number;
    entries: LedgerItem[];
  }>({ openingBalancePaise: 0, closingBalancePaise: 0, entries: [] });
  const [refInput, setRefInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!token || !activeFlatId) return;
    const [d, l] = await Promise.all([
      apiFetch<{ totalDuePaise: number; invoices: InvoiceItem[] }>(
        `/api/payments/dues?flatId=${activeFlatId}`,
        { token },
      ),
      apiFetch<{
        openingBalancePaise: number;
        closingBalancePaise: number;
        entries: LedgerItem[];
      }>(`/api/payments/ledger?flatId=${activeFlatId}`, { token }),
    ]);
    setInvoices(d.invoices);
    setTotalDuePaise(d.totalDuePaise);
    setLedger(l);
  }, [token, activeFlatId]);

  useEffect(() => {
    loadData().catch(() => {});
  }, [loadData]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const handlePayNow = async () => {
    if (!token || !activeFlatId || invoices.length === 0 || busyAction) return;
    setBusyAction('pay');
    try {
      const res = await apiFetch<{ transaction: { receiptNumber: string } }>(
        '/api/payments/checkout',
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            flatId: activeFlatId,
            invoiceIds: invoices.map((i) => i.id),
            paymentMethod: 'UPI',
            upiApp: 'Google Pay',
          }),
        },
      );
      setNotice(`Paid! Receipt: ${res.transaction.receiptNumber}`);
      await loadData();
    } catch (err) {
      Alert.alert(
        'Payment Failed',
        err instanceof Error ? err.message : 'Could not complete payment',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitProof = async () => {
    if (!token || !activeFlatId || invoices.length === 0 || busyAction) return;
    if (refInput.trim().length < 3) {
      Alert.alert('Enter Reference', 'Please enter valid UTR / reference number.');
      return;
    }
    setBusyAction('proof');
    try {
      await apiFetch('/api/payments/proof', {
        method: 'POST',
        token,
        body: JSON.stringify({
          flatId: activeFlatId,
          invoiceIds: invoices.map((i) => i.id),
          amountPaise: totalDuePaise,
          paymentMode: 'UPI',
          referenceNumber: refInput.trim(),
          proofUrl: 'https://navjivan-erp.local/proof.jpg',
        }),
      });
      setRefInput('');
      setNotice('Payment proof submitted for verification.');
    } catch (err) {
      Alert.alert(
        'Submit Failed',
        err instanceof Error ? err.message : 'Could not submit proof',
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <Pressable
            hitSlop={10}
            onPress={handleBack}
            style={({ pressed }) => [
              styles.backBtn,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={styles.backText}>‹ Back</Text>
          </Pressable>
          <Text style={styles.title}>Payments</Text>
        </View>

        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <View style={styles.tabRow}>
          {(['DUES', 'LEDGER', 'ADVANCE'] as const).map((t) => (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              style={[styles.tabBtn, tab === t && styles.tabBtnActive]}
            >
              <Text
                style={[styles.tabText, tab === t && styles.tabTextActive]}
              >
                {t}
              </Text>
            </Pressable>
          ))}
        </View>

        {tab === 'DUES' && (
          <View style={styles.section}>
            <View style={styles.totalCard}>
              <Text style={styles.totalLabel}>Total Dues</Text>
              <Text style={styles.totalValue}>{formatINR(totalDuePaise)}</Text>
            </View>
            {invoices.map((inv) => (
              <View key={inv.id} style={styles.invoiceCard}>
                <Text style={styles.invTitle}>{inv.title}</Text>
                <Text style={styles.invAmt}>
                  {formatINR(inv.remainingPaise)}
                </Text>
              </View>
            ))}
            {invoices.length > 0 && (
              <>
                <Pressable
                  disabled={busyAction === 'pay'}
                  style={({ pressed }) => [
                    styles.payBtn,
                    (busyAction === 'pay' || pressed) && { opacity: 0.7 },
                  ]}
                  onPress={handlePayNow}
                >
                  <Text style={styles.payBtnText}>
                    {busyAction === 'pay'
                      ? 'Processing...'
                      : `Pay ${formatINR(totalDuePaise)} via UPI`}
                  </Text>
                </Pressable>
                <View style={styles.proofBox}>
                  <Text style={styles.proofTitle}>
                    Already Paid? Submit UTR / Ref No
                  </Text>
                  <TextInput
                    value={refInput}
                    onChangeText={setRefInput}
                    placeholder="UTR / Reference Number"
                    style={styles.input}
                  />
                  <Pressable
                    disabled={busyAction === 'proof'}
                    style={({ pressed }) => [
                      styles.proofBtn,
                      (busyAction === 'proof' || pressed) && { opacity: 0.7 },
                    ]}
                    onPress={handleSubmitProof}
                  >
                    <Text style={styles.payBtnText}>
                      {busyAction === 'proof' ? 'Uploading...' : 'Upload Proof'}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        )}

        {tab === 'LEDGER' && (
          <View style={styles.section}>
            <Text style={styles.balanceBar}>
              Opening Balance: {formatINR(ledger.openingBalancePaise)}
            </Text>
            {ledger.entries.map((e) => (
              <View key={e.id} style={styles.ledgerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.invTitle}>{e.title}</Text>
                  <Text style={styles.refText}>Ref: {e.refNumber}</Text>
                </View>
                <Text
                  style={[
                    styles.ledgerAmt,
                    { color: e.direction === 'CREDIT' ? '#059669' : '#e11d48' },
                  ]}
                >
                  {formatINR(e.amountPaise)}
                </Text>
              </View>
            ))}
            <Text style={styles.balanceBar}>
              Closing Balance: {formatINR(ledger.closingBalancePaise)}
            </Text>
          </View>
        )}

        {tab === 'ADVANCE' && (
          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>Advance Balance</Text>
            <Text style={styles.totalValue}>{formatINR(0)}</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, gap: 14 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  backText: { fontSize: 15, fontWeight: '700', color: '#059669' },
  title: { fontSize: 20, fontWeight: '700', color: '#0f172a' },
  notice: {
    backgroundColor: '#ecfdf5',
    color: '#065f46',
    padding: 12,
    borderRadius: 10,
    fontWeight: '600',
  },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: '#0f172a' },
  tabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  tabTextActive: { color: '#ffffff' },
  section: { gap: 10 },
  totalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  totalLabel: { fontSize: 14, fontWeight: '600', color: '#b45309' },
  totalValue: { fontSize: 20, fontWeight: '700', color: '#0f172a' },
  invoiceCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  invTitle: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  invAmt: { marginTop: 4, fontSize: 17, fontWeight: '700', color: '#0f172a' },
  payBtn: {
    backgroundColor: '#047857',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  payBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  proofBox: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  proofTitle: { fontSize: 13, fontWeight: '600', color: '#334155' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 10,
  },
  proofBtn: {
    backgroundColor: '#1e293b',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  balanceBar: {
    backgroundColor: '#e2e8f0',
    padding: 12,
    borderRadius: 10,
    fontWeight: '700',
    color: '#0f172a',
  },
  ledgerRow: {
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  refText: { fontSize: 11, color: '#64748b', marginTop: 2 },
  ledgerAmt: { fontSize: 14, fontWeight: '700' },
});
