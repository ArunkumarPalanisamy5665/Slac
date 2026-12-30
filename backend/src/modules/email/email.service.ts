import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  EmailTransportAdapter,
  SendEmailPayload,
  SendEmailResult,
} from "./adapters/email-transport.interface";
import { ResendAdapter } from "./adapters/resend.adapter";
import { SmtpAdapter } from "./adapters/smtp.adapter";

export interface SendEmailOptions {
  to: string | string[];
  cc?: string[];
  bcc?: string[];
  replyTo?: string;
  from?: string;
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly fromEmail: string;
  private readonly webUrl: string;
  private readonly provider: "resend" | "smtp" | "console";
  private readonly resendAdapter: ResendAdapter;
  private readonly smtpAdapter: SmtpAdapter;

  constructor(private readonly configService: ConfigService) {
    this.fromEmail = configService.get<string>(
      "EMAIL_FROM",
      "no-reply@slac.test",
    );
    this.webUrl = configService
      .get<string>("WEB_APP_URL", "http://localhost:3001")
      .replace(/\/+$/, "");

    const explicitProvider = configService
      .get<string>("EMAIL_PROVIDER", "")
      .toLowerCase();
    const resendApiKey = configService.get<string>("RESEND_API_KEY");
    const smtpHost = configService.get<string>("SMTP_HOST");

    this.resendAdapter = new ResendAdapter(resendApiKey);
    this.smtpAdapter = new SmtpAdapter({
      host: smtpHost,
      port: Number(configService.get<string>("SMTP_PORT", "587")),
      secure: configService.get<string>("SMTP_SECURE", "false") === "true",
      user: configService.get<string>("SMTP_USER"),
      pass: configService.get<string>("SMTP_PASS"),
    });

    if (explicitProvider === "resend" && this.resendAdapter.isConfigured()) {
      this.provider = "resend";
    } else if (explicitProvider === "smtp" && this.smtpAdapter.isConfigured()) {
      this.provider = "smtp";
    } else if (this.resendAdapter.isConfigured()) {
      this.provider = "resend";
    } else if (this.smtpAdapter.isConfigured()) {
      this.provider = "smtp";
    } else {
      this.provider = "console";
    }

    if (this.provider === "console") {
      this.logger.warn(
        "No email provider configured (set RESEND_API_KEY or SMTP_HOST). Outgoing emails will be simulated safely in dev mode.",
      );
    } else {
      this.logger.log(`Email service initialized using provider: ${this.provider}`);
    }
  }

  private getActiveAdapter(): EmailTransportAdapter | null {
    if (this.provider === "resend") return this.resendAdapter;
    if (this.provider === "smtp") return this.smtpAdapter;
    return null;
  }

  getProvider(): "resend" | "smtp" | "console" {
    return this.provider;
  }

  getResendAdapter(): ResendAdapter {
    return this.resendAdapter;
  }

  isConfigured(): boolean {
    return this.provider !== "console";
  }

  async sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
    const payload: SendEmailPayload = {
      from: options.from || this.fromEmail,
      to: options.to,
      cc: options.cc,
      bcc: options.bcc,
      replyTo: options.replyTo,
      subject: options.subject,
      html: options.html,
      text: options.text,
      headers: options.headers,
    };

    const adapter = this.getActiveAdapter();
    if (!adapter) {
      const recipients = Array.isArray(payload.to)
        ? payload.to.join(", ")
        : payload.to;
      this.logger.log(
        `[Email Simulated Delivery] TO: ${recipients} | SUBJECT: "${payload.subject}" | FROM: ${payload.from}`,
      );
      return {
        delivered: true,
        provider: "console",
        id: `sim-${Date.now()}`,
      };
    }

    const result = await adapter.send(payload);
    if (!result.delivered) {
      this.logger.warn(
        `Primary email provider (${adapter.providerName}) failed: ${result.error}`,
      );
    }
    return result;
  }

  async sendInvitationEmail(
    email: string,
    workspaceName: string,
    inviterName: string,
    token: string,
    workspaceId?: string,
  ): Promise<SendEmailResult> {
    const query = new URLSearchParams({ token });
    if (workspaceId) {
      query.set("workspaceId", workspaceId);
    }
    const inviteLink = `${this.webUrl}/accept-invite?${query.toString()}`;
    const subject = `${inviterName} invited you to join ${workspaceName}`;
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px; background: #F8FAFC; border-radius: 16px;">
        <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 28px;">
          <h2 style="margin: 0 0 12px; color: #0F172A; font-size: 20px;">You're invited to ${workspaceName}</h2>
          <p style="margin: 0 0 20px; color: #475569; font-size: 14px; line-height: 1.6;">
            <strong>${inviterName}</strong> invited you to collaborate across chat, mail, and voice inside <strong>${workspaceName}</strong>.
          </p>
          <a href="${inviteLink}" style="display: inline-block; padding: 12px 24px; background: #4F46E5; color: #FFFFFF; font-weight: 600; font-size: 14px; text-decoration: none; border-radius: 8px;">
            Accept &amp; Join Workspace
          </a>
          <p style="margin: 24px 0 0; color: #64748B; font-size: 12px;">
            If the button doesn't work, copy and open this link:<br />
            <span style="word-break: break-all; color: #0D9488;">${inviteLink}</span>
          </p>
        </div>
      </div>
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
      text: `${inviterName} invited you to ${workspaceName}. Join here: ${inviteLink}`,
    });
  }

  async sendPasswordResetEmail(
    email: string,
    token: string,
  ): Promise<SendEmailResult> {
    const resetLink = `${this.webUrl}/reset-password?token=${encodeURIComponent(token)}`;
    const subject = "Reset your password";
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px; background: #F8FAFC; border-radius: 16px;">
        <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 28px;">
          <h2 style="margin: 0 0 12px; color: #0F172A; font-size: 20px;">Reset Your Password</h2>
          <p style="margin: 0 0 20px; color: #475569; font-size: 14px; line-height: 1.6;">
            You requested a password reset for your account. This link expires in 1 hour.
          </p>
          <a href="${resetLink}" style="display: inline-block; padding: 12px 24px; background: #4F46E5; color: #FFFFFF; font-weight: 600; font-size: 14px; text-decoration: none; border-radius: 8px;">
            Reset Password
          </a>
          <p style="margin: 24px 0 0; color: #64748B; font-size: 12px;">
            If you did not request this, you can safely ignore this email.
          </p>
        </div>
      </div>
    `;

    return this.sendEmail({
      to: email,
      subject,
      html,
      text: `Reset your password: ${resetLink}`,
    });
  }
}
