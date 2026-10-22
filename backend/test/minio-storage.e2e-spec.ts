import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/database/prisma.service";

describe("Real MinIO S3-Compatible Storage Integration E2E", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenUserA: string;
  let userAId: string;
  let tokenUserB: string;
  let userBId: string;
  let workspaceId: string;
  let privateChannelId: string;
  let publicChannelId: string;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.STORAGE_ENDPOINT = "http://localhost:9000";
    process.env.STORAGE_BUCKET = "slac-attachments";
    process.env.STORAGE_ACCESS_KEY = "minioadmin";
    process.env.STORAGE_SECRET_KEY = "minioadmin";
    process.env.STORAGE_REGION = "us-east-1";
    process.env.STORAGE_FORCE_PATH_STYLE = "true";

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.listen(0);

    prisma = app.get<PrismaService>(PrismaService);
    await prisma.cleanDatabase();

    // Register User A & User B
    const regA = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "minio-a@slac.test",
        password: "Password123!",
        displayName: "Minio User A",
      });
    userAId = regA.body.data.id;

    const regB = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "minio-b@slac.test",
        password: "Password123!",
        displayName: "Minio User B",
      });
    userBId = regB.body.data.id;

    const loginA = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "minio-a@slac.test", password: "Password123!" });
    tokenUserA = loginA.body.data.accessToken;

    const loginB = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "minio-b@slac.test", password: "Password123!" });
    tokenUserB = loginB.body.data.accessToken;

    // Create workspace
    const ws = await request(app.getHttpServer())
      .post("/api/v1/workspaces")
      .set("Authorization", `Bearer ${tokenUserA}`)
      .send({ name: "MinIO Storage WS", slug: "minio-ws" });
    workspaceId = ws.body.data.id;

    // Get public general channel
    const channels = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${tokenUserA}`);
    publicChannelId = channels.body.data[0].id;

    // Create private channel with only User A
    const privChan = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${workspaceId}/channels`)
      .set("Authorization", `Bearer ${tokenUserA}`)
      .send({ name: "private-vault", isPrivate: true });
    privateChannelId = privChan.body.data.id;
  });

  afterAll(async () => {
    await prisma.cleanDatabase();
    await app.close();
  });

  it("should reject dangerous executable file extensions", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/attachments/authorize-upload")
      .set("Authorization", `Bearer ${tokenUserA}`)
      .send({
        fileName: "malware.exe",
        fileSize: 1024,
        mimeType: "application/x-msdownload",
        channelId: publicChannelId,
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain("prohibited for security");
  });

  it("should generate a real MinIO pre-signed PUT URL, upload bytes, and verify completion", async () => {
    // 1. Authorize upload
    const authRes = await request(app.getHttpServer())
      .post("/api/v1/attachments/authorize-upload")
      .set("Authorization", `Bearer ${tokenUserA}`)
      .send({
        fileName: "test-document.pdf",
        fileSize: 22,
        mimeType: "application/pdf",
        channelId: publicChannelId,
      });

    expect(authRes.status).toBe(201);
    const { attachmentId, uploadUrl } = authRes.body.data;
    expect(uploadUrl).toContain("http://localhost:9000/slac-attachments/");

    // 2. Perform real HTTP PUT to MinIO
    const fileContent = "Real S3 binary payload";
    const putRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": "application/pdf",
      },
      body: fileContent,
    });
    expect(putRes.status).toBe(200);

    // 3. Mark upload completed (backend calls HeadObjectCommand to verify MinIO storage)
    const completeRes = await request(app.getHttpServer())
      .post(`/api/v1/attachments/${attachmentId}/complete`)
      .set("Authorization", `Bearer ${tokenUserA}`);

    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.status).toBe("READY");

    // 4. Request pre-signed GET download URL
    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/attachments/${attachmentId}/download-url`)
      .set("Authorization", `Bearer ${tokenUserA}`);

    expect(dlRes.status).toBe(200);
    const { downloadUrl } = dlRes.body.data;

    // 5. Fetch file directly from MinIO using pre-signed GET URL
    const getRes = await fetch(downloadUrl);
    expect(getRes.status).toBe(200);
    const downloadedText = await getRes.text();
    expect(downloadedText).toBe(fileContent);
  });

  it("should fail completion when file was never uploaded to MinIO", async () => {
    // 1. Authorize upload
    const authRes = await request(app.getHttpServer())
      .post("/api/v1/attachments/authorize-upload")
      .set("Authorization", `Bearer ${tokenUserA}`)
      .send({
        fileName: "phantom-file.png",
        fileSize: 100,
        mimeType: "image/png",
        channelId: publicChannelId,
      });

    const { attachmentId } = authRes.body.data;

    // 2. Immediately try to mark ready without uploading bytes
    const completeRes = await request(app.getHttpServer())
      .post(`/api/v1/attachments/${attachmentId}/complete`)
      .set("Authorization", `Bearer ${tokenUserA}`);

    expect(completeRes.status).toBe(400);
    expect(completeRes.body.message).toContain(
      "Uploaded file was not found in storage bucket",
    );
  });

  it("should deny unauthorized download of attachments in private channels", async () => {
    // 1. User A uploads file into private channel
    const authRes = await request(app.getHttpServer())
      .post("/api/v1/attachments/authorize-upload")
      .set("Authorization", `Bearer ${tokenUserA}`)
      .send({
        fileName: "classified.pdf",
        fileSize: 14,
        mimeType: "application/pdf",
        channelId: privateChannelId,
      });

    const { attachmentId, uploadUrl } = authRes.body.data;

    // Upload to MinIO
    await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/pdf" },
      body: "Secret payload",
    });

    // Mark completed
    await request(app.getHttpServer())
      .post(`/api/v1/attachments/${attachmentId}/complete`)
      .set("Authorization", `Bearer ${tokenUserA}`);

    // Create a message in private channel with this attachment
    const msgRes = await request(app.getHttpServer())
      .post(`/api/v1/channels/${privateChannelId}/messages`)
      .set("Authorization", `Bearer ${tokenUserA}`)
      .send({
        content: "Here is the classified file",
      });

    await prisma.attachment.update({
      where: { id: attachmentId },
      data: { messageId: msgRes.body.data.id },
    });

    // 2. User B (not member of private channel) attempts to get download URL
    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/attachments/${attachmentId}/download-url`)
      .set("Authorization", `Bearer ${tokenUserB}`);

    expect(dlRes.status).toBe(403);
  });
});
