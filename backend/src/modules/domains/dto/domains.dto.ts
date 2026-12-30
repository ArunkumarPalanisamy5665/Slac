import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from "class-validator";
import { RoutingTargetType } from "@prisma/client";

export class CreateDomainDto {
  @IsString()
  @Matches(/^[a-z0-9.-]+\.[a-z]{2,}$/i, {
    message: "Please provide a valid domain name (e.g. company.com)",
  })
  domain!: string;

  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class CreateRoutingRuleDto {
  @IsString()
  @MinLength(3)
  matchAddress!: string;

  @IsEnum(RoutingTargetType)
  targetType!: RoutingTargetType;

  @IsString()
  @MinLength(1)
  targetId!: string;

  @IsOptional()
  @IsBoolean()
  autoReplyEnabled?: boolean;
}

export class ToggleRoutingRuleDto {
  @IsBoolean()
  active!: boolean;
}
