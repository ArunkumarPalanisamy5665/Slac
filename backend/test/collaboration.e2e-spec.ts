import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/database/prisma.service";
import { ChannelType } from "@prisma/client";

describe("Collaboration, Workspaces, Channels & Messaging E2E", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let tokenA = "";
  let userAId = "";
  let tokenB = "";
  let userBId = "";

  let workspaceId = "";
  let generalChannelId = "";
  let privateChannelId = "";
  let directConversationId = "";
  let messageId = "";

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

    // Register User A
    const regA = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "alice@example.com",
        password: "Password123!",
        displayName: "Alice Architect",
      });
    userAId = regA.body.data.id;

    const loginA = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "alice@example.com",
        password: "Password123!",
        isMobile: true,
      });
    tokenA = loginA.body.data.accessToken;

    // Register User B
    const regB = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "bob@example.com",
        password: "Password123!",
        displayName: "Bob Builder",
      });
    userBId = regB.body.data.id;

    const loginB = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "bob@example.com",
        password: "Password123!",
        isMobile: true,
      });
    tokenB = loginB.body.data.accessToken;
  });

  afterAll(async () => {
    await prisma.cleanDatabase();
    await app.close();
  });

  it("User A creates workspace -> becomes OWNER and #general channel auto-created", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/workspaces")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Nexus Dynamics",
        slug: "nexus-dynamics",
      })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.slug).toBe("nexus-dynamics");
    workspaceId = res.body.data.id;

    // Verify #general exists
    const channelsRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${tokenA}`)
      .expect(200);

    const general = channelsRes.body.data.find(
      (c: any) => c.name === "general",
    );
    expect(general).toBeDefined();
    generalChannelId = general.id;
  });

  let inviteToken = "";

  it("User A invites User B to workspace", async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        email: "bob@example.com",
        role: "MEMBER",
      })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty("token");
    inviteToken = res.body.data.token;
  });

  it("User B accepts invitation with token -> joins workspace", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ token: inviteToken })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.role).toBe("MEMBER");
  });

  it("User A creates private channel #finance", async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "finance",
        type: ChannelType.PRIVATE,
      })
      .expect(201);

    expect(res.body.success).toBe(true);
    privateChannelId = res.body.data.id;
  });

  it("User B cannot see or access private channel #finance (returns 404)", async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/channels/${privateChannelId}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .expect(404);

    expect(res.body.success).toBe(false);
  });

  it("User A adds User B to private channel #finance", async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/members`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ userId: userBId })
      .expect(201);

    expect(res.body.success).toBe(true);

    // Now User B can access channel
    const getRes = await request(app.getHttpServer())
      .get(`/api/v1/channels/${privateChannelId}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .expect(200);

    expect(getRes.body.data.name).toBe("finance");
  });

  it("User B sends message in #finance", async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/messages`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        content: "Budget plan is finalized!",
        clientMessageId: "idemp-msg-1",
      })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.content).toBe("Budget plan is finalized!");
    messageId = res.body.data.id;
  });

  it("User B edits their message in #finance", async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/messages/${messageId}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        content: "Budget plan is finalized and approved! 🎉",
      })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.content).toBe(
      "Budget plan is finalized and approved! 🎉",
    );
    expect(res.body.data.isEdited).toBe(true);
  });

  it("User B starts direct conversation with User A and prevents duplicate conversations", async () => {
    const res1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/conversations/direct`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ recipientId: userAId })
      .expect(201);

    expect(res1.body.success).toBe(true);
    directConversationId = res1.body.data.id;

    // Call again -> returns same conversation ID
    const res2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/conversations/direct`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ recipientId: userAId })
      .expect(201);

    expect(res2.body.data.id).toBe(directConversationId);
  });

  it("User A shares location with valid coordinates", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/locations/share")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        channelId: generalChannelId,
        latitude: 37.7749,
        longitude: -122.4194,
        label: "San Francisco Office",
      })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.type).toBe("LOCATION");
  });

  it("Location share with invalid latitude should fail with 400 VALIDATION_ERROR", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/locations/share")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        channelId: generalChannelId,
        latitude: 95.0, // Invalid: must be <= 90
        longitude: -122.4194,
      })
      .expect(400);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
