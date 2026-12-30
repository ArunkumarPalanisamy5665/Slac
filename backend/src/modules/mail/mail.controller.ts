import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Headers,
  UnauthorizedException,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import * as crypto from "crypto";
import { MailService } from "./mail.service";
import {
  ComposeEmailDto,
  CreateEmailAccountDto,
  InboundEmailWebhookDto,
  ReplyEmailDto,
  UpdateThreadDto,
} from "./dto/mail.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";

@ApiTags("Mail")
@Controller()
export class MailController {
  constructor(
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
  ) {}

  @Get("workspaces/:workspaceId/mail/accounts")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "List personal and shared email accounts in workspace" })
  async listAccounts(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
  ) {
    const accounts = await this.mailService.listAccounts(workspaceId, userId);
    return { message: "Email accounts retrieved", data: accounts };
  }

  @Post("workspaces/:workspaceId/mail/accounts")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "Add a personal or shared team email account" })
  async createAccount(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: CreateEmailAccountDto,
  ) {
    const account = await this.mailService.createAccount(workspaceId, userId, dto);
    return { message: "Email account created", data: account };
  }

  @Get("workspaces/:workspaceId/mail/threads")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "List email threads by folder" })
  async listThreads(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
    @Query("folder") folder: "inbox" | "shared" | "assigned" | "sent" | "closed" = "inbox",
    @Query("q") search?: string,
  ) {
    const threads = await this.mailService.listThreads(
      workspaceId,
      userId,
      folder,
      search,
    );
    return { message: "Email threads retrieved", data: threads };
  }

  @Get("workspaces/:workspaceId/mail/threads/:threadId")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "Get full email thread with messages & internal notes" })
  async getThread(
    @Param("workspaceId") workspaceId: string,
    @Param("threadId") threadId: string,
    @CurrentUser("id") userId: string,
  ) {
    const thread = await this.mailService.getThread(workspaceId, userId, threadId);
    return { message: "Email thread retrieved", data: thread };
  }

  @Post("workspaces/:workspaceId/mail/send")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "Compose and send a new email thread" })
  async composeEmail(
    @Param("workspaceId") workspaceId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: ComposeEmailDto,
  ) {
    const result = await this.mailService.composeEmail(workspaceId, userId, dto);
    return { message: "Email sent", data: result };
  }

  @Post("workspaces/:workspaceId/mail/threads/:threadId/reply")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "Reply to an email thread or add an internal team note" })
  async replyToThread(
    @Param("workspaceId") workspaceId: string,
    @Param("threadId") threadId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: ReplyEmailDto,
  ) {
    const result = await this.mailService.replyToThread(
      workspaceId,
      userId,
      threadId,
      dto,
    );
    return {
      message: dto.isInternalNote ? "Internal note added" : "Reply sent",
      data: result,
    };
  }

  @Patch("workspaces/:workspaceId/mail/threads/:threadId")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "Update email thread status, unread flag, assignee, or linked channel" })
  async updateThread(
    @Param("workspaceId") workspaceId: string,
    @Param("threadId") threadId: string,
    @CurrentUser("id") userId: string,
    @Body() dto: UpdateThreadDto,
  ) {
    const updated = await this.mailService.updateThread(
      workspaceId,
      userId,
      threadId,
      dto,
    );
    return { message: "Email thread updated", data: updated };
  }

  @Public()
  @Post("webhooks/email/inbound")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Receive inbound email webhook events (Resend/gateway)" })
  async handleInboundWebhook(
    @Body() dto: InboundEmailWebhookDto,
    @Headers("x-webhook-secret") providedSecret?: string,
  ) {
    const configuredSecret = this.configService.get<string>("EMAIL_WEBHOOK_SECRET");
    if (configuredSecret) {
      const expected = Buffer.from(configuredSecret);
      const actual = Buffer.from(providedSecret || "");
      if (
        expected.length !== actual.length ||
        !crypto.timingSafeEqual(expected, actual)
      ) {
        throw new UnauthorizedException("Invalid webhook secret");
      }
    }

    const result = await this.mailService.handleInboundWebhook(dto);
    return { message: "Inbound email processed", data: result };
  }
}
