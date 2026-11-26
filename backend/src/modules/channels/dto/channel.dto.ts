import {
  IsNotEmpty,
  IsString,
  IsOptional,
  IsEnum,
  Matches,
  MaxLength,
  MinLength,
  IsBoolean,
  IsArray,
  ArrayNotEmpty,
  ArrayMaxSize,
  IsInt,
  Min,
  Max,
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

  @ApiPropertyOptional({ example: "All engineering discussions and updates" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @ApiPropertyOptional({ enum: ChannelType, default: ChannelType.PUBLIC })
  @IsOptional()
  @IsEnum(ChannelType)
  type?: ChannelType;

  @ApiPropertyOptional({
    example: false,
    description: "True for private channel, false for public",
  })
  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;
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

  @ApiPropertyOptional({ example: "New channel description" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isLocked?: boolean;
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

export class AddChannelMembersBatchDto {
  @ApiProperty({
    example: ["uuid-1", "uuid-2"],
    description:
      "Array of workspace member user IDs to add (max 100 per request)",
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  userIds!: string[];

  @ApiPropertyOptional({ enum: ChannelRole, default: ChannelRole.MEMBER })
  @IsOptional()
  @IsEnum(ChannelRole)
  role?: ChannelRole;
}

export class BulkAddWorkspaceMembersDto {
  @ApiPropertyOptional({
    enum: ChannelRole,
    default: ChannelRole.MEMBER,
    description: "Role to assign to all eligible added workspace members",
  })
  @IsOptional()
  @IsEnum(ChannelRole)
  role?: ChannelRole;

  @ApiPropertyOptional({
    example: 100,
    default: 100,
    description:
      "Maximum number of eligible members to add in this bulk operation (max 500)",
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

export class UpdateChannelMemberRoleDto {
  @ApiProperty({
    enum: ChannelRole,
    example: ChannelRole.ADMIN,
    description: "New channel role (ADMIN or MEMBER)",
  })
  @IsEnum(ChannelRole)
  @IsNotEmpty()
  role!: ChannelRole;
}
