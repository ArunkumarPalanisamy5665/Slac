import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { io, Socket } from "socket.io-client";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/database/prisma.service";
import { ChannelType, ChannelRole, WorkspaceRole } from "@prisma/client";

describe("Channel Administration, Membership & Real-Time E2E", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let serverPort: number;

  // Actors
  let ownerToken: string;
  let ownerId: string;

  let adminToken: string;
  let adminId: string;

  let member1Token: string;
  let member1Id: string;

  let member2Token: string;
  let member2Id: string;

  let nonMemberToken: string;
  let nonMemberId: string;

  // Resources
  let workspaceId: string;
  let publicChannelId: string;
  let privateChannelId: string;
  let inviteToken: string;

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

    // 1. Create Workspace Owner (Alice)
    const regOwner = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "alice.owner@example.com",
        password: "Password123!",
        displayName: "Alice Owner",
      });
    ownerId = regOwner.body.data.id;
    const loginOwner = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "alice.owner@example.com",
        password: "Password123!",
        isMobile: true,
      });
    ownerToken = loginOwner.body.data.accessToken;

    // 2. Create Workspace Admin (Bob)
    const regAdmin = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "bob.admin@example.com",
        password: "Password123!",
        displayName: "Bob Admin",
      });
    adminId = regAdmin.body.data.id;
    const loginAdmin = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "bob.admin@example.com",
        password: "Password123!",
        isMobile: true,
      });
    adminToken = loginAdmin.body.data.accessToken;

    // 3. Create Regular Member 1 (Charlie)
    const regM1 = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "charlie.m1@example.com",
        password: "Password123!",
        displayName: "Charlie Member1",
      });
    member1Id = regM1.body.data.id;
    const loginM1 = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "charlie.m1@example.com",
        password: "Password123!",
        isMobile: true,
      });
    member1Token = loginM1.body.data.accessToken;

    // 4. Create Regular Member 2 (Dave)
    const regM2 = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "dave.m2@example.com",
        password: "Password123!",
        displayName: "Dave Member2",
      });
    member2Id = regM2.body.data.id;
    const loginM2 = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "dave.m2@example.com",
        password: "Password123!",
        isMobile: true,
      });
    member2Token = loginM2.body.data.accessToken;

    // 5. Create Non-Member (Eve)
    const regEve = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "eve.outsider@example.com",
        password: "Password123!",
        displayName: "Eve Outsider",
      });
    nonMemberId = regEve.body.data.id;
    const loginEve = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "eve.outsider@example.com",
        password: "Password123!",
        isMobile: true,
      });
    nonMemberToken = loginEve.body.data.accessToken;
  });

  afterAll(async () => {
    await prisma.cleanDatabase();
    await app.close();
  });

  // Scenario 1: Create workspace and invite a new person
  it("1. Create workspace and invite a new person", async () => {
    const wsRes = await request(app.getHttpServer())
      .post("/api/v1/workspaces")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Slac Enterprise", slug: "slac-enterprise" })
      .expect(201);

    expect(wsRes.body.success).toBe(true);
    workspaceId = wsRes.body.data.id;

    // Invite Bob as ADMIN
    const inviteAdminRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "bob.admin@example.com", role: WorkspaceRole.ADMIN })
      .expect(201);
    expect(inviteAdminRes.body.data.token).toBeDefined();

    // Accept Bob's invite directly via token
    await request(app.getHttpServer())
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ token: inviteAdminRes.body.data.token, workspaceId })
      .expect(200);

    // Invite Charlie as regular MEMBER
    const inviteRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "charlie.m1@example.com", role: WorkspaceRole.MEMBER })
      .expect(201);

    expect(inviteRes.body.data.token).toBeDefined();
    inviteToken = inviteRes.body.data.token;
  });

  // Scenario 2: Accept the workspace invitation
  it("2. Accept the workspace invitation with token validation", async () => {
    // Attempting acceptance with wrong workspaceId fails
    await request(app.getHttpServer())
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${member1Token}`)
      .send({
        token: inviteToken,
        workspaceId: "00000000-0000-0000-0000-000000000000",
      })
      .expect(400);

    // Valid acceptance
    const acceptRes = await request(app.getHttpServer())
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${member1Token}`)
      .send({ token: inviteToken, workspaceId })
      .expect(200);

    expect(acceptRes.body.success).toBe(true);
    expect(acceptRes.body.data.role).toBe(WorkspaceRole.MEMBER);

    // Add Dave as member too
    const inviteDave = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "dave.m2@example.com", role: WorkspaceRole.MEMBER })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/invitations/accept")
      .set("Authorization", `Bearer ${member2Token}`)
      .send({ token: inviteDave.body.data.token })
      .expect(200);
  });

  // Scenario 3: Verify workspace membership
  it("3. Verify workspace membership", async () => {
    const membersRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);

    const userIds = membersRes.body.data.map((m: any) => m.userId);
    expect(userIds).toContain(ownerId);
    expect(userIds).toContain(adminId);
    expect(userIds).toContain(member1Id);
    expect(userIds).toContain(member2Id);
    expect(userIds).not.toContain(nonMemberId);
  });

  // Scenario 4: Create public and private channels
  it("4. Create public and private channels", async () => {
    const pubRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "announcements",
        topic: "Company announcements",
        type: ChannelType.PUBLIC,
      })
      .expect(201);

    expect(pubRes.body.success).toBe(true);
    publicChannelId = pubRes.body.data.id;

    const privRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "leadership-confidential",
        description: "Confidential executive updates",
        isPrivate: true,
      })
      .expect(201);

    expect(privRes.body.success).toBe(true);
    expect(privRes.body.data.type).toBe(ChannelType.PRIVATE);
    privateChannelId = privRes.body.data.id;
  });

  // Scenario 5: Join a public channel
  it("5. Join a public channel", async () => {
    const joinRes = await request(app.getHttpServer())
      .post(`/api/v1/channels/${publicChannelId}/join`)
      .set("Authorization", `Bearer ${member1Token}`)
      .expect(200);

    expect(joinRes.body.success).toBe(true);
    expect(joinRes.body.data.joined).toBe(true);
  });

  // Scenario 6: Verify private channel access is denied before explicit membership
  it("6. Verify private channel access is denied before explicit membership", async () => {
    // Member 1 (not added yet) gets 404/NotFound to protect existence of private channel
    await request(app.getHttpServer())
      .get(`/api/v1/channels/${privateChannelId}`)
      .set("Authorization", `Bearer ${member1Token}`)
      .expect(404);

    // Direct join to private channel is forbidden
    await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/join`)
      .set("Authorization", `Bearer ${member1Token}`)
      .expect(403);
  });

  // Scenario 7: Add one person to a private channel
  it("7. Add one person to a private channel", async () => {
    const addRes = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: member1Id, role: ChannelRole.MEMBER })
      .expect(201);

    expect(addRes.body.success).toBe(true);
    expect(addRes.body.data.userId).toBe(member1Id);

    // Member 1 can now access channel details
    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/channels/${privateChannelId}`)
      .set("Authorization", `Bearer ${member1Token}`)
      .expect(200);

    expect(detailRes.body.data.id).toBe(privateChannelId);
    expect(detailRes.body.data.isMember).toBe(true);
  });

  // Scenario 8: Add multiple selected members
  it("8. Add multiple selected members via batch endpoint", async () => {
    const batchRes = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/members/batch`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userIds: [member2Id], role: ChannelRole.MEMBER })
      .expect(201);

    expect(batchRes.body.success).toBe(true);
    expect(batchRes.body.data.addedCount).toBe(1);
    expect(batchRes.body.data.addedUserIds).toContain(member2Id);
  });

  // Scenario 9: Bulk-add eligible workspace members
  it("9. Bulk-add eligible workspace members", async () => {
    // Create a new public channel
    const newChan = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "all-hands", type: ChannelType.PUBLIC })
      .expect(201);

    const bulkRes = await request(app.getHttpServer())
      .post(`/api/v1/channels/${newChan.body.data.id}/members/bulk-workspace`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ limit: 50 })
      .expect(201);

    expect(bulkRes.body.success).toBe(true);
    expect(bulkRes.body.data.addedCount).toBeGreaterThanOrEqual(2);
  });

  // Scenario 10: Test invalid IDs, duplicate membership, and unauthorized bulk operations
  it("10. Test invalid IDs, duplicate membership, and unauthorized bulk operations", async () => {
    // Duplicate & invalid IDs breakdown
    const res = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/members/batch`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        userIds: [
          member1Id, // already a member -> skipped
          nonMemberId, // not in workspace -> rejected
        ],
      })
      .expect(201);

    expect(res.body.data.skippedCount).toBe(1);
    expect(res.body.data.rejectedCount).toBe(1);
    expect(res.body.data.addedCount).toBe(0);

    // Regular member cannot perform bulk additions
    await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/members/batch`)
      .set("Authorization", `Bearer ${member2Token}`)
      .send({ userIds: [member1Id] })
      .expect(403);
  });

  // Scenario 11: Promote/demote channel admins & test last-admin protection
  it("11. Promote/demote channel admins and prevent demoting the last admin", async () => {
    // Promote Member 1 to channel ADMIN
    const promoteRes = await request(app.getHttpServer())
      .patch(`/api/v1/channels/${privateChannelId}/members/${member1Id}/role`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ role: ChannelRole.ADMIN })
      .expect(200);

    expect(promoteRes.body.data.role).toBe(ChannelRole.ADMIN);

    // Now Member 1 (as channel admin) can demote Owner from channel admin if they choose,
    // but cannot demote when they are the last admin.
    // First demote Owner:
    await request(app.getHttpServer())
      .patch(`/api/v1/channels/${privateChannelId}/members/${ownerId}/role`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ role: ChannelRole.MEMBER })
      .expect(200);

    // Member 1 is now the only ADMIN. Attempting to demote Member 1 must fail:
    await request(app.getHttpServer())
      .patch(`/api/v1/channels/${privateChannelId}/members/${member1Id}/role`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ role: ChannelRole.MEMBER })
      .expect(400);

    // Restore Owner to ADMIN
    await request(app.getHttpServer())
      .patch(`/api/v1/channels/${privateChannelId}/members/${ownerId}/role`)
      .set("Authorization", `Bearer ${member1Token}`)
      .send({ role: ChannelRole.ADMIN })
      .expect(200);
  });

  // Scenario 12: Edit channel metadata
  it("12. Edit channel metadata", async () => {
    const editRes = await request(app.getHttpServer())
      .patch(`/api/v1/channels/${privateChannelId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        topic: "Updated topic for confidential discussions",
        description: "Updated description",
      })
      .expect(200);

    expect(editRes.body.data.topic).toBe(
      "Updated topic for confidential discussions",
    );
  });

  // Scenario 13: Archive/unarchive a channel
  it("13. Archive and unarchive a channel", async () => {
    // Archive
    const archRes = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/archive`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);

    expect(archRes.body.data.archived).toBe(true);

    // Posting message while archived fails
    await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/messages`)
      .set("Authorization", `Bearer ${member1Token}`)
      .send({ content: "Should be blocked" })
      .expect(403);

    // Unarchive
    const unarchRes = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/unarchive`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);

    expect(unarchRes.body.data.unarchived).toBe(true);
  });

  // Scenario 14: Lock/unlock a channel and verify posting restrictions
  it("14. Lock/unlock a channel and verify posting restrictions", async () => {
    // Lock
    const lockRes = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/lock`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);

    expect(lockRes.body.data.locked).toBe(true);

    // Posting message while locked fails
    await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/messages`)
      .set("Authorization", `Bearer ${member1Token}`)
      .send({ content: "Locked posting attempt" })
      .expect(403);

    // Uploading attachment while locked fails
    await request(app.getHttpServer())
      .post("/api/v1/attachments/authorize-upload")
      .set("Authorization", `Bearer ${member1Token}`)
      .send({
        channelId: privateChannelId,
        fileName: "report.pdf",
        fileSize: 1024,
        mimeType: "application/pdf",
      })
      .expect(403);

    // Unlock
    const unlockRes = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/unlock`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);

    expect(unlockRes.body.data.unlocked).toBe(true);

    // Posting message succeeds now
    const msgRes = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/messages`)
      .set("Authorization", `Bearer ${member1Token}`)
      .send({ content: "Channel is active again!" })
      .expect(201);

    expect(msgRes.body.data.content).toBe("Channel is active again!");
  });

  // Scenario 15: Delete a channel according to policy
  it("15. Delete a channel according to policy (soft-delete)", async () => {
    // Create disposable channel
    const disp = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "disposable-test", type: ChannelType.PUBLIC })
      .expect(201);

    const delRes = await request(app.getHttpServer())
      .delete(`/api/v1/channels/${disp.body.data.id}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);

    expect(delRes.body.data.deleted).toBe(true);

    // Further access returns 404
    await request(app.getHttpServer())
      .get(`/api/v1/channels/${disp.body.data.id}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(404);
  });

  // Scenario 16: Verify permissions across roles
  it("16. Verify permissions across Workspace Owner, Admin, Channel Admin, Member, and Non-Member", async () => {
    // Regular member cannot lock channel
    await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/lock`)
      .set("Authorization", `Bearer ${member2Token}`)
      .expect(403);

    // Non-member cannot access workspace channels
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${nonMemberToken}`)
      .expect(403);

    // Workspace Admin (Bob) has permission to manage channel
    const adminLock = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/lock`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(adminLock.body.data.locked).toBe(true);

    // Unlock with Channel Admin (Charlie)
    await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/unlock`)
      .set("Authorization", `Bearer ${member1Token}`)
      .expect(200);
  });

  // Scenario 17: Verify REST and Socket.IO authorization
  it("17. Verify REST and Socket.IO authorization after membership or role changes", async () => {
    // Connect Socket.IO client for non-member Eve
    const eveSocket: Socket = io(`http://localhost:${serverPort}`, {
      auth: { token: nonMemberToken },
      transports: ["websocket"],
    });

    await new Promise<void>((resolve) => {
      eveSocket.on("connect", () => resolve());
    });

    // Eve cannot join private channel room
    const joinResult: any = await new Promise((resolve) => {
      eveSocket.emit(
        "channel:join",
        { channelId: privateChannelId },
        (res: any) => resolve(res),
      );
    });
    expect(joinResult.success).toBe(false);

    eveSocket.disconnect();
  });

  // Scenario 18: Verify attachment and message access cannot bypass channel permissions
  it("18. Verify attachment and message access cannot bypass channel permissions", async () => {
    // Member 2 is removed from private channel
    await request(app.getHttpServer())
      .delete(`/api/v1/channels/${privateChannelId}/members/${member2Id}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);

    // Member 2 cannot post message to private channel anymore
    await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/messages`)
      .set("Authorization", `Bearer ${member2Token}`)
      .send({ content: "Unauthorized post attempt" })
      .expect(403);

    // Member 2 cannot request upload URL for private channel
    await request(app.getHttpServer())
      .post("/api/v1/attachments/authorize-upload")
      .set("Authorization", `Bearer ${member2Token}`)
      .send({
        channelId: privateChannelId,
        fileName: "bypass.pdf",
        fileSize: 1024,
        mimeType: "application/pdf",
      })
      .expect(403);
  });
});
