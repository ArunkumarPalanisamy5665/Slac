import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { DomainsService } from "./domains.service";
import {
  CreateDomainDto,
  CreateRoutingRuleDto,
  ToggleRoutingRuleDto,
} from "./dto/domains.dto";

@ApiTags("Custom Domains")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("workspaces/:workspaceId/domains")
export class DomainsController {
  constructor(private readonly domainsService: DomainsService) {}

  @Get()
  @ApiOperation({ summary: "List custom domains and inbound routing rules" })
  async listDomains(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
  ) {
    const data = await this.domainsService.listDomains(workspaceId, userId);
    return { message: "Domains retrieved", data };
  }

  @Post()
  @ApiOperation({ summary: "Connect a custom @company.com domain" })
  async addDomain(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: CreateDomainDto,
  ) {
    const data = await this.domainsService.addDomain(workspaceId, userId, dto);
    return { message: "Domain registered. Add DNS records to verify.", data };
  }

  @Post(":domainId/verify")
  @ApiOperation({ summary: "Trigger MX/SPF/DKIM verification for a domain" })
  async verifyDomain(
    @Param("workspaceId") workspaceId: string,
    @Param("domainId") domainId: string,
    @CurrentUser("id") userId: string,
  ) {
    const data = await this.domainsService.verifyDomain(
      workspaceId,
      userId,
      domainId,
    );
    return { message: `Domain status: ${data.status}`, data };
  }

  @Delete(":domainId")
  @ApiOperation({ summary: "Remove a custom domain" })
  async deleteDomain(
    @Param("workspaceId") workspaceId: string,
    @Param("domainId") domainId: string,
    @CurrentUser("id") userId: string,
  ) {
    const data = await this.domainsService.deleteDomain(
      workspaceId,
      userId,
      domainId,
    );
    return { message: "Domain removed", data };
  }

  @Post(":domainId/rules")
  @ApiOperation({ summary: "Add an inbound routing rule (e.g. support@ -> #channel)" })
  async addRoutingRule(
    @Param("workspaceId") workspaceId: string,
    @Param("domainId") domainId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: CreateRoutingRuleDto,
  ) {
    const data = await this.domainsService.addRoutingRule(
      workspaceId,
      userId,
      domainId,
      dto,
    );
    return { message: "Routing rule created", data };
  }

  @Patch("rules/:ruleId")
  @ApiOperation({ summary: "Enable or disable a routing rule" })
  async toggleRoutingRule(
    @Param("workspaceId") workspaceId: string,
    @Param("ruleId") ruleId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: ToggleRoutingRuleDto,
  ) {
    const data = await this.domainsService.toggleRoutingRule(
      workspaceId,
      userId,
      ruleId,
      dto.active,
    );
    return { message: "Routing rule updated", data };
  }

  @Delete("rules/:ruleId")
  @ApiOperation({ summary: "Delete a routing rule" })
  async deleteRoutingRule(
    @Param("workspaceId") workspaceId: string,
    @Param("ruleId") ruleId: string,
    @CurrentUser("id") userId: string,
  ) {
    const data = await this.domainsService.deleteRoutingRule(
      workspaceId,
      userId,
      ruleId,
    );
    return { message: "Routing rule deleted", data };
  }
}
