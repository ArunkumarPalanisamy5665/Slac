import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Optional,
  Logger,
} from "@nestjs/common";
import {
  ChannelType,
  ChannelRole,
  WorkspaceRole,
  NotificationType,
} from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { NotificationsService } from "../notifications/notifications.service";
import { EmailService } from "../email/email.service";
import {
  CreateChannelDto,
  UpdateChannelDto,
  AddChannelMemberDto,
  AddChannelMembersBatchDto,
  BulkAddWorkspaceMembersDto,
  UpdateChannelMemberRoleDto,
} from "./dto/channel.dto";

@Injectable()
export class ChannelsService {
  private readonly logger = new Logger(ChannelsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtimeGateway?: RealtimeGateway,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  async createChannel(
    workspaceId: string,
    creatorId: string,
    dto: CreateChannelDto,
  ) {
    const name = dto.name.toLowerCase().trim();

    // Check workspace membership
    const membership = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: creatorId,
        },
      },
    });
    if (!membership) {
      throw new ForbiddenException("Not a member of this workspace");
    }

    if (membership.role === WorkspaceRole.GUEST) {
      throw new ForbiddenException("Guest members cannot create channels");
    }

    const existing = await this.prisma.channel.findFirst({
      where: {
        workspaceId,
        name,
        deletedAt: null,
      },
    });
    if (existing) {
      throw new ConflictException(
        `Channel #${name} already exists in this workspace`,
      );
    }

    const channel = await this.prisma.$transaction(async (tx) => {
      const newChannel = await tx.channel.create({
        data: {
          workspaceId,
          name,
          topic: dto.topic || dto.description,
          type:
            dto.type ||
            (dto.isPrivate ? ChannelType.PRIVATE : ChannelType.PUBLIC),
          creatorId,
        },
      });

      await tx.channelMembership.create({
        data: {
          channelId: newChannel.id,
          userId: creatorId,
          role: ChannelRole.ADMIN,
        },
      });

      await tx.auditLog.create({
        data: {
          workspaceId,
          actorId: creatorId,
          action: "CHANNEL_CREATE",
          targetId: newChannel.id,
          targetType: "CHANNEL",
          metadata: { name: newChannel.name, type: newChannel.type },
        },
      });

      return newChannel;
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastChannelCreated(workspaceId, channel);
    }

    return channel;
  }

  async listChannels(workspaceId: string, userId: string) {
    // Check channels where user was removed or has history
    const removedAuditLogs = await this.prisma.auditLog.findMany({
      where: {
        workspaceId,
        action: "CHANNEL_MEMBER_REMOVE",
        targetId: userId,
      },
      select: { metadata: true },
    }).catch(() => []);

    const removedChannelIds: string[] = removedAuditLogs
      .map((log: any) => (log.metadata as any)?.channelId)
      .filter(Boolean);

    const userMessageChannels = await this.prisma.message.findMany({
      where: {
        authorId: userId,
        channel: { workspaceId, deletedAt: null },
      },
      select: { channelId: true },
      distinct: ["channelId"],
    }).catch(() => []);

    const userChannelHistoryIds = Array.from(
      new Set([
        ...removedChannelIds,
        ...userMessageChannels.map((m) => m.channelId).filter(Boolean) as string[],
      ]),
    );

    // Return all non-deleted public channels + private channels where current user is or was a member
    const channels = await this.prisma.channel.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        OR: [
          { type: ChannelType.PUBLIC },
          {
            type: ChannelType.PRIVATE,
            members: {
              some: { userId },
            },
          },
          ...(userChannelHistoryIds.length > 0
            ? [{ id: { in: userChannelHistoryIds } }]
            : []),
        ],
      },
      include: {
        _count: {
          select: { members: true },
        },
        members: {
          where: { userId },
          select: { role: true, joinedAt: true },
        },
      },
      orderBy: { name: "asc" },
    });

    return channels.map((c) => {
      const isMember = c.members.length > 0;
      const isRemoved = !isMember && (userChannelHistoryIds.includes(c.id) || c.type === ChannelType.PRIVATE);
      return {
        id: c.id,
        name: c.name,
        topic: c.topic,
        type: c.type,
        creatorId: c.creatorId,
        isArchived: c.isArchived,
        isLocked: c.isLocked,
        createdAt: c.createdAt,
        memberCount: c._count.members,
        isMember,
        isRemoved,
        userRole: c.members[0]?.role || null,
      };
    });
  }

  async getChannelById(channelId: string, userId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        _count: { select: { members: true } },
        members: {
          where: { userId },
          select: { role: true, joinedAt: true },
        },
      },
    });

    if (!channel || channel.deletedAt) {
      throw new NotFoundException("Channel not found");
    }

    // Strict privacy boundary: Private channel is invisible to non-members
    // unless the user is a workspace owner or workspace admin OR was previously a member
    const removedAuditLogs = await this.prisma.auditLog.findMany({
      where: {
        workspaceId: channel.workspaceId,
        action: "CHANNEL_MEMBER_REMOVE",
        targetId: userId,
      },
      select: { metadata: true },
    }).catch(() => []);

    const removedChannelIds: string[] = removedAuditLogs
      .map((log: any) => (log.metadata as any)?.channelId)
      .filter(Boolean);

    const hasMessageHistory = await this.prisma.message.findFirst({
      where: { channelId, authorId: userId },
    }).catch(() => null);

    if (channel.type === ChannelType.PRIVATE && channel.members.length === 0) {
      const workspaceMember = await this.prisma.workspaceMembership.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: channel.workspaceId,
            userId,
          },
        },
      });

      const isWorkspaceAdminOrOwner =
        workspaceMember &&
        (workspaceMember.role === WorkspaceRole.OWNER ||
          workspaceMember.role === WorkspaceRole.ADMIN);

      const wasRemovedOrHasHistory =
        removedChannelIds.includes(channelId) || Boolean(hasMessageHistory);

      if (!isWorkspaceAdminOrOwner && !wasRemovedOrHasHistory) {
        throw new NotFoundException("Channel not found");
      }
    }

    const isMember = channel.members.length > 0;
    const isRemoved =
      !isMember &&
      (removedChannelIds.includes(channel.id) ||
        (channel.type === ChannelType.PRIVATE && !isMember));

    return {
      id: channel.id,
      workspaceId: channel.workspaceId,
      name: channel.name,
      topic: channel.topic,
      type: channel.type,
      creatorId: channel.creatorId,
      isArchived: channel.isArchived,
      isLocked: channel.isLocked,
      lockedAt: channel.lockedAt,
      createdAt: channel.createdAt,
      memberCount: channel._count.members,
      isMember,
      isRemoved,
      userRole: channel.members[0]?.role || null,
    };
  }

  async updateChannel(
    channelId: string,
    userId: string,
    dto: UpdateChannelDto,
  ) {
    const channel = await this.assertChannelAdminOrWorkspaceAdmin(
      channelId,
      userId,
    );

    const lockedAt =
      dto.isLocked !== undefined
        ? dto.isLocked
          ? new Date()
          : null
        : undefined;

    const updated = await this.prisma.channel.update({
      where: { id: channelId },
      data: {
        ...(dto.name && { name: dto.name.toLowerCase().trim() }),
        ...((dto.topic !== undefined || dto.description !== undefined) && {
          topic: dto.topic || dto.description,
        }),
        ...(dto.isArchived !== undefined && { isArchived: dto.isArchived }),
        ...(dto.isLocked !== undefined && {
          isLocked: dto.isLocked,
          lockedAt,
        }),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId: channel.workspaceId,
        actorId: userId,
        action: "CHANNEL_UPDATE",
        targetId: channelId,
        targetType: "CHANNEL",
        metadata: {
          name: updated.name,
          isArchived: updated.isArchived,
          isLocked: updated.isLocked,
        },
      },
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastChannelUpdated(
        channelId,
        channel.workspaceId,
        updated,
      );
    }

    return updated;
  }

  async archiveChannel(channelId: string, userId: string) {
    const channel = await this.assertChannelAdminOrWorkspaceAdmin(
      channelId,
      userId,
    );

    const updated = await this.prisma.channel.update({
      where: { id: channelId },
      data: { isArchived: true },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId: channel.workspaceId,
        actorId: userId,
        action: "CHANNEL_ARCHIVE",
        targetId: channelId,
        targetType: "CHANNEL",
      },
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastChannelArchived(
        channelId,
        channel.workspaceId,
      );
    }

    return { archived: true, channelId };
  }

  async unarchiveChannel(channelId: string, userId: string) {
    const channel = await this.assertChannelAdminOrWorkspaceAdmin(
      channelId,
      userId,
    );

    const updated = await this.prisma.channel.update({
      where: { id: channelId },
      data: { isArchived: false },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId: channel.workspaceId,
        actorId: userId,
        action: "CHANNEL_UNARCHIVE",
        targetId: channelId,
        targetType: "CHANNEL",
      },
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastChannelUnarchived(
        channelId,
        channel.workspaceId,
      );
    }

    return { unarchived: true, channelId };
  }

  async lockChannel(channelId: string, userId: string) {
    const channel = await this.assertChannelAdminOrWorkspaceAdmin(
      channelId,
      userId,
    );

    const updated = await this.prisma.channel.update({
      where: { id: channelId },
      data: { isLocked: true, lockedAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId: channel.workspaceId,
        actorId: userId,
        action: "CHANNEL_LOCK",
        targetId: channelId,
        targetType: "CHANNEL",
      },
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastChannelLocked(
        channelId,
        channel.workspaceId,
        true,
      );
    }

    return { locked: true, channelId, lockedAt: updated.lockedAt };
  }

  async unlockChannel(channelId: string, userId: string) {
    const channel = await this.assertChannelAdminOrWorkspaceAdmin(
      channelId,
      userId,
    );

    await this.prisma.channel.update({
      where: { id: channelId },
      data: { isLocked: false, lockedAt: null },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId: channel.workspaceId,
        actorId: userId,
        action: "CHANNEL_UNLOCK",
        targetId: channelId,
        targetType: "CHANNEL",
      },
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastChannelLocked(
        channelId,
        channel.workspaceId,
        false,
      );
    }

    return { unlocked: true, channelId };
  }

  async deleteChannel(channelId: string, userId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel || channel.deletedAt) {
      throw new NotFoundException("Channel not found");
    }

    // Deletion policy: Workspace OWNER or ADMIN, or Channel creator
    const workspaceMember = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: channel.workspaceId,
          userId,
        },
      },
    });

    const isWorkspaceAdminOrOwner =
      workspaceMember &&
      (workspaceMember.role === WorkspaceRole.OWNER ||
        workspaceMember.role === WorkspaceRole.ADMIN);

    const isChannelCreator = channel.creatorId === userId;

    if (!isWorkspaceAdminOrOwner && !isChannelCreator) {
      throw new ForbiddenException(
        "Deleting a channel requires workspace OWNER/ADMIN privileges or channel creator status",
      );
    }

    // Soft delete to preserve message and audit history
    await this.prisma.channel.update({
      where: { id: channelId },
      data: { deletedAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId: channel.workspaceId,
        actorId: userId,
        action: "CHANNEL_DELETE",
        targetId: channelId,
        targetType: "CHANNEL",
      },
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastChannelDeleted(
        channelId,
        channel.workspaceId,
      );
    }

    return { deleted: true, channelId };
  }

  async joinChannel(channelId: string, userId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel || channel.deletedAt) {
      throw new NotFoundException("Channel not found");
    }

    if (channel.isArchived) {
      throw new ForbiddenException("Cannot join an archived channel");
    }

    if (channel.isLocked) {
      throw new ForbiddenException("Cannot join a locked channel");
    }

    if (channel.type === ChannelType.PRIVATE) {
      throw new ForbiddenException(
        "Cannot join a private channel directly. You must be invited by an admin.",
      );
    }

    // User must be a member of the workspace
    const workspaceMember = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: channel.workspaceId,
          userId,
        },
      },
    });
    if (!workspaceMember) {
      throw new ForbiddenException("Not a member of this workspace");
    }

    if (workspaceMember.role === WorkspaceRole.GUEST) {
      throw new ForbiddenException(
        "Guest members cannot join channels directly. You must be added by an admin.",
      );
    }

    const existing = await this.prisma.channelMembership.findUnique({
      where: {
        channelId_userId: {
          channelId,
          userId,
        },
      },
    });
    if (existing) {
      return { joined: true, role: existing.role };
    }

    const membership = await this.prisma.channelMembership.create({
      data: {
        channelId,
        userId,
        role: ChannelRole.MEMBER,
      },
      include: {
        user: {
          select: { id: true, displayName: true, email: true, avatarUrl: true },
        },
      },
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastMemberAdded(channelId, membership);
    }

    return { joined: true, role: membership.role };
  }

  async leaveChannel(channelId: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      // Row-level lock ensures concurrent leave requests cannot bypass last-admin safeguard
      if (typeof (tx as any).$executeRaw === "function") {
        await tx.$executeRaw`SELECT id FROM "Channel" WHERE id = ${channelId} FOR UPDATE`;
      }

      const membership = await tx.channelMembership.findUnique({
        where: {
          channelId_userId: {
            channelId,
            userId,
          },
        },
      });
      if (!membership) {
        throw new NotFoundException("You are not a member of this channel");
      }

      // If user is ADMIN, prevent leaving if they are the last admin and other members exist
      if (membership.role === ChannelRole.ADMIN) {
        const adminCount = await tx.channelMembership.count({
          where: { channelId, role: ChannelRole.ADMIN },
        });
        const totalMembers = await tx.channelMembership.count({
          where: { channelId },
        });
        if (adminCount <= 1 && totalMembers > 1) {
          throw new BadRequestException(
            "Cannot leave channel as the only admin. Promote another member to admin first.",
          );
        }
      }

      await tx.channelMembership.delete({
        where: {
          channelId_userId: {
            channelId,
            userId,
          },
        },
      });
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastMemberRemoved(channelId, userId);
    }

    return { left: true };
  }

  async addMember(
    channelId: string,
    actorId: string,
    dto: AddChannelMemberDto,
  ) {
    const channel = await this.assertCanAddMembers(channelId, actorId);

    if (channel.isArchived) {
      throw new ForbiddenException("Cannot add members to an archived channel");
    }
    if (channel.isLocked) {
      throw new ForbiddenException("Cannot add members to a locked channel");
    }

    // Target user must belong to the workspace
    const workspaceMember = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: channel.workspaceId,
          userId: dto.userId,
        },
      },
    });
    if (!workspaceMember) {
      throw new BadRequestException("User is not a member of this workspace");
    }

    const membership = await this.prisma.channelMembership.upsert({
      where: {
        channelId_userId: {
          channelId,
          userId: dto.userId,
        },
      },
      create: {
        channelId,
        userId: dto.userId,
        role: dto.role || ChannelRole.MEMBER,
      },
      update: {
        role: dto.role || ChannelRole.MEMBER,
      },
      include: {
        user: {
          select: { id: true, displayName: true, email: true, avatarUrl: true },
        },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId: channel.workspaceId,
        actorId,
        action: "CHANNEL_MEMBER_ADD",
        targetId: dto.userId,
        targetType: "CHANNEL_MEMBERSHIP",
        metadata: { channelId, role: membership.role },
      },
    });

    if (this.notificationsService) {
      this.notificationsService
        .createNotification(
          dto.userId,
          NotificationType.MEMBERSHIP_CHANGE,
          "Added to Channel",
          `You were added to #${channel.name}`,
          { channelId, workspaceId: channel.workspaceId },
        )
        .catch(() => {});
    }

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastMemberAdded(channelId, membership);
    }

    return membership;
  }

  async addMembersBatch(
    channelId: string,
    actorId: string,
    dto: AddChannelMembersBatchDto,
  ) {
    const channel = await this.assertCanAddMembers(channelId, actorId);

    if (channel.isArchived) {
      throw new ForbiddenException("Cannot add members to an archived channel");
    }
    if (channel.isLocked) {
      throw new ForbiddenException("Cannot add members to a locked channel");
    }

    const targetUserIds = Array.from(new Set(dto.userIds || []));
    if (targetUserIds.length === 0) {
      throw new BadRequestException("userIds list cannot be empty");
    }

    // 1. Fetch valid workspace members
    const workspaceMembers = await this.prisma.workspaceMembership.findMany({
      where: {
        workspaceId: channel.workspaceId,
        userId: { in: targetUserIds },
      },
      select: { userId: true, role: true },
    });
    const validWorkspaceUserMap = new Map(
      workspaceMembers.map((m) => [m.userId, m.role || WorkspaceRole.MEMBER]),
    );

    // 2. Fetch existing channel members
    const existingMembers = await this.prisma.channelMembership.findMany({
      where: {
        channelId,
        userId: { in: targetUserIds },
      },
      select: { userId: true },
    });
    const existingChannelUserIds = new Set(
      existingMembers.map((m) => m.userId),
    );

    const roleToAssign = dto.role || ChannelRole.MEMBER;

    // 3. Classify users into rejected, skipped, eligible
    const rejected: string[] = [];
    const skipped: string[] = [];
    const eligible: string[] = [];

    for (const uid of targetUserIds) {
      if (!validWorkspaceUserMap.has(uid)) {
        rejected.push(uid);
      } else if (
        validWorkspaceUserMap.get(uid) === WorkspaceRole.GUEST &&
        roleToAssign === ChannelRole.ADMIN
      ) {
        rejected.push(uid);
      } else if (existingChannelUserIds.has(uid)) {
        skipped.push(uid);
      } else {
        eligible.push(uid);
      }
    }

    // 4. Transactional batch insertion
    if (eligible.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        await tx.channelMembership.createMany({
          data: eligible.map((userId) => ({
            channelId,
            userId,
            role: roleToAssign,
          })),
          skipDuplicates: true,
        });

        await tx.auditLog.create({
          data: {
            workspaceId: channel.workspaceId,
            actorId,
            action: "CHANNEL_MEMBERS_BATCH_ADD",
            targetId: channelId,
            targetType: "CHANNEL",
            metadata: {
              addedCount: eligible.length,
              skippedCount: skipped.length,
              rejectedCount: rejected.length,
            },
          },
        });
      });

      // Asynchronously trigger notifications and socket broadcasts
      for (const uid of eligible) {
        if (this.notificationsService) {
          this.notificationsService
            .createNotification(
              uid,
              NotificationType.MEMBERSHIP_CHANGE,
              "Added to Channel",
              `You were added to #${channel.name}`,
              { channelId, workspaceId: channel.workspaceId },
            )
            .catch(() => {});
        }
        if (this.realtimeGateway) {
          this.realtimeGateway.broadcastMemberAdded(channelId, {
            channelId,
            userId: uid,
            role: roleToAssign,
          });
        }
      }
    }

    return {
      addedCount: eligible.length,
      skippedCount: skipped.length,
      rejectedCount: rejected.length,
      addedUserIds: eligible,
    };
  }

  async addEligibleMembersBulk(
    channelId: string,
    actorId: string,
    dto: BulkAddWorkspaceMembersDto,
  ) {
    const channel = await this.assertChannelAdminOrWorkspaceAdmin(
      channelId,
      actorId,
    );

    if (channel.isArchived) {
      throw new ForbiddenException("Cannot add members to an archived channel");
    }
    if (channel.isLocked) {
      throw new ForbiddenException("Cannot add members to a locked channel");
    }

    const limit = Math.min(dto.limit || 100, 500);
    const roleToAssign = dto.role || ChannelRole.MEMBER;

    // 1. Get existing channel members
    const existingMembers = await this.prisma.channelMembership.findMany({
      where: { channelId },
      select: { userId: true },
    });
    const existingUserIds = new Set(existingMembers.map((m) => m.userId));

    // 2. Find eligible workspace members (excluding GUESTs)
    const eligibleWorkspaceMembers =
      await this.prisma.workspaceMembership.findMany({
        where: {
          workspaceId: channel.workspaceId,
          role: { not: WorkspaceRole.GUEST },
          userId: { notIn: Array.from(existingUserIds) },
        },
        take: limit,
        select: { userId: true },
      });

    const eligibleUserIds = eligibleWorkspaceMembers.map((m) => m.userId);

    if (eligibleUserIds.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        await tx.channelMembership.createMany({
          data: eligibleUserIds.map((userId) => ({
            channelId,
            userId,
            role: roleToAssign,
          })),
          skipDuplicates: true,
        });

        await tx.auditLog.create({
          data: {
            workspaceId: channel.workspaceId,
            actorId,
            action: "CHANNEL_MEMBERS_BULK_ALL",
            targetId: channelId,
            targetType: "CHANNEL",
            metadata: {
              addedCount: eligibleUserIds.length,
              skippedCount: existingUserIds.size,
            },
          },
        });
      });

      for (const uid of eligibleUserIds) {
        if (this.notificationsService) {
          this.notificationsService
            .createNotification(
              uid,
              NotificationType.MEMBERSHIP_CHANGE,
              "Added to Channel",
              `You were added to #${channel.name}`,
              { channelId, workspaceId: channel.workspaceId },
            )
            .catch(() => {});
        }
        if (this.realtimeGateway) {
          this.realtimeGateway.broadcastMemberAdded(channelId, {
            channelId,
            userId: uid,
            role: roleToAssign,
          });
        }
      }
    }

    return {
      addedCount: eligibleUserIds.length,
      skippedCount: existingUserIds.size,
      rejectedCount: 0,
      addedUserIds: eligibleUserIds,
    };
  }

  async updateMemberRole(
    channelId: string,
    actorId: string,
    targetUserId: string,
    dto: UpdateChannelMemberRoleDto,
  ) {
    const channel = await this.assertChannelAdminOrWorkspaceAdmin(
      channelId,
      actorId,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      // Row lock guarantees concurrent demotion requests cannot leave 0 admins
      if (typeof (tx as any).$executeRaw === "function") {
        await tx.$executeRaw`SELECT id FROM "Channel" WHERE id = ${channelId} FOR UPDATE`;
      }

      const membership = await tx.channelMembership.findUnique({
        where: {
          channelId_userId: {
            channelId,
            userId: targetUserId,
          },
        },
      });

      if (!membership) {
        throw new NotFoundException("Member not found in channel");
      }

      // Demotion check: If demoting ADMIN to MEMBER, ensure channel has at least one other ADMIN
      if (
        membership.role === ChannelRole.ADMIN &&
        dto.role === ChannelRole.MEMBER
      ) {
        const adminCount = await tx.channelMembership.count({
          where: { channelId, role: ChannelRole.ADMIN },
        });
        if (adminCount <= 1) {
          throw new BadRequestException(
            "Cannot demote the last channel admin. Assign another admin first.",
          );
        }
      }

      return tx.channelMembership.update({
        where: {
          channelId_userId: {
            channelId,
            userId: targetUserId,
          },
        },
        data: { role: dto.role },
        include: {
          user: {
            select: {
              id: true,
              displayName: true,
              email: true,
              avatarUrl: true,
            },
          },
        },
      });
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId: channel.workspaceId,
        actorId,
        action: "CHANNEL_MEMBER_ROLE_UPDATE",
        targetId: targetUserId,
        targetType: "CHANNEL_MEMBERSHIP",
        metadata: { channelId, newRole: dto.role },
      },
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastMemberRoleChanged(
        channelId,
        targetUserId,
        dto.role,
      );
    }

    return updated;
  }

  async removeMember(channelId: string, actorId: string, targetUserId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel || channel.deletedAt) {
      throw new NotFoundException("Channel not found");
    }

    if (actorId !== targetUserId) {
      await this.assertChannelAdminOrWorkspaceAdmin(channelId, actorId);
    }

    await this.prisma.$transaction(async (tx) => {
      // Row lock guarantees concurrent removal requests cannot leave 0 admins
      if (typeof (tx as any).$executeRaw === "function") {
        await tx.$executeRaw`SELECT id FROM "Channel" WHERE id = ${channelId} FOR UPDATE`;
      }

      const membership = await tx.channelMembership.findUnique({
        where: {
          channelId_userId: {
            channelId,
            userId: targetUserId,
          },
        },
      });
      if (!membership) {
        throw new NotFoundException("Member not found in channel");
      }

      // Prevent removing the last admin if there are other members in the channel
      if (membership.role === ChannelRole.ADMIN) {
        const adminCount = await tx.channelMembership.count({
          where: { channelId, role: ChannelRole.ADMIN },
        });
        const totalMembers = await tx.channelMembership.count({
          where: { channelId },
        });
        if (adminCount <= 1 && totalMembers > 1) {
          throw new BadRequestException(
            "Cannot remove the last channel admin while other members remain.",
          );
        }
      }

      await tx.channelMembership.delete({
        where: {
          channelId_userId: {
            channelId,
            userId: targetUserId,
          },
        },
      });
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId: channel.workspaceId,
        actorId,
        action: "CHANNEL_MEMBER_REMOVE",
        targetId: targetUserId,
        targetType: "CHANNEL_MEMBERSHIP",
        metadata: { channelId },
      },
    });

    if (this.realtimeGateway) {
      this.realtimeGateway.broadcastMemberRemoved(channelId, targetUserId);
    }

    return { removed: true };
  }

  async listMembers(channelId: string, userId: string) {
    // User must be permitted to view this channel
    await this.getChannelById(channelId, userId);

    const members = await this.prisma.channelMembership.findMany({
      where: { channelId },
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            email: true,
            avatarUrl: true,
            statusText: true,
          },
        },
      },
      orderBy: { joinedAt: "asc" },
    });

    return members;
  }

  private async assertChannelAdminOrWorkspaceAdmin(
    channelId: string,
    userId: string,
  ) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel || channel.deletedAt) {
      throw new NotFoundException("Channel not found");
    }

    const channelMember = await this.prisma.channelMembership.findUnique({
      where: {
        channelId_userId: {
          channelId,
          userId,
        },
      },
    });

    if (channelMember && channelMember.role === ChannelRole.ADMIN) {
      return channel;
    }

    const workspaceMember = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: channel.workspaceId,
          userId,
        },
      },
    });

    if (
      workspaceMember &&
      (workspaceMember.role === WorkspaceRole.OWNER ||
        workspaceMember.role === WorkspaceRole.ADMIN)
    ) {
      return channel;
    }

    throw new ForbiddenException(
      "Channel administration requires channel ADMIN or workspace ADMIN/OWNER permissions",
    );
  }

  private async assertCanAddMembers(channelId: string, actorId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel || channel.deletedAt) {
      throw new NotFoundException("Channel not found");
    }

    // Only channel admins can add other members
    const channelMember = await this.prisma.channelMembership.findUnique({
      where: {
        channelId_userId: {
          channelId,
          userId: actorId,
        },
      },
    });

    if (channelMember && channelMember.role === ChannelRole.ADMIN) {
      return channel;
    }

    // Workspace admins or owners can also add members
    const workspaceMember = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: channel.workspaceId,
          userId: actorId,
        },
      },
    });

    if (
      workspaceMember &&
      (workspaceMember.role === WorkspaceRole.OWNER ||
        workspaceMember.role === WorkspaceRole.ADMIN)
    ) {
      return channel;
    }

    throw new ForbiddenException(
      "Only channel admins or workspace admins can add members to this channel",
    );
  }
}
