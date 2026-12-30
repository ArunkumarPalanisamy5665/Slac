import { Test, TestingModule } from "@nestjs/testing";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import { WorkspaceRole, DomainStatus, RoutingTargetType } from "@prisma/client";
import { DomainsService } from "./domains.service";
import { PrismaService } from "../../database/prisma.service";
import { EmailService } from "../email/email.service";

describe("DomainsService", () => {
  let service: DomainsService;
  let prisma: any;
  let emailService: any;

  beforeEach(async () => {
    prisma = {
      workspaceMembership: {
        findUnique: jest.fn().mockResolvedValue({ role: WorkspaceRole.ADMIN }),
      },
      customDomain: {
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      domainRoutingRule: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    emailService = {
      getResendAdapter: jest.fn().mockReturnValue({
        isConfigured: () => false,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DomainsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EmailService, useValue: emailService },
      ],
    }).compile();

    service = module.get<DomainsService>(DomainsService);
  });

  it("registers a domain with default MX/SPF/DKIM records when no provider key is set", async () => {
    prisma.customDomain.create.mockImplementation(({ data }: any) => ({
      id: "dom-1",
      ...data,
      routingRules: [],
    }));

    const res = await service.addDomain("ws-1", "u-1", { domain: "Acme.com" });
    expect(res.domain).toBe("acme.com");
    expect(res.status).toBe(DomainStatus.PENDING);
    expect(Array.isArray(res.dkimRecordsJson)).toBe(true);
  });

  it("rejects duplicate domain registration with ConflictException", async () => {
    prisma.customDomain.findUnique.mockResolvedValue({ id: "dom-1" });
    await expect(
      service.addDomain("ws-1", "u-1", { domain: "acme.com" }),
    ).rejects.toThrow(ConflictException);
  });

  it("blocks non-admin members from adding custom domains", async () => {
    prisma.workspaceMembership.findUnique.mockResolvedValue({
      role: WorkspaceRole.MEMBER,
    });
    await expect(
      service.addDomain("ws-1", "u-2", { domain: "acme.com" }),
    ).rejects.toThrow(ForbiddenException);
  });

  it("creates an inbound routing rule mapping support@ to a channel", async () => {
    prisma.customDomain.findFirst.mockResolvedValue({ id: "dom-1", workspaceId: "ws-1" });
    prisma.domainRoutingRule.create.mockImplementation(({ data }: any) => ({
      id: "rule-1",
      ...data,
    }));

    const rule = await service.addRoutingRule("ws-1", "u-1", "dom-1", {
      matchAddress: "Support@Acme.com",
      targetType: RoutingTargetType.CHANNEL,
      targetId: "chan-support",
    });

    expect(rule.matchAddress).toBe("support@acme.com");
    expect(rule.targetType).toBe(RoutingTargetType.CHANNEL);
  });
});
