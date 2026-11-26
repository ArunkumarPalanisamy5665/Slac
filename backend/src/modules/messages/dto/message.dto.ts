import {
  IsNotEmpty,
  IsString,
  IsOptional,
  IsEnum,
  MaxLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MessageType } from "@prisma/client";

export class SendMessageDto {
  @ApiProperty({ example: "Hello everyone! Here is the latest update." })
  @IsString()
  @IsNotEmpty({ message: "content must not be empty" })
  @MaxLength(4000, { message: "content cannot exceed 4000 characters" })
  content!: string;

  @ApiPropertyOptional({ example: "b5a2e6f4-1234-4567-89ab-cdef01234567" })
  @IsOptional()
  @IsString()
  clientMessageId?: string;

  @ApiPropertyOptional({ example: "uuid-of-parent-message" })
  @IsOptional()
  @IsString()
  replyToId?: string;

  @ApiPropertyOptional({ enum: MessageType, default: MessageType.TEXT })
  @IsOptional()
  @IsEnum(MessageType)
  type?: MessageType;

  @ApiPropertyOptional({ type: [String], example: ["att-uuid-1", "att-uuid-2"] })
  @IsOptional()
  attachmentIds?: string[];
}

export class EditMessageDto {
  @ApiProperty({ example: "Updated message content" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  content!: string;
}

export class AddReactionDto {
  @ApiProperty({ example: "👍" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  emoji!: string;
}

export class MarkReadDto {
  @ApiProperty({ example: "uuid-of-last-read-message" })
  @IsString()
  @IsNotEmpty()
  messageId!: string;
}
