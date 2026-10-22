import { Test, TestingModule } from "@nestjs/testing";
import { ConfigService } from "@nestjs/config";
import { EmailService } from "./email.service";

describe("EmailService", () => {
  let service: EmailService;
  let configService: Partial<ConfigService>;

  beforeEach(async () => {
    configService = {
      get: jest.fn((key: string, defaultValue?: any) => {
        if (key === "SMTP_HOST") return "smtp.mailtrap.io";
        if (key === "EMAIL_FROM") return "test@slac.test";
        if (key === "WEB_APP_URL") return "http://localhost:3001";
        return defaultValue;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailService,
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<EmailService>(EmailService);
  });

  it("should be defined and indicate configured status", () => {
    expect(service).toBeDefined();
    expect(service.isConfigured()).toBe(true);
  });

  it("should format invitation email and deliver successfully", async () => {
    const res = await service.sendInvitationEmail(
      "colleague@example.com",
      "Designers HQ",
      "Alice",
      "invite-token-xyz-123",
    );
    expect(res.delivered).toBe(true);
    expect(res.id).toBeDefined();
  });

  it("should format password reset email and deliver successfully", async () => {
    const res = await service.sendPasswordResetEmail(
      "user@example.com",
      "reset-token-abc-456",
    );
    expect(res.delivered).toBe(true);
    expect(res.id).toBeDefined();
  });

  it("should handle unconfigured SMTP gracefully in dev simulation mode", async () => {
    const unconfiguredConfig: Partial<ConfigService> = {
      get: jest.fn((key: string, defaultValue?: any) => {
        if (key === "SMTP_HOST") return undefined;
        return defaultValue;
      }),
    };
    const unconfiguredService = new EmailService(
      unconfiguredConfig as ConfigService,
    );
    expect(unconfiguredService.isConfigured()).toBe(false);

    const res = await unconfiguredService.sendEmail({
      to: "anyone@slac.test",
      subject: "Test",
      html: "<p>Hello</p>",
    });
    expect(res.delivered).toBe(true);
    expect(res.id).toMatch(/^sim-/);
  });
});
