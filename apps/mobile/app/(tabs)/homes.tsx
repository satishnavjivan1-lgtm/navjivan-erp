import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatINR } from '@navjivan/shared';
import { useMobileAuth } from '../../src/lib/auth-context';
import { apiFetch } from '../../src/lib/api';

interface PropertyItem {
  id: string;
  propertyCategory: string;
  intent: string;
  bhk: string | null;
  commercialType: string | null;
  city: string;
  pricePaise: number;
  description: string;
}

export default function MobileHomesScreen() {
  const { token, user, activeFlatId, activeMapping } = useMobileAuth();
  const [listings, setListings] = useState<PropertyItem[]>([]);
  const [description, setDescription] = useState('');

  const loadListings = useCallback(async () => {
    if (!token) return;
    const res = await apiFetch<{ listings: PropertyItem[] }>(
      '/api/marketplace/properties',
      { token },
    );
    setListings(res.listings);
  }, [token]);

  useEffect(() => {
    loadListings().catch(() => {});
  }, [loadListings]);

  const handleQuickPost = async () => {
    if (!token || !description.trim()) return;
    await apiFetch('/api/marketplace/properties', {
      method: 'POST',
      token,
      body: JSON.stringify({
        societyId: activeMapping?.flat.societyId,
        flatId: activeFlatId || undefined,
        propertyCategory: 'RESIDENTIAL',
        intent: 'RENT',
        bhk: '2 BHK',
        buildingType: 'Apartment',
        city: 'Ahmedabad',
        pricePaise: 2200000,
        description: description.trim(),
        contactPhone: user?.phone || '9825000202',
      }),
    });
    setDescription('');
    await loadListings();
  };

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
        <Text style={styles.title}>Navjivan Homes</Text>
        <View style={styles.composer}>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Post 2 BHK flat for rent/sale..."
            style={styles.input}
          />
          <Pressable style={styles.postBtn} onPress={handleQuickPost}>
            <Text style={styles.postBtnText}>Publish</Text>
          </Pressable>
        </View>

        {listings.map((item) => (
          <View key={item.id} style={styles.card}>
            <Text style={styles.tag}>
              {item.propertyCategory} • {item.intent} • {item.city}
            </Text>
            <Text style={styles.headline}>
              {item.bhk || item.commercialType} —{' '}
              {formatINR(item.pricePaise, false)}
            </Text>
            <Text style={styles.desc}>{item.description}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#64748b' },
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#0f172a' },
  composer: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  postBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  postBtnText: { color: '#ffffff', fontWeight: '700' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tag: { fontSize: 10, fontWeight: '700', color: '#047857' },
  headline: { marginTop: 4, fontSize: 15, fontWeight: '700', color: '#0f172a' },
  desc: { marginTop: 4, fontSize: 13, color: '#475569' },
});
