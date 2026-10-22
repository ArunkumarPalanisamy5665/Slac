import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module";

describe("Health & Response Envelope E2E", () => {
  let app: INestApplication;

  beforeAll(async () => {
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
  });

  afterAll(async () => {
    await app.close();
  });

  it("/api/v1/health (GET) should return 200 with standard response envelope", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/health")
      .expect(200);

    expect(res.body).toHaveProperty("success", true);
    expect(res.body).toHaveProperty("message");
    expect(res.body).toHaveProperty("data");
    expect(res.body.data).toHaveProperty("status", "ok");
    expect(res.body).toHaveProperty("meta");
    expect(res.body.meta).toHaveProperty("requestId");
  });

  it("/api/v1/health/ready (GET) should verify database connection", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/health/ready")
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("ready");
    expect(res.body.data.database).toBe("healthy");
  });

  it("Success response should reflect client-provided x-request-id in header and meta", async () => {
    const customId = "client-trace-id-998877";
    const res = await request(app.getHttpServer())
      .get("/api/v1/health")
      .set("x-request-id", customId)
      .expect(200);

    expect(res.headers["x-request-id"]).toBe(customId);
    expect(res.body.meta.requestId).toBe(customId);
    expect(res.body.success).toBe(true);
  });

  it("Validation failure (HTTP 400) should return exact API_CONTRACT envelope", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({ email: "invalid-email" })
      .expect(400);

    expect(res.body).toMatchObject({
      success: false,
      message: "Validation failed",
      error: {
        code: "VALIDATION_ERROR",
      },
      meta: {
        requestId: expect.any(String),
      },
    });
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details[0]).toHaveProperty("field");
    expect(res.body.error.details[0]).toHaveProperty("message");
  });

  it("Unauthorized failure (HTTP 401) should return exact API_CONTRACT envelope", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .expect(401);

    expect(res.body).toMatchObject({
      success: false,
      error: {
        code: "UNAUTHORIZED",
      },
      meta: {
        requestId: expect.any(String),
      },
    });
    expect(typeof res.body.message).toBe("string");
  });
});
