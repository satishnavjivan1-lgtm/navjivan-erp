import React, { useEffect, useState } from 'react';
import {
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
  const { token, activeMapping } = useMobileAuth();
  const [category, setCategory] = useState('ALL');
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [committee, setCommittee] = useState<CommitteeMember[]>([]);

  const society = activeMapping?.flat.society;

  useEffect(() => {
    if (!token || !society?.id) return;
    apiFetch<{ contacts: ContactItem[] }>(
      `/api/societies/${society.id}/contacts?category=${category}`,
      { token },
    )
      .then((res) => setContacts(res.contacts))
      .catch(() => {});

    apiFetch<{ committee: CommitteeMember[] }>(
      `/api/societies/${society.id}/committee`,
      { token },
    )
      .then((res) => setCommittee(res.committee))
      .catch(() => {});
  }, [token, society?.id, category]);

  if (!token) {
    return (
      <SafeAreaView style={styles.emptyWrap}>
        <Text style={styles.emptyText}>
          Please login from the Home tab first.
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>
            {society?.name || 'Navjivan Flats'}
          </Text>
          <Text style={styles.heroSub}>{society?.address}</Text>
          <View style={styles.heroBtns}>
            <Pressable
              style={[styles.heroBtn, { backgroundColor: '#e11d48' }]}
              onPress={() =>
                Linking.openURL(`tel:${society?.emergencyPhone || '112'}`)
              }
            >
              <Text style={styles.heroBtnText}>SOS Alert</Text>
            </Pressable>
            <Pressable
              style={[styles.heroBtn, { backgroundColor: '#059669' }]}
              onPress={() =>
                Linking.openURL(`tel:${society?.guardPhone || '9825000999'}`)
              }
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
                onPress={() => Linking.openURL(`tel:${c.phone}`)}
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
                onPress={() => Linking.openURL(`tel:${m.phone}`)}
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
