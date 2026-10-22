import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  Max,
  IsBoolean,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class ShareLocationDto {
  @ApiPropertyOptional({ example: "uuid-channel" })
  @IsOptional()
  @IsString()
  channelId?: string;

  @ApiPropertyOptional({ example: "uuid-conversation" })
  @IsOptional()
  @IsString()
  conversationId?: string;

  @ApiProperty({ example: 37.7749 })
  @IsNumber()
  @Min(-90, { message: "latitude must be between -90 and 90" })
  @Max(90, { message: "latitude must be between -90 and 90" })
  latitude!: number;

  @ApiProperty({ example: -122.4194 })
  @IsNumber()
  @Min(-180, { message: "longitude must be between -180 and 180" })
  @Max(180, { message: "longitude must be between -180 and 180" })
  longitude!: number;

  @ApiPropertyOptional({ example: "Headquarters Office, Room 4B" })
  @IsOptional()
  @IsString()
  label?: string;

  @ApiPropertyOptional({
    example: 10.5,
    description: "Accuracy radius in meters",
  })
  @IsOptional()
  @IsNumber()
  accuracy?: number;
}

export class NearbyDiscoveryOptInDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  enabled!: boolean;

  @ApiPropertyOptional({ example: 5, description: "Radius in km" })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(50)
  radiusKm?: number;
}
