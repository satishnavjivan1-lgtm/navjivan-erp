import { prisma } from './prisma';

interface VisitorRingPushPayload {
  flatId: string;
  flatNumber: string;
  ringId: string;
  visitorName: string;
  visitorType: string;
}

export interface VisitorRingPushResult {
  targetedTokens: number;
  ok: boolean;
  error?: string;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const VISITOR_RING_CHANNEL_ID = 'visitor-ring-v2';

/**
 * Send high-priority Expo push notifications with custom doorbell alert tone
 * to all approved residents of the target flat who have registered a push token.
 */
export async function sendVisitorRingPush(
  payload: VisitorRingPushPayload,
): Promise<VisitorRingPushResult> {
  try {
    const mappings = await prisma.residentFlatMapping.findMany({
      where: {
        flatId: payload.flatId,
        approvalStatus: 'APPROVED',
        user: {
          isActive: true,
          fcmToken: { not: null },
        },
      },
      include: {
        user: { select: { fcmToken: true } },
      },
    });

    const tokens = Array.from(
      new Set(
        mappings
          .map((m) => m.user.fcmToken?.trim())
          .filter(
            (token): token is string =>
              Boolean(token) &&
              (token!.startsWith('ExponentPushToken[') ||
                token!.startsWith('ExpoPushToken[')),
          ),
      ),
    );

    if (tokens.length === 0) {
      return { targetedTokens: 0, ok: true };
    }

    const messages = tokens.map((to) => ({
      to,
      title: `🔔 Visitor at Gate (${payload.flatNumber})`,
      body: `${payload.visitorName} (${payload.visitorType}) is waiting at Main Gate. Tap to Allow or Deny.`,
      sound: 'doorbell.wav',
      priority: 'high',
      channelId: VISITOR_RING_CHANNEL_ID,
      categoryId: 'visitor-ring-actions',
      ttl: 120,
      data: {
        type: 'VISITOR_RING',
        ringId: payload.ringId,
        flatId: payload.flatId,
        flatNumber: payload.flatNumber,
        visitorName: payload.visitorName,
        visitorType: payload.visitorType,
      },
    }));

    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      console.warn(`Expo push failed (${response.status}): ${text}`);
      return {
        targetedTokens: tokens.length,
        ok: false,
        error: `HTTP ${response.status}: ${text}`,
      };
    }

    return { targetedTokens: tokens.length, ok: true };
  } catch (err) {
    console.warn('sendVisitorRingPush error:', err);
    return {
      targetedTokens: 0,
      ok: false,
      error: err instanceof Error ? err.message : 'Unknown push error',
    };
  }
}
