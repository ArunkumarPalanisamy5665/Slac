import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsNotEmpty, IsOptional, IsString, IsEnum } from "class-validator";
import { CallType } from "@prisma/client";

export class InitiateCallDto {
  @ApiProperty({ description: "Target recipient user ID" })
  @IsString()
  @IsNotEmpty()
  receiverId!: string;

  @ApiPropertyOptional({ description: "Optional conversation ID for direct messaging context" })
  @IsString()
  @IsOptional()
  conversationId?: string;

  @ApiPropertyOptional({ enum: CallType, default: CallType.AUDIO })
  @IsEnum(CallType)
  @IsOptional()
  callType?: CallType = CallType.AUDIO;
}
