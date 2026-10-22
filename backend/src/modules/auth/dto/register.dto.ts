import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  MaxLength,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class RegisterDto {
  @ApiProperty({ example: "user@example.com" })
  @IsEmail({}, { message: "email must be a valid email address" })
  @IsNotEmpty({ message: "email is required" })
  email!: string;

  @ApiProperty({ example: "SecurePassword123!", minLength: 8 })
  @IsString()
  @MinLength(8, { message: "password must be at least 8 characters long" })
  @MaxLength(64, { message: "password must not exceed 64 characters" })
  password!: string;

  @ApiProperty({ example: "Alex Smith" })
  @IsString()
  @IsNotEmpty({ message: "displayName is required" })
  @MaxLength(50)
  displayName!: string;
}
