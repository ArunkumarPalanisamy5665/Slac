import { Test, TestingModule } from "@nestjs/testing";
import { MailService } from "./mail.service";
import { PrismaService } from "../../database/prisma.service";
import { EmailService } from "../email/email.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { EmailDirection, EmailThreadStatus } from "@prisma/client";

describe("MailService", () => {
  let service: MailService;
  let prisma: any;
  let emailService: any;
  let realtimeGateway: any;

  beforeEach(async () => {
    prisma = {
      workspaceMembership: {
        findUnique: jest.fn().mockResolvedValue({ userId: "u-1", workspaceId: "ws-1" }),
      },
      emailAccount: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
      },
      emailThread: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      emailMessage: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({ email: "a@acme.io", displayName: "Alice" }),
      },
      workspace: {
        findUnique: jest.fn().mockResolvedValue({ slug: "acme", name: "Acme" }),
      },
    };

    emailService = {
      getProvider: jest.fn().mockReturnValue("console"),
      sendEmail: jest.fn().mockResolvedValue({ delivered: true, provider: "console", id: "sim-1" }),
    };

    realtimeGateway = {
      broadcastMailEvent: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailService,
        { provide: PrismaService, useValue: prisma },
        { provide: EmailService, useValue: emailService },
        { provide: RealtimeGateway, useValue: realtimeGateway },
      ],
    }).compile();

    service = module.get<MailService>(MailService);
  });

  it("composes an outbound email, creates thread, and broadcasts mail:new", async () => {
    prisma.emailAccount.findFirst.mockResolvedValue({
      id: "acc-1",
      workspaceId: "ws-1",
      address: "support@acme.io",
      displayName: "Acme Support",
    });
    prisma.emailThread.create.mockResolvedValue({
      id: "th-1",
      subject: "Welcome to Acme",
      status: EmailThreadStatus.OPEN,
    });

    const result = await service.composeEmail("ws-1", "u-1", {
      to: ["client@example.com"],
      subject: "Welcome to Acme",
      bodyText: "Hello from our unified workspace!",
    });

    expect(emailService.sendEmail).toHaveBeenCalledTimes(1);
    expect(result.thread.id).toBe("th-1");
    expect(realtimeGateway.broadcastMailEvent).toHaveBeenCalledWith(
      "ws-1",
      "mail:new",
      expect.objectContaining({ id: "th-1" }),
    );
  });

  it("routes inbound webhook reply into existing thread when In-Reply-To matches", async () => {
    prisma.emailAccount.findFirst.mockResolvedValue({
      id: "acc-1",
      workspaceId: "ws-1",
      address: "support@acme.io",
    });
    prisma.emailMessage.findFirst.mockResolvedValue({ threadId: "th-1" });
    prisma.emailMessage.create.mockResolvedValue({
      id: "msg-2",
      direction: EmailDirection.INBOUND,
    });

    const res = await service.handleInboundWebhook({
      from: "client@example.com",
      to: ["support@acme.io"],
      subject: "Re: Welcome to Acme",
      text: "Thanks, got it!",
      inReplyTo: "<orig@acme.io>",
    });

    expect(res).toEqual({
      matched: true,
      threadId: "th-1",
      messageId: "msg-2",
    });
    expect(prisma.emailThread.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "th-1" } }),
    );
    expect(realtimeGateway.broadcastMailEvent).toHaveBeenCalledWith(
      "ws-1",
      "mail:updated",
      expect.objectContaining({ threadId: "th-1" }),
    );
  });

  it("adds an internal note without sending an external email", async () => {
    prisma.emailThread.findFirst.mockResolvedValue({
      id: "th-1",
      workspaceId: "ws-1",
      subject: "Billing Question",
      account: { address: "support@acme.io", displayName: "Support" },
      messages: [],
    });
    prisma.emailMessage.create.mockResolvedValue({
      id: "note-1",
      direction: EmailDirection.INTERNAL_NOTE,
    });

    const res = await service.replyToThread("ws-1", "u-1", "th-1", {
      bodyText: "@billing check invoice #42",
      isInternalNote: true,
    });

    expect(emailService.sendEmail).not.toHaveBeenCalled();
    expect(res.message.direction).toBe(EmailDirection.INTERNAL_NOTE);
    expect(res.delivery).toBeNull();
  });
});
