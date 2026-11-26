import {
  IsEmail,
  IsNotEmpty,
  IsEnum,
  IsOptional,
  IsString,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { WorkspaceRole } from "@prisma/client";

export class CreateInvitationDto {
  @ApiProperty({ example: "colleague@example.com" })
  @IsEmail({}, { message: "email must be a valid email address" })
  @IsNotEmpty()
  email!: string;

  @ApiPropertyOptional({ enum: WorkspaceRole, default: WorkspaceRole.MEMBER })
  @IsOptional()
  @IsEnum(WorkspaceRole)
  role?: WorkspaceRole;
}

export class AcceptInvitationDto {
  @ApiProperty({ description: "Unguessable invitation token string" })
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiPropertyOptional({
    description: "Optional intended workspace ID to validate against",
  })
  @IsOptional()
  @IsString()
  workspaceId?: string;
}
