import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  Query,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { AttachmentsService } from "./attachments.service";
import { RequestUploadDto } from "./dto/attachment.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("Attachments")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("attachments")
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post("authorize-upload")
  @ApiOperation({ summary: "Request pre-signed upload URL for attachment" })
  async authorizeUpload(
    @CurrentUser("id") userId: string,
    @Body() dto: RequestUploadDto,
  ) {
    const result = await this.attachmentsService.authorizeUpload(userId, dto);
    return {
      message: "Upload authorization generated",
      data: result,
    };
  }

  @Post(":attachmentId/complete")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Mark file upload completed" })
  async completeUpload(
    @Param("attachmentId") attachmentId: string,
    @CurrentUser("id") userId: string,
  ) {
    const result = await this.attachmentsService.markUploadReady(
      attachmentId,
      userId,
    );
    return {
      message: "Upload confirmed ready",
      data: result,
    };
  }

  @Get(":attachmentId/download-url")
  @ApiOperation({ summary: "Get secure download URL for attachment" })
  async getDownloadUrl(
    @Param("attachmentId") attachmentId: string,
    @CurrentUser("id") userId: string,
    @Query("inline") inline?: string,
  ) {
    const result = await this.attachmentsService.getAttachmentDownloadUrl(
      attachmentId,
      userId,
      inline === "true" || inline === "1",
    );
    return {
      message: "Download URL retrieved",
      data: result,
    };
  }
}
