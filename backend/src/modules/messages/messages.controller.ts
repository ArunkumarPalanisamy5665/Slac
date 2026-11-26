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
import { MessagesService } from "./messages.service";
import {
  SendMessageDto,
  EditMessageDto,
  AddReactionDto,
  MarkReadDto,
} from "./dto/message.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Messages")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post("channels/:channelId/messages")
  @ApiOperation({ summary: "Send message to channel" })
  async sendChannelMessage(
    @Param("channelId") channelId: string,
    @CurrentUser("id") authorId: string,
    @Body() dto: SendMessageDto,
  ) {
    const message = await this.messagesService.sendChannelMessage(
      channelId,
      authorId,
      dto,
    );
    return {
      message: "Message sent successfully",
      data: message,
    };
  }

  @Get("channels/:channelId/messages")
  @ApiOperation({ summary: "Get paginated channel message history" })
  async getChannelMessages(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
    @Query("cursor") cursor?: string,
    @Query("limit") limit = 50,
  ) {
    const result = await this.messagesService.getChannelMessages(
      channelId,
      userId,
      cursor,
      Number(limit),
    );
    return {
      message: "Messages retrieved successfully",
      data: result.messages,
      meta: {
        nextCursor: result.nextCursor,
        readReceipts: (result as any).readReceipts || [],
      },
    };
  }

  @Post("conversations/:conversationId/messages")
  @ApiOperation({ summary: "Send direct or group conversation message" })
  async sendConversationMessage(
    @Param("conversationId") conversationId: string,
    @CurrentUser("id") authorId: string,
    @Body() dto: SendMessageDto,
  ) {
    const message = await this.messagesService.sendConversationMessage(
      conversationId,
      authorId,
      dto,
    );
    return {
      message: "Message sent successfully",
      data: message,
    };
  }

  @Get("conversations/:conversationId/messages")
  @ApiOperation({ summary: "Get paginated conversation message history" })
  async getConversationMessages(
    @Param("conversationId") conversationId: string,
    @CurrentUser("id") userId: string,
    @Query("cursor") cursor?: string,
    @Query("limit") limit = 50,
  ) {
    const result = await this.messagesService.getConversationMessages(
      conversationId,
      userId,
      cursor,
      Number(limit),
    );
    return {
      message: "Messages retrieved successfully",
      data: result.messages,
      meta: {
        nextCursor: result.nextCursor,
        readReceipts: (result as any).readReceipts || [],
      },
    };
  }

  @Patch("messages/:messageId")
  @ApiOperation({ summary: "Edit message content (Author only)" })
  async editMessage(
    @Param("messageId") messageId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: EditMessageDto,
  ) {
    const message = await this.messagesService.editMessage(
      messageId,
      userId,
      dto,
    );
    return {
      message: "Message edited successfully",
      data: message,
    };
  }

  @Delete("messages/:messageId")
  @ApiOperation({ summary: "Soft-delete message" })
  async deleteMessage(
    @Param("messageId") messageId: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.messagesService.deleteMessage(messageId, userId);
    return {
      message: "Message deleted successfully",
      data: result,
    };
  }

  @Post("messages/:messageId/reactions")
  @ApiOperation({ summary: "Add reaction emoji to message" })
  async addReaction(
    @Param("messageId") messageId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: AddReactionDto,
  ) {
    const reaction = await this.messagesService.addReaction(
      messageId,
      userId,
      dto,
    );
    return {
      message: "Reaction added",
      data: reaction,
    };
  }

  @Delete("messages/:messageId/reactions/:emoji")
  @ApiOperation({ summary: "Remove reaction from message" })
  async removeReaction(
    @Param("messageId") messageId: string,
    @Param("emoji") emoji: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.messagesService.removeReaction(
      messageId,
      userId,
      decodeURIComponent(emoji),
    );
    return {
      message: "Reaction removed",
      data: result,
    };
  }

  @Post("channels/:channelId/read")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Update channel read receipt" })
  async markChannelRead(
    @Param("channelId") channelId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: MarkReadDto,
  ) {
    const result = await this.messagesService.markChannelRead(
      channelId,
      userId,
      dto,
    );
    return {
      message: "Read receipt updated",
      data: result,
    };
  }

  @Post("conversations/:conversationId/read")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Update conversation read receipt" })
  async markConversationRead(
    @Param("conversationId") conversationId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: MarkReadDto,
  ) {
    const result = await this.messagesService.markConversationRead(
      conversationId,
      userId,
      dto,
    );
    return {
      message: "Read receipt updated",
      data: result,
    };
  }
}
