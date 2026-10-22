import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { WorkspaceRole } from "@prisma/client";
import { InvitationsService } from "./invitations.service";
import { CreateInvitationDto, AcceptInvitationDto } from "./dto/invitation.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { WorkspaceRoleGuard } from "../../common/guards/workspace-role.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Invitations")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  @Post("workspaces/:workspaceId/invitations")
  @UseGuards(WorkspaceRoleGuard)
  @Roles(WorkspaceRole.OWNER, WorkspaceRole.ADMIN)
  @ApiOperation({ summary: "Create workspace invitation (Admin/Owner)" })
  async createInvitation(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") inviterId: string,
    @Body() dto: CreateInvitationDto,
  ) {
    const invitation = await this.invitationsService.createInvitation(
      workspaceId,
      inviterId,
      dto,
    );
    return {
      message: "Invitation generated successfully",
      data: invitation,
    };
  }

  @Get("workspaces/:workspaceId/invitations")
  @UseGuards(WorkspaceRoleGuard)
  @Roles(WorkspaceRole.OWNER, WorkspaceRole.ADMIN)
  @ApiOperation({ summary: "List pending invitations (Admin/Owner)" })
  async listInvitations(@Param("workspaceId") workspaceId: string) {
    const invitations =
      await this.invitationsService.listWorkspaceInvitations(workspaceId);
    return {
      message: "Invitations retrieved successfully",
      data: invitations,
    };
  }

  @Delete("workspaces/:workspaceId/invitations/:invitationId")
  @UseGuards(WorkspaceRoleGuard)
  @Roles(WorkspaceRole.OWNER, WorkspaceRole.ADMIN)
  @ApiOperation({ summary: "Revoke pending invitation (Admin/Owner)" })
  async revokeInvitation(
    @Param("workspaceId") workspaceId: string,
    @Param("invitationId") invitationId: string,
    @CurrentUser("id") actorId: string,
  ) {
    const result = await this.invitationsService.revokeInvitation(
      workspaceId,
      actorId,
      invitationId,
    );
    return {
      message: "Invitation revoked successfully",
      data: result,
    };
  }

  @Post("invitations/accept")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Accept workspace invitation using token" })
  async acceptInvitation(
    @CurrentUser("id") userId: string,
    @Body() dto: AcceptInvitationDto,
  ) {
    const result = await this.invitationsService.acceptInvitation(
      userId,
      dto.token,
    );
    return {
      message: "Invitation accepted successfully. Welcome to the workspace!",
      data: result,
    };
  }
}
