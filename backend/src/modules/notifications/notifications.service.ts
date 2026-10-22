import { Injectable, NotFoundException, Logger } from "@nestjs/common";
import { NotificationType } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { UpdateNotificationPreferencesDto } from "./dto/notification.dto";

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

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
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return { markedAllRead: true };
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

  async createNotification(
    userId: string,
    type: NotificationType,
    title: string,
    body: string,
    data?: any,
  ) {
    // Check DND and push preferences
    const prefs = await this.prisma.notificationPreference.findUnique({
      where: { userId },
    });

    const notification = await this.prisma.notification.create({
      data: {
        userId,
        type,
        title,
        body,
        data: data || undefined,
      },
    });

    // Mock push delivery abstraction (explicitly logged)
    if (prefs?.enablePush !== false) {
      const devices = await this.prisma.deviceToken.findMany({
        where: { userId },
      });
      if (devices.length > 0) {
        this.logger.log(
          `[Push Delivery Abstraction] Queued push notification to ${devices.length} devices for user ${userId}. (External FCM/APNs provider credentials not configured).`,
        );
      }
    }

    return notification;
  }
}
