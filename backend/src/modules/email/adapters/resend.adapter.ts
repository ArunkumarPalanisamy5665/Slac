import { Logger } from "@nestjs/common";
import {
  DomainVerificationResult,
  EmailTransportAdapter,
  SendEmailPayload,
  SendEmailResult,
} from "./email-transport.interface";

const RESEND_API_BASE = "https://api.resend.com";

export class ResendAdapter implements EmailTransportAdapter {
  readonly providerName = "resend" as const;
  private readonly logger = new Logger(ResendAdapter.name);

  constructor(private readonly apiKey?: string) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async send(payload: SendEmailPayload): Promise<SendEmailResult> {
    if (!this.isConfigured()) {
      return {
        delivered: false,
        provider: this.providerName,
        error: "RESEND_API_KEY is not configured",
      };
    }

    try {
      const response = await fetch(`${RESEND_API_BASE}/emails`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: payload.from,
          to: Array.isArray(payload.to) ? payload.to : [payload.to],
          ...(payload.cc?.length ? { cc: payload.cc } : {}),
          ...(payload.bcc?.length ? { bcc: payload.bcc } : {}),
          ...(payload.replyTo ? { reply_to: payload.replyTo } : {}),
          subject: payload.subject,
          html: payload.html,
          ...(payload.text ? { text: payload.text } : {}),
          ...(payload.headers ? { headers: payload.headers } : {}),
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        name?: string;
      };

      if (!response.ok) {
        const message = body?.message || body?.name || `HTTP ${response.status}`;
        this.logger.error(`Resend send failed: ${message}`);
        return {
          delivered: false,
          provider: this.providerName,
          error: message,
        };
      }

      return {
        delivered: true,
        provider: this.providerName,
        id: body.id,
      };
    } catch (err: any) {
      this.logger.error(`Resend network error: ${err?.message || err}`);
      return {
        delivered: false,
        provider: this.providerName,
        error: err?.message || "Network error",
      };
    }
  }

  async registerDomain(domain: string): Promise<DomainVerificationResult> {
    if (!this.isConfigured()) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    const response = await fetch(`${RESEND_API_BASE}/domains`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: domain }),
    });

    const body = (await response.json().catch(() => ({}))) as any;
    if (!response.ok) {
      throw new Error(body?.message || `Resend domain creation failed (${response.status})`);
    }

    return {
      providerDomainId: body.id,
      status: body.status === "verified" ? "VERIFIED" : "PENDING",
      records: Array.isArray(body.records) ? body.records : [],
    };
  }

  async verifyDomain(providerDomainId: string): Promise<DomainVerificationResult> {
    if (!this.isConfigured()) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    await fetch(`${RESEND_API_BASE}/domains/${providerDomainId}/verify`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
    });

    const response = await fetch(`${RESEND_API_BASE}/domains/${providerDomainId}`, {
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
    });

    const body = (await response.json().catch(() => ({}))) as any;
    if (!response.ok) {
      throw new Error(body?.message || `Resend domain lookup failed (${response.status})`);
    }

    const normalizedStatus =
      body.status === "verified"
        ? "VERIFIED"
        : body.status === "failed"
          ? "FAILED"
          : "PENDING";

    return {
      providerDomainId: body.id,
      status: normalizedStatus,
      records: Array.isArray(body.records) ? body.records : [],
    };
  }
}
