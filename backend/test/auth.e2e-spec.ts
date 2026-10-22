import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/database/prisma.service";

describe("Authentication & Session Lifecycle E2E", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const testUser = {
    email: "authtest@example.com",
    password: "SecurePassword123!",
    displayName: "Auth Test User",
  };

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get<PrismaService>(PrismaService);
    await prisma.cleanDatabase();
  });

  afterAll(async () => {
    await prisma.cleanDatabase();
    await app.close();
  });

  it("POST /api/v1/auth/register should create account and return 201", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send(testUser)
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.email).toBe(testUser.email);
    expect(res.body.data.displayName).toBe(testUser.displayName);
    expect(res.body.data).not.toHaveProperty("passwordHash");
    expect(res.body.meta).toHaveProperty("requestId");
  });

  it("POST /api/v1/auth/register with duplicate email should return 409 Conflict", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send(testUser)
      .expect(409);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("CONFLICT");
  });

  it("POST /api/v1/auth/register with invalid data should return 400 VALIDATION_ERROR", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "not-an-email",
        password: "short",
        displayName: "",
      })
      .expect(400);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(res.body.error.details)).toBe(true);
  });

  let accessToken = "";
  let refreshToken = "";

  it("POST /api/v1/auth/login should authenticate and return tokens", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: testUser.email,
        password: testUser.password,
        isMobile: true,
      })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty("accessToken");
    expect(res.body.data).toHaveProperty("refreshToken");
    accessToken = res.body.data.accessToken;
    refreshToken = res.body.data.refreshToken;
  });

  it("GET /api/v1/auth/me without token should return 401 UNAUTHORIZED", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .expect(401);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("GET /api/v1/auth/me with valid Bearer token should return 200 and user profile", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.email).toBe(testUser.email);
  });

  let newAccessToken = "";
  let newRefreshToken = "";

  it("POST /api/v1/auth/refresh should rotate refresh token", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({
        refreshToken,
        isMobile: true,
      })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty("accessToken");
    expect(res.body.data).toHaveProperty("refreshToken");
    newAccessToken = res.body.data.accessToken;
    newRefreshToken = res.body.data.refreshToken;
    expect(newRefreshToken).not.toBe(refreshToken);
  });

  it("POST /api/v1/auth/refresh with reused (burned) refresh token should trigger replay detection", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({
        refreshToken, // Old token that was rotated
        isMobile: true,
      })
      .expect(401);

    expect(res.body.success).toBe(false);

    // Verify subsequent attempt with newRefreshToken is also revoked due to family invalidation
    await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({
        refreshToken: newRefreshToken,
        isMobile: true,
      })
      .expect(401);
  });
});
