import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { v4 as uuidv4 } from "uuid";
import { AttachmentStatus } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { RequestUploadDto } from "./dto/attachment.dto";

@Injectable()
export class AttachmentsService {
  private readonly bucket: string;
  private readonly endpoint: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    this.bucket = configService.get<string>(
      "STORAGE_BUCKET",
      "slac-attachments",
    );
    this.endpoint = configService.get<string>(
      "STORAGE_ENDPOINT",
      "http://localhost:9000",
    );
  }

  async authorizeUpload(uploaderId: string, dto: RequestUploadDto) {
    const fileExtension = dto.fileName.split(".").pop() || "bin";
    const fileKey = `uploads/${uploaderId}/${uuidv4()}.${fileExtension}`;

    const attachment = await this.prisma.attachment.create({
      data: {
        uploaderId,
        messageId: dto.messageId,
        fileName: dto.fileName,
        fileSize: dto.fileSize,
        mimeType: dto.mimeType,
        fileKey,
        storageBucket: this.bucket,
        status: AttachmentStatus.PENDING,
      },
    });

    // Generate pre-signed upload URL abstraction
    const uploadUrl = `${this.endpoint}/${this.bucket}/${fileKey}?signature=${uuidv4()}`;

    return {
      attachmentId: attachment.id,
      fileKey,
      uploadUrl,
      expiresInSeconds: 900,
    };
  }

  async markUploadReady(attachmentId: string, uploaderId: string) {
    const attachment = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
    });
    if (!attachment || attachment.uploaderId !== uploaderId) {
      throw new NotFoundException("Attachment record not found");
    }

    const updated = await this.prisma.attachment.update({
      where: { id: attachmentId },
      data: { status: AttachmentStatus.READY },
    });

    return updated;
  }

  async getAttachmentDownloadUrl(attachmentId: string, userId: string) {
    const attachment = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
      include: {
        message: {
          select: {
            channelId: true,
            conversationId: true,
          },
        },
      },
    });
    if (!attachment || attachment.status !== AttachmentStatus.READY) {
      throw new NotFoundException("Attachment file not found or not ready");
    }

    // Authorization check
    if (attachment.uploaderId !== userId) {
      if (attachment.message?.channelId) {
        const member = await this.prisma.channelMembership.findUnique({
          where: {
            channelId_userId: {
              channelId: attachment.message.channelId,
              userId,
            },
          },
        });
        if (!member) {
          throw new ForbiddenException(
            "Not authorized to access this attachment",
          );
        }
      } else if (attachment.message?.conversationId) {
        const participant = await this.prisma.conversationMembership.findUnique(
          {
            where: {
              conversationId_userId: {
                conversationId: attachment.message.conversationId,
                userId,
              },
            },
          },
        );
        if (!participant) {
          throw new ForbiddenException(
            "Not authorized to access this attachment",
          );
        }
      } else {
        throw new ForbiddenException(
          "Not authorized to access this attachment",
        );
      }
    }

    const downloadUrl = `${this.endpoint}/${attachment.storageBucket}/${attachment.fileKey}`;
    return {
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      fileSize: attachment.fileSize,
      downloadUrl,
    };
  }
}
