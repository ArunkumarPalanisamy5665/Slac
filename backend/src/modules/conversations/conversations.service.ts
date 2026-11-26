import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { ConversationType, GroupRole } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import {
  CreateDirectConversationDto,
  CreateGroupConversationDto,
  UpdateGroupConversationDto,
  AddGroupMembersDto,
  UpdateGroupMemberRoleDto,
} from "./dto/conversation.dto";

@Injectable()
export class ConversationsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOrCreateDirectConversation(
    workspaceId: string,
    userId: string,
    dto: CreateDirectConversationDto,
  ) {
    if (userId === dto.recipientId) {
      throw new BadRequestException(
        "Cannot start a direct conversation with yourself",
      );
    }

    // Both users must belong to the workspace
    const [userMembership, recipientMembership] = await Promise.all([
      this.prisma.workspaceMembership.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId,
          },
        },
      }),
      this.prisma.workspaceMembership.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId,
            userId: dto.recipientId,
          },
        },
      }),
    ]);

    if (!userMembership || !recipientMembership) {
      throw new BadRequestException(
        "Both users must be active members of the workspace",
      );
    }

    // Find existing direct conversation between these two users
    const existing = await this.prisma.conversation.findFirst({
      where: {
        workspaceId,
        type: ConversationType.DIRECT,
        AND: [
          { participants: { some: { userId } } },
          { participants: { some: { userId: dto.recipientId } } },
        ],
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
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
        },
      },
    });

    if (existing) {
      return existing;
    }

    // Create new direct conversation
    const conversation = await this.prisma.conversation.create({
      data: {
        workspaceId,
        type: ConversationType.DIRECT,
        creatorId: userId,
        participants: {
          create: [
            { userId, role: GroupRole.MEMBER },
            { userId: dto.recipientId, role: GroupRole.MEMBER },
          ],
        },
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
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
        },
      },
    });

    return conversation;
  }

  async createGroupConversation(
    workspaceId: string,
    creatorId: string,
    dto: CreateGroupConversationDto,
  ) {
    // Unique list of members including creator
    const memberIdSet = new Set(dto.memberIds);
    memberIdSet.add(creatorId);
    const memberIds = Array.from(memberIdSet);

    // Verify all members belong to the workspace
    const memberships = await this.prisma.workspaceMembership.findMany({
      where: {
        workspaceId,
        userId: { in: memberIds },
      },
    });

    if (memberships.length !== memberIds.length) {
      throw new BadRequestException(
        "All participants must be members of the workspace",
      );
    }

    const conversation = await this.prisma.conversation.create({
      data: {
        workspaceId,
        type: ConversationType.GROUP,
        name: dto.name.trim(),
        creatorId,
        participants: {
          create: memberIds.map((uid) => ({
            userId: uid,
            role: uid === creatorId ? GroupRole.ADMIN : GroupRole.MEMBER,
          })),
        },
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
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
        },
      },
    });

    return conversation;
  }

  async listUserConversations(workspaceId: string, userId: string) {
    const conversations = await this.prisma.conversation.findMany({
      where: {
        workspaceId,
        participants: {
          some: { userId },
        },
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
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
        },
        messages: {
          where: { deletedAt: null },
          take: 1,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            content: true,
            type: true,
            createdAt: true,
            author: {
              select: { id: true, displayName: true },
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return conversations.map((conv) => ({
      id: conv.id,
      type: conv.type,
      name: conv.name,
      creatorId: conv.creatorId,
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
      participants: conv.participants.map((p) => ({
        ...p.user,
        userId: p.userId,
        user: p.user,
        role: p.role,
        joinedAt: p.joinedAt,
      })),
      lastMessage: conv.messages[0] || null,
    }));
  }

  async getConversationById(conversationId: string, userId: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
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
        },
      },
    });

    if (!conversation) {
      throw new NotFoundException("Conversation not found");
    }

    const isParticipant = conversation.participants.some(
      (p) => p.userId === userId,
    );
    if (!isParticipant) {
      throw new ForbiddenException(
        "You are not a participant in this conversation",
      );
    }

    return {
      id: conversation.id,
      workspaceId: conversation.workspaceId,
      type: conversation.type,
      name: conversation.name,
      creatorId: conversation.creatorId,
      createdAt: conversation.createdAt,
      participants: conversation.participants.map((p) => ({
        ...p.user,
        userId: p.userId,
        user: p.user,
        role: p.role,
        joinedAt: p.joinedAt,
      })),
    };
  }

  async updateGroupConversation(
    conversationId: string,
    actorId: string,
    dto: UpdateGroupConversationDto,
  ) {
    await this.assertGroupAdmin(conversationId, actorId);

    const updated = await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { name: dto.name.trim() },
    });

    return updated;
  }

  async addGroupMembers(
    conversationId: string,
    actorId: string,
    dto: AddGroupMembersDto,
  ) {
    await this.assertGroupAdmin(conversationId, actorId);

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });
    if (!conversation || conversation.type !== ConversationType.GROUP) {
      throw new BadRequestException(
        "Can only add members to a group conversation",
      );
    }

    // Verify workspace membership
    const memberships = await this.prisma.workspaceMembership.findMany({
      where: {
        workspaceId: conversation.workspaceId,
        userId: { in: dto.memberIds },
      },
    });
    if (memberships.length !== dto.memberIds.length) {
      throw new BadRequestException(
        "All added users must be members of the workspace",
      );
    }

    await this.prisma.$transaction(
      dto.memberIds.map((userId) =>
        this.prisma.conversationMembership.upsert({
          where: {
            conversationId_userId: {
              conversationId,
              userId,
            },
          },
          create: {
            conversationId,
            userId,
            role: GroupRole.MEMBER,
          },
          update: {},
        }),
      ),
    );

    return { added: true };
  }

  async removeGroupMember(
    conversationId: string,
    actorId: string,
    targetUserId: string,
  ) {
    if (actorId !== targetUserId) {
      await this.assertGroupAdmin(conversationId, actorId);
    }

    await this.prisma.conversationMembership.delete({
      where: {
        conversationId_userId: {
          conversationId,
          userId: targetUserId,
        },
      },
    });

    return { removed: true };
  }

  async updateGroupMemberRole(
    conversationId: string,
    actorId: string,
    targetUserId: string,
    dto: UpdateGroupMemberRoleDto,
  ) {
    await this.assertGroupAdmin(conversationId, actorId);

    const updated = await this.prisma.conversationMembership.update({
      where: {
        conversationId_userId: {
          conversationId,
          userId: targetUserId,
        },
      },
      data: { role: dto.role },
    });

    return updated;
  }

  private async assertGroupAdmin(conversationId: string, userId: string) {
    const membership = await this.prisma.conversationMembership.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId,
        },
      },
    });

    if (!membership || membership.role !== GroupRole.ADMIN) {
      throw new ForbiddenException(
        "Action requires group conversation administrator role",
      );
    }
  }
}
