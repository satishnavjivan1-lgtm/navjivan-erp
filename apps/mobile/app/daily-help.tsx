import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useMobileAuth } from '../src/lib/auth-context';
import { apiFetch } from '../src/lib/api';

interface DailyHelpItem {
  id: string;
  name: string;
  category: string;
  experienceYears: number;
  isInside: boolean;
  _count: { assignments: number };
}

export default function MobileDailyHelpScreen() {
  const { token, societyId } = useMobileAuth();
  const [items, setItems] = useState<DailyHelpItem[]>([]);

  useEffect(() => {
    if (!token || !societyId) return;
    apiFetch<{ dailyHelp: DailyHelpItem[] }>(
      `/api/daily-help?societyId=${societyId}`,
      { token },
    )
      .then((res) => setItems(res.dailyHelp))
      .catch(() => {});
  }, [token, societyId]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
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
          <Text style={styles.title}>Find Daily Help</Text>
        </View>

        {items.map((item) => (
          <View key={item.id} style={styles.card}>
            <View>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>
                {item.category} • {item._count.assignments} Homes •{' '}
                {item.experienceYears}+ years
              </Text>
            </View>
            <Text
              style={[
                styles.badge,
                item.isInside ? styles.inside : styles.outside,
              ]}
            >
              {item.isInside ? 'INSIDE' : 'OUT'}
            </Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, gap: 12 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  backText: { fontSize: 15, fontWeight: '700', color: '#059669' },
  title: { fontSize: 20, fontWeight: '700', color: '#0f172a' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  name: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  meta: { marginTop: 3, fontSize: 12, color: '#64748b' },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  inside: { backgroundColor: '#ecfdf5', color: '#047857' },
  outside: { backgroundColor: '#f1f5f9', color: '#64748b' },
});
