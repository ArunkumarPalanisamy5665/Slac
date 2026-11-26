import { Injectable, NotFoundException, Optional } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { UpdateProfileDto, UpdatePrivacyDto } from "./dto/update-profile.dto";
import { RealtimeGateway } from "../realtime/realtime.gateway";

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtimeGateway?: RealtimeGateway,
  ) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        statusText: true,
        createdAt: true,
        privacySetting: true,
        notificationPreference: true,
      },
    });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.displayName && { displayName: dto.displayName.trim() }),
        ...(dto.avatarUrl !== undefined && { avatarUrl: dto.avatarUrl }),
        ...(dto.statusText !== undefined && { statusText: dto.statusText || null }),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        statusText: true,
        updatedAt: true,
      },
    });

    if (this.realtimeGateway?.server) {
      try {
        const memberships = await this.prisma.workspaceMembership.findMany({
          where: { userId },
          select: { workspaceId: true },
        });
        const profilePayload = {
          userId: user.id,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          statusText: user.statusText,
        };
        for (const m of memberships) {
          this.realtimeGateway.server
            .to(`workspace:${m.workspaceId}`)
            .emit("user:profile:updated", profilePayload);
        }
        this.realtimeGateway.server
          .to(`user:${userId}`)
          .emit("user:profile:updated", profilePayload);
      } catch {
        // Non-fatal socket broadcast error
      }
    }

    return user;
  }

  async updatePrivacy(userId: string, dto: UpdatePrivacyDto) {
    const privacy = await this.prisma.privacySetting.upsert({
      where: { userId },
      create: {
        userId,
        ...dto,
      },
      update: {
        ...dto,
      },
    });

    if (this.realtimeGateway?.server) {
      try {
        const memberships = await this.prisma.workspaceMembership.findMany({
          where: { userId },
          select: { workspaceId: true },
        });

        let targetStatus: "ONLINE" | "OFFLINE" = "OFFLINE";
        const userSockets = await this.realtimeGateway.server
          .in(`user:${userId}`)
          .fetchSockets();

        if (privacy.showOnlinePresence && userSockets.length > 0) {
          targetStatus = "ONLINE";
        }

        // Update connected socket user data
        for (const s of userSockets as any[]) {
          if (s.data?.user) {
            s.data.user.privacySetting = { showOnlinePresence: privacy.showOnlinePresence };
          }
        }

        for (const m of memberships) {
          this.realtimeGateway.server
            .to(`workspace:${m.workspaceId}`)
            .emit("presence:changed", {
              userId,
              status: targetStatus,
              showOnlinePresence: privacy.showOnlinePresence,
              lastSeenAt: new Date().toISOString(),
            });

          this.realtimeGateway.server
            .to(`workspace:${m.workspaceId}`)
            .emit("user:privacy:updated", {
              userId,
              showOnlinePresence: privacy.showOnlinePresence,
              showReadReceipts: privacy.showReadReceipts,
            });
        }
      } catch {
        // Non-fatal broadcast error
      }
    }

    return privacy;
  }

  async searchUsers(query: string, currentUserId: string) {
    if (!query || query.trim().length === 0) {
      return [];
    }

    const cleanQuery = query.trim();

    // Find users who share at least one workspace with current user
    const users = await this.prisma.user.findMany({
      where: {
        isDeactivated: false,
        id: { not: currentUserId },
        OR: [
          { displayName: { contains: cleanQuery, mode: "insensitive" } },
          { email: { contains: cleanQuery, mode: "insensitive" } },
        ],
        workspaceMemberships: {
          some: {
            workspace: {
              members: {
                some: { userId: currentUserId },
              },
            },
          },
        },
      },
      select: {
        id: true,
        displayName: true,
        avatarUrl: true,
        statusText: true,
        privacySetting: {
          select: {
            showOnlinePresence: true,
            showLastSeen: true,
          },
        },
      },
      take: 20,
    });

    return users;
  }

  async deactivateAccount(userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { isDeactivated: true },
      });
      await tx.refreshToken.updateMany({
        where: { userId },
        data: { isRevoked: true },
      });
      await tx.deviceToken.deleteMany({
        where: { userId },
      });
    });
    return { deactivated: true };
  }
}
