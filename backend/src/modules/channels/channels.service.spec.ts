import { Test, TestingModule } from "@nestjs/testing";
import {
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { ChannelsService } from "./channels.service";
import { PrismaService } from "../../database/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { NotificationsService } from "../notifications/notifications.service";
import { ChannelType, ChannelRole, WorkspaceRole } from "@prisma/client";

describe("ChannelsService Unit Tests", () => {
  let service: ChannelsService;
  let prisma: any;
  let realtimeGateway: any;
  let notificationsService: any;

  beforeEach(async () => {
    prisma = {
      channel: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      channelMembership: {
        create: jest.fn(),
        createMany: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        upsert: jest.fn(),
      },
      workspaceMembership: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      auditLog: {
        create: jest.fn(),
      },
      $transaction: jest.fn((callback) => callback(prisma)),
    };

    realtimeGateway = {
      broadcastChannelCreated: jest.fn(),
      broadcastChannelUpdated: jest.fn(),
      broadcastChannelArchived: jest.fn(),
      broadcastChannelUnarchived: jest.fn(),
      broadcastChannelLocked: jest.fn(),
      broadcastChannelDeleted: jest.fn(),
      broadcastMemberAdded: jest.fn(),
      broadcastMemberRemoved: jest.fn(),
      broadcastMemberRoleChanged: jest.fn(),
    };

    notificationsService = {
      createNotification: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChannelsService,
        { provide: PrismaService, useValue: prisma },
        { provide: RealtimeGateway, useValue: realtimeGateway },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();

    service = module.get<ChannelsService>(ChannelsService);
  });

  describe("createChannel", () => {
    it("should allow a workspace member to create a channel", async () => {
      prisma.workspaceMembership.findUnique.mockResolvedValue({
        userId: "user-1",
        workspaceId: "ws-1",
        role: WorkspaceRole.MEMBER,
      });
      prisma.channel.findFirst.mockResolvedValue(null);
      prisma.channel.create.mockResolvedValue({
        id: "chan-1",
        name: "test-channel",
        workspaceId: "ws-1",
      });

      const result = await service.createChannel("ws-1", "user-1", {
        name: "test-channel",
      });

      expect(result.id).toBe("chan-1");
      expect(prisma.channelMembership.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            channelId: "chan-1",
            userId: "user-1",
            role: ChannelRole.ADMIN,
          }),
        }),
      );
    });

    it("should reject channel creation by guest members", async () => {
      prisma.workspaceMembership.findUnique.mockResolvedValue({
        userId: "guest-1",
        workspaceId: "ws-1",
        role: WorkspaceRole.GUEST,
      });

      await expect(
        service.createChannel("ws-1", "guest-1", { name: "guest-channel" }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe("Batch Member Operations", () => {
    it("should accurately report added, skipped, and rejected counts in batch add", async () => {
      // Channel admin check
      prisma.channel.findUnique.mockResolvedValue({
        id: "chan-1",
        workspaceId: "ws-1",
        name: "team",
        isArchived: false,
        isLocked: false,
        deletedAt: null,
      });
      prisma.channelMembership.findUnique.mockResolvedValue({
        role: ChannelRole.ADMIN,
      });

      // Target users: u1 (valid new), u2 (already member), u3 (not in workspace)
      prisma.workspaceMembership.findMany.mockResolvedValue([
        { userId: "u1" },
        { userId: "u2" },
      ]);
      prisma.channelMembership.findMany.mockResolvedValue([{ userId: "u2" }]);

      const result = await service.addMembersBatch("chan-1", "admin-1", {
        userIds: ["u1", "u2", "u3"],
      });

      expect(result).toEqual({
        addedCount: 1,
        skippedCount: 1,
        rejectedCount: 1,
        addedUserIds: ["u1"],
      });
      expect(prisma.channelMembership.createMany).toHaveBeenCalledWith({
        data: [{ channelId: "chan-1", userId: "u1", role: ChannelRole.MEMBER }],
        skipDuplicates: true,
      });
    });

    it("should reject adding members to a locked channel", async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: "chan-1",
        workspaceId: "ws-1",
        isLocked: true,
        isArchived: false,
        deletedAt: null,
      });
      prisma.channelMembership.findUnique.mockResolvedValue({
        role: ChannelRole.ADMIN,
      });

      await expect(
        service.addMembersBatch("chan-1", "admin-1", { userIds: ["u1"] }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe("Role Promotion / Demotion & Last Admin Protection", () => {
    it("should allow promoting a member to channel admin", async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: "chan-1",
        workspaceId: "ws-1",
        deletedAt: null,
      });
      prisma.channelMembership.findUnique
        .mockResolvedValueOnce({ role: ChannelRole.ADMIN }) // Caller check
        .mockResolvedValueOnce({ userId: "u2", role: ChannelRole.MEMBER }); // Target check

      prisma.channelMembership.update.mockResolvedValue({
        userId: "u2",
        role: ChannelRole.ADMIN,
      });

      const result = await service.updateMemberRole("chan-1", "admin-1", "u2", {
        role: ChannelRole.ADMIN,
      });

      expect(result.role).toBe(ChannelRole.ADMIN);
      expect(realtimeGateway.broadcastMemberRoleChanged).toHaveBeenCalledWith(
        "chan-1",
        "u2",
        ChannelRole.ADMIN,
      );
    });

    it("should prevent demoting the last channel admin", async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: "chan-1",
        workspaceId: "ws-1",
        deletedAt: null,
      });
      prisma.channelMembership.findUnique
        .mockResolvedValueOnce({ role: ChannelRole.ADMIN }) // Caller
        .mockResolvedValueOnce({ userId: "u1", role: ChannelRole.ADMIN }); // Target

      prisma.channelMembership.count.mockResolvedValue(1); // Only 1 admin exists

      await expect(
        service.updateMemberRole("chan-1", "u1", "u1", {
          role: ChannelRole.MEMBER,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it("should prevent removing the last channel admin when other members exist", async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: "chan-1",
        workspaceId: "ws-1",
        deletedAt: null,
      });
      prisma.channelMembership.findUnique.mockResolvedValue({
        userId: "admin-1",
        role: ChannelRole.ADMIN,
      });
      prisma.channelMembership.count
        .mockResolvedValueOnce(1) // adminCount = 1
        .mockResolvedValueOnce(5); // totalMembers = 5

      await expect(
        service.removeMember("chan-1", "admin-1", "admin-1"),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe("Lock, Archive, and Soft Delete", () => {
    it("should lock a channel and broadcast real-time event", async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: "chan-1",
        workspaceId: "ws-1",
        deletedAt: null,
      });
      prisma.channelMembership.findUnique.mockResolvedValue({
        role: ChannelRole.ADMIN,
      });
      prisma.channel.update.mockResolvedValue({
        id: "chan-1",
        isLocked: true,
        lockedAt: new Date(),
      });

      const result = await service.lockChannel("chan-1", "admin-1");

      expect(result.locked).toBe(true);
      expect(realtimeGateway.broadcastChannelLocked).toHaveBeenCalledWith(
        "chan-1",
        "ws-1",
        true,
      );
    });

    it("should archive a channel and broadcast real-time event", async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: "chan-1",
        workspaceId: "ws-1",
        deletedAt: null,
      });
      prisma.channelMembership.findUnique.mockResolvedValue({
        role: ChannelRole.ADMIN,
      });
      prisma.channel.update.mockResolvedValue({
        id: "chan-1",
        isArchived: true,
      });

      const result = await service.archiveChannel("chan-1", "admin-1");

      expect(result.archived).toBe(true);
      expect(realtimeGateway.broadcastChannelArchived).toHaveBeenCalledWith(
        "chan-1",
        "ws-1",
      );
    });

    it("should soft-delete channel according to retention policy", async () => {
      prisma.channel.findUnique.mockResolvedValue({
        id: "chan-1",
        workspaceId: "ws-1",
        creatorId: "creator-1",
        deletedAt: null,
      });
      // Caller is workspace owner
      prisma.workspaceMembership.findUnique.mockResolvedValue({
        role: WorkspaceRole.OWNER,
      });
      prisma.channel.update.mockResolvedValue({
        id: "chan-1",
        deletedAt: new Date(),
      });

      const result = await service.deleteChannel("chan-1", "owner-1");

      expect(result.deleted).toBe(true);
      expect(prisma.channel.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ deletedAt: expect.any(Date) }),
        }),
      );
      expect(realtimeGateway.broadcastChannelDeleted).toHaveBeenCalledWith(
        "chan-1",
        "ws-1",
      );
    });
  });
});
