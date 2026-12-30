import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from "@nestjs/websockets";
import { Logger } from "@nestjs/common";
import { Server, Socket } from "socket.io";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import {
  ChannelType,
  MessageType,
  ChannelRole,
  WorkspaceRole,
  CallStatus,
} from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";

interface AuthenticatedSocket extends Socket {
  data: {
    user?: {
      id: string;
      email: string;
      displayName: string;
      avatarUrl?: string | null;
      privacySetting?: {
        showOnlinePresence?: boolean;
        showReadReceipts?: boolean;
      } | null;
    };
  };
}

@WebSocketGateway({
  cors: {
    origin: "*",
    credentials: true,
  },
})
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);
  private statusExpiryTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  private async authenticateSocket(client: AuthenticatedSocket) {
    if (client.data?.user) {
      return client.data.user;
    }

    const rawToken =
      client.handshake?.auth?.token ||
      client.handshake?.headers?.authorization?.replace("Bearer ", "");

    if (!rawToken) {
      return null;
    }

    try {
      const secret = this.configService.get<string>(
        "JWT_ACCESS_SECRET",
        "dev-super-secret-jwt-access-key-minimum-32-chars-long",
      );
      const payload = this.jwtService.verify(rawToken, { secret });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          email: true,
          displayName: true,
          avatarUrl: true,
          isDeactivated: true,
          privacySetting: {
            select: {
              showOnlinePresence: true,
              showReadReceipts: true,
            },
          },
        },
      });

      if (user && !user.isDeactivated) {
        if (!client.data) {
          client.data = {};
        }
        client.data.user = user;
        return user;
      }
    } catch {
      return null;
    }

    return null;
  }

  async handleConnection(client: AuthenticatedSocket) {
    const user = await this.authenticateSocket(client);
    if (!user) {
      client.disconnect();
      return;
    }

    // Join personal notification room
    await client.join(`user:${user.id}`);

    // Auto-join workspaces user belongs to
    const memberships = await this.prisma.workspaceMembership.findMany({
      where: { userId: user.id },
      select: { workspaceId: true },
    });

    const showPresence = user.privacySetting?.showOnlinePresence ?? true;

    for (const m of memberships) {
      await client.join(`workspace:${m.workspaceId}`);
      if (showPresence) {
        this.server.to(`workspace:${m.workspaceId}`).emit("presence:changed", {
          userId: user.id,
          status: "ONLINE",
          showOnlinePresence: true,
          lastSeenAt: new Date().toISOString(),
        });
      }

      // Synchronize current online users in this workspace to the connecting client (excluding users who hide presence)
      const roomSockets = await this.server
        .in(`workspace:${m.workspaceId}`)
        .fetchSockets();
      const onlineUserIds = Array.from(
        new Set(
          roomSockets
            .filter((s: any) => s.data?.user?.privacySetting?.showOnlinePresence !== false)
            .map((s: any) => s.data?.user?.id)
            .filter((id: string) => Boolean(id)),
        ),
      );

      client.emit("workspace:presence:sync", {
        workspaceId: m.workspaceId,
        onlineUserIds,
      });
    }

    this.logger.log(`Socket connected: ${user.displayName} (${client.id})`);
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    const user = client.data?.user;
    if (user) {
      // Check if user has other active device sockets in user room
      const activeSockets = await this.server
        .in(`user:${user.id}`)
        .fetchSockets();

      // Only broadcast OFFLINE if zero active device connections remain
      if (activeSockets.length === 0) {
        // Auto-end any active or ringing 1-on-1 calls for this disconnected user
        try {
          const activeCalls = await this.prisma.call.findMany({
            where: {
              OR: [{ callerId: user.id }, { receiverId: user.id }],
              status: { in: [CallStatus.RINGING, CallStatus.ACCEPTED] },
            },
          });

          for (const call of activeCalls) {
            const endedAt = new Date();
            let duration = 0;
            if (call.answeredAt) {
              duration = Math.max(0, Math.floor((endedAt.getTime() - new Date(call.answeredAt).getTime()) / 1000));
            }

            await this.prisma.call.update({
              where: { id: call.id },
              data: {
                status: CallStatus.ENDED,
                endedAt,
                duration,
                endReason: "user_disconnected",
              },
            });

            const otherUserId = call.callerId === user.id ? call.receiverId : call.callerId;
            this.server.to(`user:${otherUserId}`).emit("call:ended", {
              callId: call.id,
              fromUserId: user.id,
              reason: "User disconnected",
            });
          }
        } catch (callErr) {
          this.logger.warn(`Failed to auto-end call on disconnect: ${(callErr as any)?.message}`);
        }

        const memberships = await this.prisma.workspaceMembership.findMany({
          where: { userId: user.id },
          select: { workspaceId: true },
        });

        for (const m of memberships) {
          this.server
            .to(`workspace:${m.workspaceId}`)
            .emit("presence:changed", {
              userId: user.id,
              status: "OFFLINE",
              lastSeenAt: new Date().toISOString(),
            });
        }
      }

      this.logger.log(
        `Socket disconnected: ${user.displayName} (${client.id}) [Active devices: ${activeSockets.length}]`,
      );
    }
  }

  @SubscribeMessage("channel:join")
  async handleJoinChannel(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { channelId: string },
  ) {
    const user = await this.authenticateSocket(client);
    if (!user || !data?.channelId) {
      return { success: false, error: "Unauthorized or invalid channelId" };
    }

    const channel = await this.prisma.channel.findUnique({
      where: { id: data.channelId },
      include: {
        members: { where: { userId: user.id } },
      },
    });

    if (!channel || channel.deletedAt) {
      return { success: false, error: "Channel not found" };
    }

    // 1. Verify user belongs to the workspace of this channel
    const workspaceMember = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: channel.workspaceId,
          userId: user.id,
        },
      },
    });

    if (!workspaceMember) {
      return {
        success: false,
        error: "Not a member of this workspace",
      };
    }

    // 2. Guest restriction: guests can only join channels they are members of
    if (
      workspaceMember.role === WorkspaceRole.GUEST &&
      channel.members.length === 0
    ) {
      return {
        success: false,
        error: "Guest accounts can only join channels they are assigned to",
      };
    }

    // 3. Private channel restriction: non-members cannot join
    if (channel.type === ChannelType.PRIVATE && channel.members.length === 0) {
      return {
        success: false,
        error: "Not authorized to join private channel",
      };
    }

    await client.join(`channel:${data.channelId}`);
    return { success: true, channelId: data.channelId };
  }

  @SubscribeMessage("channel:leave")
  async handleLeaveChannel(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { channelId: string },
  ) {
    if (data?.channelId) {
      await client.leave(`channel:${data.channelId}`);
    }
    return { success: true };
  }

  @SubscribeMessage("conversation:join")
  async handleJoinConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { conversationId: string },
  ) {
    const user = await this.authenticateSocket(client);
    if (!user || !data?.conversationId) {
      return {
        success: false,
        error: "Unauthorized or invalid conversationId",
      };
    }

    const participant = await this.prisma.conversationMembership.findUnique({
      where: {
        conversationId_userId: {
          conversationId: data.conversationId,
          userId: user.id,
        },
      },
    });

    if (!participant) {
      return {
        success: false,
        error: "Not authorized to join this conversation",
      };
    }

    await client.join(`conversation:${data.conversationId}`);
    return { success: true, conversationId: data.conversationId };
  }

  @SubscribeMessage("conversation:leave")
  async handleLeaveConversation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { conversationId: string },
  ) {
    if (data?.conversationId) {
      await client.leave(`conversation:${data.conversationId}`);
    }
    return { success: true };
  }

  @SubscribeMessage("message:send")
  async handleSendMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      channelId?: string;
      conversationId?: string;
      content: string;
      clientMessageId?: string;
      type?: MessageType;
      attachmentIds?: string[];
    },
  ) {
    const user = await this.authenticateSocket(client);
    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    if (!data.content || data.content.trim().length === 0) {
      return { success: false, error: "Content cannot be empty" };
    }

    if (!data.channelId && !data.conversationId) {
      return {
        success: false,
        error: "Must specify channelId or conversationId",
      };
    }

    // Verify channel status and membership
    if (data.channelId) {
      const channel = await this.prisma.channel.findUnique({
        where: { id: data.channelId },
      });
      if (!channel || channel.deletedAt) {
        return { success: false, error: "Channel not found" };
      }
      if (channel.isArchived) {
        return {
          success: false,
          error: "Cannot send messages to an archived channel",
        };
      }
      if (channel.isLocked) {
        return {
          success: false,
          error: "Channel is locked. Message posting is disabled",
        };
      }

      const channelMember = await this.prisma.channelMembership.findUnique({
        where: {
          channelId_userId: {
            channelId: data.channelId,
            userId: user.id,
          },
        },
      });
      if (!channelMember) {
        return {
          success: false,
          error: "Must be a member of this channel to send messages",
        };
      }
    }

    // Verify conversation participant
    if (data.conversationId) {
      const participant = await this.prisma.conversationMembership.findUnique({
        where: {
          conversationId_userId: {
            conversationId: data.conversationId,
            userId: user.id,
          },
        },
      });
      if (!participant) {
        return {
          success: false,
          error: "Not a participant in this conversation",
        };
      }
    }

    // Idempotency check with clientMessageId
    if (data.clientMessageId) {
      const existing = await this.prisma.message.findFirst({
        where: {
          channelId: data.channelId || null,
          conversationId: data.conversationId || null,
          clientMessageId: data.clientMessageId,
        },
        include: {
          author: { select: { id: true, displayName: true, avatarUrl: true } },
        },
      });
      if (existing) {
        return {
          success: true,
          clientMessageId: data.clientMessageId,
          message: existing,
        };
      }
    }

    // 1. DURABLE PERSISTENCE FIRST
    const message = await this.prisma.message.create({
      data: {
        channelId: data.channelId,
        conversationId: data.conversationId,
        authorId: user.id,
        content: data.content.trim(),
        clientMessageId: data.clientMessageId,
        type: data.type || MessageType.TEXT,
      },
      include: {
        author: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
        reactions: true,
        attachments: true,
        locationShare: true,
      },
    });

    if (data.attachmentIds && data.attachmentIds.length > 0) {
      await this.prisma.attachment.updateMany({
        where: { id: { in: data.attachmentIds }, uploaderId: user.id },
        data: { messageId: message.id },
      });
      const attached = await this.prisma.attachment.findMany({
        where: { messageId: message.id },
      });
      (message as any).attachments = attached;
    }

    // 2. BROADCAST AFTER SUCCESSFUL PERSISTENCE
    const room = data.channelId
      ? `channel:${data.channelId}`
      : `conversation:${data.conversationId}`;

    this.server.to(room).emit("message:new", message);

    return {
      success: true,
      clientMessageId: data.clientMessageId,
      message,
    };
  }

  @SubscribeMessage("typing:start")
  async handleTypingStart(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { channelId?: string; conversationId?: string },
  ) {
    const user = await this.authenticateSocket(client);
    if (!user) return;

    const room = data.channelId
      ? `channel:${data.channelId}`
      : `conversation:${data.conversationId}`;

    if (room && client.rooms.has(room)) {
      client.to(room).emit("user:typing", {
        userId: user.id,
        displayName: user.displayName,
        channelId: data.channelId,
        conversationId: data.conversationId,
      });
    }
  }

  @SubscribeMessage("typing:stop")
  async handleTypingStop(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { channelId?: string; conversationId?: string },
  ) {
    const user = await this.authenticateSocket(client);
    if (!user) return;

    const room = data.channelId
      ? `channel:${data.channelId}`
      : `conversation:${data.conversationId}`;

    if (room && client.rooms.has(room)) {
      client.to(room).emit("user:typing:stop", {
        userId: user.id,
        channelId: data.channelId,
        conversationId: data.conversationId,
      });
    }
  }

  @SubscribeMessage("message:read")
  async handleMessageRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      messageId: string;
      conversationId?: string;
      channelId?: string;
    },
  ) {
    const user = await this.authenticateSocket(client);
    if (!user || !data?.messageId) return { success: false };

    const showReceipts = user.privacySetting?.showReadReceipts ?? true;
    const now = new Date();

    if (data.conversationId) {
      await this.prisma.readReceipt.upsert({
        where: {
          userId_conversationId: {
            userId: user.id,
            conversationId: data.conversationId,
          },
        },
        create: {
          userId: user.id,
          conversationId: data.conversationId,
          lastReadMessageId: data.messageId,
          lastReadAt: now,
        },
        update: {
          lastReadMessageId: data.messageId,
          lastReadAt: now,
        },
      });

      if (showReceipts) {
        this.server
          .to(`conversation:${data.conversationId}`)
          .emit("conversation:read", {
            conversationId: data.conversationId,
            userId: user.id,
            lastReadMessageId: data.messageId,
            lastReadAt: now.toISOString(),
            user: {
              id: user.id,
              displayName: user.displayName,
              avatarUrl: user.avatarUrl,
            },
          });
      }
    } else if (data.channelId) {
      await this.prisma.readReceipt.upsert({
        where: {
          userId_channelId: {
            userId: user.id,
            channelId: data.channelId,
          },
        },
        create: {
          userId: user.id,
          channelId: data.channelId,
          lastReadMessageId: data.messageId,
          lastReadAt: now,
        },
        update: {
          lastReadMessageId: data.messageId,
          lastReadAt: now,
        },
      });

      if (showReceipts) {
        this.server.to(`channel:${data.channelId}`).emit("channel:read", {
          channelId: data.channelId,
          userId: user.id,
          lastReadMessageId: data.messageId,
          lastReadAt: now.toISOString(),
          user: {
            id: user.id,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
          },
        });
      }
    }

    return { success: true };
  }

  // --- Real-time Channel Administration & Membership Broadcasts ---

  async broadcastChannelCreated(workspaceId: string, channel: any) {
    if (!this.server) return;
    this.server.to(`workspace:${workspaceId}`).emit("channel:created", channel);
    this.server.emit("channel:created", channel);
  }

  async broadcastMailEvent(
    workspaceId: string,
    event: "mail:new" | "mail:updated",
    payload: any,
  ) {
    if (!this.server) return;
    this.server.to(`workspace:${workspaceId}`).emit(event, payload);
  }

  async broadcastChannelUpdated(
    channelId: string,
    workspaceId: string,
    channel: any,
  ) {
    if (!this.server) return;
    this.server.to(`channel:${channelId}`).emit("channel:updated", channel);
    this.server.to(`workspace:${workspaceId}`).emit("channel:updated", channel);
  }

  async broadcastChannelArchived(channelId: string, workspaceId: string) {
    if (!this.server) return;
    this.server
      .to(`channel:${channelId}`)
      .emit("channel:archived", { channelId });
    this.server
      .to(`workspace:${workspaceId}`)
      .emit("channel:archived", { channelId });
  }

  async broadcastChannelUnarchived(channelId: string, workspaceId: string) {
    if (!this.server) return;
    this.server
      .to(`channel:${channelId}`)
      .emit("channel:unarchived", { channelId });
    this.server
      .to(`workspace:${workspaceId}`)
      .emit("channel:unarchived", { channelId });
  }

  async broadcastChannelLocked(
    channelId: string,
    workspaceId: string,
    isLocked: boolean,
  ) {
    if (!this.server) return;
    const event = isLocked ? "channel:locked" : "channel:unlocked";
    this.server.to(`channel:${channelId}`).emit(event, { channelId, isLocked });
    this.server
      .to(`workspace:${workspaceId}`)
      .emit(event, { channelId, isLocked });
  }

  async broadcastChannelDeleted(channelId: string, workspaceId: string) {
    if (!this.server) return;
    this.server
      .to(`channel:${channelId}`)
      .emit("channel:deleted", { channelId });
    this.server
      .to(`workspace:${workspaceId}`)
      .emit("channel:deleted", { channelId });

    // Evict all sockets currently connected to this channel room across cluster
    try {
      if (typeof (this.server as any).socketsLeave === "function") {
        (this.server as any).socketsLeave(`channel:${channelId}`);
      }
      const sockets = await this.server
        .in(`channel:${channelId}`)
        .fetchSockets();
      for (const s of sockets) {
        s.leave(`channel:${channelId}`);
      }
    } catch (err: any) {
      this.logger.warn(
        `Could not evict sockets from channel:${channelId}: ${err.message}`,
      );
    }
  }

  async broadcastMemberAdded(channelId: string, member: any) {
    if (!this.server) return;
    this.server
      .to(`channel:${channelId}`)
      .emit("channel:member_joined", member);
    this.server
      .to(`user:${member.userId}`)
      .emit("channel:invited", { channelId, member });
    this.server
      .to(`user:${member.userId}`)
      .emit("channel:member_added", { channelId, member });
  }

  async broadcastMemberRemoved(channelId: string, userId: string) {
    if (!this.server) return;
    this.server
      .to(`channel:${channelId}`)
      .emit("channel:member_left", { channelId, userId });
    this.server
      .to(`user:${userId}`)
      .emit("channel:access_revoked", { channelId });

    // Evict removed user's sockets from the channel room across cluster
    try {
      if (
        typeof (this.server as any).in === "function" &&
        typeof (this.server.in(`user:${userId}`) as any).socketsLeave ===
          "function"
      ) {
        (this.server.in(`user:${userId}`) as any).socketsLeave(
          `channel:${channelId}`,
        );
      }
      const userSockets = await this.server.in(`user:${userId}`).fetchSockets();
      for (const s of userSockets) {
        s.leave(`channel:${channelId}`);
      }
    } catch (err: any) {
      this.logger.warn(
        `Could not evict user ${userId} sockets from channel:${channelId}: ${err.message}`,
      );
    }
  }

  async broadcastMemberRoleChanged(
    channelId: string,
    userId: string,
    role: ChannelRole,
  ) {
    if (!this.server) return;
    this.server
      .to(`channel:${channelId}`)
      .emit("channel:role_updated", { channelId, userId, role });
    this.server
      .to(`user:${userId}`)
      .emit("channel:role_updated", { channelId, userId, role });
  }

  @SubscribeMessage("user:status:update")
  async handleUserStatusUpdate(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      statusText?: string;
      presence?: "ONLINE" | "AWAY" | "DND" | "OFFLINE";
      durationMinutes?: number;
      expiresAt?: string;
    },
  ) {
    const user = client.data?.user;
    if (!user) return { success: false, error: "Unauthorized" };

    if (data.statusText !== undefined) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { statusText: data.statusText ? data.statusText : null },
      });
    }

    // Cancel existing timer for this user if any
    if (this.statusExpiryTimers.has(user.id)) {
      clearTimeout(this.statusExpiryTimers.get(user.id)!);
      this.statusExpiryTimers.delete(user.id);
    }

    // If duration specified (e.g. 4 hours = 240 mins), schedule auto-removal of status
    if (data.statusText && data.durationMinutes && data.durationMinutes > 0) {
      const delayMs = data.durationMinutes * 60 * 1000;
      const timer = setTimeout(async () => {
        try {
          await this.prisma.user.update({
            where: { id: user.id },
            data: { statusText: null },
          });
          this.server.emit("user:status:changed", {
            userId: user.id,
            statusText: "",
            presence: "ONLINE",
          });
          this.statusExpiryTimers.delete(user.id);
        } catch (e) {
          this.logger.error(`Error auto-clearing status for user ${user.id}:`, e);
        }
      }, delayMs);
      this.statusExpiryTimers.set(user.id, timer);
    }

    const memberships = await this.prisma.workspaceMembership.findMany({
      where: { userId: user.id },
      select: { workspaceId: true },
    });

    const showPresence = user.privacySetting?.showOnlinePresence ?? true;
    const effectivePresence = !showPresence ? "OFFLINE" : (data.presence || "ONLINE");

    // Broadcast status change to all connected clients
    this.server.emit("user:status:changed", {
      userId: user.id,
      statusText: data.statusText,
      presence: effectivePresence,
      durationMinutes: data.durationMinutes,
      expiresAt: data.expiresAt,
    });

    for (const m of memberships) {
      this.server.to(`workspace:${m.workspaceId}`).emit("presence:changed", {
        userId: user.id,
        status: effectivePresence,
        showOnlinePresence: showPresence,
        lastSeenAt: new Date().toISOString(),
      });
    }

    return {
      success: true,
      statusText: data.statusText,
      presence: data.presence,
      durationMinutes: data.durationMinutes,
    };
  }

  @SubscribeMessage("presence:set")
  async handlePresenceSet(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { status: "ONLINE" | "AWAY" | "OFFLINE" | "DND" },
  ) {
    const user = client.data?.user;
    if (!user) return { success: false, error: "Unauthorized" };

    const showPresence = user.privacySetting?.showOnlinePresence ?? true;
    const status = !showPresence ? "OFFLINE" : (data?.status || "ONLINE");

    const memberships = await this.prisma.workspaceMembership.findMany({
      where: { userId: user.id },
      select: { workspaceId: true },
    });

    for (const m of memberships) {
      this.server.to(`workspace:${m.workspaceId}`).emit("presence:changed", {
        userId: user.id,
        status,
        showOnlinePresence: showPresence,
        lastSeenAt: new Date().toISOString(),
      });
    }

    return { success: true, status };
  }

  @SubscribeMessage("workspace:join")
  async handleJoinWorkspace(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { workspaceId: string },
  ) {
    if (data?.workspaceId) {
      await client.join(`workspace:${data.workspaceId}`);

      const user = client.data?.user;
      const showPresence = user?.privacySetting?.showOnlinePresence ?? true;
      if (user && showPresence) {
        this.server.to(`workspace:${data.workspaceId}`).emit("presence:changed", {
          userId: user.id,
          status: "ONLINE",
          showOnlinePresence: true,
          lastSeenAt: new Date().toISOString(),
        });
      }

      const roomSockets = await this.server
        .in(`workspace:${data.workspaceId}`)
        .fetchSockets();
      const onlineUserIds = Array.from(
        new Set(
          roomSockets
            .filter((s: any) => s.data?.user?.privacySetting?.showOnlinePresence !== false)
            .map((s: any) => s.data?.user?.id)
            .filter((id: string) => Boolean(id)),
        ),
      );

      client.emit("workspace:presence:sync", {
        workspaceId: data.workspaceId,
        onlineUserIds,
      });

      return { success: true, onlineUserIds };
    }
    return { success: true };
  }

  // --- WebRTC Audio & Video Call Signaling ---

  @SubscribeMessage("call:initiate")
  async handleCallInitiate(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      targetUserId: string;
      conversationId?: string;
      channelId?: string;
      isVideo?: boolean;
      offer: any;
    },
  ) {
    const user = client.data?.user;
    if (!user || !data?.targetUserId || !data?.offer) {
      return { success: false, error: "Invalid call payload" };
    }

    this.server.to(`user:${data.targetUserId}`).emit("call:incoming", {
      callerId: user.id,
      callerName: user.displayName,
      conversationId: data.conversationId,
      channelId: data.channelId,
      isVideo: Boolean(data.isVideo),
      offer: data.offer,
    });

    return { success: true };
  }

  @SubscribeMessage("call:answer")
  async handleCallAnswer(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      callerId: string;
      conversationId?: string;
      answer: any;
    },
  ) {
    const user = client.data?.user;
    if (!user || !data?.callerId || !data?.answer) {
      return { success: false, error: "Invalid answer payload" };
    }

    this.server.to(`user:${data.callerId}`).emit("call:answered", {
      calleeId: user.id,
      conversationId: data.conversationId,
      answer: data.answer,
    });

    return { success: true };
  }

  @SubscribeMessage("call:ice-candidate")
  async handleCallIceCandidate(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      targetUserId: string;
      candidate: any;
    },
  ) {
    const user = client.data?.user;
    if (!user || !data?.targetUserId || !data?.candidate) {
      return { success: false };
    }

    this.server.to(`user:${data.targetUserId}`).emit("call:ice-candidate", {
      fromUserId: user.id,
      candidate: data.candidate,
    });

    return { success: true };
  }

  @SubscribeMessage("call:end")
  async handleCallEnd(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      targetUserId: string;
      conversationId?: string;
    },
  ) {
    const user = client.data?.user;
    if (!user || !data?.targetUserId) {
      return { success: false };
    }

    this.server.to(`user:${data.targetUserId}`).emit("call:ended", {
      fromUserId: user.id,
      conversationId: data.conversationId,
    });

    return { success: true };
  }

  @SubscribeMessage("call:reject")
  async handleCallReject(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      callerId: string;
      conversationId?: string;
    },
  ) {
    const user = client.data?.user;
    if (!user || !data?.callerId) {
      return { success: false };
    }

    this.server.to(`user:${data.callerId}`).emit("call:rejected", {
      calleeId: user.id,
      conversationId: data.conversationId,
    });

    return { success: true };
  }

  @SubscribeMessage("meeting:media-toggle")
  async handleMeetingMediaToggle(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      meetingId: string;
      channelId: string;
      type: "audio" | "video" | "screen";
      enabled: boolean;
    },
  ) {
    const user = client.data?.user;
    if (!user || !data?.channelId) {
      return { success: false };
    }

    this.server.to(`channel:${data.channelId}`).emit("meeting:participant-media", {
      meetingId: data.meetingId,
      channelId: data.channelId,
      userId: user.id,
      displayName: user.displayName,
      type: data.type,
      enabled: data.enabled,
    });

    return { success: true };
  }

  @SubscribeMessage("meeting:active-speaker")
  async handleMeetingActiveSpeaker(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    data: {
      meetingId: string;
      channelId: string;
      isSpeaking: boolean;
    },
  ) {
    const user = client.data?.user;
    if (!user || !data?.channelId) {
      return { success: false };
    }

    this.server.to(`channel:${data.channelId}`).emit("meeting:active-speaker-changed", {
      meetingId: data.meetingId,
      channelId: data.channelId,
      userId: user.id,
      isSpeaking: data.isSpeaking,
    });

    return { success: true };
  }
}
