import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { formatINR } from '@navjivan/shared';
import { useMobileAuth } from '../../src/lib/auth-context';
import { apiFetch } from '../../src/lib/api';

type QuickTab = 'VISITORS' | 'MY_BILLS' | 'SOCIETY' | 'SERVICES';

export default function MobileHomeScreen() {
  const {
    token,
    user,
    activeFlatId,
    activeMapping,
    societyId,
    defaultSociety,
    loading,
    loginWithPassword,
    switchFlat,
    logout,
  } = useMobileAuth();

  const [username, setUsername] = useState('resident1');
  const [password, setPassword] = useState('Resident@123');
  const [authBusy, setAuthBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<QuickTab>('VISITORS');
  const [duePaise, setDuePaise] = useState(0);

  const isGuardOrAdmin =
    user?.role === 'SECURITY_GUARD' ||
    user?.role === 'COMMITTEE_ADMIN' ||
    user?.role === 'SUPER_ADMIN';

  useEffect(() => {
    if (!token || !societyId) return;
    apiFetch<{ dueSummary: { totalDuePaise: number } }>(
      `/api/societies/${societyId}/overview?flatId=${activeFlatId || ''}`,
      { token },
    )
      .then((res) => setDuePaise(res.dueSummary.totalDuePaise))
      .catch(() => {});
  }, [token, societyId, activeFlatId]);

  const handlePasswordLogin = async (u: string, p: string) => {
    if (authBusy) return;
    setError(null);
    setAuthBusy(true);
    try {
      await loginWithPassword(u.trim(), p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setAuthBusy(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingWrap} edges={['top', 'bottom']}>
        <ActivityIndicator size="large" color="#059669" />
        <Text style={styles.loadingText}>Loading Navjivan ERP...</Text>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.authContainer} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.authCard}>
          <Text style={styles.authTitle}>Navjivan ERP</Text>
          <Text style={styles.authSub}>
            Resident, Security Guard &amp; Society Portal
          </Text>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <TextInput
            value={username}
            onChangeText={setUsername}
            placeholder="Username or Mobile"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            secureTextEntry
            autoCapitalize="none"
            style={styles.input}
          />
          <Pressable
            disabled={authBusy}
            style={({ pressed }) => [
              styles.primaryBtn,
              (authBusy || pressed) && { opacity: 0.7 },
            ]}
            onPress={() => handlePasswordLogin(username, password)}
          >
            <Text style={styles.primaryBtnText}>
              {authBusy ? 'Logging in...' : 'Login'}
            </Text>
          </Pressable>
          <Pressable
            disabled={authBusy}
            style={({ pressed }) => [
              styles.secondaryBtn,
              (authBusy || pressed) && { opacity: 0.7 },
            ]}
            onPress={() => handlePasswordLogin('resident1', 'Resident@123')}
          >
            <Text style={styles.secondaryBtnText}>
              1. Resident (resident1 / A-101)
            </Text>
          </Pressable>
          <Pressable
            disabled={authBusy}
            style={({ pressed }) => [
              styles.secondaryBtn,
              (authBusy || pressed) && { opacity: 0.7 },
            ]}
            onPress={() => handlePasswordLogin('guard', 'Guard@123')}
          >
            <Text style={styles.secondaryBtnText}>
              2. Security Guard (guard)
            </Text>
          </Pressable>
          <Pressable
            disabled={authBusy}
            style={({ pressed }) => [
              styles.secondaryBtn,
              (authBusy || pressed) && { opacity: 0.7 },
            ]}
            onPress={() => handlePasswordLogin('admin', 'Admin@123')}
          >
            <Text style={styles.secondaryBtnText}>
              3. Society Admin (admin)
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Top Header */}
        <View style={styles.header}>
          <View style={styles.flatRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {user.name.slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View>
              <Text style={styles.flatTitle}>
                {activeMapping?.flat.flatNumber ||
                  (user.role === 'SECURITY_GUARD' ? 'Gate Guard' : user.name)}
              </Text>
              <Text style={styles.societySub}>
                {activeMapping?.flat.society.name ||
                  defaultSociety?.name ||
                  'Navjivan Flats'}
              </Text>
            </View>
          </View>
          <Pressable
            hitSlop={10}
            onPress={logout}
            style={({ pressed }) => [
              styles.logoutPill,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={styles.logoutText}>Logout</Text>
          </Pressable>
        </View>

        {/* Flat Switcher Pills if multiple flats */}
        {user.flatMappings.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.switcherRow}
          >
            {user.flatMappings.map((m) => (
              <Pressable
                key={m.flatId}
                onPress={() => switchFlat(m.flatId)}
                style={[
                  styles.flatPill,
                  m.flatId === activeFlatId && styles.flatPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.flatPillText,
                    m.flatId === activeFlatId && styles.flatPillTextActive,
                  ]}
                >
                  {m.flat.flatNumber}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {/* Banner */}
        <View style={styles.banner}>
          <Text style={styles.bannerTag}>NAVJIVAN ERP</Text>
          <Text style={styles.bannerTitle}>
            {activeMapping?.flat.society.name ||
              defaultSociety?.name ||
              'Navjivan Flats'}
          </Text>
          <Text style={styles.bannerSub}>
            Smart Gate Security, Billing &amp; Community Portal
          </Text>
        </View>

        {/* Guard Quick Access Banner */}
        {isGuardOrAdmin && (
          <Pressable
            onPress={() => router.push('/gate')}
            style={({ pressed }) => [
              styles.guardBanner,
              pressed && { opacity: 0.85 },
            ]}
          >
            <View>
              <Text style={styles.guardBannerTitle}>
                🛡️ Gate Guard &amp; Walk-in Ring
              </Text>
              <Text style={styles.guardBannerSub}>
                Select Block A/B/C/D → Flat → Ring Resident / Verify PIN
              </Text>
            </View>
            <Text style={styles.guardBannerArrow}>Open ›</Text>
          </Pressable>
        )}

        {/* 4 Quick Switch Tabs */}
        <View style={styles.card}>
          <View style={styles.tabRow}>
            {(['VISITORS', 'MY_BILLS', 'SOCIETY', 'SERVICES'] as QuickTab[]).map(
              (tab) => (
                <Pressable
                  key={tab}
                  onPress={() => setActiveTab(tab)}
                  style={[
                    styles.tabBtn,
                    activeTab === tab && styles.tabBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      activeTab === tab && styles.tabTextActive,
                    ]}
                  >
                    {tab === 'VISITORS'
                      ? 'Visitors'
                      : tab === 'MY_BILLS'
                        ? 'My Bills'
                        : tab === 'SOCIETY'
                          ? 'Society'
                          : 'Services'}
                  </Text>
                </Pressable>
              ),
            )}
          </View>

          <View style={styles.gridRow}>
            {activeTab === 'VISITORS' && (
              <>
                <ActionChip
                  label="Gate & Ring"
                  onPress={() => router.push('/gate')}
                />
                <ActionChip
                  label="Daily Help"
                  onPress={() => router.push('/daily-help')}
                />
                <ActionChip
                  label="Gate Pass"
                  onPress={() => router.push('/gate')}
                />
              </>
            )}
            {activeTab === 'MY_BILLS' && (
              <>
                <ActionChip
                  label="Maintenance"
                  onPress={() => router.push('/payments')}
                />
                <ActionChip
                  label="Utility"
                  onPress={() => router.push('/payments')}
                />
                <ActionChip
                  label="Ledger"
                  onPress={() => router.push('/payments')}
                />
              </>
            )}
            {activeTab === 'SOCIETY' && (
              <>
                <ActionChip
                  label="Contacts"
                  onPress={() => router.push('/(tabs)/society')}
                />
                <ActionChip
                  label="Committee"
                  onPress={() => router.push('/(tabs)/society')}
                />
                <ActionChip
                  label="Forum"
                  onPress={() => router.push('/(tabs)/forum')}
                />
              </>
            )}
            {activeTab === 'SERVICES' && (
              <>
                <ActionChip
                  label="Cleaning"
                  onPress={() => router.push('/(tabs)/services')}
                />
                <ActionChip
                  label="Plumbing"
                  onPress={() => router.push('/(tabs)/services')}
                />
                <ActionChip
                  label="Homes"
                  onPress={() => router.push('/(tabs)/homes')}
                />
              </>
            )}
          </View>
        </View>

        {/* Inline Due Strip */}
        {activeFlatId ? (
          <Pressable
            onPress={() => router.push('/payments')}
            style={({ pressed }) => [
              styles.dueStrip,
              pressed && { opacity: 0.8 },
            ]}
          >
            <View>
              <Text style={styles.dueTitle}>
                {formatINR(duePaise)} | Maintenance Bill
              </Text>
              <Text style={styles.dueSub}>
                {duePaise > 0 ? 'DUE — Tap to pay' : 'All dues cleared'}
              </Text>
            </View>
            <Text style={styles.payNowText}>Pay now ›</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function ActionChip({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.actionChip, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.actionChipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    gap: 10,
  },
  loadingText: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  authContainer: {
    flex: 1,
    backgroundColor: '#f8fafc',
    justifyContent: 'center',
    padding: 20,
  },
  authCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 24,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  authTitle: { fontSize: 24, fontWeight: '700', color: '#0f172a' },
  authSub: { marginTop: 4, fontSize: 13, color: '#64748b', marginBottom: 16 },
  errorText: { color: '#be123c', fontSize: 13, marginBottom: 10 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    fontSize: 15,
  },
  primaryBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
  secondaryBtn: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#334155', fontWeight: '600', fontSize: 13 },
  container: { flex: 1, backgroundColor: '#f8fafc' },
  scrollContent: { padding: 16, gap: 14, paddingBottom: 24 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  flatRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#d1fae5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontWeight: '700', color: '#065f46' },
  flatTitle: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  societySub: { fontSize: 12, color: '#64748b' },
  logoutPill: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  logoutText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  switcherRow: { flexDirection: 'row', gap: 8 },
  flatPill: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#ffffff',
  },
  flatPillActive: { borderColor: '#059669', backgroundColor: '#ecfdf5' },
  flatPillText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  flatPillTextActive: { color: '#047857' },
  banner: {
    backgroundColor: '#065f46',
    borderRadius: 18,
    padding: 18,
  },
  bannerTag: {
    fontSize: 10,
    fontWeight: '700',
    color: '#a7f3d0',
    letterSpacing: 1,
  },
  bannerTitle: {
    marginTop: 6,
    fontSize: 20,
    fontWeight: '700',
    color: '#ffffff',
  },
  bannerSub: { marginTop: 4, fontSize: 12, color: '#d1fae5' },
  guardBanner: {
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  guardBannerTitle: { fontSize: 14, fontWeight: '800', color: '#92400e' },
  guardBannerSub: { marginTop: 2, fontSize: 11, color: '#b45309' },
  guardBannerArrow: { fontSize: 13, fontWeight: '800', color: '#d97706' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tabRow: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: '#059669' },
  tabText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  tabTextActive: { color: '#ffffff' },
  gridRow: { flexDirection: 'row', gap: 10 },
  actionChip: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingVertical: 14,
    alignItems: 'center',
  },
  actionChipText: { fontSize: 12, fontWeight: '600', color: '#0f172a' },
  dueStrip: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fde68a',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dueTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  dueSub: { marginTop: 2, fontSize: 12, color: '#64748b' },
  payNowText: { fontSize: 13, fontWeight: '700', color: '#047857' },
});
