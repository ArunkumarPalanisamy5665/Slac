import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString } from "class-validator";

export class StartHuddleDto {
  @ApiProperty({ description: "Channel ID to start or join huddle in" })
  @IsString()
  @IsNotEmpty()
  channelId!: string;

  @ApiProperty({ description: "Workspace ID of the channel" })
  @IsString()
  @IsNotEmpty()
  workspaceId!: string;
}
