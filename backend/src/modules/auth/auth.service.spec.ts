import { Test, TestingModule } from "@nestjs/testing";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { ConflictException, UnauthorizedException } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { PrismaService } from "../../database/prisma.service";

describe("AuthService Unit Tests", () => {
  let service: AuthService;
  let prisma: any;
  let jwt: any;

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      refreshToken: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      notificationPreference: { create: jest.fn() },
      privacySetting: { create: jest.fn() },
      $transaction: jest.fn((cb) => cb(prisma)),
    };

    jwt = {
      sign: jest.fn(() => "mock-jwt-token"),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def?: any) => def || "test-secret"),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  describe("register", () => {
    it("should throw ConflictException if user already exists", async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: "1",
        email: "test@example.com",
      });

      await expect(
        service.register({
          email: "test@example.com",
          password: "Password123!",
          displayName: "Test User",
        }),
      ).rejects.toThrow(ConflictException);
    });

    it("should successfully register a new user", async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: "new-id",
        email: "test@example.com",
        displayName: "Test User",
      });

      const result = await service.register({
        email: "test@example.com",
        password: "Password123!",
        displayName: "Test User",
      });

      expect(result).toBeDefined();
      expect(result.id).toBe("new-id");
      expect(prisma.user.create).toHaveBeenCalled();
    });
  });

  describe("login", () => {
    it("should throw UnauthorizedException if user not found", async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({
          email: "notfound@example.com",
          password: "Password123!",
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe("refresh", () => {
    it("should throw UnauthorizedException if refresh token is revoked (replay attack detection)", async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: "token-1",
        familyId: "family-1",
        isRevoked: true,
        user: { id: "user-1", email: "test@example.com" },
      });

      await expect(service.refresh("stolen-token-value")).rejects.toThrow(
        UnauthorizedException,
      );

      // Verify that all tokens in the family were revoked
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { familyId: "family-1" },
        data: { isRevoked: true },
      });
    });
  });
});
