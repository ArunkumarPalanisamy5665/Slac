import http from "http";
import { io, Socket } from "socket.io-client";
import { PrismaClient } from "@prisma/client";

const createdBenchmarkEmails: string[] = [];

interface BenchmarkMetrics {
  name: string;
  totalOperations: number;
  successfulOperations: number;
  failedOperations: number;
  totalDurationMs: number;
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  minLatencyMs: number;
  maxLatencyMs: number;
  opsPerSec: number;
}

function calculatePercentiles(latencies: number[]): {
  p50: number;
  p95: number;
  p99: number;
  min: number;
  max: number;
  avg: number;
} {
  if (latencies.length === 0) {
    return { p50: 0, p95: 0, p99: 0, min: 0, max: 0, avg: 0 };
  }
  const sorted = [...latencies].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const p99 = sorted[Math.floor(sorted.length * 0.99)];
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const avg = sorted.reduce((sum, v) => sum + v, 0) / sorted.length;
  return {
    p50: Math.round(p50 * 100) / 100,
    p95: Math.round(p95 * 100) / 100,
    p99: Math.round(p99 * 100) / 100,
    min,
    max,
    avg: Math.round(avg * 100) / 100,
  };
}

function httpRequest(
  baseUrl: string,
  path: string,
  method: string,
  body?: any,
  token?: string,
): Promise<{ status: number; body: any; durationMs: number }> {
  return new Promise((resolve) => {
    const url = new URL(baseUrl);
    const start = Date.now();
    const payload = body ? JSON.stringify(body) : null;

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path,
        method,
        headers: {
          "Content-Type": "application/json",
          ...(payload && { "Content-Length": Buffer.byteLength(payload) }),
          ...(token && { Authorization: `Bearer ${token}` }),
          "x-request-id": `bench-${Date.now()}-${Math.random()}`,
        },
      },
      (res) => {
        let rawData = "";
        res.on("data", (chunk) => (rawData += chunk));
        res.on("end", () => {
          let parsed = null;
          try {
            parsed = JSON.parse(rawData);
          } catch {
            parsed = rawData;
          }
          resolve({
            status: res.statusCode || 500,
            body: parsed,
            durationMs: Date.now() - start,
          });
        });
      },
    );

    req.on("error", (err) => {
      resolve({
        status: 500,
        body: err.message,
        durationMs: Date.now() - start,
      });
    });

    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

async function runHealthLoadTest(
  baseUrl: string,
  totalRequests = 200,
  concurrency = 20,
): Promise<BenchmarkMetrics> {
  const latencies: number[] = [];
  let successful = 0;
  let failed = 0;
  const start = Date.now();

  let dispatched = 0;
  async function worker() {
    while (dispatched < totalRequests) {
      dispatched++;
      const res = await httpRequest(baseUrl, "/api/v1/health", "GET");
      latencies.push(res.durationMs);
      if (res.status === 200) {
        successful++;
      } else {
        failed++;
      }
    }
  }

  const workers: Promise<void>[] = [];
  for (let i = 0; i < concurrency; i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  const totalDuration = Date.now() - start;
  const p = calculatePercentiles(latencies);

  return {
    name: "1. Health & Liveness Probe",
    totalOperations: totalRequests,
    successfulOperations: successful,
    failedOperations: failed,
    totalDurationMs: totalDuration,
    avgLatencyMs: p.avg,
    p50LatencyMs: p.p50,
    p95LatencyMs: p.p95,
    p99LatencyMs: p.p99,
    minLatencyMs: p.min,
    maxLatencyMs: p.max,
    opsPerSec: Math.round((totalRequests / (totalDuration / 1000)) * 100) / 100,
  };
}

async function runAuthenticatedDatabaseLoadTest(
  baseUrl: string,
  totalOps = 200,
  concurrency = 15,
): Promise<BenchmarkMetrics> {
  // 1. Setup benchmark user
  const email = `bench-${Date.now()}@slac.test`;
  createdBenchmarkEmails.push(email);
  await httpRequest(baseUrl, "/api/v1/auth/register", "POST", {
    email,
    password: "Password123!",
    displayName: "Benchmark Runner",
  });

  const loginRes = await httpRequest(baseUrl, "/api/v1/auth/login", "POST", {
    email,
    password: "Password123!",
    isMobile: true,
  });
  const token = loginRes.body?.data?.accessToken;

  // 2. Create workspace & channel
  const wsRes = await httpRequest(
    baseUrl,
    "/api/v1/workspaces",
    "POST",
    { name: "Bench Workspace", slug: `bench-ws-${Date.now()}` },
    token,
  );
  const workspaceId = wsRes.body?.data?.id;

  const chanRes = await httpRequest(
    baseUrl,
    `/api/v1/workspaces/${workspaceId}/channels`,
    "GET",
    null,
    token,
  );
  const channelId = chanRes.body?.data[0]?.id;

  // 3. Run concurrent message posting and history retrieval
  const latencies: number[] = [];
  let successful = 0;
  let failed = 0;
  const start = Date.now();
  let dispatched = 0;

  async function worker() {
    while (dispatched < totalOps) {
      const currentOp = dispatched++;
      if (currentOp % 2 === 0) {
        // Write operation (Insert message)
        const res = await httpRequest(
          baseUrl,
          `/api/v1/channels/${channelId}/messages`,
          "POST",
          {
            content: `Benchmark automated message #${currentOp}`,
            clientMessageId: `bench-idemp-${currentOp}`,
          },
          token,
        );
        latencies.push(res.durationMs);
        if (res.status === 201) successful++;
        else failed++;
      } else {
        // Read operation (Paginate history)
        const res = await httpRequest(
          baseUrl,
          `/api/v1/channels/${channelId}/messages?limit=20`,
          "GET",
          null,
          token,
        );
        latencies.push(res.durationMs);
        if (res.status === 200) successful++;
        else failed++;
      }
    }
  }

  const workers: Promise<void>[] = [];
  for (let i = 0; i < concurrency; i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  const totalDuration = Date.now() - start;
  const p = calculatePercentiles(latencies);

  return {
    name: "2. Authenticated DB Workload (Writes + History Reads)",
    totalOperations: totalOps,
    successfulOperations: successful,
    failedOperations: failed,
    totalDurationMs: totalDuration,
    avgLatencyMs: p.avg,
    p50LatencyMs: p.p50,
    p95LatencyMs: p.p95,
    p99LatencyMs: p.p99,
    minLatencyMs: p.min,
    maxLatencyMs: p.max,
    opsPerSec: Math.round((totalOps / (totalDuration / 1000)) * 100) / 100,
  };
}

async function runSocketIOLoadTest(
  baseUrl: string,
  totalMessages = 100,
  clientCount = 10,
): Promise<BenchmarkMetrics> {
  // 1. Setup user & workspace
  const email = `socketbench-${Date.now()}@slac.test`;
  createdBenchmarkEmails.push(email);
  await httpRequest(baseUrl, "/api/v1/auth/register", "POST", {
    email,
    password: "Password123!",
    displayName: "Socket Benchmark",
  });

  const loginRes = await httpRequest(baseUrl, "/api/v1/auth/login", "POST", {
    email,
    password: "Password123!",
    isMobile: true,
  });
  const token = loginRes.body?.data?.accessToken;

  const wsRes = await httpRequest(
    baseUrl,
    "/api/v1/workspaces",
    "POST",
    { name: "Socket Bench WS", slug: `socket-ws-${Date.now()}` },
    token,
  );
  const chanRes = await httpRequest(
    baseUrl,
    `/api/v1/workspaces/${wsRes.body?.data?.id}/channels`,
    "GET",
    null,
    token,
  );
  const channelId = chanRes.body?.data[0]?.id;

  // 2. Connect concurrent sockets
  const sockets: Socket[] = [];
  await new Promise<void>((resolve) => {
    let connected = 0;
    for (let i = 0; i < clientCount; i++) {
      const s = io(baseUrl, {
        auth: { token },
        transports: ["websocket"],
      });
      s.on("connect", () => {
        s.emit("channel:join", { channelId }, () => {
          connected++;
          if (connected === clientCount) {
            resolve();
          }
        });
      });
      sockets.push(s);
    }
  });

  // 3. Send concurrent messages with duplicate verification
  const latencies: number[] = [];
  let successful = 0;
  let failed = 0;
  const start = Date.now();

  const sends: Promise<void>[] = [];
  for (let i = 0; i < totalMessages; i++) {
    const socket = sockets[i % clientCount];
    const clientMsgId = `bench-sock-${i}`;

    const sendPromise = new Promise<void>((resolve) => {
      const msgStart = Date.now();
      socket.emit(
        "message:send",
        {
          channelId,
          content: `Realtime load message ${i}`,
          clientMessageId: clientMsgId,
        },
        (ack1: any) => {
          if (ack1.success) {
            // Immediate retry with identical clientMessageId (idempotency check)
            socket.emit(
              "message:send",
              {
                channelId,
                content: `Realtime load message ${i}`,
                clientMessageId: clientMsgId,
              },
              (ack2: any) => {
                latencies.push(Date.now() - msgStart);
                if (ack2.success && ack2.message.id === ack1.message.id) {
                  successful++;
                } else {
                  failed++;
                }
                resolve();
              },
            );
          } else {
            failed++;
            resolve();
          }
        },
      );
    });
    sends.push(sendPromise);
  }

  await Promise.all(sends);

  for (const s of sockets) {
    s.close();
  }

  const totalDuration = Date.now() - start;
  const p = calculatePercentiles(latencies);

  return {
    name: "3. Concurrent Socket.IO + Idempotency Resubmissions",
    totalOperations: totalMessages,
    successfulOperations: successful,
    failedOperations: failed,
    totalDurationMs: totalDuration,
    avgLatencyMs: p.avg,
    p50LatencyMs: p.p50,
    p95LatencyMs: p.p95,
    p99LatencyMs: p.p99,
    minLatencyMs: p.min,
    maxLatencyMs: p.max,
    opsPerSec: Math.round((totalMessages / (totalDuration / 1000)) * 100) / 100,
  };
}

async function runComprehensiveBenchmark() {
  const baseUrl = process.env.LOAD_TEST_URL || "http://localhost:3000";
  console.log(`\n======================================================`);
  console.log(`  COMPREHENSIVE BACKEND LOAD & PERFORMANCE BENCHMARK  `);
  console.log(`======================================================`);
  console.log(`Target:       ${baseUrl}`);
  console.log(`Platform:     ${process.platform} (${process.arch})`);
  console.log(`Node.js:      ${process.version}`);
  console.log(`Database:     PostgreSQL 16 (slac_dev)`);
  console.log(`Timestamp:    ${new Date().toISOString()}\n`);

  const results: BenchmarkMetrics[] = [];

  try {
    const healthResult = await runHealthLoadTest(baseUrl, 200, 20);
    results.push(healthResult);
    printResult(healthResult);

    const dbResult = await runAuthenticatedDatabaseLoadTest(baseUrl, 200, 15);
    results.push(dbResult);
    printResult(dbResult);

    const socketResult = await runSocketIOLoadTest(baseUrl, 100, 10);
    results.push(socketResult);
    printResult(socketResult);

    console.log(`======================================================`);
    console.log(`  BENCHMARK SUMMARY & INTEGRITY VERIFICATION          `);
    console.log(`======================================================`);
    const allPassed = results.every((r) => r.failedOperations === 0);
    console.log(`Total Scenarios:     ${results.length}`);
    console.log(
      `Status:              ${allPassed ? "ALL PASSED (0 ERRORS)" : "FAILURES ENCOUNTERED"}`,
    );
    console.log(`======================================================\n`);

    if (createdBenchmarkEmails.length > 0) {
      try {
        const prisma = new PrismaClient();
        const testUsers = await prisma.user.findMany({
          where: { email: { in: createdBenchmarkEmails } },
          select: { id: true },
        });
        const userIds = testUsers.map((u) => u.id);

        if (userIds.length > 0) {
          // Delete workspaces owned by test users (cascades channels, messages)
          await prisma.workspace.deleteMany({
            where: { ownerId: { in: userIds } },
          });
          // Delete test users (cascades memberships, preferences, tokens)
          const deleted = await prisma.user.deleteMany({
            where: { id: { in: userIds } },
          });
          console.log(
            `[Load Test Cleanup] Safely removed ${deleted.count} benchmark account(s) and associated cascade records.\n`,
          );
        }
        await prisma.$disconnect();
      } catch (cleanErr: any) {
        console.warn(
          `[Load Test Cleanup Warning] Non-fatal cleanup notification:`,
          cleanErr.message,
        );
      }
    }

    process.exit(allPassed ? 0 : 1);
  } catch (err) {
    console.error("Benchmark execution error:", err);
    if (createdBenchmarkEmails.length > 0) {
      try {
        const prisma = new PrismaClient();
        const testUsers = await prisma.user.findMany({
          where: { email: { in: createdBenchmarkEmails } },
          select: { id: true },
        });
        const userIds = testUsers.map((u) => u.id);
        if (userIds.length > 0) {
          await prisma.workspace.deleteMany({
            where: { ownerId: { in: userIds } },
          });
          await prisma.user.deleteMany({
            where: { id: { in: userIds } },
          });
        }
        await prisma.$disconnect();
      } catch {}
    }
    process.exit(1);
  }
}

function printResult(m: BenchmarkMetrics) {
  console.log(`--- ${m.name} ---`);
  console.log(
    `  Operations:     ${m.successfulOperations}/${m.totalOperations} (${m.failedOperations} failed)`,
  );
  console.log(`  Duration:       ${m.totalDurationMs} ms`);
  console.log(`  Throughput:     ${m.opsPerSec} ops/sec`);
  console.log(`  Latency Avg:    ${m.avgLatencyMs} ms`);
  console.log(`  Latency P50:    ${m.p50LatencyMs} ms`);
  console.log(`  Latency P95:    ${m.p95LatencyMs} ms`);
  console.log(`  Latency P99:    ${m.p99LatencyMs} ms`);
  console.log(
    `  Min / Max:      ${m.minLatencyMs} ms / ${m.maxLatencyMs} ms\n`,
  );
}

if (require.main === module) {
  runComprehensiveBenchmark();
}

export { runComprehensiveBenchmark };
