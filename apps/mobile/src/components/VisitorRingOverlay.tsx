import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Image,
  Modal,
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { Audio } from 'expo-av';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MOBILE_TOKEN_KEY, useMobileAuth } from '../lib/auth-context';
import { apiFetch } from '../lib/api';

interface PendingRingItem {
  id: string;
  visitorName: string;
  visitorType: string;
  vehicleNumber: string | null;
  photoUrl?: string | null;
  checkInAt: string;
  flat: { id: string; flatNumber: string };
  guard: { name: string } | null;
}

const DOORBELL_ASSET = require('../../assets/doorbell.wav');
const RING_CHANNEL_ID = 'visitor-ring-v2';
const RING_CATEGORY_ID = 'visitor-ring-actions';
const RING_BG_TASK = 'NAVJIVAN_VISITOR_RING_TASK';
const RING_PUSH_TASK = 'NAVJIVAN_PUSH_RING_TASK';
const SEEN_BG_KEY = 'navjivan_seen_ring_ids';

let activeRingSound: Audio.Sound | null = null;

async function stopGlobalRingtone() {
  Vibration.cancel();
  if (Platform.OS === 'android') {
    try {
      NativeModules.VisitorRingModule?.cancelFullScreenRing();
    } catch {
      // Ignore native cancel errors
    }
  }
  if (activeRingSound) {
    const active = activeRingSound;
    activeRingSound = null;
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
}

async function startGlobalRingtone() {
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      shouldDuckAndroid: false,
      staysActiveInBackground: true,
    });
    await stopGlobalRingtone();
    const { sound } = await Audio.Sound.createAsync(DOORBELL_ASSET, {
      shouldPlay: true,
      isLooping: true,
      volume: 1.0,
    });
    activeRingSound = sound;
  } catch {
    // Fallback to vibration + notification
  }
  try {
    Vibration.vibrate([0, 600, 350, 600], true);
  } catch {
    // Ignore vibration errors
  }
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

if (!TaskManager.isTaskDefined(RING_PUSH_TASK)) {
  TaskManager.defineTask(RING_PUSH_TASK, async ({ data, error }) => {
    if (error || !data) return;
    try {
      if (Platform.OS === 'android') {
        const payload = data as {
          notification?: { request?: { content?: { title?: string; body?: string } } };
          data?: { visitorName?: string; flatNumber?: string; visitorType?: string };
        };
        const title =
          payload?.notification?.request?.content?.title ||
          (payload?.data?.flatNumber
            ? `🔔 Visitor at Gate (${payload.data.flatNumber})`
            : '🔔 Visitor at Gate');
        const body =
          payload?.notification?.request?.content?.body ||
          (payload?.data?.visitorName
            ? `${payload.data.visitorName} (${payload.data.visitorType || 'GUEST'}) is waiting at Main Gate.`
            : 'Tap to Allow or Deny.');
        NativeModules.VisitorRingModule?.showFullScreenRing(title, body);
      }
      await startGlobalRingtone();
    } catch {
      // Ignore headless audio restrictions on strict OEMs
    }
  });
}

if (!TaskManager.isTaskDefined(RING_BG_TASK)) {
  TaskManager.defineTask(RING_BG_TASK, async () => {
    try {
      const savedToken = await AsyncStorage.getItem(MOBILE_TOKEN_KEY);
      if (!savedToken) return BackgroundFetch.BackgroundFetchResult.NoData;

      const res = await apiFetch<{ rings: PendingRingItem[] }>(
        '/api/gate/my-pending-rings',
        { token: savedToken },
      );
      if (!res.rings || res.rings.length === 0) {
        return BackgroundFetch.BackgroundFetchResult.NoData;
      }

      const rawSeen = await AsyncStorage.getItem(SEEN_BG_KEY);
      const seenList: string[] = rawSeen ? JSON.parse(rawSeen) : [];
      const seenSet = new Set(seenList);

      let triggered = false;
      for (const ring of res.rings) {
        if (!seenSet.has(ring.id)) {
          seenSet.add(ring.id);
          triggered = true;
          await Notifications.scheduleNotificationAsync({
            content: {
              title: `🔔 Visitor at Gate (${ring.flat.flatNumber})`,
              body: `${ring.visitorName} (${ring.visitorType}) is waiting at Main Gate. Tap to Allow or Deny.`,
              sound: 'doorbell.wav',
              categoryIdentifier: RING_CATEGORY_ID,
              sticky: true,
              priority: Notifications.AndroidNotificationPriority.MAX,
              data: { ringId: ring.id },
            },
            trigger:
              Platform.OS === 'android'
                ? { channelId: RING_CHANNEL_ID, seconds: 1 }
                : null,
          });
        }
      }

      if (triggered) {
        await AsyncStorage.setItem(
          SEEN_BG_KEY,
          JSON.stringify(Array.from(seenSet).slice(-40)),
        );
        return BackgroundFetch.BackgroundFetchResult.NewData;
      }
      return BackgroundFetch.BackgroundFetchResult.NoData;
    } catch {
      return BackgroundFetch.BackgroundFetchResult.Failed;
    }
  });
}

