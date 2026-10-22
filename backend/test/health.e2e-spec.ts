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
});
