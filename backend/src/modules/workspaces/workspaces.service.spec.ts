import { Test, TestingModule } from "@nestjs/testing";
import { ForbiddenException, ConflictException } from "@nestjs/common";
import { WorkspaceRole } from "@prisma/client";
import { WorkspacesService } from "./workspaces.service";
import { PrismaService } from "../../database/prisma.service";

describe("WorkspacesService Unit Tests", () => {
  let service: WorkspacesService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      workspace: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      workspaceMembership: {
        create: jest.fn(),
        findUnique: jest.fn(),
        delete: jest.fn(),
      },
      channel: { create: jest.fn() },
      channelMembership: { create: jest.fn() },
      auditLog: { create: jest.fn() },
      $transaction: jest.fn((cb) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkspacesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<WorkspacesService>(WorkspacesService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  describe("createWorkspace", () => {
    it("should throw ConflictException if slug exists", async () => {
      prisma.workspace.findUnique.mockResolvedValue({ id: "1", slug: "acme" });

      await expect(
        service.createWorkspace("user-1", { name: "Acme", slug: "acme" }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe("removeMember", () => {
    it("should protect workspace owner from removal", async () => {
      prisma.workspace.findUnique.mockResolvedValue({
        id: "ws-1",
        ownerId: "owner-id",
      });

      await expect(
        service.removeMember("ws-1", "admin-id", "owner-id"),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
