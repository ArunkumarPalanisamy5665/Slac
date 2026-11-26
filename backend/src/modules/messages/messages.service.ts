import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from "@nestjs/common";
import {
  MessageType,
  WorkspaceRole,
  ChannelRole,
  ChannelType,
} from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { NotificationsService } from "../notifications/notifications.service";
import {
  SendMessageDto,
  EditMessageDto,
  AddReactionDto,
  MarkReadDto,
} from "./dto/message.dto";

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtimeGateway?: RealtimeGateway,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async sendChannelMessage(
    channelId: string,
    authorId: string,
    dto: SendMessageDto,
  ) {
    // 0. Channel validity, lock, and archive checks
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel || channel.deletedAt) {
      throw new NotFoundException("Channel not found");
    }
    if (channel.isArchived) {
      throw new ForbiddenException(
        "Cannot send messages to an archived channel",
      );
    }
    if (channel.isLocked) {
      throw new ForbiddenException(
        "Channel is locked. Message posting is temporarily disabled",
      );
    }

    // 1. Author must be a member of the channel
    const membership = await this.prisma.channelMembership.findUnique({
      where: {
        channelId_userId: {
          channelId,
          userId: authorId,
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException(
        "You must be a member of this channel to post messages",
      );
    }

    // 2. Idempotency check with clientMessageId
    if (dto.clientMessageId) {
      const existing = await this.prisma.message.findFirst({
        where: {
          channelId,
          clientMessageId: dto.clientMessageId,
        },
        include: {
          author: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
          reactions: true,
          locationShare: true,
        },
      });
      if (existing) {
        return existing;
      }
    }

    // 3. Thread reply check
    if (dto.replyToId) {
      const parent = await this.prisma.message.findUnique({
        where: { id: dto.replyToId },
      });
      if (!parent || parent.channelId !== channelId) {
        throw new BadRequestException(
          "Parent thread message not found in this channel",
        );
      }
    }

    // 4. Persist message
    const message = await this.prisma.message.create({
      data: {
        channelId,
        authorId,
        content: dto.content.trim(),
        clientMessageId: dto.clientMessageId,
        replyToId: dto.replyToId,
        type: dto.type || MessageType.TEXT,
      },
      include: {
        author: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
        reactions: true,
        locationShare: true,
        attachments: true,
      },
    });

    if (dto.attachmentIds && dto.attachmentIds.length > 0) {
      await this.prisma.attachment.updateMany({
        where: { id: { in: dto.attachmentIds }, uploaderId: authorId },
        data: { messageId: message.id },
      });
      // Refresh message attachments
      const attached = await this.prisma.attachment.findMany({
        where: { messageId: message.id },
      });
      (message as any).attachments = attached;
    }

    if (this.realtimeGateway?.server) {
      this.realtimeGateway.server
        .to(`channel:${channelId}`)
        .emit("message:new", message);
    }

    if (this.notificationsService) {
      this.prisma.channel
        .findUnique({
          where: { id: channelId },
          select: { name: true, workspaceId: true },
        })
        .then((channel) => {
          if (channel) {
            this.notificationsService?.dispatchMentionNotifications(
              channelId,
              channel.workspaceId,
              message.author,
              channel.name,
              message.content,
            );
          }
        })
        .catch(() => {});
    }

    return message;
  }

  async sendConversationMessage(
    conversationId: string,
    authorId: string,
    dto: SendMessageDto,
  ) {
    // 1. Author must be a participant in the conversation
    const participant = await this.prisma.conversationMembership.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: authorId,
        },
      },
    });

    if (!participant) {
      throw new ForbiddenException(
        "You are not a participant in this conversation",
      );
    }

    // 2. Idempotency check
    if (dto.clientMessageId) {
      const existing = await this.prisma.message.findFirst({
        where: {
          conversationId,
          clientMessageId: dto.clientMessageId,
        },
        include: {
          author: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
          reactions: true,
          locationShare: true,
        },
      });
      if (existing) {
        return existing;
      }
    }

    // 3. Persist message & update conversation timestamp
    const [message] = await this.prisma.$transaction([
      this.prisma.message.create({
        data: {
          conversationId,
          authorId,
          content: dto.content.trim(),
          clientMessageId: dto.clientMessageId,
          replyToId: dto.replyToId,
          type: dto.type || MessageType.TEXT,
        },
        include: {
          author: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
          reactions: true,
          locationShare: true,
          attachments: true,
        },
      }),
      this.prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);

    if (dto.attachmentIds && dto.attachmentIds.length > 0) {
      await this.prisma.attachment.updateMany({
        where: { id: { in: dto.attachmentIds }, uploaderId: authorId },
        data: { messageId: message.id },
      });
      const attached = await this.prisma.attachment.findMany({
        where: { messageId: message.id },
      });
      (message as any).attachments = attached;
    }

    // Touch conversation updatedAt so it floats to the top of side menu in real time
    await this.prisma.conversation
      .update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      })
      .catch(() => {});

    if (this.realtimeGateway?.server) {
      this.realtimeGateway.server
        .to(`conversation:${conversationId}`)
        .emit("message:new", message);

      // Broadcast to all conversation members' user rooms so side menu updates dynamically
      this.prisma.conversationMembership
        .findMany({
          where: { conversationId },
          select: { userId: true },
        })
        .then((memberships) => {
          memberships.forEach((m) => {
            this.realtimeGateway?.server
              ?.to(`user:${m.userId}`)
              .emit("message:new", message);
          });
        })
        .catch(() => {});
    }

    if (this.notificationsService) {
      this.notificationsService
        .dispatchConversationMessageNotification(
          conversationId,
          message.author,
          message.content,
        )
        .catch(() => {});
    }

    return message;
  }

  async getChannelMessages(
    channelId: string,
    userId: string,
    cursor?: string,
    limit = 50,
  ) {
    // 0. Verify channel existence and soft-delete state
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      select: { workspaceId: true, type: true, deletedAt: true },
    });
    if (!channel || channel.deletedAt) {
      throw new NotFoundException("Channel not found");
    }

    // 1. Verify membership or public channel access in same workspace
    const membership = await this.prisma.channelMembership.findUnique({
      where: {
        channelId_userId: {
          channelId,
          userId,
        },
      },
    });
    if (!membership) {
      if (channel.type === ChannelType.PUBLIC) {
        const wsMember = await this.prisma.workspaceMembership.findUnique({
          where: {
            workspaceId_userId: {
              workspaceId: channel.workspaceId,
              userId,
            },
          },
        });
        if (!wsMember) {
          throw new ForbiddenException(
            "You must be a member of this workspace to read messages",
          );
        }
      } else {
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

        const hasHistory = await this.prisma.message.findFirst({
          where: { channelId, authorId: userId },
        }).catch(() => null);

        if (!removedChannelIds.includes(channelId) && !hasHistory) {
          throw new ForbiddenException(
            "You must be a member of this channel to read messages",
          );
        }
      }
    }

    const messages = await this.prisma.message.findMany({
      where: {
        channelId,
        deletedAt: null,
      },
      include: {
        author: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
        reactions: {
          select: { id: true, emoji: true, userId: true },
        },
        locationShare: true,
        attachments: true,
        _count: {
          select: { replies: true },
        },
      },
      take: limit + 1,
      ...(cursor && {
        cursor: { id: cursor },
        skip: 1,
      }),
      orderBy: { createdAt: "desc" },
    });

    let nextCursor: string | null = null;
    if (messages.length > limit) {
      const nextItem = messages.pop();
      nextCursor = nextItem ? nextItem.id : null;
    }

    const readReceipts = await this.prisma.readReceipt.findMany({
      where: { channelId },
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
            privacySetting: {
              select: { showReadReceipts: true },
            },
          },
        },
      },
    });

    return {
      messages: messages.reverse(), // Client friendly ascending order
      readReceipts: readReceipts
        .filter((r) => r.user.privacySetting?.showReadReceipts !== false)
        .map((r) => ({
          userId: r.userId,
          lastReadMessageId: r.lastReadMessageId,
          lastReadAt: r.lastReadAt.toISOString(),
          user: {
            id: r.user.id,
            displayName: r.user.displayName,
            avatarUrl: r.user.avatarUrl,
          },
        })),
      nextCursor,
    };
  }

  async getConversationMessages(
    conversationId: string,
    userId: string,
    cursor?: string,
    limit = 50,
  ) {
    const participant = await this.prisma.conversationMembership.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId,
        },
      },
    });
    if (!participant) {
      throw new ForbiddenException("Not a participant in this conversation");
    }

    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        deletedAt: null,
      },
      include: {
        author: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
        reactions: {
          select: { id: true, emoji: true, userId: true },
        },
        locationShare: true,
        attachments: true,
        _count: {
          select: { replies: true },
        },
      },
      take: limit + 1,
      ...(cursor && {
        cursor: { id: cursor },
        skip: 1,
      }),
      orderBy: { createdAt: "desc" },
    });

    let nextCursor: string | null = null;
    if (messages.length > limit) {
      const nextItem = messages.pop();
      nextCursor = nextItem ? nextItem.id : null;
    }

    const readReceipts = await this.prisma.readReceipt.findMany({
      where: { conversationId },
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
            privacySetting: {
              select: { showReadReceipts: true },
            },
          },
        },
      },
    });

    return {
      messages: messages.reverse(),
      readReceipts: readReceipts
        .filter((r) => r.user.privacySetting?.showReadReceipts !== false)
        .map((r) => ({
          userId: r.userId,
          lastReadMessageId: r.lastReadMessageId,
          lastReadAt: r.lastReadAt.toISOString(),
          user: {
            id: r.user.id,
            displayName: r.user.displayName,
            avatarUrl: r.user.avatarUrl,
          },
        })),
      nextCursor,
    };
  }

  async editMessage(messageId: string, userId: string, dto: EditMessageDto) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });

    if (!message || message.deletedAt) {
      throw new NotFoundException("Message not found");
    }

    if (message.authorId !== userId) {
      throw new ForbiddenException("Only the author can edit this message");
    }

    if (message.channelId) {
      const channel = await this.prisma.channel.findUnique({
        where: { id: message.channelId },
      });
      if (channel) {
        if (channel.deletedAt) throw new NotFoundException("Channel not found");
        if (channel.isArchived)
          throw new ForbiddenException(
            "Cannot edit messages in an archived channel",
          );
        if (channel.isLocked)
          throw new ForbiddenException(
            "Cannot edit messages in a locked channel",
          );
      }
    }

    const updated = await this.prisma.message.update({
      where: { id: messageId },
      data: {
        content: dto.content.trim(),
        isEdited: true,
        editedAt: new Date(),
      },
      include: {
        author: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
        reactions: true,
      },
    });

    if (this.realtimeGateway?.server) {
      const room = updated.channelId
        ? `channel:${updated.channelId}`
        : `conversation:${updated.conversationId}`;
      this.realtimeGateway.server.to(room).emit("message:updated", {
        id: updated.id,
        content: updated.content,
        editedAt: updated.editedAt?.toISOString(),
      });
    }

    return updated;
  }

  async deleteMessage(messageId: string, userId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        channel: true,
        conversation: true,
      },
    });

    if (!message || message.deletedAt) {
      throw new NotFoundException("Message not found");
    }

    let canDelete = message.authorId === userId;

    if (!canDelete && message.channelId) {
      // Check channel admin or workspace admin
      const channelMember = await this.prisma.channelMembership.findUnique({
        where: {
          channelId_userId: {
            channelId: message.channelId,
            userId,
          },
        },
      });
      if (channelMember && channelMember.role === ChannelRole.ADMIN) {
        canDelete = true;
      }
    }

    if (!canDelete) {
      throw new ForbiddenException("Not authorized to delete this message");
    }

    // Soft delete
    await this.prisma.message.update({
      where: { id: messageId },
      data: {
        deletedAt: new Date(),
        content: "[This message was deleted]",
      },
    });

    if (this.realtimeGateway?.server) {
      const room = message.channelId
        ? `channel:${message.channelId}`
        : `conversation:${message.conversationId}`;
      const payload = {
        id: messageId,
        channelId: message.channelId,
        conversationId: message.conversationId,
        deletedAt: new Date().toISOString(),
      };
      this.realtimeGateway.server.to(room).emit("message:deleted", payload);

      if (message.conversationId) {
        this.prisma.conversationMembership
          .findMany({
            where: { conversationId: message.conversationId },
            select: { userId: true },
          })
          .then((memberships) => {
            memberships.forEach((m) => {
              this.realtimeGateway?.server
                ?.to(`user:${m.userId}`)
                .emit("message:deleted", payload);
            });
          })
          .catch(() => {});
      }
    }

    return { deleted: true };
  }

  async addReaction(messageId: string, userId: string, dto: AddReactionDto) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });
    if (!message || message.deletedAt) {
      throw new NotFoundException("Message not found");
    }

    if (message.channelId) {
      const channel = await this.prisma.channel.findUnique({
        where: { id: message.channelId },
      });
      if (channel) {
        if (channel.deletedAt) throw new NotFoundException("Channel not found");
        if (channel.isArchived)
          throw new ForbiddenException(
            "Cannot add reactions in an archived channel",
          );
        if (channel.isLocked)
          throw new ForbiddenException(
            "Cannot add reactions in a locked channel",
          );
      }
    }

    const reaction = await this.prisma.messageReaction.upsert({
      where: {
        messageId_userId_emoji: {
          messageId,
          userId,
          emoji: dto.emoji,
        },
      },
      create: {
        messageId,
        userId,
        emoji: dto.emoji,
      },
      update: {},
    });

    if (this.realtimeGateway?.server) {
      const room = message.channelId
        ? `channel:${message.channelId}`
        : `conversation:${message.conversationId}`;
      this.realtimeGateway.server.to(room).emit("message:reaction", {
        messageId,
        userId,
        emoji: dto.emoji,
        action: "ADDED",
      });
    }

    return reaction;
  }

  async removeReaction(messageId: string, userId: string, emoji: string) {
    await this.prisma.messageReaction.deleteMany({
      where: {
        messageId,
        userId,
        emoji,
      },
    });

    if (this.realtimeGateway?.server) {
      const msg = await this.prisma.message.findUnique({
        where: { id: messageId },
        select: { channelId: true, conversationId: true },
      });
      if (msg) {
        const room = msg.channelId
          ? `channel:${msg.channelId}`
          : `conversation:${msg.conversationId}`;
        this.realtimeGateway.server.to(room).emit("message:reaction", {
          messageId,
          userId,
          emoji,
          action: "REMOVED",
        });
      }
    }

    return { removed: true };
  }

  async markChannelRead(channelId: string, userId: string, dto: MarkReadDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        displayName: true,
        avatarUrl: true,
        privacySetting: {
          select: { showReadReceipts: true },
        },
      },
    });

    const now = new Date();
    const receipt = await this.prisma.readReceipt.upsert({
      where: {
        userId_channelId: {
          userId,
          channelId,
        },
      },
      create: {
        userId,
        channelId,
        lastReadMessageId: dto.messageId,
        lastReadAt: now,
      },
      update: {
        lastReadMessageId: dto.messageId,
        lastReadAt: now,
      },
    });

    const sendsReceipts = user?.privacySetting?.showReadReceipts ?? true;
    if (sendsReceipts && this.realtimeGateway?.server) {
      this.realtimeGateway.server
        .to(`channel:${channelId}`)
        .emit("channel:read", {
          channelId,
          userId,
          lastReadMessageId: dto.messageId,
          lastReadAt: now.toISOString(),
          user: {
            id: user!.id,
            displayName: user!.displayName,
            avatarUrl: user!.avatarUrl,
          },
        });
    }

    return { marked: true, receipt };
  }

  async markConversationRead(
    conversationId: string,
    userId: string,
    dto: MarkReadDto,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        displayName: true,
        avatarUrl: true,
        privacySetting: {
          select: { showReadReceipts: true },
        },
      },
    });

    const now = new Date();
    const receipt = await this.prisma.readReceipt.upsert({
      where: {
        userId_conversationId: {
          userId,
          conversationId,
        },
      },
      create: {
        userId,
        conversationId,
        lastReadMessageId: dto.messageId,
        lastReadAt: now,
      },
      update: {
        lastReadMessageId: dto.messageId,
        lastReadAt: now,
      },
    });

    const sendsReceipts = user?.privacySetting?.showReadReceipts ?? true;
    if (sendsReceipts && this.realtimeGateway?.server) {
      this.realtimeGateway.server
        .to(`conversation:${conversationId}`)
        .emit("conversation:read", {
          conversationId,
          userId,
          lastReadMessageId: dto.messageId,
          lastReadAt: now.toISOString(),
          user: {
            id: user!.id,
            displayName: user!.displayName,
            avatarUrl: user!.avatarUrl,
          },
        });
    }

    return { marked: true, receipt };
  }
}
