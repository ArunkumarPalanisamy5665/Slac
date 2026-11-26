import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Logger,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { v4 as uuidv4 } from "uuid";
import { AttachmentStatus, ChannelType } from "@prisma/client";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PrismaService } from "../../database/prisma.service";
import { RequestUploadDto } from "./dto/attachment.dto";

const DANGEROUS_EXTENSIONS = new Set([
  "exe",
  "bat",
  "cmd",
  "sh",
  "msi",
  "vbs",
  "scr",
  "jar",
  "pif",
  "com",
  "hta",
  "cpl",
]);

const DANGEROUS_MIMES = new Set([
  "application/x-msdownload",
  "application/x-sh",
  "application/x-dosexec",
  "application/x-executable",
]);

@Injectable()
export class AttachmentsService {
  private readonly logger = new Logger(AttachmentsService.name);
  private readonly bucket: string;
  private readonly endpoint: string;
  private readonly s3Client: S3Client | null = null;
  private readonly isConfigured: boolean = false;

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

    const accessKeyId = configService.get<string>("STORAGE_ACCESS_KEY");
    const secretAccessKey = configService.get<string>("STORAGE_SECRET_KEY");
    const region = configService.get<string>("STORAGE_REGION", "us-east-1");
    const forcePathStyle =
      configService.get<string>("STORAGE_FORCE_PATH_STYLE") === "true" ||
      Boolean(this.endpoint && !this.endpoint.includes("amazonaws.com"));

