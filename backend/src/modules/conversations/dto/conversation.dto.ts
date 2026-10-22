import {
  IsNotEmpty,
  IsString,
  IsArray,
  ArrayMinSize,
  IsOptional,
  MaxLength,
  IsEnum,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { GroupRole } from "@prisma/client";

export class CreateDirectConversationDto {
  @ApiProperty({ example: "uuid-of-recipient-user" })
  @IsString()
  @IsNotEmpty()
  recipientId!: string;
}

export class CreateGroupConversationDto {
  @ApiProperty({ example: "Project Alpha Squad" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;

  @ApiProperty({
    example: ["uuid-user-1", "uuid-user-2"],
    description: "List of user IDs to include in the group chat",
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  memberIds!: string[];
}

export class UpdateGroupConversationDto {
  @ApiProperty({ example: "Project Alpha Final Deliverable" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;
}

export class AddGroupMembersDto {
  @ApiProperty({ example: ["uuid-user-3", "uuid-user-4"] })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  memberIds!: string[];
}

export class UpdateGroupMemberRoleDto {
  @ApiProperty({ enum: GroupRole, example: GroupRole.ADMIN })
  @IsEnum(GroupRole)
  role!: GroupRole;
}
