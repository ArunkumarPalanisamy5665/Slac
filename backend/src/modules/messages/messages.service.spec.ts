import { Test, TestingModule } from "@nestjs/testing";
import { ForbiddenException, BadRequestException } from "@nestjs/common";
import { MessagesService } from "./messages.service";
import { PrismaService } from "../../database/prisma.service";

describe("MessagesService Unit Tests", () => {
  let service: MessagesService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      channel: {
        findUnique: jest.fn().mockResolvedValue({
          id: "chan-1",
          isArchived: false,
          isLocked: false,
          deletedAt: null,
        }),
      },
      channelMembership: { findUnique: jest.fn() },
      conversationMembership: { findUnique: jest.fn() },
      message: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      conversation: { update: jest.fn() },
      $transaction: jest.fn((promises) => Promise.all(promises)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
  });

  it("should reject posting to channel if user is not a member", async () => {
    prisma.channelMembership.findUnique.mockResolvedValue(null);

    await expect(
      service.sendChannelMessage("chan-1", "user-1", { content: "hello" }),
    ).rejects.toThrow(ForbiddenException);
  });

  it("should reject posting if channel is archived", async () => {
    prisma.channel.findUnique.mockResolvedValue({
      id: "chan-1",
      isArchived: true,
      isLocked: false,
      deletedAt: null,
    });

    await expect(
      service.sendChannelMessage("chan-1", "user-1", { content: "hello" }),
    ).rejects.toThrow(ForbiddenException);
  });

  it("should reject posting if channel is locked", async () => {
    prisma.channel.findUnique.mockResolvedValue({
      id: "chan-1",
      isArchived: false,
      isLocked: true,
      deletedAt: null,
    });

    await expect(
      service.sendChannelMessage("chan-1", "user-1", { content: "hello" }),
    ).rejects.toThrow(ForbiddenException);
  });

  it("should return existing message on duplicate clientMessageId (idempotency)", async () => {
    prisma.channelMembership.findUnique.mockResolvedValue({ id: "mem-1" });
    const existingMsg = {
      id: "msg-1",
      content: "hello",
      clientMessageId: "idemp-1",
    };
    prisma.message.findFirst.mockResolvedValue(existingMsg);

    const result = await service.sendChannelMessage("chan-1", "user-1", {
      content: "hello",
      clientMessageId: "idemp-1",
    });

    expect(result).toEqual(existingMsg);
    expect(prisma.message.create).not.toHaveBeenCalled();
  });
});
