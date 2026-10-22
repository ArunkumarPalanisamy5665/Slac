import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsOptional,
  IsBoolean,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class LoginDto {
  @ApiProperty({ example: "user@example.com" })
  @IsEmail({}, { message: "email must be a valid email address" })
  @IsNotEmpty({ message: "email is required" })
  email!: string;

  @ApiProperty({ example: "SecurePassword123!" })
  @IsString()
  @IsNotEmpty({ message: "password is required" })
  password!: string;

  @ApiPropertyOptional({
    example: true,
    description: "True if mobile client requesting tokens in body",
  })
  @IsOptional()
  @IsBoolean()
  isMobile?: boolean;

  @ApiPropertyOptional({ example: "iPhone 15 Pro, iOS 18" })
  @IsOptional()
  @IsString()
  deviceInfo?: string;
}
