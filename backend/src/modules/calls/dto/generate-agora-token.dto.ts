import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsNotEmpty, IsOptional, IsString, IsEnum, MaxLength } from "class-validator";

export enum AgoraRole {
  PUBLISHER = "publisher",
  SUBSCRIBER = "subscriber",
}

export class GenerateAgoraTokenDto {
  @ApiProperty({ description: "Agora channel name (e.g. slac_call_xxx or slac_huddle_xxx)" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  channelName!: string;

  @ApiPropertyOptional({ description: "Call session ID (if 1-on-1 call)" })
  @IsString()
  @IsOptional()
  callId?: string;

  @ApiPropertyOptional({ description: "Meeting session ID (if group call or huddle)" })
  @IsString()
  @IsOptional()
  meetingId?: string;

  @ApiPropertyOptional({ enum: AgoraRole, default: AgoraRole.PUBLISHER })
  @IsEnum(AgoraRole)
  @IsOptional()
  role?: AgoraRole = AgoraRole.PUBLISHER;
}
