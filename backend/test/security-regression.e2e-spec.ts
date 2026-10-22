import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
import { io } from "socket.io-client";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/database/prisma.service";
import { ChannelType } from "@prisma/client";

describe("Security & Authorization Regression E2E", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let port: number;

  let ownerToken = "";
  let ownerId = "";
  let memberToken = "";
  let memberId = "";
  let outsiderToken = "";
  let outsiderId = "";

  let workspaceId = "";
  let privateChannelId = "";
  let privateConversationId = "";
  let privateAttachmentId = "";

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
    await app.listen(0);
    port = app.getHttpServer().address().port;

    prisma = app.get<PrismaService>(PrismaService);
    await prisma.cleanDatabase();

    // 1. Register Owner
    const regOwner = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "sec-owner@example.com",
        password: "Password123!",
        displayName: "Security Owner",
      });
    ownerId = regOwner.body.data.id;

    const loginOwner = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "sec-owner@example.com",
        password: "Password123!",
        isMobile: true,
      });
    ownerToken = loginOwner.body.data.accessToken;

    // 2. Register Member
    const regMember = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "sec-member@example.com",
        password: "Password123!",
        displayName: "Security Member",
      });
    memberId = regMember.body.data.id;

    const loginMember = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "sec-member@example.com",
        password: "Password123!",
        isMobile: true,
      });
    memberToken = loginMember.body.data.accessToken;

    // 3. Register Outsider
    const regOutsider = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "sec-outsider@example.com",
        password: "Password123!",
        displayName: "Security Outsider",
      });
    outsiderId = regOutsider.body.data.id;

    const loginOutsider = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "sec-outsider@example.com",
        password: "Password123!",
        isMobile: true,
      });
    outsiderToken = loginOutsider.body.data.accessToken;

    // 4. Owner creates workspace
    const ws = await request(app.getHttpServer())
      .post("/api/v1/workspaces")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Fortress Secure", slug: "fortress-secure" });
    workspaceId = ws.body.data.id;

    // 5. Add Member to workspace
    const inv = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "sec-member@example.com", role: "MEMBER" });

    await request(app.getHttpServer())
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ token: inv.body.data.token });

    // 6. Owner creates private channel #top-secret
    const chan = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "top-secret", type: ChannelType.PRIVATE });
    privateChannelId = chan.body.data.id;

    // Post a message in top-secret
    const msg = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/messages`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ content: "Confidential strategy document" });

    // Upload an attachment linked to top-secret message
    const att = await request(app.getHttpServer())
      .post("/api/v1/attachments/authorize-upload")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        fileName: "classified.pdf",
        fileSize: 1024,
        mimeType: "application/pdf",
        messageId: msg.body.data.id,
      });
    privateAttachmentId = att.body.data.attachmentId;
    if (att.body.data?.uploadUrl) {
      await fetch(att.body.data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/pdf" },
        body: "Classified secret content",
      });
    }

    await request(app.getHttpServer())
      .post(`/api/v1/attachments/${privateAttachmentId}/complete`)
      .set("Authorization", `Bearer ${ownerToken}`);

    // 7. Owner creates 1-on-1 DM with Member
    const conv = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/conversations/direct`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ recipientId: memberId });
    privateConversationId = conv.body.data.id;
  });

  afterAll(async () => {
    await prisma.cleanDatabase();
    await app.close();
  });

  describe("Channel & Conversation Boundary Tests", () => {
    it("Regular workspace member cannot access private channel without membership (returns 404)", async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/channels/${privateChannelId}`)
        .set("Authorization", `Bearer ${memberToken}`)
        .expect(404);

      expect(res.body.success).toBe(false);
    });

    it("Regular workspace member cannot read messages from private channel (returns 403)", async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/channels/${privateChannelId}/messages`)
        .set("Authorization", `Bearer ${memberToken}`)
        .expect(403);

      expect(res.body.success).toBe(false);
    });

    it("Outsider cannot read conversation they do not belong to (returns 403)", async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/conversations/${privateConversationId}`)
        .set("Authorization", `Bearer ${outsiderToken}`)
        .expect(403);

      expect(res.body.success).toBe(false);
    });

    it("Outsider cannot post message to conversation they do not belong to (returns 403)", async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/conversations/${privateConversationId}/messages`)
        .set("Authorization", `Bearer ${outsiderToken}`)
        .send({ content: "Unauthorized message" })
        .expect(403);

      expect(res.body.success).toBe(false);
    });
  });

  describe("Administrative Privilege & Ownership Protection Tests", () => {
    it("Regular member cannot update workspace role of another member (returns 403)", async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/workspaces/${workspaceId}/members/${ownerId}/role`)
        .set("Authorization", `Bearer ${memberToken}`)
        .send({ role: "ADMIN" })
        .expect(403);

      expect(res.body.success).toBe(false);
    });

    it("Regular member cannot remove owner or other members from workspace (returns 403)", async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/v1/workspaces/${workspaceId}/members/${ownerId}`)
        .set("Authorization", `Bearer ${memberToken}`)
        .expect(403);

      expect(res.body.success).toBe(false);
    });

    it("Workspace owner cannot be demoted without ownership transfer (returns 403)", async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/workspaces/${workspaceId}/members/${ownerId}/role`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ role: "MEMBER" })
        .expect(403);

      expect(res.body.success).toBe(false);
    });

    it("Workspace owner cannot be removed from workspace (returns 403)", async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/v1/workspaces/${workspaceId}/members/${ownerId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(403);

      expect(res.body.success).toBe(false);
    });
  });

  describe("User Impersonation Prevention Tests", () => {
    it("Client-provided authorId is rejected by DTO validation and author is always server-derived", async () => {
      // Find general channel
      const channels = await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${workspaceId}/channels`)
        .set("Authorization", `Bearer ${memberToken}`);
      const generalId = channels.body.data.find(
        (c: any) => c.name === "general",
      ).id;

      // 1. Attempting mass-assignment/spoofing of authorId is rejected with 400
      const spoofRes = await request(app.getHttpServer())
        .post(`/api/v1/channels/${generalId}/messages`)
        .set("Authorization", `Bearer ${memberToken}`)
        .send({
          content: "I claim to be the owner!",
          authorId: ownerId, // Spoofed field
        })
        .expect(400);

      expect(spoofRes.body.success).toBe(false);
      expect(spoofRes.body.error.code).toBe("VALIDATION_ERROR");

      // 2. Legitimate message without spoofed field derives author strictly from auth token
      const validRes = await request(app.getHttpServer())
        .post(`/api/v1/channels/${generalId}/messages`)
        .set("Authorization", `Bearer ${memberToken}`)
        .send({
          content: "Legitimate member message",
        })
        .expect(201);

      expect(validRes.body.data.authorId).toBe(memberId);
      expect(validRes.body.data.author.id).toBe(memberId);
    });
  });

  describe("Attachment Authorization Tests", () => {
    it("Non-member cannot obtain download URL for attachment in private channel (returns 403)", async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/attachments/${privateAttachmentId}/download-url`)
        .set("Authorization", `Bearer ${memberToken}`)
        .expect(403);

      expect(res.body.success).toBe(false);
    });

    it("Owner/uploader can obtain download URL for their attachment", async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/attachments/${privateAttachmentId}/download-url`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty("downloadUrl");
    });
  });

  describe("Socket.IO Authorization Boundaries", () => {
    it("Socket client cannot join private channel room without membership", (done) => {
      const socket = io(`http://localhost:${port}`, {
        auth: { token: memberToken },
        transports: ["websocket"],
      });

      socket.on("connect", () => {
        socket.emit(
          "channel:join",
          { channelId: privateChannelId },
          (ack: any) => {
            expect(ack.success).toBe(false);
            expect(ack.error).toBe("Not authorized to join private channel");
            socket.close();
            done();
          },
        );
      });
    });

    it("Socket client cannot join conversation room they do not participate in", (done) => {
      const socket = io(`http://localhost:${port}`, {
        auth: { token: outsiderToken },
        transports: ["websocket"],
      });

      socket.on("connect", () => {
        socket.emit(
          "conversation:join",
          { conversationId: privateConversationId },
          (ack: any) => {
            expect(ack.success).toBe(false);
            expect(ack.error).toBe("Not authorized to join this conversation");
            socket.close();
            done();
          },
        );
      });
    });
  });

  describe("Search Privacy Boundary Tests", () => {
    it("Search never leaks private channels or messages to unauthorized members", async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${workspaceId}/search?q=Confidential`)
        .set("Authorization", `Bearer ${memberToken}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      // Private channel message must NOT be in search results for Member
      const foundPrivateMsg = res.body.data.messages.some((m: any) =>
        m.content.includes("Confidential"),
      );
      expect(foundPrivateMsg).toBe(false);
    });
  });

  describe("Location Authorization Tests", () => {
    it("Outsider cannot share location to private channel (returns 403)", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/locations/share")
        .set("Authorization", `Bearer ${outsiderToken}`)
        .send({
          channelId: privateChannelId,
          latitude: 37.7749,
          longitude: -122.4194,
          label: "Attempted Intrusion",
        })
        .expect(403);

      expect(res.body.success).toBe(false);
    });

    it("Outsider cannot share location to conversation they do not belong to (returns 403)", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/locations/share")
        .set("Authorization", `Bearer ${outsiderToken}`)
        .send({
          conversationId: privateConversationId,
          latitude: 37.7749,
          longitude: -122.4194,
          label: "Attempted Intrusion",
        })
        .expect(403);

      expect(res.body.success).toBe(false);
    });

    it("Authorized channel member can share location (returns 201)", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/locations/share")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          channelId: privateChannelId,
          latitude: 37.7749,
          longitude: -122.4194,
          label: "Headquarters",
        })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.data.locationShare).toHaveProperty("latitude", 37.7749);
    });
  });

  describe("Token Session Lifecycle & Concurrent Refresh Tests", () => {
    it("Logging out revokes session and prevents token refresh", async () => {
      const reg = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({
          email: "session-revoke@example.com",
          password: "Password123!",
          displayName: "Session Revoke User",
        });

      const login = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({
          email: "session-revoke@example.com",
          password: "Password123!",
          isMobile: true,
        });

      const tokenToRevoke = login.body.data.refreshToken;
      const userToken = login.body.data.accessToken;

      // Logout
      await request(app.getHttpServer())
        .post("/api/v1/auth/logout")
        .set("Authorization", `Bearer ${userToken}`)
        .send({ refreshToken: tokenToRevoke })
        .expect(200);

      // Attempt refresh with revoked token -> must fail with 401
      const refreshAttempt = await request(app.getHttpServer())
        .post("/api/v1/auth/refresh")
        .send({ refreshToken: tokenToRevoke, isMobile: true })
        .expect(401);

      expect(refreshAttempt.body.success).toBe(false);
    });

    it("Concurrent refresh requests with identical token resolve cleanly without 500 error", async () => {
      const login = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({
          email: "sec-owner@example.com",
          password: "Password123!",
          isMobile: true,
        });

      const testRefreshToken = login.body.data.refreshToken;

      // Fire 3 simultaneous refresh requests with identical token
      const responses = await Promise.all([
        request(app.getHttpServer())
          .post("/api/v1/auth/refresh")
          .send({ refreshToken: testRefreshToken, isMobile: true }),
        request(app.getHttpServer())
          .post("/api/v1/auth/refresh")
          .send({ refreshToken: testRefreshToken, isMobile: true }),
        request(app.getHttpServer())
          .post("/api/v1/auth/refresh")
          .send({ refreshToken: testRefreshToken, isMobile: true }),
      ]);

      // All responses must be either 200 or 401, never 500
      for (const res of responses) {
        expect([200, 401]).toContain(res.status);
      }

      // Exactly at most one can succeed with 200
      const successes = responses.filter((r) => r.status === 200);
      expect(successes.length).toBeLessThanOrEqual(1);
    });
  });
});
