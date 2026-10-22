import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { UpdateProfileDto, UpdatePrivacyDto } from "./dto/update-profile.dto";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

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
        ...(dto.statusText !== undefined && { statusText: dto.statusText }),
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
