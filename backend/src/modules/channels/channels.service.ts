import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { ChannelType, ChannelRole, WorkspaceRole } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import {
  CreateChannelDto,
  UpdateChannelDto,
  AddChannelMemberDto,
} from "./dto/channel.dto";

@Injectable()
export class ChannelsService {
  constructor(private readonly prisma: PrismaService) {}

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

    const existing = await this.prisma.channel.findUnique({
      where: {
        workspaceId_name: {
          workspaceId,
          name,
        },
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
          topic: dto.topic,
          type: dto.type || ChannelType.PUBLIC,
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

      return newChannel;
    });

    return channel;
  }

  async listChannels(workspaceId: string, userId: string) {
    // Return all public channels in workspace + private channels where current user is a member
    const channels = await this.prisma.channel.findMany({
      where: {
        workspaceId,
        isArchived: false,
        OR: [
          { type: ChannelType.PUBLIC },
          {
            type: ChannelType.PRIVATE,
            members: {
              some: { userId },
            },
          },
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

    return channels.map((c) => ({
      id: c.id,
      name: c.name,
      topic: c.topic,
      type: c.type,
      creatorId: c.creatorId,
      createdAt: c.createdAt,
      memberCount: c._count.members,
      isMember: c.members.length > 0,
      userRole: c.members[0]?.role || null,
    }));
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

    if (!channel) {
      throw new NotFoundException("Channel not found");
    }

    // Strict privacy boundary: Private channel is invisible to non-members
    if (channel.type === ChannelType.PRIVATE && channel.members.length === 0) {
      throw new NotFoundException("Channel not found");
    }

    return {
      id: channel.id,
      workspaceId: channel.workspaceId,
      name: channel.name,
      topic: channel.topic,
      type: channel.type,
      creatorId: channel.creatorId,
      isArchived: channel.isArchived,
      createdAt: channel.createdAt,
      memberCount: channel._count.members,
      isMember: channel.members.length > 0,
      userRole: channel.members[0]?.role || null,
    };
  }

  async updateChannel(
    channelId: string,
    userId: string,
    dto: UpdateChannelDto,
  ) {
    await this.assertChannelAdminOrWorkspaceAdmin(channelId, userId);

    const updated = await this.prisma.channel.update({
      where: { id: channelId },
      data: {
        ...(dto.name && { name: dto.name.toLowerCase().trim() }),
        ...(dto.topic !== undefined && { topic: dto.topic }),
        ...(dto.isArchived !== undefined && { isArchived: dto.isArchived }),
      },
    });

    return updated;
  }

  async joinChannel(channelId: string, userId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel) {
      throw new NotFoundException("Channel not found");
    }

    if (channel.type === ChannelType.PRIVATE) {
      throw new ForbiddenException(
        "Cannot join a private channel directly. You must be invited by an admin.",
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
    });

    return { joined: true, role: membership.role };
  }

  async leaveChannel(channelId: string, userId: string) {
    const membership = await this.prisma.channelMembership.findUnique({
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

    await this.prisma.channelMembership.delete({
      where: {
        channelId_userId: {
          channelId,
          userId,
        },
      },
    });

    return { left: true };
  }

  async addMember(
    channelId: string,
    actorId: string,
    dto: AddChannelMemberDto,
  ) {
    await this.assertChannelAdminOrWorkspaceAdmin(channelId, actorId);

    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel) {
      throw new NotFoundException("Channel not found");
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

    return membership;
  }

  async removeMember(channelId: string, actorId: string, targetUserId: string) {
    if (actorId !== targetUserId) {
      await this.assertChannelAdminOrWorkspaceAdmin(channelId, actorId);
    }

    await this.prisma.channelMembership.delete({
      where: {
        channelId_userId: {
          channelId,
          userId: targetUserId,
        },
      },
    });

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
    if (!channel) {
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
      return;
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
      return;
    }

    throw new ForbiddenException(
      "Channel administration requires channel ADMIN or workspace ADMIN/OWNER permissions",
    );
  }
}
