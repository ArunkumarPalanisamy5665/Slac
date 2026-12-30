import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsArray, IsEmail, IsString, MinLength } from "class-validator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ConversionsService } from "./conversions.service";

class EmailToChannelDto {
  @IsString()
  @MinLength(1)
  channelId!: string;
}

class ChatToEmailDto {
  @IsArray()
  @IsEmail({}, { each: true })
  to!: string[];

  @IsString()
  @MinLength(1)
  subject!: string;
}

@ApiTags("Thread Conversions")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("workspaces/:workspaceId/conversions")
export class ConversionsController {
  constructor(private readonly conversionsService: ConversionsService) {}

  @Get()
  @ApiOperation({ summary: "List recent Chat <-> Email conversions" })
  async list(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
  ) {
    const data = await this.conversionsService.listConversions(workspaceId, userId);
    return { message: "Conversions retrieved", data };
  }

  @Post("email/:threadId/to-channel")
  @ApiOperation({ summary: "Convert an email thread into a channel discussion" })
  async emailToChannel(
    @Param("workspaceId") workspaceId: string,
    @Param("threadId") threadId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: EmailToChannelDto,
  ) {
    const data = await this.conversionsService.convertEmailToChannel(
      workspaceId,
      userId,
      threadId,
      dto.channelId,
    );
    return { message: "Email escalated to channel", data };
  }

  @Post("chat/:messageId/to-email")
  @ApiOperation({ summary: "Convert a chat message/thread into an outbound email thread" })
  async chatToEmail(
    @Param("workspaceId") workspaceId: string,
    @Param("messageId") messageId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: ChatToEmailDto,
  ) {
    const data = await this.conversionsService.convertChatToEmail(
      workspaceId,
      userId,
      messageId,
      dto.to,
      dto.subject,
    );
    return { message: "Chat converted to email thread", data };
  }
}
