import {
  Injectable,
  NotFoundException,
  Logger,
  Optional,
} from "@nestjs/common";
import { NotificationType, DevicePlatform } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { UpdateNotificationPreferencesDto } from "./dto/notification.dto";
import { FcmProvider } from "./providers/fcm.provider";
import { ApnsProvider } from "./providers/apns.provider";
import { RealtimeGateway } from "../realtime/realtime.gateway";

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fcmProvider: FcmProvider,
    private readonly apnsProvider: ApnsProvider,
    @Optional() private readonly realtimeGateway?: RealtimeGateway,
  ) {}

  async listNotifications(userId: string, cursor?: string, limit = 50) {
    const notifications = await this.prisma.notification.findMany({
      where: { userId },
      take: limit + 1,
      ...(cursor && {
        cursor: { id: cursor },
        skip: 1,
      }),
      orderBy: { createdAt: "desc" },
    });

    let nextCursor: string | null = null;
    if (notifications.length > limit) {
      const nextItem = notifications.pop();
      nextCursor = nextItem ? nextItem.id : null;
    }

    return {
      notifications,
      nextCursor,
    };
  }

  async markAsRead(notificationId: string, userId: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notification || notification.userId !== userId) {
      throw new NotFoundException("Notification not found");
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return updated;
  }

  async markAllAsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return { readCount: result.count };
  }

  async updatePreferences(
    userId: string,
    dto: UpdateNotificationPreferencesDto,
  ) {
    const prefs = await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        ...dto,
      },
      update: {
        ...dto,
      },
    });

    return prefs;
  }

  private isDndActive(
    dndEnabled: boolean,
    dndStart?: string | null,
    dndEnd?: string | null,
  ): boolean {
    if (!dndEnabled || !dndStart || !dndEnd) return false;
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const [startH, startM] = dndStart.split(":").map(Number);
    const [endH, endM] = dndEnd.split(":").map(Number);
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    if (startMinutes <= endMinutes) {
      return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
    } else {
      // Overnight DND (e.g. 22:00 to 07:00)
      return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
    }
  }

  async createNotification(
    userId: string,
    type: NotificationType,
    title: string,
    body: string,
    data?: Record<string, any>,
  ) {
    // 1. Persist notification record in PostgreSQL
    const notification = await this.prisma.notification.create({
      data: {
        userId,
        type,
        title,
        body,
        data: data || undefined,
      },
    });

    // 2. Real-time in-app notification dispatch via Socket.IO
    if (this.realtimeGateway?.server) {
      this.realtimeGateway.server
        .to(`user:${userId}`)
        .emit("notification:new", notification);
    }

    // 3. Evaluate Push Preferences & DND
    const prefs = await this.prisma.notificationPreference.findUnique({
      where: { userId },
    });

    const isSuppressed =
      prefs?.enablePush === false ||
      this.isDndActive(
        Boolean(prefs?.dndEnabled),
        prefs?.dndStart,
        prefs?.dndEnd,
      );

    if (isSuppressed) {
      this.logger.debug(
        `Push notification suppressed for user ${userId} (DND active or push disabled in preferences).`,
      );
      return notification;
    }

    // 4. Retrieve registered device push tokens
    const devices = await this.prisma.deviceToken.findMany({
      where: { userId },
    });

    if (devices.length === 0) {
      return notification;
    }

    // 5. Asynchronous dispatch to push providers (FCM for Android/Web, APNs for iOS)
    this.dispatchPushToDevices(devices, {
      title,
      body,
      data: data
        ? Object.fromEntries(
            Object.entries(data).map(([k, v]) => [k, String(v)]),
          )
        : {},
    }).catch((err) => {
      this.logger.error(`Error in background push dispatch: ${err.message}`);
    });

    return notification;
  }

  private async dispatchPushToDevices(
    devices: Array<{ id: string; token: string; platform: DevicePlatform }>,
    payload: { title: string; body: string; data: Record<string, string> },
  ) {
    const deadTokens: string[] = [];

    for (const device of devices) {
      if (
        device.platform === DevicePlatform.IOS &&
        this.apnsProvider.isAvailable()
      ) {
        const result = await this.apnsProvider.send(device.token, payload);
        if (result.shouldRemoveToken) {
          deadTokens.push(device.token);
        }
      } else if (this.fcmProvider.isAvailable()) {
        const result = await this.fcmProvider.send(device.token, payload);
        if (result.shouldRemoveToken) {
          deadTokens.push(device.token);
        }
      } else {
        this.logger.log(
          `[Push Dispatch Note] Device ${device.id} (${device.platform}) queued. Push providers not configured.`,
        );
      }
    }

    // Invalidation handling: prune dead or expired tokens automatically
    if (deadTokens.length > 0) {
      this.logger.log(
        `Pruning ${deadTokens.length} expired or invalid device push tokens.`,
      );
      await this.prisma.deviceToken.deleteMany({
        where: { token: { in: deadTokens } },
      });
    }
  }

  async dispatchConversationMessageNotification(
    conversationId: string,
    author: { id: string; displayName: string },
    content: string,
  ) {
    // Find all participants except author
    const participants = await this.prisma.conversationMembership.findMany({
      where: {
        conversationId,
        userId: { not: author.id },
      },
      select: { userId: true },
    });

    const truncated =
      content.length > 80 ? content.slice(0, 77) + "..." : content;

    for (const p of participants) {
      await this.createNotification(
        p.userId,
        NotificationType.DIRECT_MESSAGE,
        author.displayName,
        truncated,
        {
          conversationId,
          authorId: author.id,
        },
      );
    }
  }

  async dispatchMentionNotifications(
    channelId: string,
    workspaceId: string,
    author: { id: string; displayName: string },
    channelName: string,
    content: string,
  ) {
    // Regex for mentions like @username or @display_name
    const mentionRegex = /@([a-zA-Z0-9_\-\.]+)/g;
    const matches = Array.from(content.matchAll(mentionRegex), (m) => m[1]);

    if (matches.length === 0) return;

    // Find users with matching display name or email prefix in this workspace
    const channelMembers = await this.prisma.channelMembership.findMany({
      where: {
        channelId,
        userId: { not: author.id },
      },
      include: {
        user: { select: { id: true, displayName: true, email: true } },
      },
    });

    const truncated =
      content.length > 80 ? content.slice(0, 77) + "..." : content;

    for (const m of channelMembers) {
      const matchFound = matches.some(
        (target) =>
          m.user.displayName.toLowerCase().includes(target.toLowerCase()) ||
          m.user.email.toLowerCase().startsWith(target.toLowerCase()),
      );

      if (matchFound) {
        await this.createNotification(
          m.userId,
          NotificationType.CHANNEL_MENTION,
          `${author.displayName} mentioned you in #${channelName}`,
          truncated,
          {
            channelId,
            authorId: author.id,
          },
        );
      }
    }
  }
}
