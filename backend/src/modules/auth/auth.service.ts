import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { Response } from "express";
import * as bcrypt from "bcrypt";
import * as crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { PrismaService } from "../../database/prisma.service";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import {
  RequestPasswordResetDto,
  ResetPasswordDto,
} from "./dto/password-reset.dto";

import { EmailService } from "../email/email.service";
import { Optional } from "@nestjs/common";

const SALT_ROUNDS = 10;
const REFRESH_TOKEN_EXPIRY_DAYS = 7;
const REFRESH_COOKIE_NAME = "slac_refresh_token";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existing) {
      throw new ConflictException("An account with this email already exists");
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

    const user = await this.prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email: dto.email.toLowerCase(),
          passwordHash,
          displayName: dto.displayName.trim(),
        },
        select: {
          id: true,
          email: true,
          displayName: true,
          avatarUrl: true,
          statusText: true,
          createdAt: true,
        },
      });

      await tx.notificationPreference.create({
        data: { userId: newUser.id },
      });

      await tx.privacySetting.create({
        data: { userId: newUser.id },
      });

      return newUser;
    });

    return user;
  }

  async login(dto: LoginDto, res?: Response) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user || user.isDeactivated) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const familyId = uuidv4();
    const { accessToken, refreshToken } = await this.generateTokens(
      user.id,
      user.email,
      familyId,
      dto.deviceInfo,
    );

    if (!dto.isMobile && res) {
      this.setRefreshCookie(res, refreshToken);
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        statusText: user.statusText,
      },
      accessToken,
      refreshToken: dto.isMobile ? refreshToken : undefined,
    };
  }

  async refresh(rawToken: string, isMobile = false, res?: Response) {
    if (!rawToken) {
      throw new UnauthorizedException("Refresh token is required");
    }

    const tokenHash = this.hashToken(rawToken);
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!storedToken) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    // Reuse detection: If token was already revoked, someone is replaying a stolen token!
    if (storedToken.isRevoked) {
      // Invalidate the entire family tree
      await this.prisma.refreshToken.updateMany({
        where: { familyId: storedToken.familyId },
        data: { isRevoked: true },
      });
      throw new UnauthorizedException(
        "Compromised refresh token reused. All active sessions in this family revoked.",
      );
    }

    if (new Date() > storedToken.expiresAt) {
      throw new UnauthorizedException("Refresh token has expired");
    }

    // Atomic compare-and-swap revocation to eliminate concurrent refresh race conditions
    const updateResult = await this.prisma.refreshToken.updateMany({
      where: { id: storedToken.id, isRevoked: false },
      data: { isRevoked: true },
    });

    if (updateResult.count === 0) {
      // Another concurrent request already revoked this token
      await this.prisma.refreshToken.updateMany({
        where: { familyId: storedToken.familyId },
        data: { isRevoked: true },
      });
      throw new UnauthorizedException(
        "Compromised refresh token reused. All active sessions in this family revoked.",
      );
    }

    // Generate new token pair in the same family
    const { accessToken, refreshToken } = await this.generateTokens(
      storedToken.userId,
      storedToken.user.email,
      storedToken.familyId,
      storedToken.deviceInfo || undefined,
    );

    if (!isMobile && res) {
      this.setRefreshCookie(res, refreshToken);
    }

    return {
      accessToken,
      refreshToken: isMobile ? refreshToken : undefined,
    };
  }

  async logout(userId: string, rawToken?: string, res?: Response) {
    if (rawToken) {
      const tokenHash = this.hashToken(rawToken);
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash },
        data: { isRevoked: true },
      });
    } else {
      // Revoke all tokens for this user
      await this.prisma.refreshToken.updateMany({
        where: { userId },
        data: { isRevoked: true },
      });
    }

    if (res) {
      res.clearCookie(REFRESH_COOKIE_NAME, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
      });
    }

    return { loggedOut: true };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException("User not found");
    }

    const valid = await bcrypt.compare(dto.oldPassword, user.passwordHash);
    if (!valid) {
      throw new BadRequestException("Current password does not match");
    }

    const newHash = await bcrypt.hash(dto.newPassword, SALT_ROUNDS);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newHash },
      });

      // Invalidate all active refresh sessions
      await tx.refreshToken.updateMany({
        where: { userId, isRevoked: false },
        data: { isRevoked: true },
      });
    });

    return { message: "Password updated successfully. Please log in again." };
  }

  async requestPasswordReset(dto: RequestPasswordResetDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    // Do not reveal if email exists to avoid enumeration
    if (!user) {
      return {
        message:
          "If the email address exists in our system, a password reset instruction has been sent.",
      };
    }

    const rawToken = uuidv4() + "-" + crypto.randomBytes(16).toString("hex");
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    if (this.emailService) {
      this.emailService
        .sendPasswordResetEmail(user.email, rawToken)
        .catch(() => {});
    }

    return {
      message:
        "If the email address exists in our system, a password reset instruction has been sent.",
      // In development/test mode, expose token for automated testing
      debugResetToken:
        process.env.NODE_ENV !== "production" ? rawToken : undefined,
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashToken(dto.token);
    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (
      !resetRecord ||
      resetRecord.isUsed ||
      new Date() > resetRecord.expiresAt
    ) {
      throw new BadRequestException("Reset token is invalid or has expired");
    }

    const newPasswordHash = await bcrypt.hash(dto.newPassword, SALT_ROUNDS);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash: newPasswordHash },
      });

      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { isUsed: true },
      });

      // Revoke all existing sessions
      await tx.refreshToken.updateMany({
        where: { userId: resetRecord.userId },
        data: { isRevoked: true },
      });
    });

    return { message: "Password reset successful. You may now log in." };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        statusText: true,
        createdAt: true,
        privacySetting: true,
        notificationPreference: true,
        workspaceMemberships: {
          select: {
            workspace: {
              select: {
                id: true,
                name: true,
                slug: true,
                iconUrl: true,
              },
            },
            role: true,
            joinedAt: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException("User profile not found");
    }

    return user;
  }

  async listActiveSessions(userId: string) {
    return this.prisma.refreshToken.findMany({
      where: {
        userId,
        isRevoked: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        deviceInfo: true,
        createdAt: true,
        expiresAt: true,
      },
    });
  }

  private async generateTokens(
    userId: string,
    email: string,
    familyId: string,
    deviceInfo?: string,
  ) {
    const payload = { sub: userId, email };
    const accessToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get("JWT_ACCESS_EXPIRATION", "900s"),
      secret: this.configService.get(
        "JWT_ACCESS_SECRET",
        "dev-super-secret-jwt-access-key-minimum-32-chars-long",
      ),
    });

    const rawRefreshToken =
      uuidv4() + "-" + crypto.randomBytes(32).toString("hex");
    const tokenHash = this.hashToken(rawRefreshToken);
    const expiresAt = new Date(
      Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    );

    await this.prisma.refreshToken.create({
      data: {
        tokenHash,
        familyId,
        userId,
        deviceInfo,
        expiresAt,
      },
    });

    return { accessToken, refreshToken: rawRefreshToken };
  }

  private setRefreshCookie(res: Response, token: string) {
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/v1/auth",
      maxAge: REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    });
  }
}
