import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { io, Socket } from "socket.io-client";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/database/prisma.service";
import { RedisIoAdapter } from "../src/modules/realtime/adapters/redis-io.adapter";

describe("Distributed Multi-Instance Redis Socket.IO E2E", () => {
  let appA: INestApplication;
  let appB: INestApplication;
  let prisma: PrismaService;
  let portA: number;
  let portB: number;
  let tokenA: string;
  let tokenB: string;
  let channelId: string;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

    // Instance A
    const moduleA: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    appA = moduleA.createNestApplication();
    appA.setGlobalPrefix("api/v1");
    const adapterA = new RedisIoAdapter(appA);
    const connectedA = await adapterA.connectToRedis(redisUrl);
    if (connectedA) {
      appA.useWebSocketAdapter(adapterA);
    }
    await appA.listen(0);
    portA = appA.getHttpServer().address().port;

    // Instance B
    const moduleB: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    appB = moduleB.createNestApplication();
    appB.setGlobalPrefix("api/v1");
    const adapterB = new RedisIoAdapter(appB);
    const connectedB = await adapterB.connectToRedis(redisUrl);
    if (connectedB) {
      appB.useWebSocketAdapter(adapterB);
    }
    await appB.listen(0);
    portB = appB.getHttpServer().address().port;

    prisma = appA.get<PrismaService>(PrismaService);
    await prisma.cleanDatabase();

    // Register User 1 & 2
    const regA = await request(appA.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "instance-a@example.com",
        password: "Password123!",
        displayName: "User on Instance A",
      });
    const regB = await request(appA.getHttpServer())
      .post("/api/v1/auth/register")
      .send({
        email: "instance-b@example.com",
        password: "Password123!",
        displayName: "User on Instance B",
      });

    const loginA = await request(appA.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "instance-a@example.com",
        password: "Password123!",
        isMobile: true,
      });
    tokenA = loginA.body.data.accessToken;

    const loginB = await request(appB.getHttpServer())
      .post("/api/v1/auth/login")
      .send({
        email: "instance-b@example.com",
        password: "Password123!",
        isMobile: true,
      });
    tokenB = loginB.body.data.accessToken;

    // Create workspace
    const ws = await request(appA.getHttpServer())
      .post("/api/v1/workspaces")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Redis Multi-Instance Cluster", slug: "redis-cluster" });

    // Invite User B
    await request(appA.getHttpServer())
      .post(`/api/v1/workspaces/${ws.body.data.id}/members`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ userId: regB.body.data.id, role: "MEMBER" });

    const chan = await request(appA.getHttpServer())
      .get(`/api/v1/workspaces/${ws.body.data.id}/channels`)
      .set("Authorization", `Bearer ${tokenA}`);
    channelId = chan.body.data[0].id;
  });

  afterAll(async () => {
    await prisma.cleanDatabase();
    await appA.close();
    await appB.close();
  });

  it("should relay room messages from Client on Instance A to Client on Instance B via Redis adapter", (done) => {
    // Client A connects to Instance A
    const clientA: Socket = io(`http://localhost:${portA}`, {
      auth: { token: tokenA },
      transports: ["websocket"],
    });

    // Client B connects to Instance B
    const clientB: Socket = io(`http://localhost:${portB}`, {
      auth: { token: tokenB },
      transports: ["websocket"],
    });

    let clientAConnected = false;
    let clientBConnected = false;

    const checkBothJoined = () => {
      if (clientAConnected && clientBConnected) {
        // Client A joins channel on Instance A
        clientA.emit("channel:join", { channelId }, (ackA: any) => {
          expect(ackA.success).toBe(true);

          // Client B joins channel on Instance B
          clientB.emit("channel:join", { channelId }, (ackB: any) => {
            expect(ackB.success).toBe(true);

            // Client B listens for message:new
            clientB.on("message:new", (payload: any) => {
              expect(payload.content).toBe(
                "Hello from Instance A via Redis pubsub!",
              );
              expect(payload.channelId).toBe(channelId);

              // Cleanup
              clientA.close();
              clientB.close();
              done();
            });

            // Client A sends message on Instance A
            clientA.emit(
              "message:send",
              {
                channelId,
                content: "Hello from Instance A via Redis pubsub!",
                clientMessageId: "redis-x-instance-msg-1",
              },
              (sendAck: any) => {
                expect(sendAck.success).toBe(true);
              },
            );
          });
        });
      }
    };

    clientA.on("connect", () => {
      clientAConnected = true;
      checkBothJoined();
    });

    clientB.on("connect", () => {
      clientBConnected = true;
      checkBothJoined();
    });
  });
});
