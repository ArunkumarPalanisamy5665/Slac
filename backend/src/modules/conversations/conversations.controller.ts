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
import { ConversationsService } from "./conversations.service";
import {
  CreateDirectConversationDto,
  CreateGroupConversationDto,
  UpdateGroupConversationDto,
  AddGroupMembersDto,
  UpdateGroupMemberRoleDto,
} from "./dto/conversation.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { WorkspaceRoleGuard } from "../../common/guards/workspace-role.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Conversations")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  @Post("workspaces/:workspaceId/conversations/direct")
  @UseGuards(WorkspaceRoleGuard)
  @ApiOperation({ summary: "Get or create direct 1-on-1 conversation" })
  async createDirect(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: CreateDirectConversationDto,
  ) {
    const conversation =
      await this.conversationsService.getOrCreateDirectConversation(
        workspaceId,
        userId,
        dto,
      );
    return {
      message: "Direct conversation ready",
      data: conversation,
    };
  }

  @Post("workspaces/:workspaceId/conversations/group")
  @UseGuards(WorkspaceRoleGuard)
  @ApiOperation({ summary: "Create group conversation" })
  async createGroup(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: CreateGroupConversationDto,
  ) {
    const conversation =
      await this.conversationsService.createGroupConversation(
        workspaceId,
        userId,
        dto,
      );
    return {
      message: "Group conversation created successfully",
      data: conversation,
    };
  }

  @Get("workspaces/:workspaceId/conversations")
  @UseGuards(WorkspaceRoleGuard)
  @ApiOperation({ summary: "List user conversations in workspace" })
  async listConversations(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
  ) {
    const conversations = await this.conversationsService.listUserConversations(
      workspaceId,
      userId,
    );
    return {
      message: "Conversations retrieved successfully",
      data: conversations,
    };
  }

  @Get("conversations/:conversationId")
  @ApiOperation({ summary: "Get conversation details and participants" })
  async getConversation(
    @Param("conversationId") conversationId: string,
    @CurrentUser("id") userId: string,
  ) {
    const conversation = await this.conversationsService.getConversationById(
      conversationId,
      userId,
    );
    return {
      message: "Conversation details retrieved successfully",
      data: conversation,
    };
  }

  @Patch("conversations/:conversationId")
  @ApiOperation({ summary: "Update group conversation title (Admin only)" })
  async updateGroup(
    @Param("conversationId") conversationId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: UpdateGroupConversationDto,
  ) {
    const updated = await this.conversationsService.updateGroupConversation(
      conversationId,
      userId,
      dto,
    );
    return {
      message: "Group conversation updated successfully",
      data: updated,
    };
  }

  @Post("conversations/:conversationId/members")
  @ApiOperation({ summary: "Add members to group conversation (Admin only)" })
  async addMembers(
    @Param("conversationId") conversationId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: AddGroupMembersDto,
  ) {
    const result = await this.conversationsService.addGroupMembers(
      conversationId,
      userId,
      dto,
    );
    return {
      message: "Members added to group successfully",
      data: result,
    };
  }

  @Delete("conversations/:conversationId/members/:targetUserId")
  @ApiOperation({ summary: "Remove member or leave group conversation" })
  async removeMember(
    @Param("conversationId") conversationId: string,
    @Param("targetUserId") targetUserId: string,
    @CurrentUser("id") actorId: string,
  ) {
    const result = await this.conversationsService.removeGroupMember(
      conversationId,
      actorId,
      targetUserId,
    );
    return {
      message: "Member removed from group successfully",
      data: result,
    };
  }

  @Patch("conversations/:conversationId/members/:targetUserId/role")
  @ApiOperation({ summary: "Promote or demote group admin" })
  async updateMemberRole(
    @Param("conversationId") conversationId: string,
    @Param("targetUserId") targetUserId: string,
    @CurrentUser("id") actorId: string,
    @Body() dto: UpdateGroupMemberRoleDto,
  ) {
    const result = await this.conversationsService.updateGroupMemberRole(
      conversationId,
      actorId,
      targetUserId,
      dto,
    );
    return {
      message: "Group member role updated successfully",
      data: result,
    };
  }
}
