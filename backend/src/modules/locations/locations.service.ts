import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  Optional,
} from "@nestjs/common";
import { MessageType } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { ShareLocationDto, NearbyDiscoveryOptInDto } from "./dto/location.dto";

@Injectable()
export class LocationsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly realtimeGateway?: RealtimeGateway,
  ) {}

  async shareLocation(userId: string, dto: ShareLocationDto) {
    if (
      (!dto.channelId && !dto.conversationId) ||
      (dto.channelId && dto.conversationId)
    ) {
      throw new BadRequestException(
        "Must specify exactly one of channelId or conversationId to share location",
      );
    }

    if (dto.channelId) {
      const channelMember = await this.prisma.channelMembership.findUnique({
        where: {
          channelId_userId: {
            channelId: dto.channelId,
            userId,
          },
        },
      });
      if (!channelMember) {
        throw new ForbiddenException(
          "You must be a member of this channel to share location",
        );
      }
    }

    if (dto.conversationId) {
      const participant = await this.prisma.conversationMembership.findUnique({
        where: {
          conversationId_userId: {
            conversationId: dto.conversationId,
            userId,
          },
        },
      });
      if (!participant) {
        throw new ForbiddenException(
          "You are not a participant in this conversation",
        );
      }
    }

    const message = await this.prisma.$transaction(async (tx) => {
      const msg = await tx.message.create({
        data: {
          authorId: userId,
          channelId: dto.channelId,
          conversationId: dto.conversationId,
          content: dto.label
            ? `Shared location: ${dto.label}`
            : `Shared location (${dto.latitude.toFixed(4)}, ${dto.longitude.toFixed(4)})`,
          type: MessageType.LOCATION,
        },
      });

      const location = await tx.locationShare.create({
        data: {
          messageId: msg.id,
          userId,
          latitude: dto.latitude,
          longitude: dto.longitude,
          label: dto.label,
          accuracy: dto.accuracy,
        },
      });

      const fullMessage = await tx.message.findUnique({
        where: { id: msg.id },
        include: {
          author: {
            select: { id: true, displayName: true, avatarUrl: true },
          },
          locationShare: true,
          reactions: true,
        },
      });

      return fullMessage!;
    });

    if (this.realtimeGateway?.server) {
      const room = dto.channelId
        ? `channel:${dto.channelId}`
        : `conversation:${dto.conversationId}`;
      this.realtimeGateway.server.to(room).emit("message:new", message);
    }

    return message;
  }

  async setNearbyDiscovery(userId: string, dto: NearbyDiscoveryOptInDto) {
    const updated = await this.prisma.privacySetting.upsert({
      where: { userId },
      create: {
        userId,
        allowNearbyDiscovery: dto.enabled,
      },
      update: {
        allowNearbyDiscovery: dto.enabled,
      },
    });

    if (!dto.enabled) {
      // Opt-out prunes expired or temporary location shares
      await this.prisma.locationShare.deleteMany({
        where: {
          userId,
          expiresAt: { not: null },
        },
      });
    }

    return {
      nearbyDiscoveryEnabled: updated.allowNearbyDiscovery,
      radiusKm: dto.radiusKm || 5,
    };
  }

  async purgeExpiredLocations(): Promise<{ purgedCount: number }> {
    const now = new Date();
    const result = await this.prisma.locationShare.deleteMany({
      where: {
        expiresAt: { lt: now },
      },
    });
    return { purgedCount: result.count };
  }
}
