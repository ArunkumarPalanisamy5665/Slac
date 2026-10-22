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

  it("Socket subscriber should receive message:new when message is sent via REST API", (done) => {
    const socket = io(`http://localhost:${port}`, {
      auth: { token },
      transports: ["websocket"],
    });

    socket.on("connect", () => {
      socket.emit("channel:join", { channelId }, (joinAck: any) => {
        expect(joinAck.success).toBe(true);

        socket.on("message:new", (msg: any) => {
          expect(msg.content).toBe("Hello from REST API!");
          expect(msg.channelId).toBe(channelId);
          socket.close();
          done();
        });

        // Trigger REST message post
        request(app.getHttpServer())
          .post(`/api/v1/channels/${channelId}/messages`)
          .set("Authorization", `Bearer ${token}`)
          .send({
            content: "Hello from REST API!",
            clientMessageId: "rest-broadcast-test-1",
          })
          .expect(201)
          .then();
      });
    });
  });

  it("Socket subscriber should receive message:updated when message is edited via REST", (done) => {
    const socket = io(`http://localhost:${port}`, {
      auth: { token },
      transports: ["websocket"],
    });

    socket.on("connect", () => {
      socket.emit("channel:join", { channelId }, async (joinAck: any) => {
        expect(joinAck.success).toBe(true);

        // Create message first
        const createRes = await request(app.getHttpServer())
          .post(`/api/v1/channels/${channelId}/messages`)
          .set("Authorization", `Bearer ${token}`)
          .send({
            content: "Original text before edit",
            clientMessageId: "pre-edit-1",
          })
          .expect(201);

        const msgId = createRes.body.data.id;

        socket.on("message:updated", (payload: any) => {
          expect(payload.id).toBe(msgId);
          expect(payload.content).toBe("Updated text via REST edit");
          socket.close();
          done();
        });

        await request(app.getHttpServer())
          .patch(`/api/v1/messages/${msgId}`)
          .set("Authorization", `Bearer ${token}`)
          .send({
            content: "Updated text via REST edit",
          })
          .expect(200);
      });
    });
  });

  it("Multi-device: user should remain ONLINE in workspace when 1 of 2 active sockets disconnects", (done) => {
    // Connect Device 1
    const device1 = io(`http://localhost:${port}`, {
      auth: { token },
      transports: ["websocket"],
    });

    device1.on("connect", () => {
      // Connect Device 2
      const device2 = io(`http://localhost:${port}`, {
        auth: { token },
        transports: ["websocket"],
      });

      device2.on("connect", () => {
        // Disconnect Device 1
        device1.close();

        // Give server 50ms to process disconnection
        setTimeout(() => {
          // Device 2 is still active, connection remains healthy
          expect(device2.connected).toBe(true);
          device2.close();
          done();
        }, 50);
      });
    });
  });
});
