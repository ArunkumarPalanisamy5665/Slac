import { Test, TestingModule } from "@nestjs/testing";
import { ConfigService } from "@nestjs/config";
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { AttachmentsService } from "./attachments.service";
import { PrismaService } from "../../database/prisma.service";
import { AttachmentStatus, ChannelType } from "@prisma/client";

describe("AttachmentsService", () => {
  let service: AttachmentsService;
  let prisma: any;
  let configService: any;

  beforeEach(async () => {
    prisma = {
      channel: { findUnique: jest.fn() },
      conversationMembership: { findUnique: jest.fn() },
      channelMembership: { findUnique: jest.fn() },
      workspaceMembership: { findUnique: jest.fn() },
      attachment: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      message: { findUnique: jest.fn() },
    };

    configService = {
      get: jest.fn((key: string, defaultValue?: string) => {
        if (key === "STORAGE_BUCKET") return "test-bucket";
        if (key === "STORAGE_ENDPOINT") return "http://localhost:9000";
        return defaultValue;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttachmentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<AttachmentsService>(AttachmentsService);
  });

  it("should reject dangerous file types (.exe, .sh)", async () => {
    await expect(
      service.authorizeUpload("user-1", {
        fileName: "malware.exe",
        fileSize: 1024,
        mimeType: "application/x-msdownload",
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.authorizeUpload("user-1", {
        fileName: "script.sh",
        fileSize: 1024,
        mimeType: "application/x-sh",
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("should reject upload if user is not member of private channel", async () => {
    prisma.channel.findUnique.mockResolvedValue({
      id: "chan-1",
      type: ChannelType.PRIVATE,
      members: [],
    });

    await expect(
      service.authorizeUpload("user-1", {
        fileName: "report.pdf",
        fileSize: 5000,
        mimeType: "application/pdf",
        channelId: "chan-1",
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it("should authorize upload and return pre-signed URL for valid file", async () => {
    prisma.channel.findUnique.mockResolvedValue({
      id: "chan-1",
      type: ChannelType.PUBLIC,
      members: [],
    });

    const fakeAttachment = {
      id: "att-1",
      fileName: "design.png",
      fileSize: 2048,
      mimeType: "image/png",
      fileKey: "uploads/user-1/uuid.png",
      storageBucket: "test-bucket",
      status: AttachmentStatus.PENDING,
    };
    prisma.attachment.create.mockResolvedValue(fakeAttachment);

    const result = await service.authorizeUpload("user-1", {
      fileName: "design.png",
      fileSize: 2048,
      mimeType: "image/png",
      channelId: "chan-1",
    });

    expect(result.attachmentId).toBe("att-1");
    expect(result.uploadUrl).toBeDefined();
    expect(result.expiresInSeconds).toBe(900);
  });

  it("should reject download url if user is not authorized to access file", async () => {
    prisma.attachment.findUnique.mockResolvedValue({
      id: "att-1",
      uploaderId: "other-user",
      status: AttachmentStatus.READY,
      storageBucket: "test-bucket",
      fileKey: "uploads/other/file.pdf",
      fileName: "file.pdf",
      message: { channelId: "chan-private", conversationId: null },
    });

    prisma.channelMembership.findUnique.mockResolvedValue(null);
    prisma.channel.findUnique.mockResolvedValue({
      id: "chan-private",
      type: ChannelType.PRIVATE,
      workspaceId: "ws-1",
    });

    await expect(
      service.getAttachmentDownloadUrl("att-1", "user-1"),
    ).rejects.toThrow(ForbiddenException);
  });

  it("should return download URL for uploader or authorized channel member", async () => {
    prisma.attachment.findUnique.mockResolvedValue({
      id: "att-1",
      uploaderId: "user-1",
      status: AttachmentStatus.READY,
      storageBucket: "test-bucket",
      fileKey: "uploads/user-1/file.pdf",
      fileName: "file.pdf",
      mimeType: "application/pdf",
      fileSize: 5000,
      message: null,
    });

    const result = await service.getAttachmentDownloadUrl("att-1", "user-1");
    expect(result.downloadUrl).toBeDefined();
    expect(result.fileName).toBe("file.pdf");
  });
});
