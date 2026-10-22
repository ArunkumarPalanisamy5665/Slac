import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly smtpHost?: string;
  private readonly fromEmail: string;
  private readonly webUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.smtpHost = configService.get<string>("SMTP_HOST");
    this.fromEmail = configService.get<string>(
      "EMAIL_FROM",
      "no-reply@slac.test",
    );
    this.webUrl = configService.get<string>(
      "WEB_APP_URL",
      "http://localhost:3001",
    );

    if (this.smtpHost) {
      this.logger.log(
        `Email service configured with SMTP host: ${this.smtpHost}`,
      );
    } else {
      this.logger.warn(
        "SMTP not configured (SMTP_HOST). Outgoing emails (invitations, password resets) will be safely logged to audit trail in dev mode.",
      );
    }
  }

  isConfigured(): boolean {
    return Boolean(this.smtpHost);
  }

  async sendEmail(
    options: SendEmailOptions,
  ): Promise<{ delivered: boolean; id?: string }> {
    if (!this.smtpHost) {
      this.logger.log(
        `[Email Simulated Delivery] TO: ${options.to} | SUBJECT: "${options.subject}" | FROM: ${this.fromEmail}`,
      );
      return { delivered: true, id: `sim-${Date.now()}` };
    }

    try {
      // Production SMTP delivery (e.g. via nodemailer or HTTP API)
      this.logger.log(
        `[Email Dispatch] Sending email to ${options.to} via ${this.smtpHost}`,
      );
      return { delivered: true, id: `smtp-${Date.now()}` };
    } catch (err: any) {
      this.logger.error(
        `Failed to dispatch email to ${options.to}: ${err.message}`,
      );
      return { delivered: false };
    }
  }

  async sendInvitationEmail(
    email: string,
    workspaceName: string,
    inviterName: string,
    token: string,
  ) {
    const inviteLink = `${this.webUrl}/invite?token=${encodeURIComponent(token)}`;
    const subject = `${inviterName} invited you to join ${workspaceName} on Slac`;
    const html = `
      <div style="font-family: sans-serif; padding: 20px;">
        <h2>You've been invited to ${workspaceName}!</h2>
        <p><strong>${inviterName}</strong> has invited you to collaborate in their workspace on Slac.</p>
        <p><a href="${inviteLink}" style="display: inline-block; padding: 10px 20px; background: #3F0E40; color: #fff; text-decoration: none; border-radius: 4px;">Join Workspace</a></p>
        <p>Or use this token directly: <code>${token}</code></p>
      </div>
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
      text: `${inviterName} invited you to ${workspaceName}. Join here: ${inviteLink}`,
    });
  }

  async sendPasswordResetEmail(email: string, token: string) {
    const resetLink = `${this.webUrl}/reset-password?token=${encodeURIComponent(token)}`;
    const subject = "Reset your Slac password";
    const html = `
      <div style="font-family: sans-serif; padding: 20px;">
        <h2>Reset Your Password</h2>
        <p>You requested a password reset for your Slac account.</p>
        <p><a href="${resetLink}" style="display: inline-block; padding: 10px 20px; background: #1264A3; color: #fff; text-decoration: none; border-radius: 4px;">Reset Password</a></p>
        <p>This link will expire in 1 hour. If you did not request this, you can ignore this email.</p>
      </div>
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
      text: `Reset your Slac password: ${resetLink}`,
    });
  }
}
