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
  @ApiOperation({ summary: "Add member to private channel (Admin only)" })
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
}
