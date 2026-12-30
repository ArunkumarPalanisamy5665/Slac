import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import * as crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { WorkspaceRole, InvitationStatus, ChannelRole } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { CreateInvitationDto } from "./dto/invitation.dto";
import { EmailService } from "../email/email.service";
import { Optional } from "@nestjs/common";

const INVITATION_EXPIRY_DAYS = 7;

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  async createInvitation(
    workspaceId: string,
    inviterId: string,
    dto: CreateInvitationDto,
  ) {
    const email = dto.email.toLowerCase().trim();

    // Check if target user is already a member
    const existingMember = await this.prisma.workspaceMembership.findFirst({
      where: {
        workspaceId,
        user: { email },
      },
    });
    if (existingMember) {
      throw new ConflictException("User is already a member of this workspace");
    }

    const rawToken = uuidv4() + "-" + crypto.randomBytes(32).toString("hex");
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(
      Date.now() + INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    );

    // Prevent duplicate pending invitations for the same email: rotate token & expiry in place
    const existingPending = await this.prisma.workspaceInvitation.findFirst({
      where: {
        workspaceId,
        email,
        status: InvitationStatus.PENDING,
      },
    });

    const invitation = existingPending
      ? await this.prisma.workspaceInvitation.update({
          where: { id: existingPending.id },
          data: {
            inviterId,
            tokenHash,
            role: dto.role || existingPending.role,
            expiresAt,
          },
          include: {
            workspace: {
              select: { id: true, name: true, slug: true },
            },
          },
        })
      : await this.prisma.workspaceInvitation.create({
          data: {
            workspaceId,
            inviterId,
            email,
            tokenHash,
            role: dto.role || WorkspaceRole.MEMBER,
            expiresAt,
            status: InvitationStatus.PENDING,
          },
          include: {
            workspace: {
              select: { id: true, name: true, slug: true },
            },
          },
        });

    await this.prisma.auditLog.create({
      data: {
        workspaceId,
        actorId: inviterId,
        action: existingPending ? "INVITATION_RESEND" : "INVITATION_CREATE",
        targetId: invitation.id,
        targetType: "INVITATION",
        metadata: { email, role: invitation.role },
      },
    });

    const inviter = await this.prisma.user.findUnique({
      where: { id: inviterId },
      select: { displayName: true },
    });

    let emailDelivered = false;
    let emailProvider: string | undefined;
    if (this.emailService) {
      const emailResult = await this.emailService
        .sendInvitationEmail(
          email,
          invitation.workspace.name,
          inviter?.displayName || "A teammate",
          rawToken,
          workspaceId,
        )
        .catch(() => ({ delivered: false, provider: "console" as const }));
      emailDelivered = emailResult.delivered;
      emailProvider = emailResult.provider;
    }

    return {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      token: rawToken, // Expose token to client for invite link creation
      resent: Boolean(existingPending),
      emailDelivered,
      emailProvider,
    };
  }

  async resendInvitation(
    workspaceId: string,
    actorId: string,
    invitationId: string,
  ) {
    const invitation = await this.prisma.workspaceInvitation.findUnique({
      where: { id: invitationId },
      include: {
        workspace: { select: { id: true, name: true, slug: true } },
      },
    });
    if (!invitation || invitation.workspaceId !== workspaceId) {
      throw new NotFoundException("Invitation not found");
    }
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        `Cannot resend invitation with status: ${invitation.status}`,
      );
    }

    const rawToken = uuidv4() + "-" + crypto.randomBytes(32).toString("hex");
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(
      Date.now() + INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    );

    const updated = await this.prisma.workspaceInvitation.update({
      where: { id: invitation.id },
      data: { tokenHash, expiresAt },
    });

    const inviter = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { displayName: true },
    });

    let emailDelivered = false;
    let emailProvider: string | undefined;
    if (this.emailService) {
      const emailResult = await this.emailService
        .sendInvitationEmail(
          invitation.email,
          invitation.workspace.name,
          inviter?.displayName || "A teammate",
          rawToken,
          workspaceId,
        )
        .catch(() => ({ delivered: false, provider: "console" as const }));
      emailDelivered = emailResult.delivered;
      emailProvider = emailResult.provider;
    }

    await this.prisma.auditLog.create({
      data: {
        workspaceId,
        actorId,
        action: "INVITATION_RESEND",
        targetId: invitation.id,
        targetType: "INVITATION",
        metadata: { email: invitation.email, role: invitation.role },
      },
    });

    return {
      id: updated.id,
      email: updated.email,
      role: updated.role,
      expiresAt: updated.expiresAt,
      token: rawToken,
      emailDelivered,
      emailProvider,
    };
  }

  async listWorkspaceInvitations(workspaceId: string) {
    const invitations = await this.prisma.workspaceInvitation.findMany({
      where: {
        workspaceId,
        status: InvitationStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        expiresAt: true,
        inviter: {
          select: { id: true, displayName: true, email: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return invitations;
  }

  async revokeInvitation(
    workspaceId: string,
    actorId: string,
    invitationId: string,
  ) {
    const invitation = await this.prisma.workspaceInvitation.findUnique({
      where: { id: invitationId },
    });
    if (!invitation || invitation.workspaceId !== workspaceId) {
      throw new NotFoundException("Invitation not found");
    }

    const updated = await this.prisma.workspaceInvitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.REVOKED },
    });

    await this.prisma.auditLog.create({
      data: {
        workspaceId,
        actorId,
        action: "INVITATION_REVOKE",
        targetId: invitationId,
        targetType: "INVITATION",
      },
    });

    return { revoked: true };
  }

  async acceptInvitation(
    userId: string,
    rawToken: string,
    intendedWorkspaceId?: string,
  ) {
    const tokenHash = this.hashToken(rawToken);
    const invitation = await this.prisma.workspaceInvitation.findUnique({
      where: { tokenHash },
      include: {
        workspace: {
          select: { id: true, name: true, slug: true, isArchived: true },
        },
      },
    });

    if (!invitation) {
      throw new NotFoundException("Invalid invitation token");
    }

    if (intendedWorkspaceId && invitation.workspaceId !== intendedWorkspaceId) {
      throw new BadRequestException(
        "Invitation token is not intended for this workspace",
      );
    }

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        `Invitation is no longer active (status: ${invitation.status})`,
      );
    }

    if (new Date() > invitation.expiresAt) {
      await this.prisma.workspaceInvitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw new BadRequestException("Invitation has expired");
    }

    if (invitation.workspace.isArchived) {
      throw new BadRequestException("Cannot join an archived workspace");
    }

    // Verify authenticated user's email matches the invited email address
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (!user) {
      throw new NotFoundException("User not found");
    }

    if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new ForbiddenException(
        "This invitation was sent to a different email address",
      );
    }

    // Check if user already joined
    const existing = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: invitation.workspaceId,
          userId,
        },
      },
    });
    if (existing) {
      throw new ConflictException("You are already a member of this workspace");
    }

    const membership = await this.prisma.$transaction(async (tx) => {
      // 1. Atomically mark invitation as accepted (Compare-And-Swap prevents concurrent double-accept)
      const updateRes = await tx.workspaceInvitation.updateMany({
        where: {
          id: invitation.id,
          status: InvitationStatus.PENDING,
        },
        data: {
          status: InvitationStatus.ACCEPTED,
        },
      });

      if (updateRes.count === 0) {
        throw new ConflictException(
          "Invitation has already been accepted or is no longer valid",
        );
      }

      // 2. Create workspace membership
      const newMembership = await tx.workspaceMembership.create({
        data: {
          workspaceId: invitation.workspaceId,
          userId,
          role: invitation.role,
        },
      });

      // 3. Automatically join user into the general public channel if it exists
      const generalChannel = await tx.channel.findFirst({
        where: {
          workspaceId: invitation.workspaceId,
          name: "general",
        },
      });

      if (generalChannel) {
        await tx.channelMembership.upsert({
          where: {
            channelId_userId: {
              channelId: generalChannel.id,
              userId,
            },
          },
          create: {
            channelId: generalChannel.id,
            userId,
            role: ChannelRole.MEMBER,
          },
          update: {},
        });
      }

      // 4. Create audit log
      await tx.auditLog.create({
        data: {
          workspaceId: invitation.workspaceId,
          actorId: userId,
          action: "INVITATION_ACCEPT",
          targetId: invitation.id,
          targetType: "INVITATION",
        },
      });

      return newMembership;
    });

    return {
      workspace: invitation.workspace,
      role: membership.role,
      joinedAt: membership.joinedAt,
    };
  }

  async listReceivedInvitations(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!user) return [];

    const invitations = await this.prisma.workspaceInvitation.findMany({
      where: {
        email: user.email.toLowerCase(),
        status: InvitationStatus.PENDING,
        expiresAt: { gt: new Date() },
        workspace: { isArchived: false },
      },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        expiresAt: true,
        workspace: {
          select: { id: true, name: true, slug: true, iconUrl: true },
        },
        inviter: {
          select: { id: true, displayName: true, email: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return invitations;
  }

  async acceptInvitationById(userId: string, invitationId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (!user) throw new NotFoundException("User not found");

    const invitation = await this.prisma.workspaceInvitation.findUnique({
      where: { id: invitationId },
      include: {
        workspace: {
          select: { id: true, name: true, slug: true, isArchived: true },
        },
      },
    });

    if (!invitation) throw new NotFoundException("Invitation not found");
    if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new ForbiddenException("This invitation was sent to a different email address");
    }
    if (invitation.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(`Invitation is no longer active (status: ${invitation.status})`);
    }
    if (new Date() > invitation.expiresAt) {
      await this.prisma.workspaceInvitation.update({
        where: { id: invitation.id },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw new BadRequestException("Invitation has expired");
    }
    if (invitation.workspace.isArchived) {
      throw new BadRequestException("Cannot join an archived workspace");
    }

    // Check if user already joined
    const existing = await this.prisma.workspaceMembership.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: invitation.workspaceId,
          userId,
        },
      },
    });
    if (existing) {
      throw new ConflictException("You are already a member of this workspace");
    }

    const membership = await this.prisma.$transaction(async (tx) => {
      const updateRes = await tx.workspaceInvitation.updateMany({
        where: {
          id: invitation.id,
          status: InvitationStatus.PENDING,
        },
        data: {
          status: InvitationStatus.ACCEPTED,
        },
      });

      if (updateRes.count === 0) {
        throw new ConflictException("Invitation has already been accepted or is no longer valid");
      }

      const newMembership = await tx.workspaceMembership.create({
        data: {
          workspaceId: invitation.workspaceId,
          userId,
          role: invitation.role,
        },
      });

      const generalChannel = await tx.channel.findFirst({
        where: {
          workspaceId: invitation.workspaceId,
          name: "general",
        },
      });

      if (generalChannel) {
        await tx.channelMembership.upsert({
          where: {
            channelId_userId: {
              channelId: generalChannel.id,
              userId,
            },
          },
          create: {
            channelId: generalChannel.id,
            userId,
            role: ChannelRole.MEMBER,
          },
          update: {},
        });
      }

      await tx.auditLog.create({
        data: {
          workspaceId: invitation.workspaceId,
          actorId: userId,
          action: "INVITATION_ACCEPT",
          targetId: invitation.id,
          targetType: "INVITATION",
        },
      });

      return newMembership;
    });

    return {
      workspace: invitation.workspace,
      role: membership.role,
      joinedAt: membership.joinedAt,
    };
  }

  async declineInvitationById(userId: string, invitationId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (!user) throw new NotFoundException("User not found");

    const invitation = await this.prisma.workspaceInvitation.findUnique({
      where: { id: invitationId },
    });
    if (!invitation) throw new NotFoundException("Invitation not found");
    if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new ForbiddenException("This invitation was sent to a different email address");
    }

    await this.prisma.workspaceInvitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.REVOKED },
    });
    return { declined: true };
  }
}
