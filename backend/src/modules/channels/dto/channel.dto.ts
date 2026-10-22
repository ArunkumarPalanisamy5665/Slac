import {
  IsNotEmpty,
  IsString,
  IsOptional,
  IsEnum,
  Matches,
  MaxLength,
  MinLength,
  IsBoolean,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ChannelType, ChannelRole } from "@prisma/client";

export class CreateChannelDto {
  @ApiProperty({ example: "engineering" })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[a-z0-9_-]+$/, {
    message:
      "channel name may only contain lowercase letters, numbers, underscores, and dashes",
  })
  name!: string;

  @ApiPropertyOptional({ example: "All engineering discussions and updates" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  topic?: string;

  @ApiPropertyOptional({ enum: ChannelType, default: ChannelType.PUBLIC })
  @IsOptional()
  @IsEnum(ChannelType)
  type?: ChannelType;
}

export class UpdateChannelDto {
  @ApiPropertyOptional({ example: "eng-team" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[a-z0-9_-]+$/)
  name?: string;

  @ApiPropertyOptional({ example: "New channel topic" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  topic?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;
}

export class AddChannelMemberDto {
  @ApiProperty({ example: "uuid-of-user-to-add" })
  @IsString()
  @IsNotEmpty()
  userId!: string;

  @ApiPropertyOptional({ enum: ChannelRole, default: ChannelRole.MEMBER })
  @IsOptional()
  @IsEnum(ChannelRole)
  role?: ChannelRole;
}
