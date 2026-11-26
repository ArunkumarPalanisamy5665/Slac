import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";

export class RespondCallDto {
  @ApiPropertyOptional({ description: "Optional decline or termination reason" })
  @IsString()
  @IsOptional()
  @MaxLength(128)
  reason?: string;
}
