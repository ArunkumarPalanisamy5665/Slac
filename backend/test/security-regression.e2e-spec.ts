import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { io, Socket } from "socket.io-client";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/database/prisma.service";
import { ChannelType, ChannelRole, WorkspaceRole } from "@prisma/client";

describe("Security Regression and Authorization Audit E2E", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let serverPort: number;

  // Test accounts
  let ownerToken: string;
  let ownerId: string;
  let ownerEmail: string;

  let attackerToken: string;
  let attackerId: string;
  let attackerEmail: string;

  let targetInviteUserToken: string;
  let targetInviteUserId: string;
  let targetInviteUserEmail: string;

  let guestToken: string;
  let guestId: string;

  let foreignUserToken: string;
  let foreignUserId: string;

  let workspaceId: string;
  let foreignWorkspaceId: string;
  let publicChannelId: string;
  let privateChannelId: string;
  let inviteRawToken: string;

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
    await app.listen(0);
    serverPort = app.getHttpServer().address().port;

    prisma = app.get<PrismaService>(PrismaService);
    await prisma.cleanDatabase();

    // Helper to register and login
    const setupUser = async (email: string, displayName: string) => {
      const reg = await request(app.getHttpServer())
        .post("/api/v1/auth/register")
        .send({ email, password: "Password123!", displayName });
      const userId = reg.body.data.id;
      const login = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({ email, password: "Password123!", isMobile: true });
      return { id: userId, token: login.body.data.accessToken };
    };

    // 1. Owner
    ownerEmail = "sec_owner@slac.test";
    const owner = await setupUser(ownerEmail, "Security Owner");
    ownerId = owner.id;
    ownerToken = owner.token;

    // 2. Attacker
    attackerEmail = "attacker@slac.test";
    const attacker = await setupUser(attackerEmail, "Evil Attacker");
    attackerId = attacker.id;
    attackerToken = attacker.token;

    // 3. Intended invite target
    targetInviteUserEmail = "legit_invitee@slac.test";
    const target = await setupUser(targetInviteUserEmail, "Legit Invitee");
    targetInviteUserId = target.id;
    targetInviteUserToken = target.token;

    // 4. Guest user
    const guest = await setupUser("guest_user@slac.test", "Guest User");
    guestId = guest.id;
    guestToken = guest.token;

    // 5. Foreign user
    const foreign = await setupUser("foreign_user@slac.test", "Foreign User");
    foreignUserId = foreign.id;
    foreignUserToken = foreign.token;

    // 6. Create primary Workspace
    const createWs = await request(app.getHttpServer())
      .post("/api/v1/workspaces")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Security Audit Workspace", slug: "sec-audit-ws" })
      .expect(201);
    workspaceId = createWs.body.data.id;

    // 7. Create foreign Workspace for foreignUser
    const createForeignWs = await request(app.getHttpServer())
      .post("/api/v1/workspaces")
      .set("Authorization", `Bearer ${foreignUserToken}`)
      .send({ name: "Foreign Workspace", slug: "foreign-ws" })
      .expect(201);
    foreignWorkspaceId = createForeignWs.body.data.id;

    // Add guest to primary workspace
    await prisma.workspaceMembership.create({
      data: {
        workspaceId,
        userId: guestId,
        role: WorkspaceRole.GUEST,
      },
    });

    // Create public channel
    const pubChan = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "sec-public",
        topic: "Security Public Channel",
        type: ChannelType.PUBLIC,
      })
      .expect(201);
    publicChannelId = pubChan.body.data.id;

    // Create private channel
    const privChan = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "sec-private",
        topic: "Confidential Admin Discussions",
        type: ChannelType.PRIVATE,
      })
      .expect(201);
    privateChannelId = privChan.body.data.id;
  });

  afterAll(async () => {
    await prisma.cleanDatabase();
    await app.close();
  });

  describe("1. Workspace Invitations Security", () => {
    it("1.1 Owner creates invitation for legit_invitee@slac.test", async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${workspaceId}/invitations`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          email: targetInviteUserEmail,
          role: WorkspaceRole.MEMBER,
        })
        .expect(201);

      expect(res.body.data.token).toBeDefined();
      inviteRawToken = res.body.data.token;
    });

    it("1.2 Attacker cannot accept invitation addressed to another email", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/invitations/accept")
        .set("Authorization", `Bearer ${attackerToken}`)
        .send({
          token: inviteRawToken,
          workspaceId,
        })
        .expect(403);

      expect(res.body.message).toContain("different email address");
    });

    it("1.3 Reject invitation acceptance if intended workspaceId does not match", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/invitations/accept")
        .set("Authorization", `Bearer ${targetInviteUserToken}`)
        .send({
          token: inviteRawToken,
          workspaceId: foreignWorkspaceId, // wrong workspace
        })
        .expect(400);

      expect(res.body.message).toContain("not intended for this workspace");
    });

    it("1.4 Legit invitee accepts invitation successfully", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/invitations/accept")
        .set("Authorization", `Bearer ${targetInviteUserToken}`)
        .send({
          token: inviteRawToken,
          workspaceId,
        })
        .expect(200);

      expect(res.body.data.workspace.id).toBe(workspaceId);
    });

    it("1.5 Already-accepted invitation cannot be reused (atomic status CAS)", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/invitations/accept")
        .set("Authorization", `Bearer ${targetInviteUserToken}`)
        .send({
          token: inviteRawToken,
          workspaceId,
        })
        .expect(400);

      expect(res.body.message).toContain("no longer active");
    });
  });

  describe("2. Channel Authorization & Guest Restrictions", () => {
    it("2.1 Guest cannot create a channel", async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${workspaceId}/channels`)
        .set("Authorization", `Bearer ${guestToken}`)
        .send({
          name: "guest-forbidden-channel",
          type: ChannelType.PUBLIC,
        })
        .expect(403);

      expect(res.body.message).toContain(
        "Guest members cannot create channels",
      );
    });

    it("2.2 Guest cannot self-join a public channel", async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/channels/${publicChannelId}/join`)
        .set("Authorization", `Bearer ${guestToken}`)
        .expect(403);

      expect(res.body.message).toContain(
        "Guest members cannot join channels directly",
      );
    });

    it("2.3 Batch member addition rejects giving ADMIN role to a GUEST", async () => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/channels/${publicChannelId}/members/batch`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          userIds: [guestId],
          role: ChannelRole.ADMIN,
        })
        .expect(201);

      expect(res.body.data.rejectedCount).toBe(1);
      expect(res.body.data.addedCount).toBe(0);
      expect(res.body.data.rejectedUserIds).toBeUndefined(); // Does not leak sensitive metadata
    });
  });

  describe("3. Soft-Deletion Integrity and Search Exclusions", () => {
    let deletableChannelId: string;
    let postedMessageId: string;

    it("3.1 Create channel, post message, and add legit user", async () => {
      const chan = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${workspaceId}/channels`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          name: "secret-temp-ops",
          type: ChannelType.PUBLIC,
        })
        .expect(201);
      deletableChannelId = chan.body.data.id;

      // Add legit user
      await request(app.getHttpServer())
        .post(`/api/v1/channels/${deletableChannelId}/join`)
        .set("Authorization", `Bearer ${targetInviteUserToken}`)
        .expect(200);

      // Post message
      const msg = await request(app.getHttpServer())
        .post(`/api/v1/channels/${deletableChannelId}/messages`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ content: "Operation Classified Alpha" })
        .expect(201);
      postedMessageId = msg.body.data.id;
    });

    it("3.2 Soft-delete the channel", async () => {
      await request(app.getHttpServer())
        .delete(`/api/v1/channels/${deletableChannelId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .expect(200);
    });

    it("3.3 Former member cannot fetch messages from soft-deleted channel", async () => {
      await request(app.getHttpServer())
        .get(`/api/v1/channels/${deletableChannelId}/messages`)
        .set("Authorization", `Bearer ${targetInviteUserToken}`)
        .expect(404);
    });

    it("3.4 Soft-deleted channel and its messages are excluded from workspace search", async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${workspaceId}/search`)
        .query({ q: "secret-temp-ops" })
        .set("Authorization", `Bearer ${targetInviteUserToken}`)
        .expect(200);

      expect(res.body.data.channels).toHaveLength(0);

      const msgSearch = await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${workspaceId}/search`)
        .query({ q: "Classified Alpha" })
        .set("Authorization", `Bearer ${targetInviteUserToken}`)
        .expect(200);

      expect(msgSearch.body.data.messages).toHaveLength(0);
    });
  });

  describe("4. Socket.IO Authorization Checks", () => {
    let foreignSocket: Socket;

    afterEach(() => {
      if (foreignSocket?.connected) {
        foreignSocket.disconnect();
      }
    });

    it("4.1 Foreign workspace user is rejected when attempting channel:join on another workspace channel", (done) => {
      foreignSocket = io(`http://localhost:${serverPort}`, {
        transports: ["websocket"],
        auth: { token: foreignUserToken },
      });

      foreignSocket.on("connect", () => {
        foreignSocket.emit(
          "channel:join",
          { channelId: publicChannelId },
          (ack: any) => {
            expect(ack).toBeDefined();
            expect(ack.success).toBe(false);
            expect(ack.error).toContain("Not a member of this workspace");
            done();
          },
        );
      });
    });
  });
});
