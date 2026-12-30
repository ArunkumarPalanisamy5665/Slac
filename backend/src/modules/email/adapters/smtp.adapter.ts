import { Logger } from "@nestjs/common";
import {
  EmailTransportAdapter,
  SendEmailPayload,
  SendEmailResult,
} from "./email-transport.interface";

export interface SmtpConfig {
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  pass?: string;
}

export class SmtpAdapter implements EmailTransportAdapter {
  readonly providerName = "smtp" as const;
  private readonly logger = new Logger(SmtpAdapter.name);

  constructor(private readonly config: SmtpConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.host && this.config.host.trim().length > 0);
  }

  async send(payload: SendEmailPayload): Promise<SendEmailResult> {
    if (!this.isConfigured()) {
      return {
        delivered: false,
        provider: this.providerName,
        error: "SMTP_HOST is not configured",
      };
    }

    try {
      // Load nodemailer dynamically so self-hosters can opt in without bloating default installs
      const dynamicImport = new Function("m", "return import(m)");
      const nodemailer = await dynamicImport("nodemailer").catch(() => null);

      if (!nodemailer?.createTransport) {
        this.logger.warn(
          "SMTP_HOST is set, but 'nodemailer' is not installed. Run `npm install nodemailer` in backend/ or switch to EMAIL_PROVIDER=resend.",
        );
        return {
          delivered: false,
          provider: this.providerName,
          error: "nodemailer package is not installed",
        };
      }

      const transporter = nodemailer.createTransport({
        host: this.config.host,
        port: this.config.port || 587,
        secure: Boolean(this.config.secure),
        ...(this.config.user
          ? { auth: { user: this.config.user, pass: this.config.pass || "" } }
          : {}),
      });

      const info = await transporter.sendMail({
        from: payload.from,
        to: payload.to,
        cc: payload.cc,
        bcc: payload.bcc,
        replyTo: payload.replyTo,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        headers: payload.headers,
      });

      return {
        delivered: true,
        provider: this.providerName,
        id: info?.messageId || `smtp-${Date.now()}`,
      };
    } catch (err: any) {
      this.logger.error(`SMTP send failed: ${err?.message || err}`);
      return {
        delivered: false,
        provider: this.providerName,
        error: err?.message || "SMTP error",
      };
    }
  }
}
