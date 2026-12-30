import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { ConversionSide, MessageType } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { MailService } from "../mail/mail.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";

@Injectable()
export class ConversionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  private async ensureMember(workspaceId: string, userId: string) {
    const member = await this.prisma.workspaceMembership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!member) {
      throw new ForbiddenException("You are not a member of this workspace");
    }
    return member;
  }

  /**
   * Push an EmailThread into a workspace Channel so the team can discuss it in chat.
   */
  async convertEmailToChannel(
    workspaceId: string,
    userId: string,
    threadId: string,
    channelId: string,
  ) {
    await this.ensureMember(workspaceId, userId);

    const thread = await this.prisma.emailThread.findFirst({
      where: { id: threadId, workspaceId },
      include: {
        account: true,
        messages: { orderBy: { sentAt: "asc" }, take: 1 },
      },
    });
    if (!thread) {
      throw new NotFoundException("Email thread not found");
    }

    const channel = await this.prisma.channel.findFirst({
      where: { id: channelId, workspaceId, deletedAt: null },
    });
    if (!channel) {
      throw new NotFoundException("Target channel not found");
    }

    const firstMsg = thread.messages[0];
    const preview = firstMsg
      ? `**📧 Escalated Email:** ${thread.subject}\nFrom: ${firstMsg.fromAddress}\n\n${firstMsg.bodyText.slice(0, 600)}`
      : `**📧 Escalated Email:** ${thread.subject}`;

    const message = await this.prisma.message.create({
      data: {
        channelId: channel.id,
        authorId: userId,
        content: preview,
        type: MessageType.TEXT,
      },
      include: {
        author: {
          select: { id: true, displayName: true, email: true, avatarUrl: true },
        },
      },
    });

    await this.prisma.emailThread.update({
      where: { id: thread.id },
      data: { linkedChannelId: channel.id },
    });

    const conversion = await this.prisma.threadConversion.create({
      data: {
        workspaceId,
        sourceType: ConversionSide.EMAIL,
        sourceId: thread.id,
        targetType: ConversionSide.CHAT,
        targetId: message.id,
        convertedById: userId,
      },
    });

    await this.realtimeGateway.broadcastMailEvent(workspaceId, "mail:updated", {
      threadId: thread.id,
      linkedChannelId: channel.id,
    });

    return { conversion, message, channel };
  }

  /**
   * Convert a Chat Message (and optional reply thread) into an outbound EmailThread.
   */
  async convertChatToEmail(
    workspaceId: string,
    userId: string,
    messageId: string,
    to: string[],
    subject: string,
  ) {
    await this.ensureMember(workspaceId, userId);

    const rootMessage = await this.prisma.message.findFirst({
      where: { id: messageId },
      include: {
        author: { select: { displayName: true, email: true } },
        replies: {
          orderBy: { createdAt: "asc" },
          include: { author: { select: { displayName: true } } },
        },
      },
    });
    if (!rootMessage) {
      throw new NotFoundException("Message not found");
    }

    const transcriptLines = [
      `${rootMessage.author?.displayName || "Member"}: ${rootMessage.content}`,
      ...rootMessage.replies.map(
        (r) => `${r.author?.displayName || "Member"}: ${r.content}`,
      ),
    ];

    const bodyText = `Shared from workspace chat:\n\n${transcriptLines.join("\n\n")}`;
    const mailResult = await this.mailService.composeEmail(workspaceId, userId, {
      to,
      subject,
      bodyText,
    });

    const conversion = await this.prisma.threadConversion.create({
      data: {
        workspaceId,
        sourceType: ConversionSide.CHAT,
        sourceId: rootMessage.id,
        targetType: ConversionSide.EMAIL,
        targetId: mailResult.thread.id,
        convertedById: userId,
      },
    });

    return { conversion, thread: mailResult.thread, delivery: mailResult.delivery };
  }

  async listConversions(workspaceId: string, userId: string) {
    await this.ensureMember(workspaceId, userId);
    return this.prisma.threadConversion.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  }
}
