import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { DomainStatus, WorkspaceRole } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { EmailService } from "../email/email.service";
import {
  CreateDomainDto,
  CreateRoutingRuleDto,
} from "./dto/domains.dto";
import * as dns from "dns";

@Injectable()
export class DomainsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
  ) {}

  private async ensureAdminOrOwner(workspaceId: string, userId: string) {
    const member = await this.prisma.workspaceMembership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!member) {
      throw new ForbiddenException("You are not a member of this workspace");
    }
    if (
      member.role !== WorkspaceRole.OWNER &&
      member.role !== WorkspaceRole.ADMIN
    ) {
      throw new ForbiddenException(
        "Only workspace owners and admins can manage domains",
      );
    }
    return member;
  }

  private async ensureMember(workspaceId: string, userId: string) {
    const member = await this.prisma.workspaceMembership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
    if (!member) {
      throw new ForbiddenException("You are not a member of this workspace");
    }
    return member;
  }

  private buildDefaultDnsRecords(domain: string) {
    const mxRecord = `10 inbound.slac.app`;
    const spfRecord = `v=spf1 include:_spf.resend.com ~all`;
    const dkimRecords = [
      {
        record: "DKIM",
        name: `resend._domainkey.${domain}`,
        type: "TXT",
        value: "p=pending-verification-from-provider",
        status: "pending",
      },
      {
        record: "SPF",
        name: domain,
        type: "TXT",
        value: spfRecord,
        status: "pending",
      },
      {
        record: "MX",
        name: domain,
        type: "MX",
        priority: 10,
        value: "inbound.slac.app",
        status: "pending",
      },
    ];
    return { mxRecord, spfRecord, dkimRecords };
  }

  async listDomains(workspaceId: string, userId: string) {
    await this.ensureMember(workspaceId, userId);
    return this.prisma.customDomain.findMany({
      where: { workspaceId },
      include: {
        routingRules: {
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
    });
  }

  async addDomain(workspaceId: string, userId: string, dto: CreateDomainDto) {
    await this.ensureAdminOrOwner(workspaceId, userId);
    const domain = dto.domain.toLowerCase().trim();

    const existing = await this.prisma.customDomain.findUnique({
      where: { domain },
    });
    if (existing) {
      throw new ConflictException(`Domain ${domain} is already registered`);
    }

    const defaults = this.buildDefaultDnsRecords(domain);
    let providerDomainId: string | undefined;
    let status: DomainStatus = DomainStatus.PENDING;
    let dkimRecordsJson: any = defaults.dkimRecords;

    const resendAdapter = this.emailService.getResendAdapter();
    if (resendAdapter.isConfigured()) {
      try {
        const providerRes = await resendAdapter.registerDomain(domain);
        providerDomainId = providerRes.providerDomainId;
        status =
          providerRes.status === "VERIFIED"
            ? DomainStatus.VERIFIED
            : DomainStatus.PENDING;
        if (providerRes.records?.length > 0) {
          dkimRecordsJson = providerRes.records;
        }
      } catch {
        // Keep PENDING with default DNS instructions if provider call fails
      }
    }

    return this.prisma.customDomain.create({
      data: {
        workspaceId,
        domain,
        status,
        providerDomainId,
        mxRecord: defaults.mxRecord,
        spfRecord: defaults.spfRecord,
        dkimRecordsJson,
        isPrimary: Boolean(dto.isPrimary),
      },
      include: { routingRules: true },
    });
  }

  async verifyDomain(workspaceId: string, userId: string, domainId: string) {
    await this.ensureAdminOrOwner(workspaceId, userId);

    const record = await this.prisma.customDomain.findFirst({
      where: { id: domainId, workspaceId },
    });
    if (!record) {
      throw new NotFoundException("Domain not found");
    }

    let nextStatus: DomainStatus = DomainStatus.PENDING;
    let updatedRecords: any = record.dkimRecordsJson;

    const resendAdapter = this.emailService.getResendAdapter();
    if (resendAdapter.isConfigured() && record.providerDomainId) {
      const providerRes = await resendAdapter.verifyDomain(record.providerDomainId);
      nextStatus =
        providerRes.status === "VERIFIED"
          ? DomainStatus.VERIFIED
          : providerRes.status === "FAILED"
            ? DomainStatus.FAILED
            : DomainStatus.PENDING;
      if (providerRes.records?.length > 0) {
        updatedRecords = providerRes.records;
      }
    } else {
      // Live Node.js DNS TXT/MX check fallback for self-hosters / dev
      try {
        const [mxResults, txtResults] = await Promise.all([
          dns.promises.resolveMx(record.domain).catch(() => []),
          dns.promises.resolveTxt(record.domain).catch(() => []),
        ]);
        const hasMx = mxResults.length > 0;
        const hasSpf = txtResults.some((chunks) =>
          chunks.join("").toLowerCase().includes("v=spf1"),
        );
        nextStatus =
          hasMx && hasSpf ? DomainStatus.VERIFIED : DomainStatus.PENDING;
      } catch {
        nextStatus = DomainStatus.PENDING;
      }
    }

    return this.prisma.customDomain.update({
      where: { id: record.id },
      data: {
        status: nextStatus,
        dkimRecordsJson: updatedRecords,
        verifiedAt: nextStatus === DomainStatus.VERIFIED ? new Date() : null,
      },
      include: { routingRules: true },
    });
  }

  async deleteDomain(workspaceId: string, userId: string, domainId: string) {
    await this.ensureAdminOrOwner(workspaceId, userId);
    const existing = await this.prisma.customDomain.findFirst({
      where: { id: domainId, workspaceId },
    });
    if (!existing) {
      throw new NotFoundException("Domain not found");
    }
    await this.prisma.customDomain.delete({ where: { id: domainId } });
    return { deleted: true };
  }

  async addRoutingRule(
    workspaceId: string,
    userId: string,
    domainId: string,
    dto: CreateRoutingRuleDto,
  ) {
    await this.ensureAdminOrOwner(workspaceId, userId);
    const domain = await this.prisma.customDomain.findFirst({
      where: { id: domainId, workspaceId },
    });
    if (!domain) {
      throw new NotFoundException("Domain not found");
    }

    const matchAddress = dto.matchAddress.toLowerCase().trim();
    return this.prisma.domainRoutingRule.create({
      data: {
        domainId: domain.id,
        matchAddress,
        targetType: dto.targetType,
        targetId: dto.targetId,
        autoReplyEnabled: Boolean(dto.autoReplyEnabled),
        active: true,
      },
    });
  }

  async toggleRoutingRule(
    workspaceId: string,
    userId: string,
    ruleId: string,
    active: boolean,
  ) {
    await this.ensureAdminOrOwner(workspaceId, userId);
    const rule = await this.prisma.domainRoutingRule.findUnique({
      where: { id: ruleId },
      include: { domain: { select: { workspaceId: true } } },
    });
    if (!rule || rule.domain.workspaceId !== workspaceId) {
      throw new NotFoundException("Routing rule not found");
    }
    return this.prisma.domainRoutingRule.update({
      where: { id: ruleId },
      data: { active },
    });
  }

  async deleteRoutingRule(workspaceId: string, userId: string, ruleId: string) {
    await this.ensureAdminOrOwner(workspaceId, userId);
    const rule = await this.prisma.domainRoutingRule.findUnique({
      where: { id: ruleId },
      include: { domain: { select: { workspaceId: true } } },
    });
    if (!rule || rule.domain.workspaceId !== workspaceId) {
      throw new NotFoundException("Routing rule not found");
    }
    await this.prisma.domainRoutingRule.delete({ where: { id: ruleId } });
    return { deleted: true };
  }
}
