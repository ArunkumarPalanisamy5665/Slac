import { Injectable, BadRequestException } from "@nestjs/common";
import { ChannelType } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async searchAll(workspaceId: string, userId: string, query: string) {
    if (!query || query.trim().length === 0) {
      throw new BadRequestException("Search query string is required");
    }

    const cleanQuery = query.trim();

    // 1. Search channels accessible to user (excluding soft-deleted channels)
    const channels = await this.prisma.channel.findMany({
      where: {
        workspaceId,
        deletedAt: null,
        isArchived: false,
        name: { contains: cleanQuery, mode: "insensitive" },
        OR: [
          { type: ChannelType.PUBLIC },
          {
            type: ChannelType.PRIVATE,
            members: { some: { userId } },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        topic: true,
        type: true,
      },
      take: 10,
    });

    // 2. Search messages in accessible channels & user conversations (excluding soft-deleted channels)
    const messages = await this.prisma.message.findMany({
      where: {
        deletedAt: null,
        content: { contains: cleanQuery, mode: "insensitive" },
        OR: [
          // Public channel in this workspace
          {
            channel: {
              workspaceId,
              deletedAt: null,
              type: ChannelType.PUBLIC,
            },
          },
          // Private channel where user is member
          {
            channel: {
              workspaceId,
              deletedAt: null,
              type: ChannelType.PRIVATE,
              members: { some: { userId } },
            },
          },
          // Conversation where user is participant
          {
            conversation: {
              workspaceId,
              participants: { some: { userId } },
            },
          },
        ],
      },
      include: {
        author: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
        channel: {
          select: { id: true, name: true },
        },
        conversation: {
          select: { id: true, name: true, type: true },
        },
      },
      take: 20,
      orderBy: { createdAt: "desc" },
    });

    // 3. Search members in the workspace
    const members = await this.prisma.workspaceMembership.findMany({
      where: {
        workspaceId,
        user: {
          isDeactivated: false,
          OR: [
            { displayName: { contains: cleanQuery, mode: "insensitive" } },
            { email: { contains: cleanQuery, mode: "insensitive" } },
          ],
        },
      },
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
            statusText: true,
          },
        },
      },
      take: 10,
    });

    return {
      channels,
      messages: messages.map((m) => ({
        id: m.id,
        content: m.content,
        createdAt: m.createdAt,
        author: m.author,
        channel: m.channel,
        conversation: m.conversation,
      })),
      members: members.map((m) => ({
        ...m.user,
        role: m.role,
      })),
    };
  }
}
