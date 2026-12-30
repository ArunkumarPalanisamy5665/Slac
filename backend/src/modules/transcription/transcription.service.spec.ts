import { Test, TestingModule } from "@nestjs/testing";
import { ConfigService } from "@nestjs/config";
import { NotFoundException } from "@nestjs/common";
import { TranscriptStatus } from "@prisma/client";
import { TranscriptionService } from "./transcription.service";
import { PrismaService } from "../../database/prisma.service";

describe("TranscriptionService", () => {
  let service: TranscriptionService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      attachment: {
        findUnique: jest.fn(),
      },
      voiceTranscript: {
        findUnique: jest.fn(),
        upsert: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockImplementation(({ data }: any) => ({
          id: "tr-1",
          ...data,
        })),
      },
    };

    const configService: Partial<ConfigService> = {
      get: jest.fn(() => undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TranscriptionService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<TranscriptionService>(TranscriptionService);
  });

  it("uses console fallback when no STT key is configured", async () => {
    expect(service.getActiveProvider()).toBe("console");
    prisma.attachment.findUnique.mockResolvedValue({ id: "att-1" });

    const res = await service.transcribeAttachment("att-1", "ta-IN");
    expect(res.status).toBe(TranscriptStatus.COMPLETED);
    expect(res.provider).toBe("console");
    expect(res.language).toBe("ta-IN");
  });

  it("throws NotFoundException when attachment does not exist", async () => {
    prisma.attachment.findUnique.mockResolvedValue(null);
    await expect(service.transcribeAttachment("missing")).rejects.toThrow(
      NotFoundException,
    );
  });
});
