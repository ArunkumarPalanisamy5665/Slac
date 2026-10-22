import { IsOptional, IsString, MaxLength } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: "Jordan Doe" })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  displayName?: string;

  @ApiPropertyOptional({ example: "https://example.com/avatar.png" })
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiPropertyOptional({ example: "Working from home ☕" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  statusText?: string;
}

export class UpdatePrivacyDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  showOnlinePresence?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  showLastSeen?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  showReadReceipts?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  allowNearbyDiscovery?: boolean;
}
