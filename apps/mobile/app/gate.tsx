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
  flat?: { flatNumber: string };
}

interface DirectoryFlatItem {
  id: string;
  flatNumber: string;
  wing: { name: string };
  residents: Array<{ user: { name: string } }>;
}

export default function MobileGateScreen() {
  const { token, user, activeFlatId, societyId } = useMobileAuth();
  const isGuard =
    user?.role === 'SECURITY_GUARD' ||
    user?.role === 'COMMITTEE_ADMIN' ||
    user?.role === 'SUPER_ADMIN';

  const [visitorName, setVisitorName] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [passes, setPasses] = useState<GatePassItem[]>([]);
  const [visitors, setVisitors] = useState<VisitorItem[]>([]);
  const [flats, setFlats] = useState<DirectoryFlatItem[]>([]);
  const [selectedWing, setSelectedWing] = useState('A');
  const [selectedFlatId, setSelectedFlatId] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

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

    await Promise.all(reqs);
  }, [token, activeFlatId, isGuard, societyId, selectedFlatId]);

  useEffect(() => {
    loadData().catch(() => {});
    if (!token) return;
    const timer = setInterval(() => {
      loadData().catch(() => {});
    }, 4500);
    return () => clearInterval(timer);
  }, [loadData, token]);

  const handlePreApprove = async () => {
    if (!token || !activeFlatId || !visitorName.trim()) return;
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
    setNotice(`Pass PIN: ${res.pass.pinCode}`);
    await loadData();
  };

  const handleVerifyPin = async () => {
    if (!token || !societyId || !pinInput.trim()) return;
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
  };

  const handleWalkInRing = async () => {
    if (!token || !societyId || !selectedFlatId || !walkInName.trim()) return;
    await apiFetch('/api/gate/guard/walk-in', {
      method: 'POST',
      token,
      body: JSON.stringify({
        societyId,
        flatId: selectedFlatId,
        visitorName: walkInName.trim(),
        visitorType: 'DELIVERY',
      }),
    });
    setWalkInName('');
    setNotice('Ring sent to resident!');
    await loadData();
  };

  const wingFlats = flats.filter((f) => f.wing?.name === selectedWing);

  const handleDecision = async (
    id: string,
    decision: 'APPROVED' | 'DENIED',
  ) => {
    if (!token) return;
    await apiFetch(`/api/gate/visitors/${id}/decision`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ decision }),
    });
    await loadData();
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()}>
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
              <Pressable style={styles.amberBtn} onPress={handleVerifyPin}>
                <Text style={styles.btnText}>Verify Pass</Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Walk-in: Select Block &amp; Ring Resident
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
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.flatStrip}
              >
                {wingFlats.slice(0, 25).map((f) => (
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
              <TextInput
                value={walkInName}
                onChangeText={setWalkInName}
                placeholder="Visitor / Delivery Name"
                style={styles.input}
              />
              <Pressable style={styles.amberBtn} onPress={handleWalkInRing}>
                <Text style={styles.btnText}>Ring Resident</Text>
              </Pressable>
            </View>
          </>
        )}

        {activeFlatId && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Pre-Approve Visitor</Text>
            <TextInput
              value={visitorName}
              onChangeText={setVisitorName}
              placeholder="Guest / Delivery Name"
              style={styles.input}
            />
            <Pressable style={styles.primaryBtn} onPress={handlePreApprove}>
              <Text style={styles.btnText}>Generate PIN Pass</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Active Gate Passes</Text>
          {passes.slice(0, 5).map((p) => (
            <View key={p.id} style={styles.row}>
              <View>
                <Text style={styles.rowTitle}>{p.visitorName}</Text>
                <Text style={styles.rowSub}>
                  {p.visitorType} • {p.status}
                </Text>
              </View>
              <Text style={styles.pin}>{p.pinCode}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Visitor Logs</Text>
          {visitors.slice(0, 8).map((v) => (
            <View key={v.id} style={styles.row}>
              <View>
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
                    style={styles.approveBtn}
                    onPress={() => handleDecision(v.id, 'APPROVED')}
                  >
                    <Text style={styles.btnText}>Allow</Text>
                  </Pressable>
                  <Pressable
                    style={styles.denyBtn}
                    onPress={() => handleDecision(v.id, 'DENIED')}
                  >
                    <Text style={styles.btnText}>Deny</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, gap: 14 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backText: { fontSize: 16, fontWeight: '700', color: '#059669' },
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
    paddingVertical: 11,
    alignItems: 'center',
  },
  amberBtn: {
    backgroundColor: '#d97706',
    borderRadius: 10,
    paddingVertical: 11,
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
  pin: { fontSize: 16, fontWeight: '700', color: '#047857' },
  decisionRow: { flexDirection: 'row', gap: 6 },
  approveBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  denyBtn: {
    backgroundColor: '#e11d48',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  blockRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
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
  flatStrip: { marginBottom: 10 },
  flatChip: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginRight: 6,
  },
  flatChipActive: { backgroundColor: '#d97706', borderColor: '#d97706' },
  flatChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  flatChipTextActive: { color: '#ffffff' },
});