export function VisitorRingOverlay() {
  const insets = useSafeAreaInsets();
  const { token, user } = useMobileAuth();
  const [rings, setRings] = useState<PendingRingItem[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      try {
        await Notifications.setNotificationCategoryAsync(RING_CATEGORY_ID, [
          {
            identifier: 'ALLOW',
            buttonTitle: 'Allow',
            options: { opensAppToForeground: false },
          },
          {
            identifier: 'DENY',
            buttonTitle: 'Deny',
            options: { isDestructive: true, opensAppToForeground: false },
          },
        ]);
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync(RING_CHANNEL_ID, {
            name: 'Visitor Doorbell Ring',
            importance: Notifications.AndroidImportance.MAX,
            sound: 'doorbell.wav',
            vibrationPattern: [0, 600, 350, 600],
            enableVibrate: true,
            bypassDnd: true,
            audioAttributes: {
              usage: Notifications.AndroidAudioUsage.NOTIFICATION_RINGTONE,
              contentType: Notifications.AndroidAudioContentType.SONIFICATION,
            },
            lockscreenVisibility:
              Notifications.AndroidNotificationVisibility.PUBLIC,
          });
        }
        await Notifications.requestPermissionsAsync();
        try {
          await Notifications.registerTaskAsync(RING_PUSH_TASK);
        } catch {
          // Ignore if already registered or unsupported
        }
        const isRegistered =
          await TaskManager.isTaskRegisteredAsync(RING_BG_TASK);
        if (!isRegistered) {
          await BackgroundFetch.registerTaskAsync(RING_BG_TASK, {
            minimumInterval: 60,
            stopOnTerminate: false,
            startOnBoot: true,
          });
        }
      } catch {
        // Safe fallback when notifications or background fetch unavailable
      }
    })();
  }, []);

  const stopRingtone = useCallback(async () => {
    await stopGlobalRingtone();
  }, []);

  const startRingtone = useCallback(async () => {
    await startGlobalRingtone();
  }, []);

  const fireSystemNotification = useCallback(async (ring: PendingRingItem) => {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `🔔 Visitor at Gate (${ring.flat.flatNumber})`,
          body: `${ring.visitorName} (${ring.visitorType}) is waiting at Main Gate.`,
          sound: 'doorbell.wav',
          categoryIdentifier: RING_CATEGORY_ID,
          sticky: true,
          priority: Notifications.AndroidNotificationPriority.MAX,
          data: { ringId: ring.id },
        },
        trigger:
          Platform.OS === 'android'
            ? { channelId: RING_CHANNEL_ID, seconds: 1 }
            : null,
      });
    } catch {
      // Ignore notification scheduling errors
    }
  }, []);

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
          if (AppState.currentState !== 'active') {
            void fireSystemNotification(r);
          }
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
  }, [token, user, startRingtone, stopRingtone, fireSystemNotification]);

  useEffect(() => {
    if (!token || !user) return;
    let active = true;
    (async () => {
      try {
        const perms = await Notifications.getPermissionsAsync();
        let finalStatus = perms.status;
        if (finalStatus !== 'granted') {
          const req = await Notifications.requestPermissionsAsync();
          finalStatus = req.status;
        }
        if (finalStatus !== 'granted' || !active) return;

        const projectId =
          Constants.expoConfig?.extra?.eas?.projectId ??
          Constants.easConfig?.projectId;
        const tokenRes = await Notifications.getExpoPushTokenAsync(
          projectId ? { projectId } : undefined,
        );
        if (!active || !tokenRes?.data) return;

        await apiFetch('/api/auth/push-token', {
          method: 'POST',
          token,
          body: JSON.stringify({ pushToken: tokenRes.data }),
        });
      } catch {
        // Ignore on web/simulator or when EAS projectId is not configured
      }
    })();
    return () => {
      active = false;
    };
  }, [token, user]);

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
    }, 3500);

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void fetchPendingRings();
      }
    });

    const receivedSub = Notifications.addNotificationReceivedListener(() => {
      void fetchPendingRings();
    });

    const notifSub = Notifications.addNotificationResponseReceivedListener(
      async (response) => {
        const actionId = response.actionIdentifier;
        const ringId = response.notification.request.content.data?.ringId as
          | string
          | undefined;
        if (
          ringId &&
          (actionId === 'ALLOW' || actionId === 'DENY') &&
          token
        ) {
          await stopRingtone();
          await Notifications.dismissAllNotificationsAsync().catch(() => {});
          await apiFetch(`/api/gate/visitors/${ringId}/decision`, {
            method: 'PATCH',
            token,
            body: JSON.stringify({
              decision: actionId === 'ALLOW' ? 'APPROVED' : 'DENIED',
            }),
          }).catch(() => {});
          void fetchPendingRings();
          return;
        }
        setModalVisible(true);
        void fetchPendingRings();
      },
    );

    return () => {
      clearInterval(timer);
      sub.remove();
      receivedSub.remove();
      notifSub.remove();
      void stopRingtone();
    };
  }, [token, user, fetchPendingRings, stopRingtone]);

  const handleMuteOrDismiss = async () => {
    setIsMuted(true);
    await stopRingtone();
    await Notifications.dismissAllNotificationsAsync().catch(() => {});
    setModalVisible(false);
  };

  const handleDecision = async (
    logId: string,
    decision: 'APPROVED' | 'DENIED' | 'LEAVE_AT_GATE',
  ) => {
    if (!token || busyId) return;
    setBusyId(logId);
    await stopRingtone();
    await Notifications.dismissAllNotificationsAsync().catch(() => {});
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
      }
    } catch (err) {
      Alert.alert(
        'Action Failed',
        err instanceof Error ? err.message : 'Could not update visitor status',
      );
    } finally {
      setBusyId(null);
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
          style={({ pressed }) => [
            styles.floatingPill,
            { top: Math.max(insets.top, 12) + 6 },
            pressed && { opacity: 0.85 },
          ]}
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
              <Pressable
                hitSlop={10}
                onPress={handleMuteOrDismiss}
                style={({ pressed }) => [
                  styles.muteBtn,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text style={styles.muteText}>🔕 Mute</Text>
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 420 }}>
              <View style={{ gap: 12 }}>
                {rings.map((ring) => {
                  const isBusy = busyId === ring.id;
                  return (
                    <View key={ring.id} style={styles.ringCard}>
                      <View style={styles.cardTop}>
                        <Text style={styles.visitorName}>
                          {ring.visitorName}
                        </Text>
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
                      {ring.photoUrl ? (
                        <Image
                          source={{ uri: ring.photoUrl }}
                          style={styles.visitorPhoto}
                          resizeMode="cover"
                        />
                      ) : null}

                      <View style={styles.btnRow}>
                        <Pressable
                          hitSlop={6}
                          disabled={isBusy}
                          onPress={() => handleDecision(ring.id, 'APPROVED')}
                          style={({ pressed }) => [
                            styles.actionBtn,
                            styles.approveBtn,
                            (isBusy || pressed) && { opacity: 0.7 },
                          ]}
                        >
                          <Text style={styles.btnLabel}>
                            {isBusy ? '...' : 'Allow'}
                          </Text>
                        </Pressable>
                        <Pressable
                          hitSlop={6}
                          disabled={isBusy}
                          onPress={() =>
                            handleDecision(ring.id, 'LEAVE_AT_GATE')
                          }
                          style={({ pressed }) => [
                            styles.actionBtn,
                            styles.leaveBtn,
                            (isBusy || pressed) && { opacity: 0.7 },
                          ]}
                        >
                          <Text style={styles.leaveLabel}>Leave Gate</Text>
                        </Pressable>
                        <Pressable
                          hitSlop={6}
                          disabled={isBusy}
                          onPress={() => handleDecision(ring.id, 'DENIED')}
                          style={({ pressed }) => [
                            styles.actionBtn,
                            styles.denyBtn,
                            (isBusy || pressed) && { opacity: 0.7 },
                          ]}
                        >
                          <Text style={styles.btnLabel}>Deny</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  floatingPill: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 99,
    backgroundColor: '#d97706',
    paddingVertical: 11,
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
    paddingHorizontal: 12,
    paddingVertical: 8,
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
  visitorPhoto: {
    width: '100%',
    height: 170,
    borderRadius: 12,
    marginTop: 6,
    marginBottom: 4,
    backgroundColor: '#e2e8f0',
  },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  actionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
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
