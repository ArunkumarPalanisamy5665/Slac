import {
  IsNotEmpty,
  IsString,
  IsOptional,
  Matches,
  MaxLength,
  MinLength,
  IsEnum,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { WorkspaceRole } from "@prisma/client";

export class CreateWorkspaceDto {
  @ApiProperty({ example: "Acme Corp" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name!: string;

  @ApiProperty({ example: "acme-corp" })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(30)
  @Matches(/^[a-z0-9-]+$/, {
    message:
      "slug may only contain lowercase alphanumeric characters and hyphens",
  })
  slug!: string;

  @ApiPropertyOptional({ example: "https://example.com/logo.png" })
  @IsOptional()
  @IsString()
  iconUrl?: string;
}

export class UpdateWorkspaceDto {
  @ApiPropertyOptional({ example: "Acme Global" })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  name?: string;

  @ApiPropertyOptional({ example: "https://example.com/new-logo.png" })
  @IsOptional()
  @IsString()
  iconUrl?: string;
}

export class UpdateMemberRoleDto {
  @ApiProperty({ enum: WorkspaceRole, example: WorkspaceRole.ADMIN })
  @IsEnum(WorkspaceRole, { message: "Invalid workspace role" })
  role!: WorkspaceRole;
}

export class TransferOwnershipDto {
  @ApiProperty({ example: "uuid-of-new-owner" })
  @IsString()
  @IsNotEmpty()
  newOwnerId!: string;
}
