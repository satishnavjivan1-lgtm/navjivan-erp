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
import { formatINR } from '@navjivan/shared';
import { useMobileAuth } from '../../src/lib/auth-context';
import { apiFetch } from '../../src/lib/api';

interface PropertyItem {
  id: string;
  postedById: string;
  propertyCategory: string;
  intent: string;
  bhk: string | null;
  commercialType: string | null;
  city: string;
  pricePaise: number;
  description: string;
}

export default function MobileHomesScreen() {
  const { token, user, activeFlatId, societyId } = useMobileAuth();
  const isAdmin =
    user?.role === 'COMMITTEE_ADMIN' || user?.role === 'SUPER_ADMIN';
  const [listings, setListings] = useState<PropertyItem[]>([]);
  const [description, setDescription] = useState('');
  const [busyPublish, setBusyPublish] = useState(false);
  const [editing, setEditing] = useState<{
    id: string;
    description: string;
    priceRupees: string;
  } | null>(null);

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
    if (busyPublish || !token) return;
    if (description.trim().length < 5) {
      Alert.alert(
        'Enter Details',
        'Please enter at least 5 characters about the property.',
      );
      return;
    }
    setBusyPublish(true);
    try {
      await apiFetch('/api/marketplace/properties', {
        method: 'POST',
        token,
        body: JSON.stringify({
          societyId: societyId || undefined,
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
    } catch (err) {
      Alert.alert('Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setBusyPublish(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!token || !editing) return;
    try {
      await apiFetch(`/api/marketplace/properties/${editing.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          description: editing.description.trim(),
          pricePaise: Math.round(Number(editing.priceRupees || 0) * 100),
        }),
      });
      setEditing(null);
      await loadListings();
    } catch (err) {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDelete = (id: string) => {
    Alert.alert('Delete Listing', 'Remove this property listing?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!token) return;
          try {
            await apiFetch(`/api/marketplace/properties/${id}`, {
              method: 'DELETE',
              token,
            });
            await loadListings();
          } catch (err) {
            Alert.alert('Delete Failed', err instanceof Error ? err.message : 'Error');
          }
        },
      },
    ]);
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
        <Text style={styles.title}>Navjivan Homes</Text>
        <View style={styles.composer}>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Post 2 BHK flat for rent/sale..."
            style={styles.input}
          />
          <Pressable
            disabled={busyPublish}
            style={({ pressed }) => [
              styles.postBtn,
              (busyPublish || pressed) && { opacity: 0.7 },
            ]}
            onPress={handleQuickPost}
          >
            <Text style={styles.postBtnText}>
              {busyPublish ? '...' : 'Publish'}
            </Text>
          </Pressable>
        </View>

        {listings.map((item) => {
          const canModify = isAdmin || item.postedById === user?.id;
          return (
            <View key={item.id} style={styles.card}>
              <Text style={styles.tag}>
                {item.propertyCategory} • {item.intent} • {item.city}
              </Text>
              <Text style={styles.headline}>
                {item.bhk || item.commercialType} —{' '}
                {formatINR(item.pricePaise, false)}
              </Text>
              {editing?.id === item.id ? (
                <View style={styles.editBox}>
                  <TextInput
                    value={editing.priceRupees}
                    onChangeText={(v) =>
                      setEditing({ ...editing, priceRupees: v })
                    }
                    keyboardType="numeric"
                    placeholder="Price (₹)"
                    style={styles.editInput}
                  />
                  <TextInput
                    value={editing.description}
                    onChangeText={(v) =>
                      setEditing({ ...editing, description: v })
                    }
                    multiline
                    placeholder="Description"
                    style={styles.editInput}
                  />
                  <View style={styles.editBtns}>
                    <Pressable style={styles.saveBtn} onPress={handleSaveEdit}>
                      <Text style={styles.saveBtnText}>Save</Text>
                    </Pressable>
                    <Pressable
                      style={styles.cancelBtn}
                      onPress={() => setEditing(null)}
                    >
                      <Text style={styles.cancelBtnText}>Cancel</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <>
                  <Text style={styles.desc}>{item.description}</Text>
                  {canModify && (
                    <View style={styles.actions}>
                      <Pressable
                        onPress={() =>
                          setEditing({
                            id: item.id,
                            description: item.description,
                            priceRupees: String(Math.round(item.pricePaise / 100)),
                          })
                        }
                      >
                        <Text style={styles.editLink}>Edit</Text>
                      </Pressable>
                      <Pressable onPress={() => handleDelete(item.id)}>
                        <Text style={styles.deleteLink}>Delete</Text>
                      </Pressable>
                    </View>
                  )}
                </>
              )}
            </View>
          );
        })}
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
  actions: { flexDirection: 'row', gap: 16, marginTop: 8 },
  editLink: { fontSize: 12, fontWeight: '700', color: '#047857' },
  deleteLink: { fontSize: 12, fontWeight: '700', color: '#e11d48' },
  editBox: { gap: 8, marginTop: 8 },
  editInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 8,
    fontSize: 13,
  },
  editBtns: { flexDirection: 'row', gap: 8 },
  saveBtn: {
    backgroundColor: '#059669',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  saveBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  cancelBtn: {
    backgroundColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  cancelBtnText: { color: '#334155', fontSize: 12, fontWeight: '600' },
});
