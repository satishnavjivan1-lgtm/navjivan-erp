import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useMobileAuth } from '../src/lib/auth-context';
import { apiFetch } from '../src/lib/api';

interface GatePassItem {
  id: string;
  visitorName: string;
  visitorType: string;
  pinCode: string;
  status: string;
}

interface VisitorItem {
  id: string;
  visitorName: string;
  visitorType: string;
  status: string;
  photoUrl?: string | null;
  flat?: { flatNumber: string };
}

interface DirectoryFlatItem {
  id: string;
  flatNumber: string;
  wing: { name: string };
  residents: Array<{ user: { name: string; phone?: string } }>;
}

export default function MobileGateScreen() {
  const { token, user, activeFlatId, societyId } = useMobileAuth();
  const isGuard =
    user?.role === 'SECURITY_GUARD' ||
    user?.role === 'COMMITTEE_ADMIN' ||
    user?.role === 'SUPER_ADMIN';
  const isAdmin =
    user?.role === 'COMMITTEE_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [visitorName, setVisitorName] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [passes, setPasses] = useState<GatePassItem[]>([]);
  const [visitors, setVisitors] = useState<VisitorItem[]>([]);
  const [flats, setFlats] = useState<DirectoryFlatItem[]>([]);
  const [selectedWing, setSelectedWing] = useState('A');
  const [selectedFlatId, setSelectedFlatId] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInType, setWalkInType] = useState<
    'DELIVERY' | 'GUEST' | 'CAB' | 'SERVICE'
  >('DELIVERY');
  const [walkInPhotoUrl, setWalkInPhotoUrl] = useState<string | null>(null);
  const [retentionDaysInput, setRetentionDaysInput] = useState('10');
  const [activePhotoCount, setActivePhotoCount] = useState(0);
  const [flatSearch, setFlatSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    const reqs: Promise<void>[] = [];

    if (activeFlatId) {
      reqs.push(
        apiFetch<{ passes: GatePassItem[] }>(
          `/api/gate/passes?flatId=${activeFlatId}`,
          { token },
        ).then((p) => setPasses(p.passes)),
      );
    }

    if (isGuard && societyId) {
      reqs.push(
        apiFetch<{ visitors: VisitorItem[] }>(
          `/api/gate/visitors?societyId=${societyId}`,
          { token },
        ).then((v) => setVisitors(v.visitors)),
      );
      reqs.push(
        apiFetch<{ flats: DirectoryFlatItem[] }>(
          `/api/societies/${societyId}/directory`,
          { token },
        ).then((d) => {
          setFlats(d.flats);
          if (d.flats[0] && !selectedFlatId) {
            setSelectedFlatId(d.flats[0].id);
          }
        }),
      );
    } else if (activeFlatId) {
      reqs.push(
        apiFetch<{ visitors: VisitorItem[] }>(
          `/api/gate/visitors?flatId=${activeFlatId}`,
          { token },
        ).then((v) => setVisitors(v.visitors)),
      );
    }

    if (isAdmin && societyId) {
      reqs.push(
        apiFetch<{ visitorPhotoRetentionDays: number; activePhotoCount: number }>(
          `/api/admin/societies/${societyId}/photo-retention`,
          { token },
        )
          .then((s) => {
            setRetentionDaysInput(String(s.visitorPhotoRetentionDays));
            setActivePhotoCount(s.activePhotoCount);
          })
          .catch(() => {}),
      );
    }

    await Promise.all(reqs);
  }, [token, activeFlatId, isGuard, isAdmin, societyId, selectedFlatId]);

  useEffect(() => {
    loadData().catch(() => {});
    if (!token) return;
    const timer = setInterval(() => {
      loadData().catch(() => {});
    }, 4500);
    return () => clearInterval(timer);
  }, [loadData, token]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const handlePreApprove = async () => {
    if (busyAction) return;
    if (!token || !activeFlatId) {
      Alert.alert('Unavailable', 'Only residents with an assigned flat can create passes.');
      return;
    }
    if (visitorName.trim().length < 2) {
      Alert.alert('Enter Name', 'Please enter visitor name (at least 2 letters).');
      return;
    }
    setBusyAction('pass');
    try {
      const res = await apiFetch<{ pass: GatePassItem }>('/api/gate/passes', {
        method: 'POST',
        token,
        body: JSON.stringify({
          flatId: activeFlatId,
          visitorName: visitorName.trim(),
          visitorType: 'GUEST',
          frequency: 'ONCE',
        }),
      });
      setVisitorName('');
      setNotice(`Pass PIN Created: ${res.pass.pinCode}`);
      await loadData();
    } catch (err) {
      Alert.alert(
        'Failed',
        err instanceof Error ? err.message : 'Could not create gate pass',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyPin = async () => {
    if (busyAction) return;
    if (!token || !societyId || pinInput.trim().length < 4) {
      Alert.alert('Enter PIN', 'Please enter a valid 6-digit PIN.');
      return;
    }
    setBusyAction('pin');
    try {
      const res = await apiFetch<{ visitorLog: { visitorName: string } }>(
        '/api/gate/guard/verify-pass',
        {
          method: 'POST',
          token,
          body: JSON.stringify({ societyId, pinOrToken: pinInput.trim() }),
        },
      );
      setPinInput('');
      setNotice(`Verified entry: ${res.visitorLog.visitorName}`);
      await loadData();
    } catch (err) {
      Alert.alert(
        'Invalid PIN',
        err instanceof Error ? err.message : 'Could not verify pass',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleTakeVisitorPhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Camera Permission Needed',
          'Please allow Camera access to capture visitor photo at the gate.',
        );
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.35,
        base64: true,
        allowsEditing: false,
      });
      if (!result.canceled && result.assets[0]?.base64) {
        setWalkInPhotoUrl(
          `data:image/jpeg;base64,${result.assets[0].base64}`,
        );
      }
    } catch {
      Alert.alert('Camera Error', 'Could not open camera.');
    }
  };

  const handleSaveRetentionDays = async () => {
    if (!token || !societyId || busyAction) return;
    const days = Number.parseInt(retentionDaysInput.trim(), 10);
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      Alert.alert('Invalid Days', 'Please enter days between 1 and 365.');
      return;
    }
    setBusyAction('retention');
    try {
      const res = await apiFetch<{
        visitorPhotoRetentionDays: number;
        clearedCount: number;
      }>(`/api/admin/societies/${societyId}/photo-retention`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ visitorPhotoRetentionDays: days }),
      });
      setNotice(
        `Visitor photos will auto-delete after ${res.visitorPhotoRetentionDays} days (cleared ${res.clearedCount} old photos).`,
      );
      await loadData();
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof Error ? err.message : 'Could not update setting',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleWalkInRing = async () => {
    if (busyAction) return;
    if (!token || !societyId || !selectedFlatId) {
      Alert.alert('Select Flat', 'Please choose a Block and Flat first.');
      return;
    }
    if (walkInName.trim().length < 2) {
      Alert.alert('Enter Visitor Name', 'Please enter visitor name (min 2 letters).');
      return;
    }
    setBusyAction('ring');
    try {
      await apiFetch('/api/gate/guard/walk-in', {
        method: 'POST',
        token,
        body: JSON.stringify({
          societyId,
          flatId: selectedFlatId,
          visitorName: walkInName.trim(),
          visitorType: walkInType,
          ...(walkInPhotoUrl ? { photoUrl: walkInPhotoUrl } : {}),
        }),
      });
      setWalkInName('');
      setWalkInPhotoUrl(null);
      const targetFlat = flats.find((f) => f.id === selectedFlatId);
      setNotice(
        `Ring sent to Flat ${targetFlat?.flatNumber || ''} for approval!`,
      );
      await loadData();
    } catch (err) {
      Alert.alert(
        'Ring Failed',
        err instanceof Error ? err.message : 'Could not send ring',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDecision = async (
    id: string,
    decision: 'APPROVED' | 'DENIED',
  ) => {
    if (!token || busyAction) return;
    setBusyAction(id);
    try {
      await apiFetch(`/api/gate/visitors/${id}/decision`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ decision }),
      });
      setNotice(decision === 'APPROVED' ? 'Visitor Approved' : 'Visitor Denied');
      await loadData();
    } catch (err) {
      Alert.alert(
        'Update Failed',
        err instanceof Error ? err.message : 'Could not update status',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const q = flatSearch.trim().toLowerCase();
  const wingFlats = flats.filter((f) => {
    const matchesWing = f.wing?.name === selectedWing;
    const matchesSearch =
      !q ||
      f.flatNumber.toLowerCase().includes(q) ||
      f.residents.some((r) => r.user.name.toLowerCase().includes(q));
    return matchesWing && matchesSearch;
  });

  const selectedFlatObj = flats.find((f) => f.id === selectedFlatId);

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
          <Text style={styles.title}>Gate &amp; Visitors</Text>
        </View>

        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        {isGuard && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Guard: Verify 6-Digit PIN</Text>
              <TextInput
                value={pinInput}
                onChangeText={setPinInput}
                placeholder="Enter 6-digit PIN"
                keyboardType="number-pad"
                style={styles.input}
              />
              <Pressable
                disabled={busyAction === 'pin'}
                style={({ pressed }) => [
                  styles.amberBtn,
                  (busyAction === 'pin' || pressed) && { opacity: 0.7 },
                ]}
                onPress={handleVerifyPin}
              >
                <Text style={styles.btnText}>
                  {busyAction === 'pin' ? 'Checking...' : 'Verify Pass'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Walk-in: Select Block → Flat → Ring
              </Text>
              <View style={styles.blockRow}>
                {['A', 'B', 'C', 'D'].map((w) => (
                  <Pressable
                    key={w}
                    onPress={() => {
                      setSelectedWing(w);
                      const first = flats.find((f) => f.wing?.name === w);
                      if (first) setSelectedFlatId(first.id);
                    }}
                    style={[
                      styles.blockChip,
                      selectedWing === w && styles.blockChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.blockText,
                        selectedWing === w && styles.blockTextActive,
                      ]}
                    >
                      Block {w}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                value={flatSearch}
                onChangeText={setFlatSearch}
                placeholder="Search flat (e.g. 101) or resident..."
                style={styles.input}
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.flatStrip}
              >
                {wingFlats.slice(0, 40).map((f) => (
                  <Pressable
                    key={f.id}
                    onPress={() => setSelectedFlatId(f.id)}
                    style={[
                      styles.flatChip,
                      selectedFlatId === f.id && styles.flatChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.flatChipText,
                        selectedFlatId === f.id && styles.flatChipTextActive,
                      ]}
                    >
                      {f.flatNumber}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              {selectedFlatObj ? (
                <Text style={styles.residentHint}>
                  {selectedFlatObj.residents.length > 0
                    ? `Ring goes to: ${selectedFlatObj.residents.map((r) => r.user.name).join(', ')}`
                    : `Flat ${selectedFlatObj.flatNumber}: No resident assigned`}
                </Text>
              ) : null}

              <View style={styles.blockRow}>
                {(['DELIVERY', 'GUEST', 'CAB', 'SERVICE'] as const).map(
                  (vt) => (
                    <Pressable
                      key={vt}
                      onPress={() => setWalkInType(vt)}
                      style={[
                        styles.typeChip,
                        walkInType === vt && styles.typeChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.typeChipText,
                          walkInType === vt && styles.typeChipTextActive,
                        ]}
                      >
                        {vt}
                      </Text>
                    </Pressable>
                  ),
                )}
              </View>

              <TextInput
                value={walkInName}
                onChangeText={setWalkInName}
                placeholder="Visitor / Delivery Name"
                style={styles.input}
              />

              <View style={styles.photoRow}>
                <Pressable
                  onPress={handleTakeVisitorPhoto}
                  style={({ pressed }) => [
                    styles.photoBtn,
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <Text style={styles.photoBtnText}>
                    {walkInPhotoUrl ? '📷 Retake Photo' : '📷 Take Visitor Photo'}
                  </Text>
                </Pressable>
                {walkInPhotoUrl ? (
                  <Pressable
                    onPress={() => setWalkInPhotoUrl(null)}
                    style={styles.removePhotoBtn}
                  >
                    <Text style={styles.removePhotoText}>✕ Remove</Text>
                  </Pressable>
                ) : null}
              </View>
              {walkInPhotoUrl ? (
                <Image
                  source={{ uri: walkInPhotoUrl }}
                  style={styles.previewPhoto}
                  resizeMode="cover"
                />
              ) : null}

              <Pressable
                disabled={busyAction === 'ring'}
                style={({ pressed }) => [
                  styles.amberBtn,
                  (busyAction === 'ring' || pressed) && { opacity: 0.7 },
                ]}
                onPress={handleWalkInRing}
              >
                <Text style={styles.btnText}>
                  {busyAction === 'ring'
                    ? 'Sending Ring...'
                    : 'Ring Resident for Approval'}
                </Text>
              </Pressable>
            </View>
          </>
        )}

        {activeFlatId ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Pre-Approve Visitor</Text>
            <TextInput
              value={visitorName}
              onChangeText={setVisitorName}
              placeholder="Guest / Delivery Name"
              style={styles.input}
            />
            <Pressable
              disabled={busyAction === 'pass'}
              style={({ pressed }) => [
                styles.primaryBtn,
                (busyAction === 'pass' || pressed) && { opacity: 0.7 },
              ]}
              onPress={handlePreApprove}
            >
              <Text style={styles.btnText}>
                {busyAction === 'pass' ? 'Creating...' : 'Generate PIN Pass'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {activeFlatId ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Active Gate Passes</Text>
            {passes.length === 0 ? (
              <Text style={styles.emptyText}>No active passes yet.</Text>
            ) : (
              passes.slice(0, 5).map((p) => (
                <View key={p.id} style={styles.row}>
                  <View>
                    <Text style={styles.rowTitle}>{p.visitorName}</Text>
                    <Text style={styles.rowSub}>
                      {p.visitorType} • {p.status}
                    </Text>
                  </View>
                  <Text style={styles.pin}>{p.pinCode}</Text>
                </View>
              ))
            )}
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Visitor Logs</Text>
          {visitors.length === 0 ? (
            <Text style={styles.emptyText}>No visitor logs yet.</Text>
          ) : (
            visitors.slice(0, 12).map((v) => (
              <View key={v.id} style={styles.row}>
                {v.photoUrl ? (
                  <Image
                    source={{ uri: v.photoUrl }}
                    style={styles.logThumb}
                    resizeMode="cover"
                  />
                ) : null}
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>
                    {v.visitorName}
                    {v.flat?.flatNumber ? ` (${v.flat.flatNumber})` : ''}
                  </Text>
                  <Text style={styles.rowSub}>
                    {v.visitorType} • {v.status}
                  </Text>
                </View>
                {v.status === 'PENDING_APPROVAL' && (
                  <View style={styles.decisionRow}>
                    <Pressable
                      disabled={busyAction === v.id}
                      style={({ pressed }) => [
                        styles.approveBtn,
                        (busyAction === v.id || pressed) && { opacity: 0.7 },
                      ]}
                      onPress={() => handleDecision(v.id, 'APPROVED')}
                    >
                      <Text style={styles.btnText}>
                        {busyAction === v.id ? '...' : 'Allow'}
                      </Text>
                    </Pressable>
                    <Pressable
                      disabled={busyAction === v.id}
                      style={({ pressed }) => [
                        styles.denyBtn,
                        (busyAction === v.id || pressed) && { opacity: 0.7 },
                      ]}
                      onPress={() => handleDecision(v.id, 'DENIED')}
                    >
                      <Text style={styles.btnText}>Deny</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))
          )}
        </View>

        {isAdmin && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              Admin: Auto-Delete Visitor Photos
            </Text>
            <Text style={styles.rowSub}>
              Active stored photos: {activePhotoCount} • Older photos are
              cleared automatically after these many days:
            </Text>
            <View style={styles.retentionRow}>
              <TextInput
                value={retentionDaysInput}
                onChangeText={setRetentionDaysInput}
                keyboardType="number-pad"
                placeholder="10"
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
              />
              <Pressable
                disabled={busyAction === 'retention'}
                onPress={handleSaveRetentionDays}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { paddingHorizontal: 18 },
                  (busyAction === 'retention' || pressed) && { opacity: 0.7 },
                ]}
              >
                <Text style={styles.btnText}>
                  {busyAction === 'retention' ? 'Saving...' : 'Save Days'}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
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
    borderRadius: 12,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  primaryBtn: {
    backgroundColor: '#059669',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  amberBtn: {
    backgroundColor: '#d97706',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  rowTitle: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  rowSub: { fontSize: 12, color: '#64748b' },
  emptyText: { fontSize: 12, color: '#64748b' },
  pin: { fontSize: 16, fontWeight: '700', color: '#047857' },
  decisionRow: { flexDirection: 'row', gap: 6 },
  approveBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  denyBtn: {
    backgroundColor: '#e11d48',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  blockRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  blockChip: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  blockChipActive: { backgroundColor: '#059669', borderColor: '#059669' },
  blockText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  blockTextActive: { color: '#ffffff' },
  typeChip: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#f8fafc',
  },
  typeChipActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  typeChipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  typeChipTextActive: { color: '#ffffff' },
  flatStrip: { marginBottom: 10 },
  flatChip: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 6,
  },
  flatChipActive: { backgroundColor: '#d97706', borderColor: '#d97706' },
  flatChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  flatChipTextActive: { color: '#ffffff' },
  residentHint: {
    fontSize: 12,
    fontWeight: '600',
    color: '#065f46',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    marginBottom: 10,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  photoBtn: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  photoBtnText: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  removePhotoBtn: {
    backgroundColor: '#fee2e2',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  removePhotoText: { fontSize: 12, fontWeight: '700', color: '#b91c1c' },
  previewPhoto: {
    width: '100%',
    height: 160,
    borderRadius: 10,
    marginBottom: 10,
    backgroundColor: '#e2e8f0',
  },
  logThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    marginRight: 10,
    backgroundColor: '#e2e8f0',
  },
  retentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
});
