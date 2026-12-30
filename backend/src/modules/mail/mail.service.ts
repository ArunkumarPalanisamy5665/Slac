import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from "@nestjs/common";
import {
  EmailDirection,
  EmailProvider,
  EmailThreadStatus,
} from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { EmailService } from "../email/email.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import {
  ComposeEmailDto,
  CreateEmailAccountDto,
  InboundEmailWebhookDto,
  ReplyEmailDto,
  UpdateThreadDto,
} from "./dto/mail.dto";
import * as crypto from "crypto";

function buildSnippet(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 140 ? `${clean.slice(0, 137)}...` : clean;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

@Injectable()
export class MailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    @Optional() private readonly realtimeGateway?: RealtimeGateway,
  ) {}

  private mapProviderEnum(): EmailProvider {
    const active = this.emailService.getProvider();
    if (active === "resend") return EmailProvider.RESEND;
    if (active === "smtp") return EmailProvider.SMTP;
    return EmailProvider.CONSOLE;
  }

  private async ensureWorkspaceMember(workspaceId: string, userId: string) {
    const membership = await this.prisma.workspaceMembership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!membership) {
      throw new ForbiddenException("You are not a member of this workspace");
    }
    return membership;
  }

  async listAccounts(workspaceId: string, userId: string) {
    await this.ensureWorkspaceMember(workspaceId, userId);
    return this.prisma.emailAccount.findMany({
      where: {
        workspaceId,
        OR: [{ isShared: true }, { userId }],
      },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });
  }

  async createAccount(
    workspaceId: string,
    userId: string,
    dto: CreateEmailAccountDto,
  ) {
    await this.ensureWorkspaceMember(workspaceId, userId);
    const address = dto.address.toLowerCase().trim();
    const isShared = Boolean(dto.isShared);

    return this.prisma.emailAccount.create({
      data: {
        workspaceId,
        userId: isShared ? null : userId,
        address,
        displayName: dto.displayName.trim(),
        provider: this.mapProviderEnum(),
        isShared,
        isDefault: Boolean(dto.isDefault),
      },
    });
  }

  async ensureDefaultAccount(workspaceId: string, userId: string) {
    const existing = await this.prisma.emailAccount.findFirst({
      where: {
        workspaceId,
        OR: [{ userId }, { isShared: true }],
      },
      orderBy: { isDefault: "desc" },
    });
    if (existing) return existing;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, displayName: true },
    });
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { slug: true, name: true },
    });
    if (!user || !workspace) {
      throw new NotFoundException("Workspace or user not found");
    }

    const address = `inbox@${workspace.slug}.slac.local`;
    return this.prisma.emailAccount.create({
      data: {
        workspaceId,
        userId: null,
        address,
        displayName: `${workspace.name} Team Inbox`,
        provider: this.mapProviderEnum(),
        isShared: true,
        isDefault: true,
      },
    });
  }

  async listThreads(
    workspaceId: string,
    userId: string,
    folder: "inbox" | "shared" | "assigned" | "sent" | "closed" = "inbox",
    search?: string,
  ) {
    await this.ensureWorkspaceMember(workspaceId, userId);

    const where: any = { workspaceId };

    if (folder === "shared") {
      where.account = { isShared: true };
      where.status = { not: EmailThreadStatus.CLOSED };
    } else if (folder === "assigned") {
      where.assignedToId = userId;
      where.status = { not: EmailThreadStatus.CLOSED };
    } else if (folder === "sent") {
      where.messages = { some: { direction: EmailDirection.OUTBOUND } };
    } else if (folder === "closed") {
      where.status = EmailThreadStatus.CLOSED;
    } else {
      where.status = { not: EmailThreadStatus.CLOSED };
    }

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { subject: { contains: q, mode: "insensitive" } },
        { snippet: { contains: q, mode: "insensitive" } },
      ];
    }

    return this.prisma.emailThread.findMany({
      where,
      include: {
        account: {
          select: { id: true, address: true, displayName: true, isShared: true },
        },
        assignedTo: {
          select: { id: true, displayName: true, email: true, avatarUrl: true },
        },
        _count: { select: { messages: true } },
      },
      orderBy: { lastMessageAt: "desc" },
    });
  }

  async getThread(workspaceId: string, userId: string, threadId: string) {
    await this.ensureWorkspaceMember(workspaceId, userId);
    const thread = await this.prisma.emailThread.findFirst({
      where: { id: threadId, workspaceId },
      include: {
        account: true,
        assignedTo: {
          select: { id: true, displayName: true, email: true, avatarUrl: true },
        },
        linkedChannel: {
          select: { id: true, name: true, type: true },
        },
        messages: {
          orderBy: { sentAt: "asc" },
          include: {
            author: {
              select: { id: true, displayName: true, email: true, avatarUrl: true },
            },
          },
        },
      },
    });
    if (!thread) {
      throw new NotFoundException("Email thread not found");
    }
    return thread;
  }

  async composeEmail(workspaceId: string, userId: string, dto: ComposeEmailDto) {
    await this.ensureWorkspaceMember(workspaceId, userId);

    const account = dto.accountId
      ? await this.prisma.emailAccount.findFirst({
          where: { id: dto.accountId, workspaceId },
        })
      : await this.ensureDefaultAccount(workspaceId, userId);

    if (!account) {
      throw new BadRequestException("Email account not found in this workspace");
    }

    const messageIdHeader = `<${crypto.randomUUID()}@${account.address.split("@")[1] || "slac.local"}>`;
    const bodyHtml =
      dto.bodyHtml ||
      `<div style="font-family: sans-serif; line-height: 1.6;">${escapeHtml(dto.bodyText).replace(/\n/g, "<br />")}</div>`;

    const delivery = await this.emailService.sendEmail({
      from: `${account.displayName} <${account.address}>`,
      to: dto.to,
      cc: dto.cc,
      subject: dto.subject,
      text: dto.bodyText,
      html: bodyHtml,
      headers: { "Message-ID": messageIdHeader },
    });

    const thread = await this.prisma.emailThread.create({
      data: {
        workspaceId,
        accountId: account.id,
        subject: dto.subject.trim(),
        snippet: buildSnippet(dto.bodyText),
        status: EmailThreadStatus.OPEN,
        isUnread: false,
        lastMessageAt: new Date(),
        messages: {
          create: {
            authorId: userId,
            direction: EmailDirection.OUTBOUND,
            messageIdHeader,
            fromAddress: account.address,
            toAddresses: dto.to,
            ccAddresses: dto.cc || [],
            subject: dto.subject.trim(),
            bodyText: dto.bodyText,
            bodyHtml,
          },
        },
      },
      include: {
        account: true,
        messages: true,
      },
    });

    await this.realtimeGateway?.broadcastMailEvent(workspaceId, "mail:new", thread);
    return { thread, delivery };
  }

  async replyToThread(
    workspaceId: string,
    userId: string,
    threadId: string,
    dto: ReplyEmailDto,
  ) {
    const thread = await this.getThread(workspaceId, userId, threadId);
    const lastExternal = [...thread.messages]
      .reverse()
      .find((m) => m.direction !== EmailDirection.INTERNAL_NOTE);

    if (dto.isInternalNote) {
      const note = await this.prisma.emailMessage.create({
        data: {
          threadId: thread.id,
          authorId: userId,
          direction: EmailDirection.INTERNAL_NOTE,
          fromAddress: thread.account.address,
          toAddresses: [],
          subject: thread.subject,
          bodyText: dto.bodyText,
          bodyHtml: dto.bodyHtml,
        },
        include: {
          author: {
            select: { id: true, displayName: true, email: true, avatarUrl: true },
          },
        },
      });
      await this.prisma.emailThread.update({
        where: { id: thread.id },
        data: { lastMessageAt: new Date() },
      });
      await this.realtimeGateway?.broadcastMailEvent(workspaceId, "mail:updated", {
        threadId: thread.id,
        message: note,
      });
      return { message: note, delivery: null };
    }

    const recipients = lastExternal
      ? lastExternal.direction === EmailDirection.INBOUND
        ? [lastExternal.fromAddress]
        : lastExternal.toAddresses
      : [];

    if (recipients.length === 0) {
      throw new BadRequestException("No external recipient found for this thread");
    }

    const messageIdHeader = `<${crypto.randomUUID()}@${thread.account.address.split("@")[1] || "slac.local"}>`;
    const bodyHtml =
      dto.bodyHtml ||
      `<div style="font-family: sans-serif; line-height: 1.6;">${escapeHtml(dto.bodyText).replace(/\n/g, "<br />")}</div>`;

    const headers: Record<string, string> = { "Message-ID": messageIdHeader };
    if (lastExternal?.messageIdHeader) {
      headers["In-Reply-To"] = lastExternal.messageIdHeader;
      headers["References"] = lastExternal.referencesHeader
        ? `${lastExternal.referencesHeader} ${lastExternal.messageIdHeader}`
        : lastExternal.messageIdHeader;
    }

    const delivery = await this.emailService.sendEmail({
      from: `${thread.account.displayName} <${thread.account.address}>`,
      to: recipients,
      subject: thread.subject.startsWith("Re:")
        ? thread.subject
        : `Re: ${thread.subject}`,
      text: dto.bodyText,
      html: bodyHtml,
      headers,
    });

    const message = await this.prisma.emailMessage.create({
      data: {
        threadId: thread.id,
        authorId: userId,
        direction: EmailDirection.OUTBOUND,
        messageIdHeader,
        inReplyTo: lastExternal?.messageIdHeader,
        referencesHeader: headers["References"],
        fromAddress: thread.account.address,
        toAddresses: recipients,
        subject: thread.subject,
        bodyText: dto.bodyText,
        bodyHtml,
      },
      include: {
        author: {
          select: { id: true, displayName: true, email: true, avatarUrl: true },
        },
      },
    });

    await this.prisma.emailThread.update({
      where: { id: thread.id },
      data: {
        snippet: buildSnippet(dto.bodyText),
        isUnread: false,
        lastMessageAt: new Date(),
      },
    });

    await this.realtimeGateway?.broadcastMailEvent(workspaceId, "mail:updated", {
      threadId: thread.id,
      message,
    });
    return { message, delivery };
  }

  async updateThread(
    workspaceId: string,
    userId: string,
    threadId: string,
    dto: UpdateThreadDto,
  ) {
    await this.getThread(workspaceId, userId, threadId);
    const updated = await this.prisma.emailThread.update({
      where: { id: threadId },
      data: {
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.isUnread !== undefined ? { isUnread: dto.isUnread } : {}),
        ...(dto.assignedToId !== undefined ? { assignedToId: dto.assignedToId } : {}),
        ...(dto.linkedChannelId !== undefined
          ? { linkedChannelId: dto.linkedChannelId }
          : {}),
      },
      include: {
        account: true,
        assignedTo: {
          select: { id: true, displayName: true, email: true, avatarUrl: true },
        },
      },
    });

    await this.realtimeGateway?.broadcastMailEvent(
      workspaceId,
      "mail:updated",
      updated,
    );
    return updated;
  }

  async handleInboundWebhook(dto: InboundEmailWebhookDto) {
    const normalizedRecipients = dto.to.map((r) => r.toLowerCase().trim());

    const account = await this.prisma.emailAccount.findFirst({
      where: {
        address: { in: normalizedRecipients },
      },
    });

    if (!account) {
      return { matched: false, reason: "No matching workspace email account" };
    }

    const bodyText = dto.text || (dto.html ? dto.html.replace(/<[^>]+>/g, " ") : "");

    // Thread matching via In-Reply-To header
    let existingThreadId: string | null = null;
    if (dto.inReplyTo) {
      const parent = await this.prisma.emailMessage.findFirst({
        where: { messageIdHeader: dto.inReplyTo },
        select: { threadId: true },
      });
      existingThreadId = parent?.threadId || null;
    }

    if (existingThreadId) {
      const message = await this.prisma.emailMessage.create({
        data: {
          threadId: existingThreadId,
          direction: EmailDirection.INBOUND,
          messageIdHeader: dto.messageId,
          inReplyTo: dto.inReplyTo,
          referencesHeader: dto.references,
          fromAddress: dto.from.toLowerCase().trim(),
          toAddresses: normalizedRecipients,
          ccAddresses: dto.cc || [],
          subject: dto.subject,
          bodyText,
          bodyHtml: dto.html,
        },
      });
      await this.prisma.emailThread.update({
        where: { id: existingThreadId },
        data: {
          status: EmailThreadStatus.OPEN,
          isUnread: true,
          snippet: buildSnippet(bodyText),
          lastMessageAt: new Date(),
        },
      });
      await this.realtimeGateway?.broadcastMailEvent(
        account.workspaceId,
        "mail:updated",
        { threadId: existingThreadId, message },
      );
      return { matched: true, threadId: existingThreadId, messageId: message.id };
    }

    const thread = await this.prisma.emailThread.create({
      data: {
        workspaceId: account.workspaceId,
        accountId: account.id,
        subject: dto.subject || "(No subject)",
        snippet: buildSnippet(bodyText),
        status: EmailThreadStatus.OPEN,
        isUnread: true,
        lastMessageAt: new Date(),
        messages: {
          create: {
            direction: EmailDirection.INBOUND,
            messageIdHeader: dto.messageId,
            inReplyTo: dto.inReplyTo,
            referencesHeader: dto.references,
            fromAddress: dto.from.toLowerCase().trim(),
            toAddresses: normalizedRecipients,
            ccAddresses: dto.cc || [],
            subject: dto.subject || "(No subject)",
            bodyText,
            bodyHtml: dto.html,
          },
        },
      },
      include: {
        account: true,
        messages: true,
      },
    });

    await this.realtimeGateway?.broadcastMailEvent(
      account.workspaceId,
      "mail:new",
      thread,
    );
    return { matched: true, threadId: thread.id };
  }
}
