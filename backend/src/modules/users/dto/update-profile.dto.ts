import { IsOptional, IsString, MaxLength, IsBoolean } from "class-validator";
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
  @MaxLength(2000000)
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
  @IsBoolean()
  showOnlinePresence?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  showLastSeen?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  showReadReceipts?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  allowNearbyDiscovery?: boolean;
}
