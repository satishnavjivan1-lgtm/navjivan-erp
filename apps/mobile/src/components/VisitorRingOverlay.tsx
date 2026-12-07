import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { Audio } from 'expo-av';
import { useMobileAuth } from '../lib/auth-context';
import { apiFetch } from '../lib/api';

interface PendingRingItem {
  id: string;
  visitorName: string;
  visitorType: string;
  vehicleNumber: string | null;
  checkInAt: string;
  flat: { id: string; flatNumber: string };
  guard: { name: string } | null;
}

const DOORBELL_ASSET = require('../../assets/doorbell.wav');

export function VisitorRingOverlay() {
  const { token, user } = useMobileAuth();
  const [rings, setRings] = useState<PendingRingItem[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const soundRef = useRef<Audio.Sound | null>(null);

  const stopRingtone = useCallback(async () => {
    Vibration.cancel();
    if (soundRef.current) {
      const active = soundRef.current;
      soundRef.current = null;
      try {
        await active.stopAsync();
      } catch {
        // Ignore stop errors
      }
      try {
        await active.unloadAsync();
      } catch {
        // Ignore unload errors
      }
    }
  }, []);

  const startRingtone = useCallback(async () => {
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        shouldDuckAndroid: false,
        staysActiveInBackground: false,
      });
      await stopRingtone();
      const { sound } = await Audio.Sound.createAsync(DOORBELL_ASSET, {
        shouldPlay: true,
        isLooping: true,
        volume: 1.0,
      });
      soundRef.current = sound;
    } catch {
      // Fallback to vibration even if audio device is busy
    }
    try {
      Vibration.vibrate([0, 600, 350, 600], true);
    } catch {
      // Ignore vibration errors
    }
  }, [stopRingtone]);

  const fetchPendingRings = useCallback(async () => {
    if (!token || !user || user.flatMappings.length === 0) return;
    try {
      const res = await apiFetch<{ rings: PendingRingItem[] }>(
        '/api/gate/my-pending-rings',
        { token },
      );
      setRings(res.rings);

      if (res.rings.length === 0) {
        setModalVisible(false);
        setIsMuted(false);
        await stopRingtone();
        return;
      }

      let hasNewRing = false;
      for (const r of res.rings) {
        if (!seenIdsRef.current.has(r.id)) {
          seenIdsRef.current.add(r.id);
          hasNewRing = true;
        }
      }

      if (hasNewRing) {
        setIsMuted(false);
        setModalVisible(true);
        await startRingtone();
      }
    } catch {
      // Ignore transient poll errors
    }
  }, [token, user, startRingtone, stopRingtone]);

  useEffect(() => {
    if (!token || !user || user.flatMappings.length === 0) {
      setRings([]);
      setModalVisible(false);
      seenIdsRef.current.clear();
      void stopRingtone();
      return;
    }

    void fetchPendingRings();
    const timer = setInterval(() => {
      void fetchPendingRings();
    }, 3000);

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void fetchPendingRings();
      }
    });

    return () => {
      clearInterval(timer);
      sub.remove();
      void stopRingtone();
    };
  }, [token, user, fetchPendingRings, stopRingtone]);

  const handleMuteOrDismiss = async () => {
    setIsMuted(true);
    await stopRingtone();
    setModalVisible(false);
  };

  const handleDecision = async (
    logId: string,
    decision: 'APPROVED' | 'DENIED' | 'LEAVE_AT_GATE',
  ) => {
    if (!token) return;
    try {
      await apiFetch(`/api/gate/visitors/${logId}/decision`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ decision }),
      });
      const remaining = rings.filter((r) => r.id !== logId);
      setRings(remaining);
      if (remaining.length === 0) {
        setModalVisible(false);
        await stopRingtone();
      }
    } catch {
      // Keep visible if request failed
    }
  };

  if (rings.length === 0) return null;

  return (
    <>
      {!modalVisible && (
        <Pressable
          onPress={() => {
            setModalVisible(true);
            if (!isMuted) {
              void startRingtone();
            }
          }}
          style={styles.floatingPill}
        >
          <Text style={styles.floatingPillText}>
            🔔 {rings.length} Visitor Waiting at Gate — Tap to Respond
          </Text>
        </Pressable>
      )}

      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={handleMuteOrDismiss}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.headerRow}>
              <View style={styles.bellCircle}>
                <Text style={styles.bellIcon}>🔔</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heading}>Visitor at Main Gate</Text>
                <Text style={styles.subHeading}>
                  Ringing your flat for entry approval
                </Text>
              </View>
              <Pressable onPress={handleMuteOrDismiss} style={styles.muteBtn}>
                <Text style={styles.muteText}>🔕 Mute</Text>
              </Pressable>
            </View>

            {rings.map((ring) => (
              <View key={ring.id} style={styles.ringCard}>
                <View style={styles.cardTop}>
                  <Text style={styles.visitorName}>{ring.visitorName}</Text>
                  <Text style={styles.typePill}>{ring.visitorType}</Text>
                </View>
                <Text style={styles.flatText}>
                  For Flat {ring.flat.flatNumber}
                  {ring.vehicleNumber
                    ? ` • Vehicle ${ring.vehicleNumber}`
                    : ''}
                </Text>
                {ring.guard?.name ? (
                  <Text style={styles.guardText}>
                    Gate Ring by {ring.guard.name}
                  </Text>
                ) : null}

                <View style={styles.btnRow}>
                  <Pressable
                    onPress={() => handleDecision(ring.id, 'APPROVED')}
                    style={[styles.actionBtn, styles.approveBtn]}
                  >
                    <Text style={styles.btnLabel}>Allow</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleDecision(ring.id, 'LEAVE_AT_GATE')}
                    style={[styles.actionBtn, styles.leaveBtn]}
                  >
                    <Text style={styles.leaveLabel}>Leave Gate</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleDecision(ring.id, 'DENIED')}
                    style={[styles.actionBtn, styles.denyBtn]}
                  >
                    <Text style={styles.btnLabel}>Deny</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  floatingPill: {
    position: 'absolute',
    top: 48,
    left: 14,
    right: 14,
    zIndex: 99,
    backgroundColor: '#d97706',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    elevation: 6,
  },
  floatingPillText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
    textAlign: 'center',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    padding: 18,
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 20,
    borderWidth: 2,
    borderColor: '#f59e0b',
    gap: 14,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bellCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellIcon: { fontSize: 22 },
  heading: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  subHeading: { fontSize: 12, color: '#b45309', fontWeight: '600' },
  muteBtn: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  muteText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  ringCard: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  visitorName: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  typePill: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400e',
    backgroundColor: '#fde68a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  flatText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  guardText: { fontSize: 11, color: '#64748b' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  actionBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  approveBtn: { backgroundColor: '#059669' },
  leaveBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  denyBtn: { backgroundColor: '#e11d48' },
  btnLabel: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  leaveLabel: { color: '#334155', fontWeight: '700', fontSize: 12 },
});
