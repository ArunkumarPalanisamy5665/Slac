import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
} from "class-validator";
import { EmailThreadStatus } from "@prisma/client";

export class CreateEmailAccountDto {
  @IsEmail()
  address!: string;

  @IsString()
  @MinLength(1)
  displayName!: string;

  @IsOptional()
  @IsBoolean()
  isShared?: boolean;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class ComposeEmailDto {
  @IsOptional()
  @IsString()
  accountId?: string;

  @IsArray()
  @IsEmail({}, { each: true })
  to!: string[];

  @IsOptional()
  @IsArray()
  @IsEmail({}, { each: true })
  cc?: string[];

  @IsString()
  @MinLength(1)
  subject!: string;

  @IsString()
  @MinLength(1)
  bodyText!: string;

  @IsOptional()
  @IsString()
  bodyHtml?: string;
}

export class ReplyEmailDto {
  @IsString()
  @MinLength(1)
  bodyText!: string;

  @IsOptional()
  @IsString()
  bodyHtml?: string;

  @IsOptional()
  @IsBoolean()
  isInternalNote?: boolean;
}

export class UpdateThreadDto {
  @IsOptional()
  @IsEnum(EmailThreadStatus)
  status?: EmailThreadStatus;

  @IsOptional()
  @IsBoolean()
  isUnread?: boolean;

  @IsOptional()
  @IsString()
  assignedToId?: string | null;

  @IsOptional()
  @IsString()
  linkedChannelId?: string | null;
}

export class InboundEmailWebhookDto {
  @IsEmail()
  from!: string;

  @IsArray()
  @IsEmail({}, { each: true })
  to!: string[];

  @IsOptional()
  @IsArray()
  @IsEmail({}, { each: true })
  cc?: string[];

  @IsString()
  subject!: string;

  @IsOptional()
  @IsString()
  text?: string;

  @IsOptional()
  @IsString()
  html?: string;

  @IsOptional()
  @IsString()
  messageId?: string;

  @IsOptional()
  @IsString()
  inReplyTo?: string;

  @IsOptional()
  @IsString()
  references?: string;
}
