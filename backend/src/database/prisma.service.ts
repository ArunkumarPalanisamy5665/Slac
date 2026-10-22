import { Injectable, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  async cleanDatabase() {
    const dbUrl = process.env.DATABASE_URL || "";
    const isTestDb =
      dbUrl.includes("slac_test") ||
      dbUrl.includes("test") ||
      dbUrl.endsWith("_test");
    if (process.env.NODE_ENV !== "test" || !isTestDb) {
      throw new Error(
        "FATAL SAFETY VIOLATION: cleanDatabase can only be executed in test environment (NODE_ENV=test) against an explicit test database (DATABASE_URL must contain 'test')!",
      );
    }
    // Delete in reverse dependency order
    await this.auditLog.deleteMany();
    await this.notification.deleteMany();
    await this.deviceToken.deleteMany();
    await this.attachment.deleteMany();
    await this.locationShare.deleteMany();
    await this.messageReaction.deleteMany();
    await this.readReceipt.deleteMany();
    await this.message.deleteMany();
    await this.conversationMembership.deleteMany();
    await this.conversation.deleteMany();
    await this.channelMembership.deleteMany();
    await this.channel.deleteMany();
    await this.workspaceInvitation.deleteMany();
    await this.workspaceMembership.deleteMany();
    await this.workspace.deleteMany();
    await this.refreshToken.deleteMany();
    await this.passwordResetToken.deleteMany();
    await this.privacySetting.deleteMany();
    await this.notificationPreference.deleteMany();
    await this.user.deleteMany();
  }
}
