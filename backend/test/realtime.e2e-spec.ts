import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { io, Socket } from "socket.io-client";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/database/prisma.service";

describe("Realtime Socket.IO Gateway E2E", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let port: number;
  let token: string;
  let userId: string;
  let channelId: string;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.listen(0);
    port = app.getHttpServer().address().port;

    prisma = app.get<PrismaService>(PrismaService);
    await prisma.cleanDatabase();

    // Create user & workspace
    const reg = await request(app.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "socketuser@example.com",
        password: "Password123!",
        displayName: "Socket Tester",
      });
    userId = reg.body.data.id;

    const login = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "socketuser@example.com",
        password: "Password123!",
        isMobile: true,
      });
    token = login.body.data.accessToken;

    const ws = await request(app.getHttpServer())
      .post("/api/v1/workspaces")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Realtime Co", slug: "realtime-co" });

    const chan = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws.body.data.id}/channels`)
      .set("Authorization", `Bearer ${token}`);
    channelId = chan.body.data[0].id;
  });

  afterAll(async () => {
    await prisma.cleanDatabase();
    await app.close();
  });

  it("Socket handshake without token should be disconnected", (done) => {
    const socket = io(`http://localhost:${port}`, {
      transports: ["websocket"],
    });

    socket.on("disconnect", () => {
      socket.close();
      done();
    });

    socket.on("connect_error", () => {
      socket.close();
      done();
    });
  });

  it("Socket handshake with valid JWT should connect and send/receive message", (done) => {
    const socket = io(`http://localhost:${port}`, {
      auth: { token },
      transports: ["websocket"],
    });

    socket.on("connect", () => {
      // Join channel
      socket.emit("channel:join", { channelId }, (joinAck: any) => {
        expect(joinAck.success).toBe(true);

        // Send message
        socket.emit(
          "message:send",
          {
            channelId,
            content: "Realtime socket test message!",
            clientMessageId: "socket-idemp-1",
          },
          (sendAck: any) => {
            expect(sendAck.success).toBe(true);
            expect(sendAck.clientMessageId).toBe("socket-idemp-1");
            expect(sendAck.message.content).toBe(
              "Realtime socket test message!",
            );

            socket.close();
            done();
          },
        );
      });
    });
  });
});
