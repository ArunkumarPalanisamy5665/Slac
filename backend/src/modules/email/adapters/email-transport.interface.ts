export interface SendEmailPayload {
  from: string;
  to: string | string[];
  cc?: string[];
  bcc?: string[];
  replyTo?: string;
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
}

export interface SendEmailResult {
  delivered: boolean;
  provider: "resend" | "smtp" | "console";
  id?: string;
  error?: string;
}

export interface DomainDnsRecord {
  record: string;
  name: string;
  type: string;
  ttl?: string;
  status?: string;
  value: string;
  priority?: number;
}

export interface DomainVerificationResult {
  providerDomainId?: string;
  status: "PENDING" | "VERIFIED" | "FAILED";
  records: DomainDnsRecord[];
}

export interface EmailTransportAdapter {
  readonly providerName: "resend" | "smtp" | "console";
  isConfigured(): boolean;
  send(payload: SendEmailPayload): Promise<SendEmailResult>;
}
