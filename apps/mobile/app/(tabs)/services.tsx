import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatINR } from '@navjivan/shared';
import { useMobileAuth } from '../../src/lib/auth-context';
import { apiFetch } from '../../src/lib/api';

interface ServiceItem {
  id: string;
  name: string;
  basePricePaise: number;
  rating: number;
  description: string | null;
}

export default function MobileServicesScreen() {
  const { token, activeMapping } = useMobileAuth();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);

  const loadServices = useCallback(async () => {
    if (!token) return;
    const res = await apiFetch<{ services: ServiceItem[] }>(
      '/api/marketplace/services',
      { token },
    );
    setServices(res.services);
  }, [token]);

  useEffect(() => {
    loadServices().catch(() => {});
  }, [loadServices]);

  const handleBook = async (service: ServiceItem) => {
    if (!token || bookingId) return;
    setBookingId(service.id);
    try {
      const res = await apiFetch<{ booking: { finalPaise: number } }>(
        '/api/marketplace/bookings',
        {
          method: 'POST',
          token,
          body: JSON.stringify({
            categoryId: service.id,
            flatNumber: activeMapping?.flat.flatNumber || 'A-101',
            scheduledDate: new Date().toISOString(),
            timeSlot: '10:00 AM - 12:00 PM',
            couponCode: 'NEWCLEAN10',
          }),
        },
      );
      setNotice(
        `Booked ${service.name} (${formatINR(res.booking.finalPaise)} with NEWCLEAN10)`,
      );
    } catch (err) {
      Alert.alert(
        'Booking Failed',
        err instanceof Error ? err.message : 'Could not book service',
      );
    } finally {
      setBookingId(null);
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
        <Text style={styles.title}>Home Services</Text>
        <View style={styles.couponBanner}>
          <Text style={styles.couponText}>
            Coupon NEWCLEAN10 applied automatically (10% OFF)
          </Text>
        </View>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        {services.map((s) => (
          <View key={s.id} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>
                {s.name} ({s.rating.toFixed(1)} ★)
              </Text>
              <Text style={styles.desc}>{s.description}</Text>
              <Text style={styles.price}>
                From {formatINR(s.basePricePaise, false)}
              </Text>
            </View>
            <Pressable
              disabled={bookingId === s.id}
              style={({ pressed }) => [
                styles.bookBtn,
                (bookingId === s.id || pressed) && { opacity: 0.7 },
              ]}
              onPress={() => handleBook(s)}
            >
              <Text style={styles.bookBtnText}>
                {bookingId === s.id ? '...' : 'Book'}
              </Text>
            </Pressable>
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
  couponBanner: {
    backgroundColor: '#ecfdf5',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  couponText: { fontSize: 12, fontWeight: '700', color: '#065f46' },
  notice: {
    backgroundColor: '#eff6ff',
    color: '#1e40af',
    padding: 10,
    borderRadius: 10,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  name: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  desc: { marginTop: 2, fontSize: 12, color: '#64748b' },
  price: { marginTop: 4, fontSize: 13, fontWeight: '700', color: '#059669' },
  bookBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  bookBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 12 },
});
