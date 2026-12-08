import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMobileAuth } from '../../src/lib/auth-context';
import { apiFetch } from '../../src/lib/api';

interface ContactItem {
  id: string;
  category: string;
  name: string;
  phone: string;
  roleTitle: string | null;
}

interface CommitteeMember {
  id: string;
  name: string;
  phone: string;
  flatNumber: string;
  committeeRole: string;
}

const CATEGORIES = ['ALL', 'EMERGENCY', 'SECURITY', 'HOUSEKEEPING'];

export default function MobileSocietyScreen() {
  const { token, activeFlatId, activeMapping, societyId, defaultSociety } =
    useMobileAuth();
  const [category, setCategory] = useState('ALL');
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [committee, setCommittee] = useState<CommitteeMember[]>([]);
  const [sosBusy, setSosBusy] = useState(false);

  const society = activeMapping?.flat.society ?? defaultSociety;

  useEffect(() => {
    if (!token || !societyId) return;
    apiFetch<{ contacts: ContactItem[] }>(
      `/api/societies/${societyId}/contacts?category=${category}`,
      { token },
    )
      .then((res) => setContacts(res.contacts))
      .catch(() => {});

    apiFetch<{ committee: CommitteeMember[] }>(
      `/api/societies/${societyId}/committee`,
      { token },
    )
      .then((res) => setCommittee(res.committee))
      .catch(() => {});
  }, [token, societyId, category]);

  const safeCall = async (phone: string) => {
    try {
      await Linking.openURL(`tel:${phone}`);
    } catch {
      Alert.alert('Call', `Phone: ${phone}`);
    }
  };

  const handleSos = async () => {
    if (!token || !societyId || sosBusy) return;
    setSosBusy(true);
    try {
      await apiFetch('/api/gate/sos', {
        method: 'POST',
        token,
        body: JSON.stringify({
          societyId,
          flatId: activeFlatId || undefined,
          alertType: 'SECURITY',
          message: `SOS Alert from ${activeMapping?.flat.flatNumber || 'Mobile App'}`,
        }),
      });
      Alert.alert('SOS Sent', 'Emergency alert sent to Main Gate Guard!');
    } catch (err) {
      Alert.alert(
        'SOS Failed',
        err instanceof Error ? err.message : 'Could not send SOS',
      );
    } finally {
      setSosBusy(false);
    }
  };

  if (!token) {
    return (
      <SafeAreaView style={styles.emptyWrap} edges={['top']}>
        <Text style={styles.emptyText}>
          Please login from the Home tab first.
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>
            {society?.name || 'Navjivan Flats'}
          </Text>
          <Text style={styles.heroSub}>{society?.address}</Text>
          <View style={styles.heroBtns}>
            <Pressable
              disabled={sosBusy}
              style={({ pressed }) => [
                styles.heroBtn,
                { backgroundColor: '#e11d48' },
                (sosBusy || pressed) && { opacity: 0.7 },
              ]}
              onPress={handleSos}
            >
              <Text style={styles.heroBtnText}>
                {sosBusy ? 'Sending...' : 'SOS Alert'}
              </Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.heroBtn,
                { backgroundColor: '#059669' },
                pressed && { opacity: 0.7 },
              ]}
              onPress={() => safeCall(society?.guardPhone || '9825000999')}
            >
              <Text style={styles.heroBtnText}>Call Guard</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Society Contacts</Text>
          <View style={styles.pillRow}>
            {CATEGORIES.map((cat) => (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={[styles.pill, category === cat && styles.pillActive]}
              >
                <Text
                  style={[
                    styles.pillText,
                    category === cat && styles.pillTextActive,
                  ]}
                >
                  {cat}
                </Text>
              </Pressable>
            ))}
          </View>
          {contacts.map((c) => (
            <View key={c.id} style={styles.row}>
              <View>
                <Text style={styles.rowTitle}>{c.name}</Text>
                <Text style={styles.rowSub}>
                  {c.phone} • {c.roleTitle || c.category}
                </Text>
              </View>
              <Pressable
                onPress={() => safeCall(c.phone)}
                style={styles.callBtn}
              >
                <Text style={styles.callBtnText}>Call</Text>
              </Pressable>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Society Committee</Text>
          {committee.map((m) => (
            <View key={m.id} style={styles.row}>
              <View>
                <Text style={styles.rowTitle}>{m.name}</Text>
                <Text style={styles.rowSub}>
                  {m.committeeRole} • Flat {m.flatNumber}
                </Text>
              </View>
              <Pressable
                onPress={() => safeCall(m.phone)}
                style={styles.callBtn}
              >
                <Text style={styles.callBtnText}>Call</Text>
              </Pressable>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#64748b', fontSize: 14 },
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, gap: 14 },
  hero: { backgroundColor: '#1e293b', borderRadius: 18, padding: 18 },
  heroTitle: { fontSize: 20, fontWeight: '700', color: '#ffffff' },
  heroSub: { marginTop: 4, fontSize: 12, color: '#cbd5e1' },
  heroBtns: { flexDirection: 'row', gap: 10, marginTop: 14 },
  heroBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  heroBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 10,
  },
  pill: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillActive: { borderColor: '#059669', backgroundColor: '#ecfdf5' },
  pillText: { fontSize: 11, fontWeight: '600', color: '#475569' },
  pillTextActive: { color: '#047857' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  rowTitle: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  rowSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  callBtn: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  callBtnText: { color: '#047857', fontWeight: '700', fontSize: 12 },
});
