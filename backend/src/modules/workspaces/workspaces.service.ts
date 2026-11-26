import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { WorkspaceRole, ChannelType, ChannelRole } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import {
  CreateWorkspaceDto,
  UpdateWorkspaceDto,
  UpdateMemberRoleDto,
  TransferOwnershipDto,
} from "./dto/workspace.dto";

@Injectable()
export class WorkspacesService {
  constructor(private readonly prisma: PrismaService) {}

  async createWorkspace(userId: string, dto: CreateWorkspaceDto) {
    const slug = dto.slug.toLowerCase().trim();
    const existing = await this.prisma.workspace.findUnique({
      where: { slug },
    });
    if (existing) {
      throw new ConflictException(`Workspace slug "${slug}" is already taken`);
    }

    const workspace = await this.prisma.$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: {
          name: dto.name.trim(),
          slug,
          iconUrl: dto.iconUrl,
          ownerId: userId,
        },
      });

      // Create owner membership
      await tx.workspaceMembership.create({
        data: {
          workspaceId: ws.id,
          userId,
          role: WorkspaceRole.OWNER,
        },
      });

      // Create default #general public channel
      const generalChannel = await tx.channel.create({
        data: {
          workspaceId: ws.id,
          name: "general",
          topic: "Company-wide announcements and discussion",
          type: ChannelType.PUBLIC,
          creatorId: userId,
        },
      });

      // Join owner into general channel as channel admin
      await tx.channelMembership.create({
        data: {
          channelId: generalChannel.id,
          userId,
          role: ChannelRole.ADMIN,
        },
      });

      // Audit log
      await tx.auditLog.create({
        data: {
          workspaceId: ws.id,
          actorId: userId,
          action: "WORKSPACE_CREATE",
          targetId: ws.id,
          targetType: "WORKSPACE",
          metadata: { name: ws.name, slug: ws.slug },
        },
      });

      return ws;
    });

    return workspace;
  }

  async listUserWorkspaces(userId: string) {
    const memberships = await this.prisma.workspaceMembership.findMany({
      where: {
        userId,
        workspace: { isArchived: false },
      },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
            slug: true,
            iconUrl: true,
            ownerId: true,
            createdAt: true,
            _count: {
              select: {
                members: true,
                channels: true,
              },
            },
          },
        },
      },
      orderBy: { joinedAt: "desc" },
    });

    return memberships.map((m) => ({
      ...m.workspace,
      role: m.role,
      joinedAt: m.joinedAt,
      memberCount: m.workspace._count.members,
      channelCount: m.workspace._count.channels,
    }));
  }

  async getWorkspaceById(workspaceId: string, userId: string) {
    const membership = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId,
        },
      },
      include: {
        workspace: {
          include: {
            owner: {
              select: { id: true, displayName: true, email: true },
            },
            _count: {
              select: {
                members: true,
                channels: true,
              },
            },
          },
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException("You are not a member of this workspace");
    }

    return {
      id: membership.workspace.id,
      name: membership.workspace.name,
      slug: membership.workspace.slug,
      iconUrl: membership.workspace.iconUrl,
      owner: membership.workspace.owner,
      isArchived: membership.workspace.isArchived,
      createdAt: membership.workspace.createdAt,
      currentUserRole: membership.role,
      memberCount: membership.workspace._count.members,
      channelCount: membership.workspace._count.channels,
    };
  }

  async updateWorkspace(
    workspaceId: string,
    userId: string,
    dto: UpdateWorkspaceDto,
  ) {
    const workspace = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        ...(dto.name && { name: dto.name.trim() }),
        ...(dto.iconUrl !== undefined && { iconUrl: dto.iconUrl }),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId,
        actorId: userId,
        action: "WORKSPACE_UPDATE",
        targetId: workspaceId,
        targetType: "WORKSPACE",
        metadata: dto as any,
      },
    });

    return workspace;
  }

  async archiveWorkspace(workspaceId: string, userId: string) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
    });
    if (!workspace) {
      throw new NotFoundException("Workspace not found");
    }
    if (workspace.ownerId !== userId) {
      throw new ForbiddenException(
        "Only the workspace owner can archive the workspace",
      );
    }

    const updated = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { isArchived: true },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId,
        actorId: userId,
        action: "WORKSPACE_ARCHIVE",
        targetId: workspaceId,
        targetType: "WORKSPACE",
      },
    });

    return updated;
  }

  async transferOwnership(
    workspaceId: string,
    currentOwnerId: string,
    dto: TransferOwnershipDto,
  ) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
    });
    if (!workspace || workspace.ownerId !== currentOwnerId) {
      throw new ForbiddenException(
        "Only the current owner can transfer ownership",
      );
    }

    if (currentOwnerId === dto.newOwnerId) {
      throw new BadRequestException("You are already the owner");
    }

    const targetMembership = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: dto.newOwnerId,
        },
      },
    });

    if (!targetMembership) {
      throw new BadRequestException(
        "Target user must be an active member of the workspace",
      );
    }

    await this.prisma.$transaction(async (tx) => {
      // 1. Update workspace owner
      await tx.workspace.update({
        where: { id: workspaceId },
        data: { ownerId: dto.newOwnerId },
      });

      // 2. Demote old owner to ADMIN
      await tx.workspaceMembership.update({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId: currentOwnerId,
          },
        },
        data: { role: WorkspaceRole.ADMIN },
      });

      // 3. Promote new owner to OWNER
      await tx.workspaceMembership.update({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId: dto.newOwnerId,
          },
        },
        data: { role: WorkspaceRole.OWNER },
      });

      // 4. Audit Log
      await tx.auditLog.create({
        data: {
          workspaceId,
          actorId: currentOwnerId,
          action: "OWNERSHIP_TRANSFER",
          targetId: dto.newOwnerId,
          targetType: "USER",
        },
      });
    });

    return { message: "Ownership transferred successfully" };
  }

  async listMembers(workspaceId: string, cursor?: string, limit = 50) {
    const members = await this.prisma.workspaceMembership.findMany({
      where: { workspaceId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            avatarUrl: true,
            statusText: true,
            privacySetting: {
              select: {
                showOnlinePresence: true,
                showReadReceipts: true,
              },
            },
          },
        },
      },
      take: limit + 1,
      ...(cursor && {
        cursor: { id: cursor },
        skip: 1,
      }),
      orderBy: { joinedAt: "asc" },
    });

    let nextCursor: string | null = null;
    if (members.length > limit) {
      const nextItem = members.pop();
      nextCursor = nextItem ? nextItem.id : null;
    }

    return {
      members,
      nextCursor,
    };
  }

  async updateMemberRole(
    workspaceId: string,
    actorId: string,
    targetUserId: string,
    dto: UpdateMemberRoleDto,
  ) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
    });
    if (!workspace) {
      throw new NotFoundException("Workspace not found");
    }

    // Protection rule: Cannot demote the workspace owner
    if (
      workspace.ownerId === targetUserId &&
      dto.role !== WorkspaceRole.OWNER
    ) {
      throw new ForbiddenException(
        "Cannot demote the workspace owner. Transfer ownership first.",
      );
    }

    // Non-owners cannot promote someone to OWNER
    if (dto.role === WorkspaceRole.OWNER && workspace.ownerId !== actorId) {
      throw new ForbiddenException(
        "Only the workspace owner can promote another user to OWNER via ownership transfer",
      );
    }

    const updated = await this.prisma.workspaceMembership.update({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: targetUserId,
        },
      },
      data: { role: dto.role },
      include: {
        user: {
          select: { id: true, displayName: true, email: true },
        },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId,
        actorId,
        action: "MEMBER_ROLE_CHANGE",
        targetId: targetUserId,
        targetType: "USER",
        metadata: { newRole: dto.role },
      },
    });

    return updated;
  }

  async removeMember(
    workspaceId: string,
    actorId: string,
    targetUserId: string,
  ) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
    });
    if (!workspace) {
      throw new NotFoundException("Workspace not found");
    }

    // Protection rule: Cannot remove the owner
    if (workspace.ownerId === targetUserId) {
      throw new ForbiddenException(
        "Cannot remove the workspace owner. Transfer ownership before leaving.",
      );
    }

    // If removing someone else, actor must be ADMIN or OWNER
    if (actorId !== targetUserId) {
      const actorMembership = await this.prisma.workspaceMembership.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId: actorId,
          },
        },
      });
      if (
        !actorMembership ||
        (actorMembership.role !== WorkspaceRole.ADMIN &&
          actorMembership.role !== WorkspaceRole.OWNER)
      ) {
        throw new ForbiddenException(
          "Only admins and owners can remove members from the workspace",
        );
      }
    }

    await this.prisma.workspaceMembership.delete({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: targetUserId,
        },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId,
        actorId,
        action: actorId === targetUserId ? "MEMBER_LEFT" : "MEMBER_REMOVED",
        targetId: targetUserId,
        targetType: "USER",
      },
    });

    return { removed: true };
  }
}
