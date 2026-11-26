import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { ChannelsService } from "./channels.service";
import {
  CreateChannelDto,
  UpdateChannelDto,
  AddChannelMemberDto,
  AddChannelMembersBatchDto,
  BulkAddWorkspaceMembersDto,
  UpdateChannelMemberRoleDto,
} from "./dto/channel.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { WorkspaceRoleGuard } from "../../common/guards/workspace-role.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Channels")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class ChannelsController {
  constructor(private readonly channelsService: ChannelsService) {}

  @Post("workspaces/:workspaceId/channels")
  @UseGuards(WorkspaceRoleGuard)
  @ApiOperation({ summary: "Create a new channel in a workspace" })
  async createChannel(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: CreateChannelDto,
  ) {
    const channel = await this.channelsService.createChannel(
      workspaceId,
      userId,
      dto,
    );
    return {
      message: "Channel created successfully",
      data: channel,
    };
  }

  @Get("workspaces/:workspaceId/channels")
  @UseGuards(WorkspaceRoleGuard)
  @ApiOperation({ summary: "List accessible channels in a workspace" })
  async listChannels(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
  ) {
    const channels = await this.channelsService.listChannels(
      workspaceId,
      userId,
    );
    return {
      message: "Channels retrieved successfully",
      data: channels,
    };
  }

  @Get("channels/:channelId")
  @ApiOperation({ summary: "Get channel details" })
  async getChannel(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
  ) {
    const channel = await this.channelsService.getChannelById(
      channelId,
      userId,
    );
    return {
      message: "Channel retrieved successfully",
      data: channel,
    };
  }

  @Patch("channels/:channelId")
  @ApiOperation({ summary: "Update channel metadata (Admin only)" })
  async updateChannel(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: UpdateChannelDto,
  ) {
    const channel = await this.channelsService.updateChannel(
      channelId,
      userId,
      dto,
    );
    return {
      message: "Channel updated successfully",
      data: channel,
    };
  }

  @Post("channels/:channelId/join")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Join a public channel" })
  async joinChannel(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.channelsService.joinChannel(channelId, userId);
    return {
      message: "Joined channel successfully",
      data: result,
    };
  }

  @Post("channels/:channelId/leave")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Leave a channel" })
  async leaveChannel(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.channelsService.leaveChannel(channelId, userId);
    return {
      message: "Left channel successfully",
      data: result,
    };
  }

  @Get("channels/:channelId/members")
  @ApiOperation({ summary: "List channel members" })
  async listMembers(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
  ) {
    const members = await this.channelsService.listMembers(channelId, userId);
    return {
      message: "Channel members retrieved successfully",
      data: members,
    };
  }

  @Post("channels/:channelId/members")
  @ApiOperation({ summary: "Add single member to channel (Admin only)" })
  async addMember(
    @Param("channelId") channelId: string,
    @CurrentUser("id") actorId: string,
    @Body() dto: AddChannelMemberDto,
  ) {
    const result = await this.channelsService.addMember(
      channelId,
      actorId,
      dto,
    );
    return {
      message: "Member added to channel successfully",
      data: result,
    };
  }

  @Post("channels/:channelId/members/batch")
  @ApiOperation({
    summary: "Add multiple selected members in a single operation",
  })
  async addMembersBatch(
    @Param("channelId") channelId: string,
    @CurrentUser("id") actorId: string,
    @Body() dto: AddChannelMembersBatchDto,
  ) {
    const result = await this.channelsService.addMembersBatch(
      channelId,
      actorId,
      dto,
    );
    return {
      message: "Batch member addition processed successfully",
      data: result,
    };
  }

  @Post("channels/:channelId/members/bulk-workspace")
  @ApiOperation({
    summary: "Bulk-add eligible workspace members to channel",
  })
  async addEligibleMembersBulk(
    @Param("channelId") channelId: string,
    @CurrentUser("id") actorId: string,
    @Body() dto: BulkAddWorkspaceMembersDto,
  ) {
    const result = await this.channelsService.addEligibleMembersBulk(
      channelId,
      actorId,
      dto,
    );
    return {
      message: "Bulk addition of workspace members processed successfully",
      data: result,
    };
  }

  @Patch("channels/:channelId/members/:targetUserId/role")
  @ApiOperation({ summary: "Promote or demote channel admin/member" })
  async updateMemberRole(
    @Param("channelId") channelId: string,
    @Param("targetUserId") targetUserId: string,
    @CurrentUser("id") actorId: string,
    @Body() dto: UpdateChannelMemberRoleDto,
  ) {
    const result = await this.channelsService.updateMemberRole(
      channelId,
      actorId,
      targetUserId,
      dto,
    );
    return {
      message: "Channel member role updated successfully",
      data: result,
    };
  }

  @Delete("channels/:channelId/members/:targetUserId")
  @ApiOperation({ summary: "Remove member from channel" })
  async removeMember(
    @Param("channelId") channelId: string,
    @Param("targetUserId") targetUserId: string,
    @CurrentUser("id") actorId: string,
  ) {
    const result = await this.channelsService.removeMember(
      channelId,
      actorId,
      targetUserId,
    );
    return {
      message: "Member removed from channel successfully",
      data: result,
    };
  }

  @Post("channels/:channelId/archive")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Archive a channel (Admin only)" })
  async archiveChannel(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.channelsService.archiveChannel(channelId, userId);
    return {
      message: "Channel archived successfully",
      data: result,
    };
  }

  @Post("channels/:channelId/unarchive")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Unarchive a channel (Admin only)" })
  async unarchiveChannel(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.channelsService.unarchiveChannel(
      channelId,
      userId,
    );
    return {
      message: "Channel unarchived successfully",
      data: result,
    };
  }

  @Post("channels/:channelId/lock")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Lock a channel (Admin only)" })
  async lockChannel(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.channelsService.lockChannel(channelId, userId);
    return {
      message: "Channel locked successfully",
      data: result,
    };
  }

  @Post("channels/:channelId/unlock")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Unlock a channel (Admin only)" })
  async unlockChannel(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.channelsService.unlockChannel(channelId, userId);
    return {
      message: "Channel unlocked successfully",
      data: result,
    };
  }

  @Delete("channels/:channelId")
  @ApiOperation({
    summary:
      "Soft-delete a channel according to retention policy (Workspace Owner/Admin or Creator only)",
  })
  async deleteChannel(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.channelsService.deleteChannel(channelId, userId);
    return {
      message: "Channel deleted successfully",
      data: result,
    };
  }
}
