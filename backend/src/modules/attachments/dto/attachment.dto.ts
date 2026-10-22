import {
  IsNotEmpty,
  IsString,
  IsNumber,
  IsOptional,
  Max,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

export class RequestUploadDto {
  @ApiProperty({ example: "quarterly-report.pdf" })
  @IsString()
  @IsNotEmpty()
  fileName!: string;

  @ApiProperty({
    example: 1048576,
    description: "File size in bytes (max 50MB)",
  })
  @IsNumber()
  @Max(MAX_FILE_SIZE, { message: "File size exceeds maximum limit of 50MB" })
  fileSize!: number;

  @ApiProperty({ example: "application/pdf" })
  @IsString()
  @IsNotEmpty()
  mimeType!: string;

  @ApiPropertyOptional({ example: "uuid-of-message" })
  @IsOptional()
  @IsString()
  messageId?: string;

  @ApiPropertyOptional({ example: "uuid-of-channel" })
  @IsOptional()
  @IsString()
  channelId?: string;

  @ApiPropertyOptional({ example: "uuid-of-conversation" })
  @IsOptional()
  @IsString()
  conversationId?: string;
}
