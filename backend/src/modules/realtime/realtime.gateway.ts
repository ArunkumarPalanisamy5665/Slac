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
import { ChannelType, MessageType } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";

interface AuthenticatedSocket extends Socket {
  data: {
    user?: {
      id: string;
      email: string;
      displayName: string;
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
          isDeactivated: true,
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

    for (const m of memberships) {
      await client.join(`workspace:${m.workspaceId}`);
      this.server.to(`workspace:${m.workspaceId}`).emit("presence:changed", {
        userId: user.id,
        status: "ONLINE",
        lastSeenAt: new Date().toISOString(),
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

    if (!channel) {
      return { success: false, error: "Channel not found" };
    }

    // Check authorization: must be public or member of private channel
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

    // Verify channel membership
    if (data.channelId) {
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
      },
    });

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

    if (room) {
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

    if (room) {
      client.to(room).emit("user:typing:stop", {
        userId: user.id,
        channelId: data.channelId,
        conversationId: data.conversationId,
      });
    }
  }
}
