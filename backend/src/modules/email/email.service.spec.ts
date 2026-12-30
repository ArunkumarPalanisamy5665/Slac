import { Test, TestingModule } from "@nestjs/testing";
import { ConfigService } from "@nestjs/config";
import { EmailService } from "./email.service";

describe("EmailService", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("uses console simulation mode when no provider is configured", async () => {
    const configService: Partial<ConfigService> = {
      get: jest.fn((key: string, defaultValue?: any) => {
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

    const service = module.get<EmailService>(EmailService);
    expect(service.isConfigured()).toBe(false);
    expect(service.getProvider()).toBe("console");

    const res = await service.sendInvitationEmail(
      "colleague@example.com",
      "Designers HQ",
      "Alice",
      "invite-token-xyz-123",
      "ws-123",
    );
    expect(res.delivered).toBe(true);
    expect(res.provider).toBe("console");
    expect(res.id).toMatch(/^sim-/);
  });

  it("selects resend adapter when RESEND_API_KEY is configured and sends invite link with workspaceId", async () => {
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "re_12345" }),
    });
    global.fetch = mockFetch as any;

    const configService: Partial<ConfigService> = {
      get: jest.fn((key: string, defaultValue?: any) => {
        if (key === "RESEND_API_KEY") return "re_test_key";
        if (key === "EMAIL_FROM") return "no-reply@acme.io";
        if (key === "WEB_APP_URL") return "https://app.acme.io/";
        return defaultValue;
      }),
    };

    const service = new EmailService(configService as ConfigService);
    expect(service.isConfigured()).toBe(true);
    expect(service.getProvider()).toBe("resend");

    const res = await service.sendInvitationEmail(
      "bob@acme.io",
      "Acme Core",
      "Alice",
      "tok-999",
      "ws-42",
    );

    expect(res).toEqual({
      delivered: true,
      provider: "resend",
      id: "re_12345",
    });

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    const parsedBody = JSON.parse(init.body);
    expect(parsedBody.html).toContain(
      "https://app.acme.io/accept-invite?token=tok-999&workspaceId=ws-42",
    );
  });

  it("reports resend API failures cleanly instead of throwing", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ message: "Domain not verified" }),
    }) as any;

    const configService: Partial<ConfigService> = {
      get: jest.fn((key: string, defaultValue?: any) => {
        if (key === "RESEND_API_KEY") return "re_test_key";
        return defaultValue;
      }),
    };

    const service = new EmailService(configService as ConfigService);
    const res = await service.sendPasswordResetEmail("u@acme.io", "rst-1");

    expect(res.delivered).toBe(false);
    expect(res.provider).toBe("resend");
    expect(res.error).toBe("Domain not verified");
  });
});
