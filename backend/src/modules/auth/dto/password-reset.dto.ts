import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  MaxLength,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class RequestPasswordResetDto {
  @ApiProperty({ example: "user@example.com" })
  @IsEmail()
  @IsNotEmpty()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: "Unguessable reset token sent via email or SMS" })
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({ example: "NewPassword123!", minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(64)
  newPassword!: string;
}
