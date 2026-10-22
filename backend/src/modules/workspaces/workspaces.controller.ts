import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { WorkspaceRole } from "@prisma/client";
import { WorkspacesService } from "./workspaces.service";
import {
  CreateWorkspaceDto,
  UpdateWorkspaceDto,
  UpdateMemberRoleDto,
  TransferOwnershipDto,
} from "./dto/workspace.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { WorkspaceRoleGuard } from "../../common/guards/workspace-role.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Workspaces")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, WorkspaceRoleGuard)
@Controller("workspaces")
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  @Post()
  @ApiOperation({ summary: "Create a new workspace" })
  async createWorkspace(
    @CurrentUser("id") userId: string,
    @Body() dto: CreateWorkspaceDto,
  ) {
    const workspace = await this.workspacesService.createWorkspace(userId, dto);
    return {
      message: "Workspace created successfully",
      data: workspace,
    };
  }

  @Get()
  @ApiOperation({ summary: "List workspaces for current user" })
  async listUserWorkspaces(@CurrentUser("id") userId: string) {
    const workspaces = await this.workspacesService.listUserWorkspaces(userId);
    return {
      message: "Workspaces retrieved successfully",
      data: workspaces,
    };
  }

  @Get(":workspaceId")
  @ApiOperation({ summary: "Get workspace details" })
  async getWorkspace(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
  ) {
    const workspace = await this.workspacesService.getWorkspaceById(
      workspaceId,
      userId,
    );
    return {
      message: "Workspace retrieved successfully",
      data: workspace,
    };
  }

  @Patch(":workspaceId")
  @Roles(WorkspaceRole.OWNER, WorkspaceRole.ADMIN)
  @ApiOperation({ summary: "Update workspace metadata (Admin/Owner)" })
  async updateWorkspace(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: UpdateWorkspaceDto,
  ) {
    const workspace = await this.workspacesService.updateWorkspace(
      workspaceId,
      userId,
      dto,
    );
    return {
      message: "Workspace updated successfully",
      data: workspace,
    };
  }

  @Delete(":workspaceId")
  @Roles(WorkspaceRole.OWNER)
  @ApiOperation({ summary: "Archive workspace (Owner only)" })
  async archiveWorkspace(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
  ) {
    const workspace = await this.workspacesService.archiveWorkspace(
      workspaceId,
      userId,
    );
    return {
      message: "Workspace archived successfully",
      data: workspace,
    };
  }

  @Post(":workspaceId/transfer-ownership")
  @Roles(WorkspaceRole.OWNER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Transfer workspace ownership (Owner only)" })
  async transferOwnership(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: TransferOwnershipDto,
  ) {
    const result = await this.workspacesService.transferOwnership(
      workspaceId,
      userId,
      dto,
    );
    return {
      message: result.message,
      data: null,
    };
  }

  @Get(":workspaceId/members")
  @ApiOperation({ summary: "List workspace members with pagination" })
  async listMembers(
    @Param("workspaceId") workspaceId: string,
    @Query("cursor") cursor?: string,
    @Query("limit") limit = 50,
  ) {
    const result = await this.workspacesService.listMembers(
      workspaceId,
      cursor,
      Number(limit),
    );
    return {
      message: "Members retrieved successfully",
      data: result.members,
      meta: { nextCursor: result.nextCursor },
    };
  }

  @Patch(":workspaceId/members/:targetUserId/role")
  @Roles(WorkspaceRole.OWNER, WorkspaceRole.ADMIN)
  @ApiOperation({ summary: "Update member role (Admin/Owner)" })
  async updateMemberRole(
    @Param("workspaceId") workspaceId: string,
    @Param("targetUserId") targetUserId: string,
    @CurrentUser("id") actorId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    const result = await this.workspacesService.updateMemberRole(
      workspaceId,
      actorId,
      targetUserId,
      dto,
    );
    return {
      message: "Member role updated successfully",
      data: result,
    };
  }

  @Delete(":workspaceId/members/:targetUserId")
  @ApiOperation({ summary: "Remove member or leave workspace" })
  async removeMember(
    @Param("workspaceId") workspaceId: string,
    @Param("targetUserId") targetUserId: string,
    @CurrentUser("id") actorId: string,
  ) {
    const result = await this.workspacesService.removeMember(
      workspaceId,
      actorId,
      targetUserId,
    );
    return {
      message: "Member removed successfully",
      data: result,
    };
  }
}
