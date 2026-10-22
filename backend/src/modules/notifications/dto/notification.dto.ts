import { IsOptional, IsBoolean, IsString } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateNotificationPreferencesDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enablePush?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enableEmail?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  dndEnabled?: boolean;

  @ApiPropertyOptional({ example: "22:00" })
  @IsOptional()
  @IsString()
  dndStart?: string;

  @ApiPropertyOptional({ example: "08:00" })
  @IsOptional()
  @IsString()
  dndEnd?: string;
}
