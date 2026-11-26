import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { CallsService } from "./calls.service";
import { GenerateAgoraTokenDto } from "./dto/generate-agora-token.dto";
import { InitiateCallDto } from "./dto/initiate-call.dto";
import { RespondCallDto } from "./dto/respond-call.dto";
import { StartHuddleDto } from "./dto/huddle.dto";

@ApiTags("Calls & Huddles")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("calls")
export class CallsController {
  constructor(private readonly callsService: CallsService) {}

  @Post("agora-token")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Generate or renew Agora RTC token with channel authorization" })
  @ApiResponse({ status: 200, description: "Agora token generated successfully" })
  async generateToken(
    @CurrentUser("id") userId: string,
    @Body() dto: GenerateAgoraTokenDto,
  ) {
    return this.callsService.generateAgoraToken(userId, dto);
  }

  @Post("initiate")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Initiate a 1-on-1 audio or video call" })
  @ApiResponse({ status: 201, description: "Call initiated and token generated" })
  async initiateCall(
    @CurrentUser("id") userId: string,
    @Body() dto: InitiateCallDto,
  ) {
    return this.callsService.initiateCall(userId, dto);
  }

  @Post(":id/accept")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Accept an incoming 1-on-1 call" })
  @ApiResponse({ status: 200, description: "Call accepted and token generated" })
  async acceptCall(
    @CurrentUser("id") userId: string,
    @Param("id") callId: string,
  ) {
    return this.callsService.acceptCall(callId, userId);
  }

  @Post(":id/reject")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Decline an incoming 1-on-1 call" })
  @ApiResponse({ status: 200, description: "Call rejected" })
  async rejectCall(
    @CurrentUser("id") userId: string,
    @Param("id") callId: string,
    @Body() dto?: RespondCallDto,
  ) {
    return this.callsService.rejectCall(callId, userId, dto);
  }

  @Post(":id/end")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "End an active 1-on-1 call" })
  @ApiResponse({ status: 200, description: "Call terminated and duration calculated" })
  async endCall(
    @CurrentUser("id") userId: string,
    @Param("id") callId: string,
    @Body() dto?: RespondCallDto,
  ) {
    return this.callsService.endCall(callId, userId, dto);
  }

  @Get("history")
  @ApiOperation({ summary: "Retrieve call history for the authenticated user" })
  @ApiResponse({ status: 200, description: "List of past calls" })
  async getCallHistory(
    @CurrentUser("id") userId: string,
    @Query("limit") limit?: number,
  ) {
    return this.callsService.getCallHistory(userId, limit ? Number(limit) : 20);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get single call session details" })
  @ApiResponse({ status: 200, description: "Call session details" })
  async getCall(
    @CurrentUser("id") userId: string,
    @Param("id") callId: string,
  ) {
    return this.callsService.getCall(callId, userId);
  }

  @Post("meetings/huddle/start")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Start or join a workspace channel huddle" })
  @ApiResponse({ status: 200, description: "Joined channel huddle with Agora token" })
  async startOrJoinHuddle(
    @CurrentUser("id") userId: string,
    @Body() dto: StartHuddleDto,
  ) {
    return this.callsService.startOrJoinHuddle(userId, dto);
  }

  @Post("meetings/huddle/:meetingId/leave")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Leave a channel huddle" })
  @ApiResponse({ status: 200, description: "Left huddle" })
  async leaveHuddle(
    @CurrentUser("id") userId: string,
    @Param("meetingId") meetingId: string,
  ) {
    return this.callsService.leaveHuddle(meetingId, userId);
  }

  @Get("meetings/huddle/:channelId")
  @ApiOperation({ summary: "Get active huddle information for a channel" })
  @ApiResponse({ status: 200, description: "Active huddle details" })
  async getActiveHuddle(
    @CurrentUser("id") userId: string,
    @Param("channelId") channelId: string,
  ) {
    return this.callsService.getActiveHuddle(channelId, userId);
  }
}
