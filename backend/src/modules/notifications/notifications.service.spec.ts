import { Test, TestingModule } from "@nestjs/testing";
import { NotificationsService } from "./notifications.service";
import { PrismaService } from "../../database/prisma.service";
import { FcmProvider } from "./providers/fcm.provider";
import { ApnsProvider } from "./providers/apns.provider";
import { NotificationType, DevicePlatform } from "@prisma/client";

describe("NotificationsService", () => {
  let service: NotificationsService;
  let prisma: any;
  let fcmProvider: any;
  let apnsProvider: any;

  beforeEach(async () => {
    prisma = {
      notification: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      notificationPreference: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      deviceToken: {
        findMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      conversationMembership: {
        findMany: jest.fn(),
      },
      channelMembership: {
        findMany: jest.fn(),
      },
    };

    fcmProvider = {
      isAvailable: jest.fn().mockReturnValue(true),
      send: jest.fn().mockResolvedValue({ success: true, token: "fcm-tok" }),
    };

    apnsProvider = {
      isAvailable: jest.fn().mockReturnValue(true),
      send: jest.fn().mockResolvedValue({ success: true, token: "apns-tok" }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: FcmProvider, useValue: fcmProvider },
        { provide: ApnsProvider, useValue: apnsProvider },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  it("should create notification in database and query device tokens", async () => {
    const fakeNotification = {
      id: "notif-1",
      userId: "user-1",
      title: "Test Alert",
      body: "Hello",
      type: NotificationType.DIRECT_MESSAGE,
    };
    prisma.notification.create.mockResolvedValue(fakeNotification);
    prisma.notificationPreference.findUnique.mockResolvedValue({
      enablePush: true,
      dndEnabled: false,
    });
    prisma.deviceToken.findMany.mockResolvedValue([
      { id: "dev-1", token: "tok-android", platform: DevicePlatform.ANDROID },
    ]);

    const result = await service.createNotification(
      "user-1",
      NotificationType.DIRECT_MESSAGE,
      "Test Alert",
      "Hello",
    );

    expect(result.id).toBe("notif-1");
    expect(prisma.notification.create).toHaveBeenCalled();
    expect(fcmProvider.send).toHaveBeenCalled();
  });

  it("should suppress push dispatch when user has DND enabled and current time is in range", async () => {
    prisma.notification.create.mockResolvedValue({ id: "notif-2" });
    // DND range covering entire 24h
    prisma.notificationPreference.findUnique.mockResolvedValue({
      enablePush: true,
      dndEnabled: true,
      dndStart: "00:00",
      dndEnd: "23:59",
    });

    await service.createNotification(
      "user-1",
      NotificationType.DIRECT_MESSAGE,
      "Test Alert",
      "Hello",
    );

    expect(prisma.deviceToken.findMany).not.toHaveBeenCalled();
    expect(fcmProvider.send).not.toHaveBeenCalled();
  });

  it("should prune dead device tokens if push provider reports expired token", async () => {
    prisma.notification.create.mockResolvedValue({ id: "notif-3" });
    prisma.notificationPreference.findUnique.mockResolvedValue({
      enablePush: true,
      dndEnabled: false,
    });
    prisma.deviceToken.findMany.mockResolvedValue([
      {
        id: "dev-2",
        token: "dead-token-123",
        platform: DevicePlatform.ANDROID,
      },
    ]);

    fcmProvider.send.mockResolvedValue({
      token: "dead-token-123",
      success: false,
      shouldRemoveToken: true,
      error: "UNREGISTERED",
    });

    await service.createNotification(
      "user-1",
      NotificationType.SYSTEM,
      "Alert",
      "Test",
    );

    // Give asynchronous dispatch tick to run
    await new Promise((r) => setTimeout(r, 20));

    expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
      where: { token: { in: ["dead-token-123"] } },
    });
  });

  it("should dispatch notification to all conversation participants except author", async () => {
    prisma.conversationMembership.findMany.mockResolvedValue([
      { userId: "bob-id" },
      { userId: "carol-id" },
    ]);
    prisma.notification.create.mockResolvedValue({ id: "notif-dm" });
    prisma.notificationPreference.findUnique.mockResolvedValue({
      enablePush: true,
    });
    prisma.deviceToken.findMany.mockResolvedValue([]);

    await service.dispatchConversationMessageNotification(
      "conv-1",
      { id: "alice-id", displayName: "Alice" },
      "Hello team!",
    );

    expect(prisma.notification.create).toHaveBeenCalledTimes(2);
  });
});
