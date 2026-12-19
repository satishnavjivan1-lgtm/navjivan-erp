import { prisma } from './prisma';

interface VisitorRingPushPayload {
  flatId: string;
  flatNumber: string;
  ringId: string;
  visitorName: string;
  visitorType: string;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/**
 * Send high-priority Expo push notifications with custom doorbell alert tone
 * to all approved residents of the target flat who have registered a push token.
 */
export async function sendVisitorRingPush(
  payload: VisitorRingPushPayload,
): Promise<void> {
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

    if (tokens.length === 0) return;

    const messages = tokens.map((to) => ({
      to,
      title: `🔔 Visitor at Gate (${payload.flatNumber})`,
      body: `${payload.visitorName} (${payload.visitorType}) is waiting at Main Gate. Tap to Allow or Deny.`,
      sound: 'doorbell.wav',
      priority: 'high',
      channelId: 'visitor-ring',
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
    }
  } catch (err) {
    console.warn('sendVisitorRingPush error:', err);
  }
}