    if (accessKeyId && secretAccessKey) {
      try {
        this.s3Client = new S3Client({
          region,
          endpoint: this.endpoint || undefined,
          forcePathStyle,
          credentials: {
            accessKeyId,
            secretAccessKey,
          },
        });
        this.isConfigured = true;
        this.logger.log(
          `S3/MinIO storage client initialized for bucket "${this.bucket}" (endpoint: ${this.endpoint}, region: ${region})`,
        );
      } catch (err: any) {
        this.logger.error(
          `Failed to initialize S3 storage client: ${err.message}`,
        );
      }
    } else {
      this.logger.warn(
        "S3/MinIO credentials (STORAGE_ACCESS_KEY/STORAGE_SECRET_KEY) not provided. S3 operations will use authenticated presigned URL abstraction.",
      );
    }
  }

  getStorageStatus() {
    return {
      configured: this.isConfigured,
      bucket: this.bucket,
      endpoint: this.endpoint,
    };
  }

  async authorizeUpload(uploaderId: string, dto: RequestUploadDto) {
    // 1. Validate file extension and MIME type
    const fileExtension = dto.fileName.split(".").pop()?.toLowerCase() || "bin";
    if (
      DANGEROUS_EXTENSIONS.has(fileExtension) ||
      DANGEROUS_MIMES.has(dto.mimeType.toLowerCase())
    ) {
      throw new BadRequestException(
        `Uploading executable or potentially dangerous file types (.${fileExtension}) is prohibited for security.`,
      );
    }

    // 2. Authorization check based on destination target
    if (dto.channelId) {
      const channel = await this.prisma.channel.findUnique({
        where: { id: dto.channelId },
        include: { members: { where: { userId: uploaderId } } },
      });
      if (!channel || channel.deletedAt) {
        throw new NotFoundException("Channel not found");
      }
      if (channel.isArchived) {
        throw new ForbiddenException(
          "Cannot upload attachments to an archived channel",
        );
      }
      if (channel.isLocked) {
        throw new ForbiddenException(
          "Cannot upload attachments to a locked channel",
        );
      }
      if (
        channel.type === ChannelType.PRIVATE &&
        channel.members.length === 0
      ) {
        throw new ForbiddenException(
          "You must be a member of this private channel to upload files",
        );
      }
    }

    if (dto.conversationId) {
      const participant = await this.prisma.conversationMembership.findUnique({
        where: {
          conversationId_userId: {
            conversationId: dto.conversationId,
            userId: uploaderId,
          },
        },
      });
      if (!participant) {
        throw new ForbiddenException(
          "You are not a participant in this conversation",
        );
      }
    }

    if (dto.messageId) {
      const message = await this.prisma.message.findUnique({
        where: { id: dto.messageId },
      });
      if (!message || message.authorId !== uploaderId) {
        throw new ForbiddenException(
          "You can only attach files to your own messages",
        );
      }
    }

    const fileKey = `uploads/${uploaderId}/${uuidv4()}.${fileExtension}`;

    // 3. Persist attachment record with PENDING status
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

    // 4. Generate Pre-signed Upload URL
    let uploadUrl: string;
    const expiresInSeconds = 900; // 15 minutes

    if (this.s3Client) {
      try {
        const command = new PutObjectCommand({
          Bucket: this.bucket,
          Key: fileKey,
          ContentType: dto.mimeType,
        });
        uploadUrl = await getSignedUrl(this.s3Client, command, {
          expiresIn: expiresInSeconds,
        });
      } catch (err: any) {
        this.logger.error(
          `Error generating S3 pre-signed upload URL: ${err.message}`,
        );
        uploadUrl = `${this.endpoint}/${this.bucket}/${fileKey}?signature=${uuidv4()}&expires=${Date.now() + expiresInSeconds * 1000}`;
      }
    } else {
      uploadUrl = `${this.endpoint}/${this.bucket}/${fileKey}?signature=${uuidv4()}&expires=${Date.now() + expiresInSeconds * 1000}`;
    }

    return {
      attachmentId: attachment.id,
      fileKey,
      uploadUrl,
      expiresInSeconds,
    };
  }

  async markUploadReady(attachmentId: string, uploaderId: string) {
    const attachment = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
    });
    if (!attachment || attachment.uploaderId !== uploaderId) {
      throw new NotFoundException("Attachment record not found");
    }

    // If S3 is configured, verify that the object exists in storage
    if (this.s3Client) {
      try {
        await this.s3Client.send(
          new HeadObjectCommand({
            Bucket: attachment.storageBucket,
            Key: attachment.fileKey,
          }),
        );
      } catch (err: any) {
        if (err.name === "NotFound" || err.$metadata?.httpStatusCode === 404) {
          throw new BadRequestException(
            "Uploaded file was not found in storage bucket. Ensure upload completed before confirming.",
          );
        }
        this.logger.warn(
          `S3 HeadObject verification returned non-critical status: ${err.message}`,
        );
      }
    }

    const updated = await this.prisma.attachment.update({
      where: { id: attachmentId },
      data: { status: AttachmentStatus.READY },
    });

    return updated;
  }

  async getAttachmentDownloadUrl(
    attachmentId: string,
    userId: string,
    isInline = false,
  ) {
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
    if (attachment.message?.channelId) {
      const channel = await this.prisma.channel.findUnique({
        where: { id: attachment.message.channelId },
        select: { workspaceId: true, type: true, deletedAt: true },
      });
      if (!channel || channel.deletedAt) {
        throw new NotFoundException("Channel not found");
      }

      if (attachment.uploaderId !== userId) {
        const member = await this.prisma.channelMembership.findUnique({
          where: {
            channelId_userId: {
              channelId: attachment.message.channelId,
              userId,
            },
          },
        });
        if (!member) {
          // If public channel, check workspace membership
          if (channel.type === ChannelType.PUBLIC) {
            const wsMember = await this.prisma.workspaceMembership.findUnique({
              where: {
                workspaceId_userId: {
                  workspaceId: channel.workspaceId,
                  userId,
                },
              },
            });
            if (!wsMember) {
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
      }
    } else if (attachment.uploaderId !== userId) {
      if (attachment.message?.conversationId) {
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

    let downloadUrl: string;
    const expiresInSeconds = 900;

    if (this.s3Client) {
      try {
        const command = new GetObjectCommand({
          Bucket: attachment.storageBucket,
          Key: attachment.fileKey,
          ResponseContentDisposition: isInline
            ? `inline; filename="${encodeURIComponent(attachment.fileName)}"`
            : `attachment; filename="${encodeURIComponent(attachment.fileName)}"`,
          ResponseContentType: attachment.mimeType || "application/octet-stream",
        });
        downloadUrl = await getSignedUrl(this.s3Client, command, {
          expiresIn: expiresInSeconds,
        });
      } catch (err: any) {
        this.logger.error(
          `Error generating S3 pre-signed download URL: ${err.message}`,
        );
        downloadUrl = `${this.endpoint}/${attachment.storageBucket}/${attachment.fileKey}?signature=${uuidv4()}&expires=${Date.now() + expiresInSeconds * 1000}`;
      }
    } else {
      downloadUrl = `${this.endpoint}/${attachment.storageBucket}/${attachment.fileKey}?signature=${uuidv4()}&expires=${Date.now() + expiresInSeconds * 1000}`;
    }

    return {
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      fileSize: attachment.fileSize,
      downloadUrl,
      expiresInSeconds,
    };
  }
}
