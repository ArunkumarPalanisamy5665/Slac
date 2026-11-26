import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../database/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { RtcTokenBuilder, RtcRole } from "agora-token";
import { GenerateAgoraTokenDto, AgoraRole } from "./dto/generate-agora-token.dto";
import { InitiateCallDto } from "./dto/initiate-call.dto";
import { RespondCallDto } from "./dto/respond-call.dto";
import { StartHuddleDto } from "./dto/huddle.dto";
import { CallStatus, CallType, MeetingType, ParticipantRole, MessageType } from "@prisma/client";
import { v4 as uuidv4 } from "uuid";

@Injectable()
export class CallsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CallsService.name);
  private readonly appId: string;
  private readonly appCertificate: string;
  private readonly tokenExpirationSeconds: number;
  private reaperInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {
    this.appId = this.configService.get<string>("AGORA_APP_ID") || "test_agora_app_id";
    this.appCertificate =
      this.configService.get<string>("AGORA_APP_CERTIFICATE") || "test_agora_app_certificate";
    this.tokenExpirationSeconds =
      Number(this.configService.get<number>("AGORA_TOKEN_EXPIRATION_SECONDS")) || 3600;
  }

  onModuleInit() {
    this.reaperInterval = setInterval(async () => {
      await this.sweepStaleSessions();
    }, 30000);
  }

  onModuleDestroy() {
    if (this.reaperInterval) {
      clearInterval(this.reaperInterval);
      this.reaperInterval = null;
    }
  }

  private async sweepStaleSessions() {
    try {
      const now = new Date();
      // Ringing timeout: 35 seconds
      const ringingCutoff = new Date(now.getTime() - 35 * 1000);

      // Auto-expire unanswered ringing calls
      const expiredRinging = await this.prisma.call.findMany({
        where: {
          status: CallStatus.RINGING,
          startedAt: { lt: ringingCutoff },
        },
      });

      for (const call of expiredRinging) {
        await this.prisma.call.update({
          where: { id: call.id },
          data: {
            status: CallStatus.MISSED,
            endedAt: now,
            endReason: "no_answer",
          },
        });
        if (this.realtimeGateway?.server) {
          this.realtimeGateway.server.to(`user:${call.callerId}`).emit("call:rejected", {
            callId: call.id,
            calleeId: call.receiverId,
            reason: "no_answer",
          });
          this.realtimeGateway.server.to(`user:${call.receiverId}`).emit("call:ended", {
            callId: call.id,
            reason: "missed",
          });
        }
        await this.postCallSummaryMessage(call, 0, CallStatus.MISSED, "no_answer");
      }

      // Also clean up any abandoned Huddle meetings where all participants left
      const activeMeetings = await this.prisma.meeting.findMany({
        where: {
          endedAt: null,
          meetingType: MeetingType.CHANNEL_HUDDLE,
        },
        include: {
          participants: {
            where: { leftAt: null },
          },
        },
      });

      for (const m of activeMeetings) {
        if (m.participants.length === 0 && now.getTime() - new Date(m.startedAt).getTime() > 60000) {
          await this.prisma.meeting.update({
            where: { id: m.id },
            data: { endedAt: now, status: CallStatus.ENDED },
          });
        }
      }
    } catch (e) {
      this.logger.warn(`Stale sessions sweep error: ${(e as any)?.message}`);
    }
  }

  private formatDuration(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins === 0) return `${secs}s`;
    return `${mins}m ${secs}s`;
  }

  /**
   * Posts an informative call event into the conversation chat history
   * so both caller and callee see the call mentioned in the chat list.
   */
  public async postCallSummaryMessage(
    call: any,
    duration = 0,
    status: CallStatus,
    endReason?: string | null,
  ) {
    if (!call?.conversationId) return;

    try {
      const isVideo = call.callType === CallType.VIDEO;
      const isAnswered = Boolean(call.answeredAt) || duration > 0;
      let text = "";

      if (isAnswered) {
        const durStr = this.formatDuration(duration);
        text = isVideo
          ? `📹 Video call ended • ${durStr}`
          : `📞 Audio call ended • ${durStr}`;
      } else {
        text = isVideo ? `📵 Missed video call` : `📵 Missed audio call`;
      }

      const message = await this.prisma.message.create({
        data: {
          conversationId: call.conversationId,
          authorId: call.callerId,
          content: text,
          type: MessageType.SYSTEM,
        },
        include: {
          author: { select: { id: true, displayName: true, avatarUrl: true } },
          reactions: true,
          attachments: true,
        },
      });

      // Touch conversation updatedAt so it floats to the top of direct messages list
      await this.prisma.conversation
        .update({
          where: { id: call.conversationId },
          data: { updatedAt: new Date() },
        })
        .catch(() => {});

      if (this.realtimeGateway?.server) {
        this.realtimeGateway.server
          .to(`conversation:${call.conversationId}`)
          .emit("message:new", message);

        if (call.callerId) {
          this.realtimeGateway.server
            .to(`user:${call.callerId}`)
            .emit("message:new", message);
        }
        if (call.receiverId) {
          this.realtimeGateway.server
            .to(`user:${call.receiverId}`)
            .emit("message:new", message);
        }
      }
    } catch (err: any) {
      this.logger.warn(`Failed to post call summary message: ${err?.message}`);
    }
  }

  /**
   * Deterministically maps a string UUID into a 32-bit positive integer (1 to 2^31 - 1)
   * Agora RTC requires positive integer UIDs for universal cross-platform compatibility.
   */
  public getIntegerUid(userId: string): number {
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = (hash << 5) - hash + userId.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) || 1;
  }

  /**
   * Generates a secure, short-lived Agora RTC token with authorization check.
   */
  async generateAgoraToken(userId: string, dto: GenerateAgoraTokenDto) {
    const { channelName, callId, meetingId, role = AgoraRole.PUBLISHER } = dto;

    // 1. If callId is provided, verify participant access
    if (callId) {
      const call = await this.prisma.call.findUnique({
        where: { id: callId },
      });
      if (!call) {
        throw new NotFoundException("Call session not found");
      }
      if (call.callerId !== userId && call.receiverId !== userId) {
        throw new ForbiddenException("You are not authorized to join this call");
      }
      if (call.channelName !== channelName) {
        throw new BadRequestException("Channel name mismatch for call session");
      }
    }

    // 2. If meetingId is provided, verify workspace/channel access
    if (meetingId) {
      const meeting = await this.prisma.meeting.findUnique({
        where: { id: meetingId },
        include: { channel: true },
      });
      if (!meeting) {
        throw new NotFoundException("Meeting session not found");
      }
      // Verify workspace membership
      const wsMember = await this.prisma.workspaceMembership.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: meeting.workspaceId,
            userId,
          },
        },
      });
      if (!wsMember) {
        throw new ForbiddenException("Not a member of the meeting workspace");
      }
      // If private channel, verify channel membership
      if (meeting.channel && meeting.channel.type === "PRIVATE") {
        const chMember = await this.prisma.channelMembership.findUnique({
          where: {
            channelId_userId: {
              channelId: meeting.channel.id,
              userId,
            },
          },
        });
        if (!chMember) {
          throw new ForbiddenException("Not authorized for this private channel huddle");
        }
      }
    }

    const uid = this.getIntegerUid(userId);
    const rtcRole = role === AgoraRole.SUBSCRIBER ? RtcRole.SUBSCRIBER : RtcRole.PUBLISHER;
    const privilegeExpireTime = this.tokenExpirationSeconds;

    let token = "";
    try {
      token = RtcTokenBuilder.buildTokenWithUid(
        this.appId,
        this.appCertificate,
        channelName,
        uid,
        rtcRole,
        privilegeExpireTime,
        privilegeExpireTime,
      );
    } catch (err: any) {
      this.logger.error(`Agora token generation failed: ${err.message}`);
      throw new BadRequestException("Failed to generate Agora RTC token");
    }

    const expiresAt = new Date(Date.now() + privilegeExpireTime * 1000).toISOString();

    return {
      appId: this.appId,
      channelName,
      uid,
      token,
      expiresAt,
    };
  }

  /**
   * Initiates a 1-on-1 audio or video call.
   */
  async initiateCall(callerId: string, dto: InitiateCallDto) {
    if (callerId === dto.receiverId) {
      throw new BadRequestException("Cannot call yourself");
    }

    // Verify receiver exists and is active
    const receiver = await this.prisma.user.findUnique({
      where: { id: dto.receiverId },
      select: { id: true, displayName: true, avatarUrl: true, isDeactivated: true },
    });
    if (!receiver || receiver.isDeactivated) {
      throw new NotFoundException("Recipient user not found or deactivated");
    }

    const caller = await this.prisma.user.findUnique({
      where: { id: callerId },
      select: { id: true, displayName: true, avatarUrl: true },
    });
    if (!caller) {
      throw new NotFoundException("Caller profile not found");
    }

    // Auto-expire stale ringing calls (>45s), zombie accepted calls (>1h),
    // and any lingering previous call sessions between this exact caller and receiver
    const now = new Date();
    const staleRingingThreshold = new Date(now.getTime() - 45 * 1000);
    const staleAcceptedThreshold = new Date(now.getTime() - 60 * 60 * 1000);

    await this.prisma.call.updateMany({
      where: {
        OR: [
          { status: CallStatus.RINGING, startedAt: { lt: staleRingingThreshold } },
          { status: CallStatus.ACCEPTED, startedAt: { lt: staleAcceptedThreshold } },
          { callerId, receiverId: dto.receiverId, status: { in: [CallStatus.RINGING, CallStatus.ACCEPTED] } },
          { callerId: dto.receiverId, receiverId: callerId, status: { in: [CallStatus.RINGING, CallStatus.ACCEPTED] } },
        ],
      },
      data: {
        status: CallStatus.ENDED,
        endedAt: now,
      },
    });

    // Check if recipient is genuinely busy in another call with a 3rd party
    const activeCall = await this.prisma.call.findFirst({
      where: {
        OR: [
          { callerId: dto.receiverId, status: { in: [CallStatus.RINGING, CallStatus.ACCEPTED] } },
          { receiverId: dto.receiverId, status: { in: [CallStatus.RINGING, CallStatus.ACCEPTED] } },
        ],
      },
    });

    if (activeCall) {
      // Check if recipient has any connected socket devices
      const recipientSockets = await this.realtimeGateway?.server
        ?.in(`user:${dto.receiverId}`)
        ?.fetchSockets();

      if (!recipientSockets || recipientSockets.length === 0) {
        // Recipient disconnected; auto-clean the orphan session
        await this.prisma.call.update({
          where: { id: activeCall.id },
          data: { status: CallStatus.ENDED, endedAt: now },
        });
      } else {
        return {
          isBusy: true,
          message: "User is currently busy in another call",
        };
      }
    }

    const channelName = `slac_call_${Date.now()}_${uuidv4().substring(0, 8)}`;

    const call = await this.prisma.call.create({
      data: {
        callerId,
        receiverId: dto.receiverId,
        conversationId: dto.conversationId,
        channelName,
        callType: dto.callType || CallType.AUDIO,
        status: CallStatus.RINGING,
      },
      include: {
        caller: { select: { id: true, displayName: true, avatarUrl: true } },
        receiver: { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });

    // Generate token for the caller
    const tokenData = await this.generateAgoraToken(callerId, {
      channelName,
      callId: call.id,
      role: AgoraRole.PUBLISHER,
    });

    // Emit real-time incoming call event to recipient via Socket.IO
    if (this.realtimeGateway?.server) {
      this.realtimeGateway.server.to(`user:${dto.receiverId}`).emit("call:incoming", {
        callId: call.id,
        channelName,
        callType: call.callType,
        isVideo: call.callType === CallType.VIDEO,
        callerId: caller.id,
        callerName: caller.displayName,
        callerAvatar: caller.avatarUrl,
        conversationId: dto.conversationId,
        createdAt: call.startedAt,
      });
    }

    return {
      call,
      agora: tokenData,
    };
  }

  /**
   * Accepts an incoming 1-on-1 call.
   */
  async acceptCall(callId: string, userId: string) {
    const call = await this.prisma.call.findUnique({
      where: { id: callId },
    });
    if (!call) {
      throw new NotFoundException("Call not found");
    }
    if (call.receiverId !== userId) {
      throw new ForbiddenException("Only the designated receiver can accept this call");
    }
    if (call.status === CallStatus.ACCEPTED) {
      const fullCall = await this.prisma.call.findUnique({
        where: { id: callId },
        include: {
          caller: { select: { id: true, displayName: true, avatarUrl: true } },
          receiver: { select: { id: true, displayName: true, avatarUrl: true } },
        },
      });
      const tokenData = await this.generateAgoraToken(userId, {
        channelName: call.channelName,
        callId: call.id,
        role: AgoraRole.PUBLISHER,
      });
      return {
        call: fullCall || call,
        agora: tokenData,
      };
    }

    if (call.status !== CallStatus.RINGING) {
      throw new BadRequestException(`Cannot accept call with status: ${call.status}`);
    }

    const updatedCall = await this.prisma.call.update({
      where: { id: callId },
      data: {
        status: CallStatus.ACCEPTED,
        answeredAt: new Date(),
      },
      include: {
        caller: { select: { id: true, displayName: true, avatarUrl: true } },
        receiver: { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });

    // Generate token for callee
    const tokenData = await this.generateAgoraToken(userId, {
      channelName: updatedCall.channelName,
      callId: updatedCall.id,
      role: AgoraRole.PUBLISHER,
    });

    // Notify caller that call was answered
    if (this.realtimeGateway?.server) {
      this.realtimeGateway.server.to(`user:${call.callerId}`).emit("call:answered", {
        callId: call.id,
        calleeId: userId,
        channelName: call.channelName,
        conversationId: call.conversationId,
      });
    }

    return {
      call: updatedCall,
      agora: tokenData,
    };
  }

  /**
   * Rejects an incoming 1-on-1 call.
   */
  async rejectCall(callId: string, userId: string, dto?: RespondCallDto) {
    const call = await this.prisma.call.findUnique({
      where: { id: callId },
    });
    if (!call) {
      throw new NotFoundException("Call not found");
    }
    if (call.receiverId !== userId && call.callerId !== userId) {
      throw new ForbiddenException("Not authorized to reject this call");
    }

    const updatedCall = await this.prisma.call.update({
      where: { id: callId },
      data: {
        status: CallStatus.REJECTED,
        endedAt: new Date(),
        endReason: dto?.reason || "declined",
      },
    });

    const targetUserId = userId === call.receiverId ? call.callerId : call.receiverId;
    if (this.realtimeGateway?.server) {
      this.realtimeGateway.server.to(`user:${targetUserId}`).emit("call:rejected", {
        callId: call.id,
        calleeId: userId,
        conversationId: call.conversationId,
        reason: updatedCall.endReason,
      });
    }

    await this.postCallSummaryMessage(updatedCall, 0, CallStatus.REJECTED, updatedCall.endReason);

    return {
      success: true,
      call: updatedCall,
    };
  }

  /**
   * Ends an active call session.
   */
  async endCall(callId: string, userId: string, dto?: RespondCallDto) {
    const call = await this.prisma.call.findUnique({
      where: { id: callId },
    });
    if (!call) {
      throw new NotFoundException("Call not found");
    }
    if (call.callerId !== userId && call.receiverId !== userId) {
      throw new ForbiddenException("Not authorized to end this call");
    }

    if (call.status === CallStatus.ENDED) {
      return { success: true, call };
    }

    const endedAt = new Date();
    let duration = 0;
    if (call.answeredAt) {
      duration = Math.max(0, Math.floor((endedAt.getTime() - new Date(call.answeredAt).getTime()) / 1000));
    }

    const updatedCall = await this.prisma.call.update({
      where: { id: callId },
      data: {
        status: CallStatus.ENDED,
        endedAt,
        duration,
        endReason: dto?.reason || "ended",
      },
    });

    const otherUserId = userId === call.callerId ? call.receiverId : call.callerId;
    if (this.realtimeGateway?.server) {
      this.realtimeGateway.server.to(`user:${otherUserId}`).emit("call:ended", {
        callId: call.id,
        fromUserId: userId,
        conversationId: call.conversationId,
        duration,
      });
    }

    await this.postCallSummaryMessage(updatedCall, duration, CallStatus.ENDED, updatedCall.endReason);

    return {
      success: true,
      call: updatedCall,
    };
  }

  /**
   * Get single call status.
   */
  async getCall(callId: string, userId: string) {
    const call = await this.prisma.call.findUnique({
      where: { id: callId },
      include: {
        caller: { select: { id: true, displayName: true, avatarUrl: true } },
        receiver: { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });
    if (!call) {
      throw new NotFoundException("Call not found");
    }
    if (call.callerId !== userId && call.receiverId !== userId) {
      throw new ForbiddenException("Not authorized to view this call");
    }
    return call;
  }

  /**
   * Get user call history.
   */
  async getCallHistory(userId: string, limit = 20) {
    return this.prisma.call.findMany({
      where: {
        OR: [{ callerId: userId }, { receiverId: userId }],
      },
      include: {
        caller: { select: { id: true, displayName: true, avatarUrl: true } },
        receiver: { select: { id: true, displayName: true, avatarUrl: true } },
      },
      orderBy: { startedAt: "desc" },
      take: Math.min(50, Math.max(1, limit)),
    });
  }

  /**
   * Starts or joins a Slack-style channel huddle.
   */
  async startOrJoinHuddle(userId: string, dto: StartHuddleDto) {
    const { channelId, workspaceId } = dto;

    // Verify workspace membership
    const wsMember = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId,
        },
      },
    });
    if (!wsMember) {
      throw new ForbiddenException("Not a member of this workspace");
    }

    // Verify channel exists
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        members: { where: { userId } },
      },
    });
    if (!channel || channel.deletedAt) {
      throw new NotFoundException("Channel not found");
    }

    // If channel is private, user must be a member
    if (channel.type === "PRIVATE" && channel.members.length === 0) {
      throw new ForbiddenException("Not authorized to join private channel huddle");
    }

    // Find active meeting or create a new one
    let meeting = await this.prisma.meeting.findFirst({
      where: {
        channelId,
        meetingType: MeetingType.CHANNEL_HUDDLE,
        status: CallStatus.ACCEPTED,
      },
      include: {
        participants: {
          where: { leftAt: null },
          include: { user: { select: { id: true, displayName: true, avatarUrl: true } } },
        },
      },
    });

    const isNewMeeting = !meeting;

    if (!meeting) {
      const channelName = `slac_huddle_${channelId}_${Date.now()}`;
      meeting = await this.prisma.meeting.create({
        data: {
          workspaceId,
          channelId,
          hostId: userId,
          channelName,
          meetingType: MeetingType.CHANNEL_HUDDLE,
          status: CallStatus.ACCEPTED,
        },
        include: {
          participants: {
            where: { leftAt: null },
            include: { user: { select: { id: true, displayName: true, avatarUrl: true } } },
          },
        },
      });
    }

    // Add or reactivate participant
    const participant = await this.prisma.participant.upsert({
      where: {
        meetingId_userId: {
          meetingId: meeting.id,
          userId,
        },
      },
      create: {
        meetingId: meeting.id,
        userId,
        role: isNewMeeting ? ParticipantRole.HOST : ParticipantRole.PARTICIPANT,
        joinedAt: new Date(),
        leftAt: null,
      },
      update: {
        joinedAt: new Date(),
        leftAt: null,
      },
      include: {
        user: { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });

    // Generate Agora token for huddle using active meeting channelName
    const tokenData = await this.generateAgoraToken(userId, {
      channelName: meeting.channelName,
      meetingId: meeting.id,
      role: AgoraRole.PUBLISHER,
    });

    // Broadcast huddle updates over channel room
    if (this.realtimeGateway?.server) {
      if (isNewMeeting) {
        this.realtimeGateway.server.to(`channel:${channelId}`).emit("meeting:huddle-started", {
          meetingId: meeting.id,
          channelId,
          hostId: userId,
          channelName: meeting.channelName,
          startedAt: meeting.startedAt,
        });
      }
      this.realtimeGateway.server.to(`channel:${channelId}`).emit("meeting:participant-joined", {
        meetingId: meeting.id,
        channelId,
        participant,
      });
    }

    return {
      meeting,
      participant,
      agora: tokenData,
    };
  }

  /**
   * Leaves a channel huddle. If 0 active participants remain, marks meeting as ended.
   */
  async leaveHuddle(meetingId: string, userId: string) {
    const meeting = await this.prisma.meeting.findUnique({
      where: { id: meetingId },
    });
    if (!meeting) {
      throw new NotFoundException("Meeting not found");
    }

    await this.prisma.participant.updateMany({
      where: {
        meetingId,
        userId,
        leftAt: null,
      },
      data: {
        leftAt: new Date(),
      },
    });

    // Count remaining active participants
    const activeCount = await this.prisma.participant.count({
      where: {
        meetingId,
        leftAt: null,
      },
    });

    if (this.realtimeGateway?.server && meeting.channelId) {
      this.realtimeGateway.server.to(`channel:${meeting.channelId}`).emit("meeting:participant-left", {
        meetingId,
        channelId: meeting.channelId,
        userId,
        remainingParticipants: activeCount,
      });
    }

    if (activeCount === 0) {
      await this.prisma.meeting.update({
        where: { id: meetingId },
        data: {
          status: CallStatus.ENDED,
          endedAt: new Date(),
        },
      });

      if (this.realtimeGateway?.server && meeting.channelId) {
        this.realtimeGateway.server.to(`channel:${meeting.channelId}`).emit("meeting:huddle-ended", {
          meetingId,
          channelId: meeting.channelId,
          endedAt: new Date(),
        });
      }
    }

    return { success: true, remainingParticipants: activeCount };
  }

  /**
   * Retrieves active huddle info for a channel.
   */
  async getActiveHuddle(channelId: string, userId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      include: { members: { where: { userId } } },
    });
    if (!channel || channel.deletedAt) {
      throw new NotFoundException("Channel not found");
    }
    if (channel.type === "PRIVATE" && channel.members.length === 0) {
      throw new ForbiddenException("Not authorized to view private channel");
    }

    const meeting = await this.prisma.meeting.findFirst({
      where: {
        channelId,
        meetingType: MeetingType.CHANNEL_HUDDLE,
        status: CallStatus.ACCEPTED,
      },
      include: {
        participants: {
          where: { leftAt: null },
          include: {
            user: { select: { id: true, displayName: true, avatarUrl: true } },
          },
        },
      },
    });

    return {
      active: Boolean(meeting),
      meeting: meeting || null,
    };
  }
}
